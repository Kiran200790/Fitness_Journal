/**
 * `checkStylesheet(input)`: one call for a whole stylesheet, in the contract's shape (types.mjs).
 *
 * The installed @walmart/ld-foundry's `checkStylesheet` is called, and its answer is returned as it is. This adapter has no
 * fallback path: a release without the call, a call that throws, and an answer that is not shape 1 each become `complete: false`
 * with a `notChecked` entry (`why: 'internal'`), never a pass and never an exception. Both Stops judge through it. The
 * contributor gate and `vibe --design` are a second, separate path (design/adapter.mjs `designCheck`: ld-kit's CSS reader,
 * one `checkDeclaration` call per declaration, and the kit policy); where the two differ is pinned in adapter.test.mjs (S17). Read `complete` before `status`, with
 * `readResult` (result.mjs). A finding's identity there is key, check, rule and remedy, not `key` alone: one declaration can
 * have two things wrong.
 *
 * Loaded lazily and only when the foundry is on: `loadAdapter` imports foundry.mjs, the one place the package is
 * imported, and nothing imports this module until a hook asks for it. Opted out, the package is never imported.
 */

import {foundryMode, useProject} from '../switch.mjs';
import {SHAPE, checkAnswerShape} from './types.mjs';

/**
 * Is the foundry on for this project? The answer is design/switch.mjs's: the kill switch, then `.ld/config.json`.
 * @param {{root?: string, env?: Record<string, string|undefined>}} [opts]
 */
export const foundryEnabled = (opts) => foundryMode(opts).on;

const oneLine = (e) => `${e?.name ?? 'Error'}: ${String(e?.message ?? e).split('\n')[0]}`;

/** An answer for a call that judged nothing: complete is false, so a reader never takes it for a pass. */
export function notCheckedAnswer(file, what, why = 'internal') {
  return {shape: SHAPE, file: typeof file === 'string' ? file : null, status: 'pass', complete: false, judged: {rules: 0, declarations: 0}, notChecked: [{line: 0, what, why}], findings: []};
}

/**
 * `call` with the two guarantees every caller relies on: it never throws, and it never returns a misshapen answer. A
 * missing `call` (a release that has no `checkStylesheet`) is an answer that says so.
 */
function guarded(call) {
  return (input) => {
    const file = input && typeof input === 'object' && typeof input.file === 'string' ? input.file : null;
    if (typeof call !== 'function') return notCheckedAnswer(file, 'the installed ld-foundry exports no checkStylesheet');
    let answer;
    try {
      answer = call(input);
    } catch (e) {
      return notCheckedAnswer(file, `the call failed: ${oneLine(e)}`);
    }
    const problems = checkAnswerShape(answer);
    return problems.length ? notCheckedAnswer(file, `the answer is not a shape ${SHAPE} answer: ${problems[0]}`) : answer;
  };
}

/**
 * A release's `summarizeAnswers`, which never throws: its text, or null when the release has none or the call fails, so a
 * caller says the answers were not summarized rather than saying nothing or writing its own summary.
 * @returns {(answers: object[], options?: {budget?: number}) => {text: string, chars: number, status: string, complete: boolean, findings: number, groups: number, shown: number, notShown: {groups: number, findings: number}}|null}
 */
function guardedSummary(call) {
  return (answers, options) => {
    if (typeof call !== 'function') return null;
    try {
      const summary = call(answers, options);
      return summary && typeof summary.text === 'string' ? summary : null;
    } catch {
      return null;
    }
  };
}

/** A release's `restSelectorOf`, which never throws: the selector as given when the release has none or the call fails. */
function guardedRest(call) {
  return (selector) => {
    if (typeof call !== 'function') return selector;
    try {
      const rest = call(selector);
      return typeof rest === 'string' ? rest : selector;
    } catch {
      return selector;
    }
  };
}

/**
 * A release's `actionOf` (the action a summary line says for a finding), which never throws: its answer, or the finding's
 * own `action` when the release has no actionOf or the call fails.
 * @returns {(finding: object) => string|null}
 */
function guardedAction(call) {
  return (f) => {
    if (typeof call === 'function') {
      try {
        const action = call(f);
        if (action === null || typeof action === 'string') return action;
      } catch {
        // the finding's own action below
      }
    }
    return typeof f?.action === 'string' && f.action ? f.action : null;
  };
}

/**
 * The calls over a release: `checkStylesheet`, `summarizeAnswers` (what the agent reads at the end of a turn), `actionOf`
 * (the action a summary line says for a finding) and `restSelectorOf` (the rule at rest an answer is stored under, to
 * match a finding with the answers store).
 * @param {{checkStylesheet?: Function, summarizeAnswers?: Function, actionOf?: Function, restSelectorOf?: Function}|null|undefined} release
 * @returns {{checkStylesheet: (input: import('./types.mjs').StylesheetInput) => import('./types.mjs').StylesheetAnswerShape1, summarizeAnswers: Function, actionOf: (finding: object) => string|null, restSelectorOf: (selector: string) => string}}
 */
export function createAdapter(release) {
  return {
    checkStylesheet: guarded(release?.checkStylesheet), summarizeAnswers: guardedSummary(release?.summarizeAnswers),
    actionOf: guardedAction(release?.actionOf), restSelectorOf: guardedRest(release?.restSelectorOf),
  };
}

/**
 * The adapter for the installed release, or why there is none. Imports foundry.mjs only when the foundry is on.
 * @param {{enabled?: () => boolean, load?: () => Promise<object>}} [deps]  both are for tests and for the config seam
 * @returns {Promise<{on: true, version: string, checkStylesheet: Function} | {on: false, reason: string}>}
 */
export async function loadAdapter({root, env, enabled = () => foundryMode({root, env}), load = () => import('../foundry.mjs')} = {}) {
  const mode = enabled();
  if (!mode.on) return {on: false, reason: mode.reason};
  if (root) useProject(root);
  let release;
  try {
    release = await load();
  } catch (e) {
    return {on: false, reason: `ld-foundry could not be loaded (${oneLine(e)})`};
  }
  if (release.FOUNDRY_STATUS !== 'ok') return {on: false, reason: release.FOUNDRY_REASON ?? `ld-foundry is not usable (${release.FOUNDRY_STATUS})`};
  return {on: true, ...createAdapter(release), version: release.FOUNDRY_VERSION};
}

/**
 * The params `checkStylesheet` reads from an answer: the release's `ANSWER_PARAMS`, which a test holds this list to.
 * `family` is not among them, and a `part` answer is for `chooseToken`, so neither is sent.
 */
export const ANSWER_FIELDS = Object.freeze(['kind', 'use', 'purpose', 'step', 'elevation', 'surface', 'textStyle', 'token', 'radius', 'motion', 'width', 'breakpoint']);

/**
 * `.ld/answers.json` as the contract's `answers` for one file: one entry per answered field,
 * `{key: {file, restSelector, part}, param, value, answeredBy}`. `key.file` is always the file asked about: an answer that
 * names a file applies to that file only. Who answered is kept per field where the store has it. A record holds a field
 * under the param's own name (`kind`, `use`, and `elevation`, `surface`, `textStyle`, `token` and the rest when the store
 * records them); a field the store does not have is simply not sent.
 * @param {{answers?: object[]}|null} store  an answers store (answers.mjs `read`)
 * @param {string} file  the stylesheet's repo-relative path
 * @returns {import('./types.mjs').StylesheetAnswer[]}
 */
export function answersForContract(store, file) {
  const out = [];
  for (const record of Array.isArray(store?.answers) ? store.answers : []) {
    if (record?.key?.file !== file) continue;
    for (const param of ANSWER_FIELDS) {
      const value = record[param];
      if (typeof value !== 'string' || !value) continue;
      out.push({key: {file, restSelector: record.key.restSelector, part: record.key.part ?? null}, param, value, answeredBy: record.by?.[param] ?? record.answeredBy});
    }
  }
  return out;
}
