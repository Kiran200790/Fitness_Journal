/**
 * The end-of-turn design note: each changed stylesheet goes through the adapter's `checkStylesheet`
 * (contract/adapter.mjs), and what the agent reads is ld-foundry's `summarizeAnswers` over those answers
 * (summaryOptions: each line cites its rule, in the project's wording, declarative by default; the foundry's own default
 * budget), carried as it is: the CLI adds no words
 * to the summary and rewrites none. The full answers are returned beside it, for the gate, `--json` and the record.
 *
 * What the CLI decides is which findings the summary is made from: a finding that is still open (`missing`, or an open
 * question in the answers store for its declaration) is kept every time; any other is kept only when this session has
 * not been told it yet. Told means an earlier Stop said it (`seen`: the foundry's `findingId`, key, check, rule and
 * remedy), or the caller's `told` says so: a post-edit note named its declaration's remedy (`saidId`), or a receipt named
 * its token (`receiptTold`). A line not checked is said once. With nothing left there is no text at all. The full
 * answers are never filtered: the gate and `--json` read them as the foundry gave them.
 *
 * Shared by the app Stop (design-stop.mjs) and the repo Stop (scripts/ldcontributor/hook.mjs, through engine.mjs). It
 * imports no foundry code: the adapter is passed in (`loadAdapter`), so an opted-out project never loads the package.
 */

import {stylesheetInput} from './contract/inputs.mjs';
import {findingId} from './contract/result.mjs';
import {statusOf} from './contract/types.mjs';
import {DEFAULT_MESSAGES, MESSAGE_MODES} from './switch.mjs';

/**
 * What a Stop asks `summarizeAnswers` for: the rule id on each line (`[D11]`), and the wording of the project's
 * `messages` setting (switch.mjs messagesMode): `declarative`, each finding's action alone, unless the project says
 * `verbose`. No budget is passed, so the summary keeps to ld-foundry's own default; the CLI does not copy that number.
 * @param {string} [messages]
 */
export const summaryOptions = (messages = DEFAULT_MESSAGES) => Object.freeze({rules: true, mode: MESSAGE_MODES.includes(messages) ? messages : DEFAULT_MESSAGES});

/**
 * The ld-foundry actions a summary or a note may say, each with the finding it is from, never a question's (a question
 * keeps its choices in every mode). `actionOf` is the one the summary's lines use (the adapter's, ld-foundry's own), so
 * the text accepted is the text shown; without it, a finding's own `action`. The no-imperatives lint accepts a line whose
 * text is one of these, at that finding's place, and nothing else.
 * @param {object[]} answers  checkStylesheet answers (each finding's file is its answer's)
 * @param {(finding: object) => string|null} [actionOf]
 * @returns {{action: string, file: string, line: number}[]}
 */
export const actionsOf = (answers, actionOf = (f) => f.action ?? null) => answers.flatMap((a) => a.findings
  .filter((f) => !f.missing)
  .map((f) => ({action: actionOf(f), file: a.file ?? f.key?.file ?? '', line: f.line}))
  .filter((x) => typeof x.action === 'string' && x.action));

/**
 * The identities of the lines an answer did not check, so that each is said once too. Like a finding's `key`, an
 * identity leaves the line number out, since lines shift between edits: it is what was not read and why, and which
 * occurrence of that pair in the file.
 */
function notCheckedIds(answer) {
  const count = new Map();
  return answer.notChecked.map((n) => {
    const pair = JSON.stringify([n.what, n.why]);
    const k = (count.get(pair) ?? 0) + 1;
    count.set(pair, k);
    return JSON.stringify(['not-checked', answer.file, n.what, n.why, k]);
  });
}

/**
 * The identities an answer holds: its findings and its lines not checked.
 * @param {object} answer  a checkStylesheet answer
 * @returns {string[]}
 */
export function idsOf(answer) {
  return [...answer.findings.map(findingId), ...notCheckedIds(answer)];
}

/** A finding's remedy, as a post-edit note names it: the token of its fix, else the token its gap needs, else none. */
const remedyOf = (f) => f.fix?.token ?? f.gap?.needed ?? null;

/**
 * The identity a post-edit note records for a declaration it told the agent about: the finding's key, the check when the
 * note knows the foundry's (null for design.prescribed, whose finding comes from chooseToken), and its remedy. The rule
 * is not in it: a post-edit note has none to give.
 * @param {{file: string, selector: string, property: string, check?: string|null, remedy?: string|null}} declaration
 */
export const saidId = ({file, selector, property, check = null, remedy = null}) => JSON.stringify(['said', file, selector, property, check, remedy]);

/** The identities a Stop finding is told under by a post-edit note: with its own check, and with none (design.prescribed's). */
export const saidIdsOf = (f) => {
  const at = {file: f.key.file, selector: f.key.selector, property: f.key.property, remedy: remedyOf(f)};
  return at.remedy === null ? [saidId({...at, check: f.check})] : [saidId({...at, check: f.check}), saidId(at)];
};

/**
 * The part a property colours, as the answers store keys a question (choose.mjs PART_PROPERTY, read backwards); null for
 * none. Colour properties only, as the foundry's roleFromCss gives them: border-radius, border-width and outline-offset
 * colour nothing.
 */
const PART_OF = [[/^color$/, 'text'], [/^background(?:-color)?$/, 'fill'], [/^border(?:-(?:top|right|bottom|left))?(?:-color)?$|^outline(?:-color)?$/, 'border'], [/^(?:fill|stroke)$/, 'icon']];
export const partOfProperty = (property) => PART_OF.find(([re]) => re.test(String(property)))?.[1] ?? null;

/**
 * Whether the answers store holds an open question for a finding's declaration: same file, same rule at rest, and the
 * part the property colours, the property itself (a `needs: part` question) or the whole rule (`part: null`).
 * @param {{pending?: object[]}|null} store  the answers store
 * @param {{restSelectorOf?: (s: string) => string, stillOpen?: (key: object) => boolean}} [opts]
 *   `stillOpen`: answers.mjs `openStill(root)`, so a question whose declaration is now a written token is not open
 * @returns {(finding: object) => boolean}
 */
export function pendingIn(store, {restSelectorOf = (s) => s, stillOpen = () => true} = {}) {
  const pending = (store?.pending ?? []).filter((q) => stillOpen(q.key));
  if (!pending.length) return () => false;
  return (f) => {
    const rest = restSelectorOf(f.key.selector);
    const part = partOfProperty(f.key.property);
    return pending.some((q) => q.key.file === f.key.file && q.key.restSelector === rest
      && (q.key.part === null || q.key.part === undefined || q.key.part === f.key.property || q.key.part === part));
  };
}

/** Whether a finding is still open: the foundry needs an answer for it, or the answers store still asks about it. */
export const isOpen = (f, pending = () => false) => Boolean(f.missing) || pending(f);

/**
 * The fixes a receipt named in this session: each answer the user gave in `session` (the store keeps the session as
 * evidence) whose question had, when it was asked, a token for the kind they chose (the asked ledger's context). That is
 * the token the receipt showed them, for that rule at rest.
 * @param {{store?: object|null, ledger?: object|null, session?: string|null, restSelectorOf?: (s: string) => string}} input
 * @returns {(finding: object) => boolean}
 */
export function receiptTold({store, ledger, session, restSelectorOf = (s) => s}) {
  if (typeof session !== 'string' || !session || !store) return () => false;
  const named = new Set();
  for (const a of store.answers ?? []) {
    if (a.session !== session || !a.kind || a.by?.kind !== 'user') continue;
    const qid = a.questionIds?.kind ?? a.questionId;
    const token = ledger?.context?.[qid]?.options?.find((o) => o.kind === a.kind)?.token;
    if (typeof token === 'string') named.add(JSON.stringify([a.key.file, a.key.restSelector, token]));
  }
  if (!named.size) return () => false;
  return (f) => typeof f.fix?.token === 'string' && named.has(JSON.stringify([f.key.file, restSelectorOf(f.key.selector), f.fix.token]));
}

/**
 * What a Stop passes to summaryOf, from the state the session already wrote: `open` (pendingIn over the answers store)
 * and `told` (a receipt named it, receiptTold, or the caller's `said` does: the repo's post-edit claims).
 * @param {{store?: object|null, ledger?: object|null, session?: string|null, restSelectorOf?: (s: string) => string,
 *   stillOpen?: (key: object) => boolean, said?: (f: object) => boolean}} [input]
 * @returns {{open: (f: object) => boolean, told: (f: object) => boolean}}
 */
export function saidSoFar({store = null, ledger = null, session = null, restSelectorOf, stillOpen, said = () => false} = {}) {
  const pending = pendingIn(store, {restSelectorOf, stillOpen});
  const receipted = receiptTold({store, ledger, session, restSelectorOf});
  return {open: (f) => isOpen(f, pending), told: (f) => said(f) || receipted(f)};
}

/**
 * The part of an answer the agent still needs to read, each finding once: what is open, and what this session has not
 * been told. Its `status` is restated for the findings left, by the contract's own precedence (types.mjs `statusOf`), so
 * the summary's count and status agree; `complete` and the rest are the foundry's.
 * @param {object} answer  a checkStylesheet answer
 * @param {{seen?: Set<string>, told?: (f: object) => boolean, open?: (f: object) => boolean}} [said]
 *   `seen`: identities an earlier Stop showed; `told`: a finding said another way (post-edit, receipt); `open`: a finding
 *   still waiting for an answer, kept however often it was said
 */
export function newPartOf(answer, {seen = new Set(), told = () => false, open = (f) => isOpen(f)} = {}) {
  const taken = new Set();
  const once = (id) => {
    if (taken.has(id)) return false;
    taken.add(id);
    return true;
  };
  // One finding per place and remedy: the foundry's id leaves the line out, so a rule written again in @media, or one
  // value with two off-scale parts (`padding: 3px 5px`, told apart only by the options it asks between), shares an id.
  const placeOf = (f, id) => JSON.stringify([id, f.line, f.column, f.fix ?? null, f.gap ?? null, f.missing?.options?.map((o) => o.value) ?? null]);
  const findings = answer.findings.filter((f) => {
    const id = findingId(f);
    return (open(f) || (!seen.has(id) && !told(f))) && once(placeOf(f, id));
  });
  const ncIds = notCheckedIds(answer);
  const notChecked = answer.notChecked.filter((_, i) => !seen.has(ncIds[i]) && once(ncIds[i]));
  return {...answer, status: statusOf(findings), findings, notChecked};
}

/**
 * One stylesheet through the adapter.
 * @param {{checkStylesheet: Function}} adapter  contract/adapter.mjs `loadAdapter`'s
 * @param {{data: object, store?: object|null, sheet: {file: string, css: string, changedLines?: number[]|null, component?: string|null, intent?: string|null}, deadlineMs?: number|null}} args
 *   `data`: a supported loadDesignData result; `deadlineMs`: the time the call may take (the foundry marks a late answer
 *   incomplete), at least 1 ms when given, so a spent budget is never sent as no limit; absent for no limit
 */
export function judgeStylesheet(adapter, {data, store = null, sheet, deadlineMs = null}) {
  const options = Number.isFinite(deadlineMs) ? {deadlineMs: Math.max(1, Math.floor(deadlineMs))} : undefined;
  return adapter.checkStylesheet(stylesheetInput({
    data, css: sheet.css, file: sheet.file, component: sheet.component ?? null, intent: sheet.intent ?? null, changedLines: sheet.changedLines ?? null, store, options,
  }));
}

/**
 * What the agent reads for a set of answers: the foundry's summary of what is new in them.
 * @param {{summarizeAnswers: Function}} adapter
 * @param {object[]} answers  the full checkStylesheet answers of this Stop
 * @param {{seen?: Set<string>, told?: (f: object) => boolean, open?: (f: object) => boolean, messages?: string}} [opts]
 *   see newPartOf; `messages`: the project's wording (switch.mjs messagesMode), declarative unless given
 * @returns {{text: string|null, shown: string[], summary: object|null, actions: {action: string, file: string, line: number}[]}}
 *   `text`: the summary's text as the foundry wrote it, or null when nothing is left to say (or, with a release that
 *   cannot summarize, a one-line fact saying so); `shown`: the identities the text was made from, to mark as seen (no
 *   finding's when the summary left any finding out);
 *   `summary`: the foundry's whole result (status, counts, what did not fit); `actions`: actionsOf the findings the text
 *   was made from.
 */
export function summaryOf(adapter, answers, {seen = new Set(), told, open, messages} = {}) {
  // An answer with nothing left is left out, unless it is not complete: that it stopped early is said every time.
  const fresh = answers.map((a) => newPartOf(a, {seen, told, open})).filter((a) => a.findings.length || a.notChecked.length || a.complete === false);
  if (!fresh.length) return {text: null, shown: [], summary: null, actions: []};
  const summary = adapter.summarizeAnswers(fresh, summaryOptions(messages));
  // The summary counts what did not fit (`notShown`) but does not name it, so when anything was left out no finding is
  // marked shown: each is said again at the next Stop that judges its file. The lines not checked are in its last line.
  const shown = summary?.notShown?.findings > 0 ? fresh.flatMap(notCheckedIds) : fresh.flatMap(idsOf);
  if (summary) return {text: summary.text, shown, summary, actions: actionsOf(fresh, adapter.actionOf)};
  const findings = fresh.reduce((n, a) => n + a.findings.length, 0);
  return {text: `ld-foundry gave ${findings} ${findings === 1 ? 'finding' : 'findings'} in ${fresh.length} ${fresh.length === 1 ? 'stylesheet' : 'stylesheets'} and no summary of them.`, shown: [], summary: null, actions: []};
}
