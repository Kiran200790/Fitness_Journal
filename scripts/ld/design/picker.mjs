/**
 * The person's choice in the AskUserQuestion picker, recorded as theirs. A PostToolUse hook on AskUserQuestion
 * hands the call here. Claude Code and Wibey both deliver it: the payload's `tool_response` carries
 * `questions`, as asked, and `answers`, keyed by question text, holding the label picked or the text typed in
 * "Other". A question is ours when its header (or its text) is a `q-…` id; anything else in the call is left alone.
 *
 * - A label maps back through the label tables (ask.mjs pickedValue): KIND_LABEL with any brand, or the use, family
 *   and part labels; a typed "Other" through the kind words and synonyms ("error" is negative).
 * - "Not sure yet" records nothing and defers the question for this session (asked.json `deferred`).
 * - Text that names no choice records nothing; the assistant is told to ask again.
 * Recorded answers are the user's, with `via: 'picker'`: the label the person saw is the label recorded.
 */

import {deferAsked} from './asked.mjs';
import {loneKindIn, questionFor, read, recordUserPairs} from './answers.mjs';
import {pickedValue} from './ask.mjs';
import {receiptNote, replyLine} from './reply.mjs';

const QUESTION_ID = /(?<![\w-])q-[0-9a-f]{8}(?![\w-])/i;
const NEGATED = /\b(?:not|no|never|don['’]?t|isn['’]?t|nor)\b/i;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The color questions answered in one AskUserQuestion call: `[{id, label}]`. Empty when the call is not
 * AskUserQuestion, carries no answers, or asked none of ours.
 * @param {unknown} payload  the PostToolUse payload
 */
export function pickedIn(payload) {
  if (!isObject(payload) || payload.tool_name !== 'AskUserQuestion') return [];
  const response = isObject(payload.tool_response) ? payload.tool_response : {};
  const answers = isObject(response.answers) ? response.answers : null;
  const questions = Array.isArray(response.questions) ? response.questions : Array.isArray(payload.tool_input?.questions) ? payload.tool_input.questions : [];
  if (!answers) return [];
  return questions.flatMap((q) => {
    if (!isObject(q) || typeof q.question !== 'string') return [];
    const id = (/^q-[0-9a-f]{8}$/i.test(String(q.header ?? '')) ? String(q.header) : QUESTION_ID.exec(q.question)?.[0])?.toLowerCase();
    const label = answers[q.question];
    return id && typeof label === 'string' && label.trim() ? [{id, label: label.trim()}] : [];
  });
}

/**
 * The value a typed "Other" names for a kind question when no label matched: the whole text is one kind word or
 * synonym (`error`, `use brand please`; answers.mjs loneKindIn), not negated. A kind word inside a sentence ("match
 * the primary nav") is not an answer.
 */
function typedKind(text) {
  if (NEGATED.test(text)) return undefined;
  return loneKindIn(text) ?? undefined;
}

/**
 * Record what was picked. Null when the call has none of our questions.
 * @param {{root: string, session?: string, foundry?: string, lock?: object, now?: Date}} opts
 * @param {unknown} payload
 * @returns {{changes: object[], note: string|null, deferred: string[], unmatched: Array<{id: string, label: string}>, unknown: string[]}|null}
 */
export function captureFromPicker(opts, payload) {
  const picks = pickedIn(payload);
  if (!picks.length) return null;
  const store = read({root: opts.root});
  const pairs = [];
  const deferred = [];
  const unmatched = [];
  const unknown = [];
  for (const {id, label} of picks) {
    const q = questionFor(store, id);
    if (!q) {
      unknown.push(id);
      continue;
    }
    let value = pickedValue(q.needs, label);
    if (value === undefined && q.needs === 'kind') value = typedKind(label);
    if (value === null) deferred.push(id);
    else if (value === undefined) unmatched.push({id, label});
    else pairs.push(q.needs === 'kind' ? {id, kind: value, via: 'picker'} : {id, field: q.needs, value, via: 'picker'});
  }
  const source = `picker\0${payload.tool_use_id ?? ''}\0${picks.map((p) => `${p.id}=${p.label}`).join('\0')}`;
  const result = pairs.length ? recordUserPairs(opts, pairs, source) : {changes: [], note: null};
  if (deferred.length) deferAsked(opts.root, opts.session, deferred, {now: opts.now instanceof Date ? opts.now : new Date(), waitMs: opts.lock?.waitMs});
  return {...result, deferred, unmatched, unknown};
}

/**
 * What the hook tells the assistant after captureFromPicker: the receipt, then a line for what was put off and for
 * typed text that named no choice. Null when there is nothing to say.
 * @param {{root: string}} opts
 * @param {ReturnType<typeof captureFromPicker>} result
 * @param {{invoke?: string}} [how]
 */
export function pickerNote(opts, result, {invoke = 'node scripts/ld/cli.mjs'} = {}) {
  if (!result) return null;
  const lines = [];
  const receipt = receiptNote(opts, result, {from: 'picker'});
  if (receipt) lines.push(receipt);
  if (result.deferred.length) {
    lines.push(`The user chose "Not sure yet" for ${result.deferred.join(', ')}: nothing was recorded and the color stays as written. ${result.deferred.length === 1 ? 'It is' : 'They are'} deferred for this session.`);
  }
  if (result.unmatched.length) {
    const store = read({root: opts.root});
    const open = result.unmatched.map(({id}) => ({questionId: id, ...questionFor(store, id)}));
    lines.push(`The user typed ${result.unmatched.map((u) => `"${u.label}" for ${u.id}`).join(', ')}, which names none of the choices, so nothing was recorded.`);
    lines.push(`Picker JSON: \`${invoke} token ask ${result.unmatched.map((u) => u.id).join(' ')}\`. Reply line: \`${replyLine(open)}\`.`);
  }
  return lines.length ? lines.join('\n') : null;
}
