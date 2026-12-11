/**
 * The checkStylesheet contract, shape 1: what ld-kit sends ld-foundry about a whole stylesheet and what it gets back.
 *
 * The source of truth is ld-foundry's `answer.schema.json`, which the release ships beside its golden cases
 * (`@walmart/ld-foundry/contract/*`). This module is its small, dependency-free reader (cli/ld takes no schema library):
 * the typedefs, and `checkAnswerShape`, which covers what the CLI relies on and is held to the release's schema by
 * `types.test.mjs`. A change in the contract is a new shape number, so an answer that is not shape 1 reads as invalid
 * and is never trusted.
 *
 * Adding a field or a value keeps the shape, so the reader is lenient where the contract allows additions: a field it
 * does not know is ignored, and a descriptive field (`dimension`, `kind`, `check`, `missing.param`, `notChecked.why`)
 * is carried as it is. It is strict on what decides behaviour: `shape`, `complete`, `status` (an unknown status is not
 * an answer), the one-remedy rule and, through `severityOf`, `severity` (only `error` can block).
 *
 * Imports nothing and never prints.
 */

/** The shape number this CLI reads. Adding a field keeps it; removing or renaming one raises it. */
export const SHAPE = 1;

/** In order of precedence: something is not known, there are changes to make, nothing to report. */
export const STATUSES = Object.freeze(['missing', 'action', 'pass']);
/** What a finding can carry as its one remedy; none of them is advice. */
export const REMEDIES = Object.freeze(['fix', 'missing', 'gap']);

/** Only `error` can block. Any other severity, a value a later release adds included, reads as `warn`. */
export const severityOf = (f) => (f?.severity === 'error' ? 'error' : 'warn');

/**
 * @typedef {{file: string, restSelector: string, part: string|null}} AnswerKey
 *   Where an answer is stored (`.ld/answers.json`): the file, the selector with its states removed, and the part.
 *
 * @typedef {{key: AnswerKey, param: string, value: string, answeredBy: 'user'|'agent'}} StylesheetAnswer
 *   One recorded answer. The foundry judges a person's and an agent's the same.
 *
 * @typedef {object} StylesheetInput
 * @property {string} css                 the stylesheet's text, whole
 * @property {string} [file]              its path; echoed, never opened
 * @property {number[]} [changedLines]    1-based lines to report on; judged against the whole file. Absent: every line
 * @property {string|null} [component]    the kit component the file belongs to
 * @property {string|null} [intent]       that component's intent text
 * @property {Record<string, Record<string, string>>} themes  theme name to token values; the call loads none
 * @property {Record<string, 'light'|'dark'>} [themeModes]    a theme's mode, where its name does not say
 * @property {string[]} [tokenNames]      every token the kit defines; default: the keys of every theme given
 * @property {string[]} [spaceTokens]     the kit's space scale (`spaceScaleFromCss`); absent: space is not judged
 * @property {string[]} [radiusTokens]    the kit's corner-radius scale (`radiusScaleFromCss`); absent: radius is not judged
 * @property {string[]} [borderWidthTokens]  the kit's border-width scale (`borderWidthScaleFromCss`); absent: border width is not judged
 * @property {string[]} [breakpointTokens]  the kit's breakpoints (`breakpointScaleFromCss`, 0.15.0); absent: media query widths are not judged
 * @property {string[]} [components]      the kit's component names; absent: reuse is not judged
 * @property {StylesheetAnswer[]} [answers]
 * @property {object} [settings]          a brand's settings in place of the foundry's own
 * @property {{deadlineMs?: number}} [options]  a time limit; a run it stops is incomplete
 *
 * @typedef {{line: number, what: string, why: string, selector?: string, property?: string, check?: string}} NotChecked
 *   What was not judged. A failure inside the call is `why: 'internal'`. It never changes `status`.
 *
 * @typedef {{value: string, label: string}} MissingOption
 *
 * @typedef {object} Missing   what a finding asks, when the stylesheet cannot say
 * @property {string} param               today kind, role, use, purpose, part, step or rule; a new one is carried
 * @property {MissingOption[]} options
 * @property {{tokensInRule: string[], tokensInRestRule: string[], kindNamedBySelector: string|null, componentFamilies: string[]}} evidence
 * @property {string|null} suggested      one option's value, only from a signal measured and stated in `suggestedFrom`
 * @property {{signal: string, right: number, of: number}|null} suggestedFrom
 * @property {boolean} askUser            true only when the rule supports two or more answers equally
 *
 * @typedef {object} Finding
 * @property {{file: string|null, selector: string, property: string}} key  stable across edits; line numbers are not
 * @property {string|null} rule           the rule id; null only where the check cites none
 * @property {string} check               the check id, for example `design.color-role`
 * @property {string} dimension           today color, space, type, motion or elevation; a new one is carried
 * @property {string|null} kind
 * @property {string} severity            `error` or `warn`; read it with `severityOf`
 * @property {number} line
 * @property {number} column
 * @property {string} selector
 * @property {string} property
 * @property {string} message             what was found, as fact, in the foundry's words
 * @property {string[]} [themes]
 * @property {{token?: string, primitive?: string, hex?: string, theme?: string}} [fix]
 * @property {Missing} [missing]
 * @property {{needed: string}} [gap]     a token that does not exist
 * @property {number[]} [causedBy]        on an unchanged line only: the changed lines that cause it
 * @property {string[]} [keeps]           the fix token, when its value in every theme given equals the colour written
 * @property {{theme: string, from: string, to: string}[]} [changes]
 *
 * @typedef {object} StylesheetAnswerShape1
 * @property {1} shape
 * @property {string|null} file
 * @property {'missing'|'action'|'pass'} status  read `complete` first: an incomplete call is "not checked", never a pass
 * @property {boolean} complete           false when a time limit stopped the run or the call could not be made
 * @property {{rules: number, declarations: number}} judged
 * @property {NotChecked[]} notChecked
 * @property {Finding[]} findings
 */

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = Number.isInteger;
const isStr = (v) => typeof v === 'string';
const strOrNull = (v) => v === null || isStr(v);
const strings = (v) => Array.isArray(v) && v.every(isStr);

/** Every `required` key is present in `object`. A key it does not name is ignored: adding a field keeps the shape. */
function keysOf(object, required, at) {
  return required.filter((k) => !(k in object)).map((k) => `${at}: lacks ${k}`);
}

/** Checks `value` with `test` when it is present; `what` names the expected type. */
function expect(problems, at, value, test, what) {
  if (!test(value)) problems.push(`${at}: is not ${what}`);
}

function missingProblems(m, at) {
  if (!isObject(m)) return [`${at}: is not an object`];
  const problems = keysOf(m, ['param', 'options', 'evidence', 'suggested', 'suggestedFrom', 'askUser'], at);
  if ('param' in m) expect(problems, `${at}.param`, m.param, isStr, 'a string'); // a new param is carried as it is
  if ('options' in m) {
    if (!Array.isArray(m.options)) problems.push(`${at}.options: is not a list`);
    else m.options.forEach((o, i) => {
      if (!isObject(o)) return problems.push(`${at}.options[${i}]: is not an object`);
      problems.push(...keysOf(o, ['value', 'label'], `${at}.options[${i}]`));
      for (const k of ['value', 'label']) if (k in o) expect(problems, `${at}.options[${i}].${k}`, o[k], isStr, 'a string');
    });
  }
  if ('evidence' in m) {
    const e = m.evidence;
    if (!isObject(e)) problems.push(`${at}.evidence: is not an object`);
    else {
      problems.push(...keysOf(e, ['tokensInRule', 'tokensInRestRule', 'kindNamedBySelector', 'componentFamilies'], `${at}.evidence`));
      for (const k of ['tokensInRule', 'tokensInRestRule', 'componentFamilies']) if (k in e) expect(problems, `${at}.evidence.${k}`, e[k], strings, 'a list of strings');
      if ('kindNamedBySelector' in e) expect(problems, `${at}.evidence.kindNamedBySelector`, e.kindNamedBySelector, strOrNull, 'a string or null');
    }
  }
  if ('suggested' in m) expect(problems, `${at}.suggested`, m.suggested, strOrNull, 'a string or null');
  if ('askUser' in m) expect(problems, `${at}.askUser`, m.askUser, (v) => typeof v === 'boolean', 'a boolean');
  const from = m.suggestedFrom;
  if ('suggestedFrom' in m && from !== null) {
    if (!isObject(from)) problems.push(`${at}.suggestedFrom: is not an object or null`);
    else {
      problems.push(...keysOf(from, ['signal', 'right', 'of'], `${at}.suggestedFrom`));
      if ('signal' in from) expect(problems, `${at}.suggestedFrom.signal`, from.signal, isStr, 'a string');
      for (const k of ['right', 'of']) if (k in from) expect(problems, `${at}.suggestedFrom.${k}`, from[k], isInt, 'an integer');
    }
  }
  return problems;
}

function findingProblems(f, at) {
  if (!isObject(f)) return [`${at}: is not an object`];
  const required = ['key', 'rule', 'check', 'dimension', 'kind', 'severity', 'line', 'column', 'selector', 'property', 'message'];
  const problems = keysOf(f, required, at);
  const field = (k, test, what) => { if (k in f) expect(problems, `${at}.${k}`, f[k], test, what); };
  if ('key' in f) {
    if (!isObject(f.key)) problems.push(`${at}.key: is not an object`);
    else {
      problems.push(...keysOf(f.key, ['file', 'selector', 'property'], `${at}.key`));
      if ('file' in f.key) expect(problems, `${at}.key.file`, f.key.file, strOrNull, 'a string or null');
      for (const k of ['selector', 'property']) if (k in f.key) expect(problems, `${at}.key.${k}`, f.key[k], isStr, 'a string');
    }
  }
  field('rule', strOrNull, 'a string or null');
  field('kind', strOrNull, 'a string or null');
  for (const k of ['check', 'selector', 'property', 'message']) field(k, isStr, 'a string');
  field('dimension', isStr, 'a string'); // a new dimension is carried as it is
  field('severity', isStr, 'a string'); // an unknown severity reads as warn (severityOf), so it never blocks
  for (const k of ['line', 'column']) field(k, isInt, 'an integer');
  field('themes', strings, 'a list of strings');
  field('keeps', strings, 'a list of strings');
  field('causedBy', (v) => Array.isArray(v) && v.every(isInt), 'a list of integers');
  if ('fix' in f) {
    if (!isObject(f.fix)) problems.push(`${at}.fix: is not an object`);
    else {
      for (const k of ['token', 'primitive', 'hex', 'theme', 'value']) if (k in f.fix) expect(problems, `${at}.fix.${k}`, f.fix[k], isStr, 'a string');
      // `value` (0.15.0): a literal where CSS cannot read a token, a media query's width (`56.25rem`).
      if (!isStr(f.fix.token) && !isStr(f.fix.primitive) && !isStr(f.fix.value)) problems.push(`${at}.fix: names neither a token, a primitive nor a value`);
    }
  }
  if ('gap' in f) {
    if (!isObject(f.gap)) problems.push(`${at}.gap: is not an object`);
    else {
      problems.push(...keysOf(f.gap, ['needed'], `${at}.gap`));
      if ('needed' in f.gap) expect(problems, `${at}.gap.needed`, f.gap.needed, isStr, 'a string');
    }
  }
  if ('missing' in f) problems.push(...missingProblems(f.missing, `${at}.missing`));
  if ('changes' in f) {
    if (!Array.isArray(f.changes)) problems.push(`${at}.changes: is not a list`);
    else f.changes.forEach((c, i) => {
      if (!isObject(c)) return problems.push(`${at}.changes[${i}]: is not an object`);
      problems.push(...keysOf(c, ['theme', 'from', 'to'], `${at}.changes[${i}]`));
      for (const k of ['theme', 'from', 'to']) if (k in c) expect(problems, `${at}.changes[${i}].${k}`, c[k], isStr, 'a string');
    });
  }
  // What the CLI relies on beyond the field types: at most one remedy, and `keeps` is the one fix token.
  const remedies = REMEDIES.filter((k) => k in f);
  if (remedies.length > 1) problems.push(`${at}: has ${remedies.join(' and ')}; a finding carries at most one of fix, missing and gap`);
  if (Array.isArray(f.keeps) && (f.keeps.length > 1 || (f.keeps.length === 1 && f.keeps[0] !== f.fix?.token))) problems.push(`${at}.keeps: is not empty or the fix token`);
  return problems;
}

/** The status a list of findings has: `missing` for any `missing` or `gap`, else `action` for any finding, else `pass`. */
export const statusOf = (findings) => (findings.some((f) => f.missing || f.gap) ? 'missing' : findings.length ? 'action' : 'pass');

/**
 * What is wrong with an answer, as a list of "path: problem" lines; empty means it is a shape-1 answer. Covers the
 * top-level fields, every finding and every notChecked entry, the one-remedy rule, and `status` against its findings.
 * @param {unknown} answer
 * @returns {string[]}
 */
export function checkAnswerShape(answer) {
  if (!isObject(answer)) return ['$: is not an object'];
  const problems = keysOf(answer, ['shape', 'file', 'status', 'complete', 'judged', 'notChecked', 'findings'], '$');
  if ('shape' in answer && answer.shape !== SHAPE) problems.push(`$.shape: is ${JSON.stringify(answer.shape)}, not ${SHAPE}`);
  if ('file' in answer) expect(problems, '$.file', answer.file, strOrNull, 'a string or null');
  if ('status' in answer) expect(problems, '$.status', answer.status, (v) => STATUSES.includes(v), `one of ${STATUSES.join(', ')}`);
  if ('complete' in answer) expect(problems, '$.complete', answer.complete, (v) => typeof v === 'boolean', 'a boolean');
  if ('judged' in answer) {
    const j = answer.judged;
    if (!isObject(j)) problems.push('$.judged: is not an object');
    else {
      problems.push(...keysOf(j, ['rules', 'declarations'], '$.judged'));
      for (const k of ['rules', 'declarations']) if (k in j) expect(problems, `$.judged.${k}`, j[k], isInt, 'an integer');
    }
  }
  if ('notChecked' in answer) {
    if (!Array.isArray(answer.notChecked)) problems.push('$.notChecked: is not a list');
    else answer.notChecked.forEach((n, i) => {
      const at = `$.notChecked[${i}]`;
      if (!isObject(n)) return problems.push(`${at}: is not an object`);
      problems.push(...keysOf(n, ['line', 'what', 'why'], at));
      if ('line' in n) expect(problems, `${at}.line`, n.line, isInt, 'an integer');
      for (const k of ['what', 'why', 'selector', 'property', 'check']) if (k in n) expect(problems, `${at}.${k}`, n[k], isStr, 'a string');
    });
  }
  if ('findings' in answer) {
    if (!Array.isArray(answer.findings)) problems.push('$.findings: is not a list');
    else {
      answer.findings.forEach((f, i) => problems.push(...findingProblems(f, `$.findings[${i}]`)));
      if (STATUSES.includes(answer.status) && !problems.length && answer.status !== statusOf(answer.findings)) {
        problems.push(`$.status: is ${answer.status}, but its findings make it ${statusOf(answer.findings)}`);
      }
    }
  }
  return problems;
}
