/**
 * How the CLI reads a checkStylesheet answer. A pure function for the hooks: it decides nothing about design.
 * Every verdict on a declaration is the foundry's; this module only says which of its answers are current and keeps
 * them honest.
 *
 * - `complete: false` is "not checked", never a pass. It is read before `status`.
 * - `notChecked` is carried as facts with their lines. A pass says nothing about those lines.
 * - A finding is carried once per identity (`findingId`): the same finding reported twice is one finding.
 * - A finding on a line that did not change is carried only with its `causedBy`.
 * - A severity other than `error` is carried as `warn`, so a value a later release adds can never block.
 *
 * The foundry's `message` is carried as it is. The only words here are the labels of `verdict` and `why`.
 * Imports only types.mjs and never prints.
 */

import {checkAnswerShape, severityOf, statusOf} from './types.mjs';

/**
 * @typedef {object} ReadResult
 * @property {'not-checked'|'pass'|'action'|'missing'} verdict
 *   `not-checked` when the call was not complete or its answer is not a shape-1 answer; else the status of the findings carried.
 * @property {string|null} why           why it is `not-checked`: `incomplete` or `invalid`; else null
 * @property {string[]} problems         what is wrong with an invalid answer, else empty
 * @property {import('./types.mjs').NotChecked[]} notChecked  carried unchanged, in the answer's order
 * @property {import('./types.mjs').Finding[]} findings       deduped, current, in the answer's order
 * @property {number} dropped            findings left out: repeats, and findings on unchanged lines without a cause
 * @property {boolean} clean             a pass with nothing left unchecked
 */

/**
 * The identity of a finding across repeats, as ld-foundry defines it: its `key` (the declaration, never which line, since
 * lines shift between edits), the `check` and `rule` that made it, and whichever remedy it carries: `fix.token`,
 * `fix.value` (a media query's width, 0.15.0), `missing.param` or `gap.needed`. `key` alone is a declaration, and a
 * declaration can have two things wrong. The message is not part of it: the same remedy worded differently is one finding.
 * A media query finding's `key.condition` is added when there is one: one `@media` prelude can hold two width conditions,
 * and each is its own finding. A finding without it keeps the id it had before.
 */
export const findingId = (f) => JSON.stringify([
  f.key.file, f.key.selector, f.key.property, f.check, f.rule ?? null, f.fix?.token ?? f.fix?.value ?? f.missing?.param ?? f.gap?.needed ?? null,
  ...(typeof f.key.condition === 'string' ? [f.key.condition] : []),
]);

/**
 * @param {unknown} answer  what checkStylesheet returned
 * @param {{changedLines?: Iterable<number>|null}} [opts]
 *   `changedLines`: the lines the caller asked about. A finding elsewhere is carried only when `causedBy` names the
 *   changed lines that cause it. Absent, every finding is on a line that counts.
 * @returns {ReadResult}
 */
export function readResult(answer, {changedLines = null} = {}) {
  const problems = checkAnswerShape(answer);
  if (problems.length) return {verdict: 'not-checked', why: 'invalid', problems, notChecked: [], findings: [], dropped: 0, clean: false};
  const notChecked = answer.notChecked.map((n) => ({...n}));
  if (!answer.complete) return {verdict: 'not-checked', why: 'incomplete', problems: [], notChecked, findings: [], dropped: 0, clean: false};

  const changed = changedLines ? new Set(changedLines) : null;
  const seen = new Set();
  const findings = [];
  for (const f of answer.findings) {
    const id = findingId(f);
    const current = !changed || changed.has(f.line) || (f.causedBy?.length ?? 0) > 0;
    if (!current || seen.has(id)) continue;
    seen.add(id);
    findings.push({...f, severity: severityOf(f)});
  }
  const verdict = statusOf(findings);
  return {verdict, why: null, problems: [], notChecked, findings, dropped: answer.findings.length - findings.length, clean: verdict === 'pass' && notChecked.length === 0};
}
