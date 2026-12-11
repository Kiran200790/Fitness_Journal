/**
 * `design.prescribed`'s judging core, shared by the contributor check
 * (scripts/ldcontributor/checks/prescribed.mjs, through engine.mjs) and the app
 * Stop pass (cli/ld/design-stop.mjs). Pure: no file reads, no output; the
 * caller reads the file, the theme data and the answers store.
 *
 * One rule per color declaration whose lines (its whole span, a value may sit on
 * a later line than its property) are in `lines`, routed by route.mjs (the same
 * routing `token --for` uses, through choose.mjs):
 * - a written semantic token is checked (checkWritten), never re-chosen;
 * - a literal color or a primitive is asked of `chooseToken` (choose.mjs): its token, gap or question;
 * - a semantic or primitive color name the theme lacks is an unknown token;
 * - anything else is left alone.
 *
 * `value` is never passed to `chooseToken`, and its `kept` is never read.
 */

import {pendingFor} from './ask-context.mjs';
import {askTag} from '../ask-rule.mjs';
import {ANSWERED_BY, STATUS} from './contract.mjs';
import {choose} from './choose.mjs';
import {isSentProperty} from './input.mjs';
import {declaredOf, namesOf, routeDetail} from './route.mjs';
import {checkWritten} from './written.mjs';
import {cssRules, locator} from './rules.mjs';

export {routeDetail, routeOf} from './route.mjs';

export const PRESCRIBED_ID = 'design.prescribed';

/** The finding kinds, in the order a renderer lists them. */
export const PRESCRIBED_KINDS = Object.freeze(['wrong-token', 'choose-token', 'agent-answer', 'gap', 'question', 'unknown-token']);

/**
 * What `recordPending` needs for a `question` finding, so the user's reply naming its id can be recorded (the same
 * record `ld token --for` writes); null for any other finding. Given the token data the finding was judged against,
 * it also carries what each answer would do (ask-context.mjs), for the receipt and "best guess".
 * @param {object} finding
 * @param {object|null} [data]  loadDesignData's result
 * @returns {{questionId: string, key: {file: string, restSelector: string, part: string|null}, needs: string, context?: object}|null}
 */
export function pendingOf(finding, data = null) {
  return finding?.kind === 'question' ? pendingFor(finding.result, data) : null;
}

/** The id of the question (or the recorded answer's question) a finding rests on; null when it has none. */
export const questionIdOf = (finding) => finding?.result?.question?.id ?? finding?.result?.answer?.questionId ?? null;

/** The field a recorded answer gave (`kind`, `use`, `family` or `part`); null when it names none. */
export const answeredField = (answer) => ['kind', 'use', 'family', 'part'].find((f) => typeof answer?.[f] === 'string' && answer[f]) ?? null;

/**
 * What to do about one finding, in a sentence: the token to write, or that the user must be asked (and no color is
 * written for it until they answer). Never names a missing token as something to write.
 * @returns {string}
 */
export function fixOf(finding) {
  const qid = questionIdOf(finding);
  const colour = colourChangeOf(finding);
  if (colour) return colour;
  switch (finding.kind) {
    // Facts only (no-imperatives, strict for design.prescribed): the token, never "write …".
    case 'wrong-token': return `var(${finding.token})${finding.property ? ` for ${finding.property}` : ''}`;
    case 'choose-token': return `var(${finding.token})`;
    case 'agent-answer': return `var(${finding.token}); ${qid} is the agent's answer, not confirmed by the user`;
    case 'gap': return `${finding.needed} does not exist; the user decides whether to request it or approve an interim token`;
    case 'unknown-token': return `${finding.name ?? 'the name'} is not a token; \`token --for ${finding.file ?? '<file>'}:${finding.line ?? '<line>'}\` chooses one once the name is removed, and a similar spelling is not a recommendation`;
    // A question is a fact, `ASK q-… (fill)`: how to ask is the standing rule (ask-rule.mjs), never restated per finding.
    default: return askTag({id: qid, part: finding.result?.question?.key?.part ?? null, needs: finding.result?.question?.needs ?? 'kind'});
  }
}

/** `background #0071dc`: the declaration a question is about, its value on one line and at most 40 characters. */
const declarationWords = (property, value) => {
  const v = String(value ?? '').replace(/\s+/g, ' ').trim();
  return `${property} ${v.length > 40 ? `${v.slice(0, 39)}…` : v}`.trim();
};

/**
 * The fix when the role's token (or gap) would change the color already written: the user decides. It names the
 * token and says the color changes; the tokens that would keep it stay in `token --for --json` (ChooseResult.colour).
 * Null when the color is kept or nothing was written, and when
 * the token rests on the user's informed answer: they saw the change when they answered, so it is written.
 */
function colourChangeOf(finding) {
  const c = finding?.result?.colour;
  const token = finding?.result?.token ?? null;
  if (!c || !['choose-token', 'agent-answer', 'gap'].includes(finding.kind)) return null;
  if (finding.kind === 'choose-token' && finding.informed === true && token) return null;
  const keep = c.matching.filter((n) => n !== token);
  if (token && !keep.length && c.matching.includes(token)) return null;
  return token
    ? `var(${token}) is the role's token but not the color written (${c.written}); the user decides whether the color changes`
    : `${finding.needed} does not exist; the user decides${keep.length ? ' whether one of the existing tokens of the written color fits' : ' whether to request that token'}`;
}

/**
 * Whether the user's answer a result rests on was given with its color change shown (answers.mjs `informed`). The
 * ChooseResult's `answer` is the frozen contract's, so the record is read from the store. Agent answers never are.
 */
export function informedBy(answers, answer) {
  if (answer?.answeredBy !== ANSWERED_BY.user || !answers?.answers) return false;
  return answers.answers.some((a) => a.questionId === answer.questionId && a.answeredBy === ANSWERED_BY.user && a.informed === true);
}

/** A ChooseResult as a finding, or null when it says nothing to act on (not a color, a bad target). */
function fromChoice(base, r, value, informed = false) {
  if (r.status === STATUS.token) {
    const agent = r.answer?.answeredBy === ANSWERED_BY.agent;
    return {
      ...base, kind: agent ? 'agent-answer' : 'choose-token', token: r.token, needed: null, result: r, ...(informed && !agent && {informed: true}),
      message: agent
        ? `var(${r.token}) is the token for ${base.property} here; it rests on an answer only the agent recorded (${r.answer.questionId}), not yet confirmed by the user`
        : `var(${r.token}) is the token for ${base.property} here`,
    };
  }
  if (r.status === STATUS.gap) {
    return {...base, kind: 'gap', token: null, needed: r.gap.needed, result: r, message: `the token this role needs does not exist (${r.gap.needed}); the user decides before a color is written`};
  }
  if (r.status === STATUS.question) {
    return {...base, kind: 'question', token: null, needed: null, result: r, message: declarationWords(base.property, value)};
  }
  return null;
}

/**
 * Judge the color declarations that have a line in `lines`.
 * @param {{file: string, text: string, data: object, lines?: Set<number>|null, intent?: string|null,
 *   answers?: import('./contract.mjs').AnswersStore|null, component?: string|null, maxChoose?: number|null}} args
 *   `lines`: 1-based lines (the added lines); null judges every declaration. A declaration is judged when any line of
 *   its span (from its property to the end of its value) is in it, and every finding is anchored at its first line.
 *   `component`: undefined takes the folder name of `file`; null sends none (an app's own CSS: a folder name there is not a kit component).
 *   `maxChoose`: at most this many `chooseToken` asks; the rest are counted in `skipped` and not judged.
 * @param {object} [deps] passed to choose (tests inject a fake foundry; `kinds: []` skips a question's suggestions table)
 * @returns {{findings: Array<{check: string, kind: string, file: string, line: number, col: number, span: [number, number],
 *   selector: string, property: string, message: string, token: string|null, needed: string|null, result: object|null}>,
 *   notes: string[], checked: number, skipped: number}}
 *   `result` is the ChooseResult for the choose path, null for the check path and an unknown name.
 *   `needed` is the token name a `gap` finding says does not exist (never write it); null for every other kind.
 *   `span`: the lines the declaration covers: every one of them is this finding's.
 */
export function prescribe({file, text, data, lines = null, intent = null, answers = null, component, maxChoose = null} = {}, deps) {
  const out = {findings: [], notes: [], checked: 0, skipped: 0};
  if (!data?.supported || typeof text !== 'string') return out;
  const names = namesOf(data.tokenNames ?? []);
  const declared = declaredOf(data);
  const at = locator(text);
  const checks = [];
  const toChoose = [];
  const unknowns = [];
  for (const rule of cssRules(text)) {
    for (const decl of rule.declarations) {
      const span = [decl.line, at(decl.valueIndex + decl.value.length).line];
      if (lines && ![...Array(span[1] - span[0] + 1).keys()].some((i) => lines.has(span[0] + i))) continue;
      if (!isSentProperty(decl.property)) continue;
      const {route, name} = routeDetail(decl.value, names, decl.property, declared);
      if (!route) continue;
      out.checked += 1;
      const entry = {rule, decl, span};
      if (route === 'check') checks.push(entry);
      else if (route === 'unknown-token') unknowns.push({...entry, name});
      else toChoose.push(entry);
    }
  }
  const base = ({rule, decl, span}) => ({check: PRESCRIBED_ID, file, line: decl.line, col: decl.col, span, selector: rule.selector, property: decl.property});

  if (checks.length) {
    for (const {entry, problems} of checkWritten({file, text, data, intent, component, entries: checks})) {
      for (const p of problems) {
        // ld-foundry's action for a written token it judged (checkWritten), and the finding's text in each wording
        // (findingText), said in place of the message and fix. A finding chosen by role (fromChoice) has neither:
        // chooseToken gives no action.
        const anchored = {...base(entry), col: p.col, selector: p.selector, ...(p.action && {action: p.action}), ...(p.wordings && {wordings: p.wordings})};
        if (p.kind === 'wrong-token') out.findings.push({...anchored, kind: 'wrong-token', token: p.token, needed: null, result: null, message: p.message});
        else if (p.kind === 'gap') out.findings.push({...anchored, kind: 'gap', token: null, needed: p.token, result: null, message: `${p.message} (${p.token} does not exist)`});
      }
    }
  }

  for (const entry of unknowns) {
    const finding = {...base(entry), kind: 'unknown-token', token: null, needed: null, result: null, name: entry.name};
    out.findings.push({...finding, message: `${entry.name} is not a token; a similar name is not a recommendation`});
  }

  let notRun = null;
  for (const [i, entry] of toChoose.entries()) {
    if (maxChoose !== null && i >= maxChoose) {
      out.skipped += 1;
      continue;
    }
    const {rule, decl} = entry;
    const target = {line: decl.line, component};
    let r = choose({file, text, target, data, answers}, deps);
    if (r.status === STATUS.badTarget) r = choose({file, text, target: {selector: rule.selector, property: decl.property, media: rule.media ?? null, component}, data, answers}, deps);
    if (r.status === STATUS.notRun) {
      notRun ??= `design.prescribed could not choose by role: ${r.reason}${r.why ? ` (${r.why})` : ''}`;
      continue;
    }
    const finding = fromChoice(base(entry), r, decl.value, informedBy(answers, r.answer));
    if (finding) out.findings.push(finding);
  }
  if (notRun) out.notes.push(notRun);
  out.findings.sort((a, b) => a.line - b.line || a.col - b.col);
  return out;
}
