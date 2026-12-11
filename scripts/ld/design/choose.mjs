/**
 * `ld token`'s core: which token does this declaration's role want? One call to
 * the foundry's `chooseToken` per declaration, built from the same input as
 * `checkDeclaration` (input.mjs) and reported as the frozen ChooseResult
 * (contract.mjs), the only thing a renderer reads.
 *
 * - Two targets: `target.line` (`file:line`: the declaration there, echoed, or
 *   exit 5) and `target.selector` + `target.property` (the rule may not exist
 *   yet: the file's rules are still its siblings).
 * - Exactly one of a token, a gap, a question, not-a-color, or not run. A token
 *   is a name the foundry returned from `tokenNames`; nothing else is ever put in
 *   `token`. A gap is `{needed, related, requiresApproval: true}` and its needed
 *   name is never a token. A question lists what each kind would choose, one
 *   foundry call per kind in KIND_VOCABULARY order.
 * - A stored answer settles a question only: the first call carries no answer,
 *   and a record for the rule's rest selector is applied when that call asks
 *   something the record answers. A bare kind in `target` is never read.
 * - Without `chooseToken` (missing, broken, too old, off) nothing is chosen:
 *   `not-run`, "cannot choose by role", never a value-ranked pick: a token chosen
 *   by how close its value is would be a guess dressed as a decision.
 *
 * Stored answers are looked up with answers.mjs `lookup` (exact part, else the
 * selector-wide record).
 */

import {componentOf} from './adapter.mjs';
import {lookup as lookupAnswer} from './answers.mjs';
import {KIND_VOCABULARY, STATUS, makeResult, normalizeSelector, questionId} from './contract.mjs';
import * as foundry from './foundry.mjs';
import {buildInput, isSentProperty} from './input.mjs';
import {colourIntent, keepsColour, writtenColour} from './intent.mjs';
import {declaredOf, routeDetail} from './route.mjs';
import {checkWritten} from './written.mjs';
import {cssRules, locator, unsupportedConstructs, unsupportedSelector} from './rules.mjs';

// What the foundry's `needs` is called in a question (contract.mjs: kind, use, family or part).
const QUESTION_NEEDS = {kind: 'kind', use: 'use', role: 'family', part: 'part'};
const ANSWER_FIELDS = ['kind', 'use', 'family', 'part'];

// ld-foundry reads the part a declaration colors from its property (nothing in it reads `input.part`), so an
// answered part is sent as a standard property of that part. A part no color property has (inset, gap) is not a color.
const PART_PROPERTY = Object.freeze({text: 'color', fill: 'background-color', border: 'border-color', icon: 'fill'});

// The foundry asks which `part` a property colors when it does not know the property. That is a
// real question for a property that can hold a color (box-shadow, accent-color, a custom property)
// and nonsense for `display` or `border-radius`, which are not colors at all.
const COLOUR_WORD = /(?:^|-)(?:color|shadow|fill|stroke|outline|border|background|accent|caret|scrollbar|decoration|emphasis|gradient|mask)(?:-|$)/;
const NOT_A_COLOUR = /-(?:width|style|radius|offset|spacing|collapse|position|size|repeat|clip|origin|attachment|blend-mode|slice|outset|thickness|skip-ink|line)$/;
const canHoldColour = (property) => property.startsWith('--') || (COLOUR_WORD.test(property) && !NOT_A_COLOUR.test(property));

// The last file read, so the many declarations of one stylesheet are parsed and scanned for unsupported constructs once.
let lastRead = {text: null, rules: null, at: null, unsupported: null, selectors: null};
function readRules(text) {
  if (lastRead.text !== text) {
    const rules = cssRules(text);
    lastRead = {text, rules, at: locator(text), unsupported: unsupportedConstructs(text)[0] ?? null, selectors: rules.map((r) => normalizeSelector(r.selector))};
  }
  return lastRead;
}

const nameSets = new WeakMap();
const namesOf = (names) => {
  if (!nameSets.has(names)) nameSets.set(names, new Set(names));
  return nameSets.get(names);
};

/** The foundry as this call sees it; `deps` replaces any part (tests inject a fake). */
const liveFoundry = () => ({
  lookup: lookupAnswer, chooseToken: foundry.chooseToken, checkDeclaration: foundry.checkDeclaration, roleOfToken: foundry.roleOfToken, status: foundry.FOUNDRY_STATUS, reason: foundry.FOUNDRY_REASON ?? null,
  pin: foundry.FOUNDRY_PIN, version: foundry.FOUNDRY_VERSION, info: foundry.foundryInfo,
});

/** Why chooseToken cannot be called, or null when it can. */
function unavailable(f) {
  if (f.status === 'ok' && typeof f.chooseToken === 'function') return null;
  if (f.reason) return f.reason;
  if (f.status === 'off') return 'the foundry is switched off (LD_FOUNDRY_OFF=1)';
  if (f.status === 'missing') return 'the @walmart/ld-foundry package is not installed';
  return `@walmart/ld-foundry ${f.version ?? ''} has no chooseToken; ld token needs ${f.pin ?? 'a newer release'}`.replace(/\s+/g, ' ');
}

/** `[line, line]` of a declaration: from its property to the end of its value. */
const spanOf = (decl, at) => [decl.line, at(decl.valueIndex + decl.value.length).line];

const TOKEN_NAME = /--ld-[\w-]+/g;
/**
 * The foundry's prose with every token name in it a real one. A gap's explanation can spell the missing
 * token in the other onFill grammar (`action-text-subtle-onFill-disabled` for `action-text-onFill-subtle-disabled`);
 * a name that is neither in `tokenNames` nor the gap's own is replaced by the gap's, so no spelling the
 * theme does not have is ever printed as if it were one.
 */
const scrub = (text, names, needed) => String(text ?? '').replace(TOKEN_NAME, (n) => (names.has(n) || n === needed ? n : needed ?? '(a token name)'));

/** What a line that holds no declaration is: a comment, blank, a selector, a brace, an at-rule, or past the end. */
function lineKind(text, line) {
  const raw = text.split('\n');
  if (line > raw.length) return `past the end of the file (${raw.length} lines)`;
  const flat = text.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (c) => c.replace(/[^\n]/g, ' ')).split('\n');
  const was = raw[line - 1].trim();
  const is = flat[line - 1].trim();
  if (!was) return 'blank';
  if (!is) return 'a comment';
  if (is.startsWith('@')) return 'an at-rule';
  if (/^}+$/.test(is)) return 'a closing brace';
  if (is === '{') return 'an opening brace';
  if (/[{,]$/.test(is)) return 'a selector';
  return 'not a declaration';
}

/** The declaration nearest a line (both, when one before and one after are as near), for a bad target to name. */
function nearest(rules, line) {
  const all = rules.flatMap((r) => r.declarations.map((d) => ({selector: r.selector, property: d.property, line: d.line})));
  const before = all.filter((d) => d.line < line).slice(-1);
  const after = all.filter((d) => d.line > line).slice(0, 1);
  const gap = (d) => Math.abs(d.line - line);
  const closest = [...before, ...after].filter((d, _, both) => gap(d) === Math.min(...both.map(gap)));
  const named = closest.map((d) => `line ${d.line} (${d.selector} ${d.property})`);
  if (!named.length) return 'the file has no declarations';
  return named.length === 1 ? `the nearest declaration is ${named[0]}` : `the nearest declarations are ${named.join(' and ')}`;
}

/** Why a line is not a target: what it is, and the declaration nearest it. */
function notADeclaration({rules, text}, line) {
  const kind = lineKind(text, line);
  return `Line ${line} is ${kind === 'not a declaration' ? kind : `${kind}, not a declaration`}; ${nearest(rules, line)}.`;
}

/**
 * The rule and declaration a target names.
 * @returns {{rule: object, index: number, property: string, decl: object|null}|{bad: {reason: string, why: string}}}
 */
function resolve({rules, at, selectors, text}, {line, selector, property, media}) {
  const wantProperty = typeof property === 'string' ? property.trim().toLowerCase() : '';
  // Selectors are compared in one spelling (comma and combinator spacing, comments), never by their states: `.a,.b` is `.a, .b`.
  const wantSelector = typeof selector === 'string' ? normalizeSelector(selector) : '';
  if (line !== undefined && line !== null) {
    if (!Number.isInteger(line) || line < 1) return {bad: {reason: 'bad target', why: `${line} is not a line number.`}};
    const hits = [];
    rules.forEach((rule, index) => rule.declarations.forEach((decl) => {
      const [from, to] = spanOf(decl, at);
      if (line >= from && line <= to) hits.push({rule, index, decl, property: decl.property});
    }));
    if (hits.length === 0) return {bad: {reason: 'not a declaration', why: notADeclaration({rules, text}, line)}};
    if (hits.length > 1) return {bad: {reason: 'ambiguous line', why: `Line ${line} holds ${hits.length} declarations (${hits.map((h) => `${h.rule.selector} ${h.property}`).join(', ')}); name one with a selector and a property.`}};
    const [hit] = hits;
    if (wantSelector && wantSelector !== selectors[hit.index]) return {bad: {reason: 'bad target', why: `Line ${line} is in ${hit.rule.selector}, not ${wantSelector}.`}};
    if (wantProperty && wantProperty !== hit.property) return {bad: {reason: 'bad target', why: `Line ${line} is ${hit.property}, not ${wantProperty}.`}};
    return hit;
  }
  if (!wantSelector || !wantProperty) return {bad: {reason: 'bad target', why: 'A target is a file:line, or a selector and a property.'}};
  // Without `media`, the rule outside any at-rule wins, else the first one with that selector.
  const firstNamed = (test) => rules.findIndex((r, i) => selectors[i] === wantSelector && test(r));
  let index = firstNamed((r) => media === undefined ? !r.media : (r.media ?? null) === (media ?? null));
  if (index < 0 && media === undefined) index = firstNamed(() => true);
  // The rule may not exist yet: it is sent as given, and every rule of the file is a sibling.
  if (index < 0) return {rule: {selector: wantSelector, media: media ?? null, declarations: []}, index: -1, property: wantProperty, decl: null};
  const rule = rules[index];
  return {rule, index, property: wantProperty, decl: [...rule.declarations].reverse().find((d) => d.property === wantProperty) ?? null};
}

/** What one chooseToken call said, as one of the contract's outcomes. A token is only ever a name that was given. */
function classify(r, names) {
  if (!r || typeof r !== 'object') return {outcome: 'internal', why: 'chooseToken returned no result.'};
  if (r.needs === 'internal') return {outcome: 'internal', why: r.detail ?? r.reason ?? ''};
  if (r.needs === 'tokenNames') return {outcome: 'no-names', why: r.reason ?? ''};
  if (r.found) {
    return typeof r.token === 'string' && names.has(r.token) ? {outcome: 'token'} : {outcome: 'internal', why: `chooseToken named ${r.token}, which is not in the token names it was given.`};
  }
  if (r.gap?.needed) return {outcome: 'gap'};
  if (r.needs && QUESTION_NEEDS[r.needs]) return {outcome: 'question', needs: QUESTION_NEEDS[r.needs]};
  // 0.13.0: a focus ring on a filled, inverse or brand surface has no token in any rule. That is a question for the
  // token rules, not for the author, so no answer of theirs settles it and none is asked: it is reported as not run.
  if (r.needs === 'rule') return {outcome: 'internal', why: `chooseToken asked for rule: ${r.reason ?? 'a question for the token rules, not for the author'}`};
  // A question this CLI cannot ask (a newer release's) is not "nothing to choose": it is reported as not run.
  if (r.needs)return {outcome: 'internal', why: `chooseToken asked for ${r.needs}, which this version of ld token cannot ask.`};
  return {outcome: 'not-color'};
}

/** One chooseToken call; a throw (the foundry never does) is an internal outcome, not a crash. */
function ask(f, names, input) {
  let r;
  try {
    r = f.chooseToken(input);
  } catch (error) {
    r = {needs: 'internal', detail: String(error?.message ?? error)};
  }
  return {r, ...classify(r, names)};
}

/** One foundry call per kind, in KIND_VOCABULARY order: what each answer would choose. */
function suggestionsFor(f, names, input) {
  return (f.kinds ?? KIND_VOCABULARY).map((kind) => {
    const s = ask(f, names, {...input, kind});
    return {kind, token: s.outcome === 'token' ? s.r.token : null, gap: s.outcome === 'gap' ? s.r.gap.needed : null, source: 'foundry'};
  });
}

const pick = (record, needs) => (needs === 'family' ? record.family : record[needs]) ?? null;

/**
 * What `checkDeclaration` says of the semantic token a declaration already names: every finding it has (written.mjs
 * checkWritten), none when it fits.
 */
function writtenProblems({file, text, rule, decl, read, data, component}) {
  return checkWritten({file, text, data, component, entries: [{rule, decl, span: spanOf(decl, read.at)}], unverified: true})[0].problems;
}

/** `value` with the first `var(<name>…)` call (its fallback too) replaced by `var(<token>)`, or null when it has none. */
function withTokenSwapped(value, name, token) {
  const start = value.search(new RegExp(`var\\(\\s*${name.replace(/[$()*+.?[\\\]^{|}-]/g, '\\$&')}\\s*[,)]`));
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < value.length; i += 1) {
    if (value[i] === '(') depth += 1;
    else if (value[i] === ')' && (depth -= 1) === 0) return `${value.slice(0, start)}var(${token})${value.slice(i + 1)}`;
  }
  return null;
}

/**
 * True when the token a check's fix names fits once written in place of the one already written. A state fix keeps the
 * written token's part (a text token on a border stays a text token), so it is checked again before it is the answer.
 * Only that token is replaced: the rest of a compound value stays, so `inset 0 0 0 0.125rem var(--x)` is not judged as a
 * bare `var(--y)` (which a box-shadow in a focus rule reads as a focus ring, and an inset one is not).
 */
function fixFits({file, text, given, decl, written, token, data, component}) {
  const value = withTokenSwapped(decl.value, written, token) ?? `var(${token})`;
  const swapped = `${text.slice(0, decl.valueIndex)}${value}${text.slice(decl.valueIndex + decl.value.length)}`;
  const read = readRules(swapped);
  const hit = resolve(read, given);
  return Boolean(hit.decl) && writtenProblems({file, text: swapped, rule: hit.rule, decl: hit.decl, read, data, component}).length === 0;
}

/**
 * The ChooseResult for one declaration.
 * @param {{file: string, text: string, target?: {line?: number|null, selector?: string, property?: string, component?: string|null},
 *   data: object, answers?: import('./contract.mjs').AnswersStore}} args
 *   `target.component`: undefined takes the folder name of `file`; null sends no component (an app's own CSS has no kit component).
 * @param {object} [deps] replaces parts of what choose depends on: the foundry's `chooseToken`, `status`, `reason`,
 *   `info`; the answers `lookup`; `kinds` (default KIND_VOCABULARY), the kinds a question suggests, which a
 *   test narrows to save foundry calls; and `rechoose`, true to choose by role even where a token is written (the eval
 *   oracle judges the token a run wrote against the role's)
 * @returns {import('./contract.mjs').ChooseResult}
 */
export function choose({file = null, text, target = {}, data, answers} = {}, deps = {}) {
  const f = {...liveFoundry(), ...deps};
  const given = target ?? {};
  const component = given.component === undefined ? componentOf(String(file ?? '')) : given.component;
  const echo = {file, selector: given.selector ?? null, property: given.property ?? null, line: given.line ?? null, component};
  let written = null;
  const done = (status, fields = {}) => makeResult(status, {target: echo, foundry: f.info?.() ?? null, written, ...fields});
  const notRun = (reason, why) => done(STATUS.notRun, {reason, why});

  const stop = unavailable(f);
  if (stop) return notRun('cannot choose by role', stop);
  if (!data?.supported) return notRun('theme data unsupported', data?.reason ?? 'no theme data was given');
  if (typeof file !== 'string' || !file) return done(STATUS.badTarget, {reason: 'bad target', why: 'A target names a stylesheet.'});
  if (typeof text !== 'string') return done(STATUS.badTarget, {reason: 'bad target', why: `${file} could not be read.`});

  const read = readRules(text);
  const {unsupported} = read;
  if (unsupported) return notRun('unsupported construct', `${unsupported.detail} (line ${unsupported.line}); ld token reads flat CSS only.`);
  const hit = resolve(read, given);
  if (hit.bad) return done(STATUS.badTarget, hit.bad);
  const {rule, index, property, decl} = hit;
  echo.selector = rule.selector;
  echo.property = property;
  echo.line = decl?.line ?? null;
  if (!isSentProperty(property)) return done(STATUS.notColor, {reason: 'not a color property', why: `${property} is a mask: its color is not a color a person sees, so no token is chosen.`});

  const names = namesOf(data.tokenNames ?? []);
  // A token already written is checked, not re-chosen (route.mjs, as design.prescribed does): chooseToken ignores the
  // value, so it would ask which kind a declaration is that already names one. The check's fix is the answer: the
  // token it names, or the gap. Only a problem it names no token for is chosen by role, the written token in `written`.
  if (decl && !f.rechoose) {
    const route = routeDetail(decl.value, names, property, declaredOf(data));
    if (route.route === 'check') {
      const [token] = route.written;
      const problems = writtenProblems({file, text, rule, decl, read, data, component});
      written = {token, ok: problems.length === 0};
      if (written.ok) return done(STATUS.token, {token, why: `${token} is already written here; the check finds no problem with it.`});
      const fix = problems.find((p) => p.kind === 'wrong-token') ?? problems.find((p) => p.kind === 'gap');
      // The rule of the check finding whose fix is the answer (checkDeclaration's `rule`), as the post-edit line cites it.
      const ruleId = fix?.rule ?? null;
      if (fix?.kind === 'wrong-token' && fixFits({file, text, given, decl, written: token, token: fix.token, data, component})) {
        return done(STATUS.token, {token: fix.token, why: scrub(fix.message, names, null), rule: ruleId});
      }
      if (fix?.kind === 'gap') return done(STATUS.gap, {reason: 'token does not exist', why: scrub(fix.message, names, fix.token), rule: ruleId, gap: {needed: fix.token, related: [], requiresApproval: true}});
    }
  }
  const restSelector = foundry.restSelectorOf(rule.selector);
  let sent = property;
  const input = (extra) => buildInput({component, rule, index, rules: read.rules, property: sent, data, intent: null, answers: extra});
  // Where a question's answer is stored. A part question is about one property (each custom property of a rule
  // colors its own part); any other question is about the part the foundry read, or the whole rule (part null).
  const keyOf = (s) => ({file, restSelector, part: s.needs === 'part' ? property : (s.r.tuple?.part ?? null)});
  let step = ask(f, names, input({}));
  let record = null;
  let applied = {};
  if (step.outcome === 'question' && step.needs === 'part' && !canHoldColour(property)) {
    return done(STATUS.notColor, {reason: 'not a color property', why: `${property} does not name a color part, so there is no color token to choose.`});
  }
  // A stored answer settles the question it answers, which can uncover the next one (a part, then a kind): one round
  // per answer field at most. A selector-wide record (part null) answers every part; a part-keyed one only its own.
  for (let round = 0; answers && step.outcome === 'question' && round < ANSWER_FIELDS.length; round += 1) {
    const found = f.lookup(answers, keyOf(step));
    if (!found || pick(found, step.needs) === null) break;
    record = found;
    applied = {...applied, ...Object.fromEntries(ANSWER_FIELDS.map((k) => [k, found[k]]).filter(([, v]) => typeof v === 'string' && v))};
    if (applied.part) {
      sent = PART_PROPERTY[applied.part];
      if (!sent) return done(STATUS.notColor, {reason: 'not a color property', why: `${property} was answered as ${applied.part}, which is not a color part, so there is no color token to choose.`});
    }
    step = ask(f, names, input(applied));
  }
  const {r, outcome} = step;
  const tuple = r?.tuple ? {part: r.tuple.part ?? null, role: r.tuple.role ?? null, state: r.tuple.state ?? null, family: r.tuple.family ?? null} : null;
  const why = scrub([r?.reason, r?.why].filter(Boolean).join(' '), names, outcome === 'gap' ? r.gap.needed : null);
  // The ld-foundry rule the answer rests on, as chooseToken gives it.
  const ruleId = typeof r?.rule === 'string' && r.rule ? r.rule : null;
  if (outcome === 'internal') return notRun('internal error', step.why);
  if (outcome === 'no-names') return notRun('no token names', step.why);
  // Not a color: the foundry's explanation, quoted whole (it names no library call).
  if (outcome === 'not-color') return done(STATUS.notColor, {tuple, reason: 'not a color property', why, rule: ruleId});
  if (unsupportedSelector(rule.selector)) return notRun('unsupported construct', `${unsupportedSelector(rule.selector)} (${rule.selector}); ld token reads one selector at a time.`);
  // Every field applied across the rounds (a part, then a kind may come from two records); who and which question are the last record's.
  const answer = record && {kind: applied.kind ?? null, use: applied.use ?? null, family: applied.family ?? null, part: applied.part ?? null, answeredBy: record.answeredBy, questionId: record.questionId};
  const fields = {tuple, why, rule: ruleId, answer: answer ?? null};
  if (outcome === 'token' || outcome === 'gap') {
    // The color already written is the design's emphasis (subtle, bold, …), which the role alone does not say.
    const intent = colourIntent({decl, rule, index, rules: read.rules, property: sent, data, component, answers: applied, check: f.checkDeclaration, tuple, roleOf: f.roleOfToken});
    const kept = outcome === 'token' && intent && keepsColour(data, r.token, intent.written);
    const colour = intent && !kept ? {written: intent.written, matching: intent.matching, chosen: outcome === 'token' ? r.token : null} : null;
    if (outcome === 'token') return done(STATUS.token, {...fields, token: r.token, colour});
    return done(STATUS.gap, {...fields, colour, reason: 'token does not exist', gap: {needed: r.gap.needed, related: [...(r.gap.related ?? [])], requiresApproval: true}});
  }
  const withoutKind = {...applied};
  delete withoutKind.kind;
  const key = keyOf(step);
  return done(STATUS.question, {
    ...fields, reason: `needs ${step.needs}`,
    question: {
      id: questionId({...key, needs: step.needs}),
      needs: step.needs, key, text: scrub(r.question, names, null),
      suggestions: step.needs === 'kind' ? suggestionsFor(f, names, input(withoutKind)) : [],
      written: decl ? writtenColour(decl.value, data) : null,
    },
  });
}
