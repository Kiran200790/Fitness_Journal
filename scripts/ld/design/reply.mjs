/**
 * What the prompt hooks tell the assistant about a reply to a color question, beside answers.mjs, which reads
 * and records the reply. Nothing here writes an answer.
 *
 * missedAnswer / missNote: a message that reads like a reply (a kind word in reply position, an id without `q-`, "not
 * sure", "ask me") while questions are open, but that pairs with no question. Without this the turn goes on in silence and the
 * assistant either asks again or records the answer itself with `token answer` (flagged as its own). The note says
 * which questions are open and how to ask: the picker where the runtime has one, else a reply line to copy back.
 *
 * receiptNote / receiptLines: after an answer was recorded (or undone), one fact line per answer: what was recorded,
 * who gave it, and the color change on screen if there is one, from what each answer does as worked out when the
 * question was asked (ask-context.mjs, kept in `.ld/asked.json`). `token answer` prints the same line.
 *
 * Text here is addressed to the assistant, so it may say "kind". What the assistant shows the person never does.
 */

import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {KIND_MEANING, KIND_VOCABULARY, kindLabel} from './contract.mjs';
import {ASK_ME, RECENT_MS, UNSURE, contextOf, noteMissed, readAsked} from './asked.mjs';
import {kindWordsIn, questionFor, questionIdsIn, read, recentQuestions, replyKindsIn} from './answers.mjs';

/** Runtimes whose assistant has the AskUserQuestion picker. */
export const PICKER_AGENTS = Object.freeze(['claude', 'wibey']);

const BARE_ID = /(?<![#\w-])[0-9a-f]{8}(?![\w-])/i;

/**
 * Why a reply was not recorded, for the note, or null when there is nothing to say. Call it only when
 * captureFromPrompt recorded nothing for this prompt. Non-null only when the text has a kind word or synonym in reply
 * position (replyKindsIn: "make the button blue" has none), an id without `q-`, an "unsure" phrase or "ask me"; questions were shown in the last 30 minutes (recentQuestions); and
 * this set of open questions has not had a note in this session (a plain miss is noted once; "not sure" and "ask me"
 * are asked for, so they always get one).
 * @param {{root: string, session?: string, now?: Date, lock?: {waitMs?: number}}} opts
 * @param {string} text  the user's prompt
 * @returns {{open: ReturnType<typeof recentQuestions>, said: string[], asks: boolean, wantsChoices: boolean}|null}
 */
export function missedAnswer(opts, text) {
  const asks = UNSURE.test(text);
  const wantsChoices = ASK_ME.test(text);
  // A message that names a question, or asks what the choices mean ("difference between brand and info"), has its
  // kind words as the subject. Any other message names a kind only where a reply puts one: "make the button blue" is
  // not a reply to an open question.
  const aboutQuestion = asks || wantsChoices || BARE_ID.test(text) || questionIdsIn(text).length > 0;
  const said = aboutQuestion ? kindWordsIn(text) : replyKindsIn(text);
  if (!said.length && !asks && !wantsChoices && !BARE_ID.test(text)) return null;
  const open = recentQuestions(opts);
  if (!open.length) return null;
  const now = opts.now instanceof Date ? opts.now : new Date();
  if (!asks && !wantsChoices && !noteMissed(opts.root, opts.session, open.map((q) => q.questionId), {now, waitMs: opts.lock?.waitMs})) return null;
  return {open, said, asks, wantsChoices};
}

/** `q-… (border) brand`: one question of the reply line, filled with `kind` when it is known. */
const replyPart = (q, kind) => `${q.questionId}${q.key.part ? ` (${q.key.part})` : ''} ${q.needs === 'kind' && kind ? kind : `<${q.needs}>`}`;

/** The reply line for these questions, each filled with the one kind the person named, else a `<kind>` placeholder. */
export const replyLine = (questions, said = []) => questions.map((q) => replyPart(q, said.length === 1 ? said[0] : null)).join(', ');

/**
 * The note for the assistant, or null for no miss.
 * @param {ReturnType<typeof missedAnswer>} miss
 * @param {{picker?: boolean, invoke?: string}} [how]  picker: the runtime has AskUserQuestion; invoke: the CLI command
 */
export function missNote(miss, {picker = false, invoke = 'node scripts/ld/cli.mjs'} = {}) {
  if (!miss) return null;
  const {open, said, asks, wantsChoices} = miss;
  const ids = open.map((q) => q.questionId);
  const lines = [
    wantsChoices
      ? 'The user asked to see the choices for the open color questions. Nothing was recorded.'
      : 'The user\'s message reads like a reply to a color question, but it does not say which question, so nothing was recorded.',
    `Open questions (shown in the last ${RECENT_MS / 60_000} minutes):`,
    ...open.map((q) => `  ${q.questionId} · ${q.key.file} · ${q.key.restSelector}${q.key.part ? ` · ${q.key.part}` : ''}${q.needs === 'kind' ? '' : ` · needs ${q.needs}`}`),
  ];
  if (said.length) lines.push(`They named: ${said.join(', ')}.`);
  if (asks || wantsChoices) {
    const meant = said.length ? said : KIND_VOCABULARY;
    lines.push(`The choices, in plain words: ${meant.map((k) => `${k}: ${KIND_MEANING[k]}`).join('; ')}.`);
    lines.push('Leaving the color as written changes nothing until the user decides.');
  }
  if (picker) lines.push(`Picker JSON: \`${invoke} token ask ${ids.join(' ')}\`.`);
  else lines.push(`Reply line, filled in from what they said: \`${replyLine(open, said)}\``);
  return lines.join('\n');
}

// ── The receipt ──────────────────────────────────────────────────────────────

/**
 * The app's brand, from the first `useInitializeTheming('<brand>', …)` call in src/App.tsx (either quote: "Sam's Club"),
 * or null; null for Wireframe, which is not a brand. One small read, never throws.
 */
export function appBrand(root) {
  let source;
  try {
    source = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  } catch {
    return null;
  }
  const name = /^[^/\n]*useInitializeTheming\(\s*(['"])((?:(?!\1)[^\n\\]){1,40})\1/m.exec(source)?.[2] ?? null;
  return name && name !== 'Wireframe' ? name : null;
}

/** What one answer does, from its question's context: where, the label, the token, and the color on screen. */
function effectOf(change, {store, ledger, brand}) {
  const key = questionFor(store, change.questionId)?.key ?? null;
  const ctx = contextOf(ledger, change.questionId);
  const option = ctx?.options.find((o) => o.kind === change.kind) ?? null;
  return {
    change, key, part: key?.part ?? null, written: ctx?.written ?? null, option,
    label: change.kind ? kindLabel(change.kind, {brand}) : change.field ? `${change.field} ${change.value}` : null,
  };
}

/** `; fill #0071dc → #0053e2` when the answer changes the color on screen, `; no token yet, …` for a gap, else ''. */
function colourOf(e) {
  if (!e.written || !e.option) return '';
  if (!e.option.keeps && e.option.token) return `; ${e.part ?? 'color'} ${e.written} → ${e.option.shows ?? 'another color'}`;
  if (!e.option.token && e.option.gap) return '; no token exists for it yet, so the color stays as written';
  return '';
}

/** Who gave an answer, as its receipt line says it. */
export const FROM = Object.freeze({
  message: 'the user\'s answer from their message',
  picker: 'the user\'s choice in the picker',
  relayed: 'the user\'s words, recorded by the agent',
  agent: 'the agent\'s answer, flagged: not the user\'s words',
  already: 'the user\'s answer, already recorded',
});

/**
 * One fact line for one answer: the id and what was recorded, who gave it, where it applies (rule, part, label and
 * token), what it replaced, and the color change on screen if there is one. An undo says what is back.
 */
function receiptLine(e, from) {
  const c = e.change;
  const where = `${e.key?.restSelector ?? c.questionId}${e.part ? ` ${e.part}` : ''}`;
  if (c.outcome === 'undone') return `↺ ${c.questionId} undone at the user's request: ${where} is ${e.label ? `back to ${e.label}` : 'unanswered again'}.`;
  const what = `${c.kind ?? `${c.field} ${c.value}`}${c.confidence === 'guess' ? ' (best guess, marked for a second look)' : ''}`;
  const token = e.option?.token ? ` (${e.option.token})` : '';
  const was = c.outcome === 'replaced' && e.previous ? ` (was ${e.previous})` : '';
  return `✓ ${c.questionId} ${what}, ${from}: ${where} → ${e.label}${token}${was}${colourOf(e)}.`;
}

/**
 * The receipt: one fact line per answer recorded or undone (receiptLine). Reads `.ld/asked.json` (what each answer
 * does) and the store; never throws on a missing one.
 * @param {{root: string}} opts
 * @param {Array<{questionId: string, kind: string|null, field?: string, value?: string, outcome: string, confidence?: string}>} changes
 * @param {string} from  who gave them: a FROM value
 * @returns {string[]}
 */
export function receiptLines(opts, changes, from) {
  const env = {store: read({root: opts.root}), ledger: readAsked(opts.root), brand: appBrand(opts.root)};
  return changes.filter((c) => c.outcome !== 'unchanged').map((c) => effectOf(c, env)).map((e) => receiptLine({...e, previous: previousLabel(e, env)}, from));
}

/**
 * What the hook tells the assistant after captureFromPrompt: the receipt, one fact line per answer, to show the person
 * as written. Null when nothing changed and there is no note.
 * @param {{root: string}} opts
 * @param {ReturnType<import('./answers.mjs').captureFromPrompt>} result
 * @param {{from?: 'message'|'picker'}} [how]  where the answer came from: the user's message or the picker
 */
export function receiptNote(opts, {changes, note}, {from = 'message'} = {}) {
  const lines = receiptLines(opts, changes, FROM[from] ?? FROM.message);
  if (note) lines.push(note);
  return lines.length ? lines.join('\n') : null;
}

/** The label of what a replaced answer was, from the record's `previous`. */
function previousLabel(e, {store, brand}) {
  if (e.change.outcome !== 'replaced') return null;
  const rec = questionFor(store, e.change.questionId)?.answered;
  return rec?.previous ? kindLabel(rec.previous.kind, {brand}) : null;
}
