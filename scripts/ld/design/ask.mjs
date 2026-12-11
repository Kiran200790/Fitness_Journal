/**
 * `token ask <id…>`: open color questions as AskUserQuestion input, for runtimes with the picker (Claude Code,
 * Wibey). The person sees what the color is for in plain words, never "kind" or "role"; each option says whether the
 * color on screen stays or changes, or the question says it once when every option changes it to the same color. The picker adds "Other" itself, so a person can still type an answer.
 *
 * The options of a kind question come from what each answer does, worked out when it was asked (ask-context.mjs, kept
 * in `.ld/asked.json`): the color-keeping kinds first, then the others, in vocabulary order. A use, family or part
 * question offers its own vocabulary. pickedValue maps a picked label back to the value recorded.
 */

import {KIND_MEANING, KIND_VOCABULARY, kindLabel, kindOfLabel} from './contract.mjs';
import {contextOf, noteAsked, readAsked} from './asked.mjs';
import {questionFor, read} from './answers.mjs';
import {appBrand} from './reply.mjs';
import {OPTIONS} from '../vocab.mjs';

/** The picker takes at most 4 questions of at most 4 options each. */
export const MAX_QUESTIONS = 4;
const MAX_ANSWERS = 3;

/** The last option of every question: putting it off changes nothing. */
export const NOT_SURE = Object.freeze({label: 'Not sure yet', description: 'The color stays as written for now. Nothing changes until you decide.'});

/** Words in a selector or component name that point at one value, tried in order. */
const HINTS = {
  use: [[/head|title|h[1-6]\b/, 'heading'], [/caption|helper|hint/, 'caption'], [/button|btn/, 'button-label'], [/link/, 'link'], [/label|badge|chip/, 'label'], [/tag/, 'tag'], [/placeholder/, 'placeholder'], [/input|field/, 'input'], [/nav/, 'nav']],
  family: [[/top-?nav|header/, 'topNav'], [/bottom-?nav/, 'bottomNav'], [/tab|page-?nav/, 'pageNav'], [/button|btn|fab/, 'action'], [/switch|toggle/, 'switch'], [/field|select/, 'field'], [/input|text-?area/, 'input'], [/filter/, 'filter'], [/alert|banner|notice|callout/, 'notice'], [/progress|step/, 'progress'], [/rating|star/, 'rating'], [/chart|graph/, 'chart'], [/spinner|skeleton|loading/, 'loading'], [/link/, 'link']],
  part: [[/border|outline/, 'border'], [/background|(?:^|-)bg(?:-|$)/, 'fill'], [/icon|^(?:fill|stroke)$/, 'icon'], [/separator|divider|column-rule/, 'separator'], [/^(?:color|-webkit-text-fill-color|caret-color)$|-(?:text|fg)(?:-|$)/, 'text']],
};

/** "text color", "border color", … : what the person is asked about, from the question's part, else its property. */
function colourWord(part, property) {
  const named = {text: 'text', border: 'border', icon: 'icon', fill: 'fill', surface: 'surface', background: 'background', separator: 'divider', scrim: 'overlay'};
  if (part && named[part]) return `${named[part]} color`;
  const p = String(property ?? '');
  if (/^(?:color|-webkit-text-fill-color)$/.test(p)) return 'text color';
  if (/^border|^outline/.test(p)) return 'border color';
  if (/^background/.test(p)) return 'background color';
  return 'color';
}

/** The values of a use, family or part question, the hinted one first, at most MAX_ANSWERS. */
function rankedValues(needs, text) {
  const all = OPTIONS[needs].map(([value]) => value);
  const hinted = HINTS[needs].filter(([re]) => re.test(text)).map(([, value]) => value);
  return [...new Set([...hinted, ...all])].slice(0, MAX_ANSWERS);
}

const sentence = (s) => `${s[0].toUpperCase()}${s.slice(1)}.`;

/** Whether a kind's token keeps, changes or has no color, in words. */
function effectWords(option, written) {
  if (!option) return 'Not worked out for this rule yet.';
  if (!option.token) return 'No token exists for this yet, so the color stays as written for now.';
  if (option.keeps) return written ? `The color stays the same (${written}).` : 'The color stays the same.';
  return written && option.shows ? `The color changes: ${written} → ${option.shows}.` : 'The color changes.';
}

/** The options a kind question offers, in order: what each answer does is known when `ctx` has them. */
const rankedKinds = (ctx) => (ctx?.options?.length ? ctx.options : KIND_VOCABULARY.map((kind) => ({kind}))).slice(0, MAX_ANSWERS);

/**
 * The color change every offered answer makes, when it is the same one (`#0071dc` → `#0053e2` for all of them): said
 * once in the question, not in each option. Null when an answer keeps the color, has no token or shows another color.
 */
function sharedChange(ctx) {
  const options = ctx?.options?.length ? rankedKinds(ctx) : [];
  const [first] = options;
  if (!ctx?.written || !first?.token || first.keeps || !first.shows) return null;
  if (!options.every((o) => o.token && !o.keeps && o.shows === first.shows)) return null;
  const names = options.map((o) => o.kind);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `${list} ${names.length > 1 ? 'change' : 'changes'} it to ${first.shows}`;
}

function kindOptions(ctx, brand) {
  const shared = sharedChange(ctx) !== null;
  return rankedKinds(ctx).map((o) => ({
    label: kindLabel(o.kind, {brand}),
    description: shared ? sentence(KIND_MEANING[o.kind]) : `${sentence(KIND_MEANING[o.kind])} ${effectWords(ctx?.options?.length ? o : null, ctx?.written ?? null)}`,
  }));
}

function vocabularyOptions(needs, text) {
  const byValue = new Map(OPTIONS[needs].map(([value, label, description]) => [value, {label, description}]));
  return rankedValues(needs, text).map((v) => byValue.get(v));
}

/** The question a person reads for one open question. */
function questionText(q, ctx) {
  const part = q.key.part ?? null;
  const where = ctx?.component ?? ctx?.selector ?? q.key.restSelector;
  const change = q.needs === 'kind' ? sharedChange(ctx) : null;
  const detail = [[where, part, ctx?.written].filter(Boolean).join(' · '), change].filter(Boolean).join('; ');
  const ask = {
    kind: `What is this ${colourWord(part, ctx?.property)} for?`,
    use: 'What is this text used for?',
    family: `Which group of controls is this ${colourWord(part, ctx?.property)} part of?`,
    part: 'What does this color paint?',
  }[q.needs];
  return `${ask}\n${detail}`;
}

/**
 * The AskUserQuestion input for open questions, and the ids it could not ask (not open here, or past the fourth).
 * Asking refreshes the questions in `.ld/asked.json`, so a typed "Other" answer is heard by the prompt hook.
 * @param {{root: string, now?: Date, lock?: {waitMs?: number}}} opts
 * @param {string[]} ids
 * @returns {{input: {questions: Array<{header: string, question: string, options: Array<{label: string, description: string}>, multiSelect: false}>}, unknown: string[], over: string[]}}
 */
export function pickerInput(opts, ids) {
  const store = read({root: opts.root});
  const ledger = readAsked(opts.root);
  const brand = appBrand(opts.root);
  const unique = [...new Set(ids)];
  const found = unique.map((id) => ({id, q: questionFor(store, id)}));
  const open = found.filter((f) => f.q);
  const asked = open.slice(0, MAX_QUESTIONS);
  const texts = asked.map(({id, q}) => questionText(q, contextOf(ledger, id)));
  // The picker's answers come back keyed by question text, so no two may read the same: each repeat names its file.
  const repeated = (text) => texts.filter((t) => t === text).length > 1;
  const questions = asked.map(({id, q}, i) => {
    const ctx = contextOf(ledger, id);
    const hintText = `${ctx?.selector ?? q.key.restSelector} ${ctx?.component ?? ''}`.toLowerCase();
    const options = q.needs === 'kind' ? kindOptions(ctx, brand) : q.needs === 'part' ? vocabularyOptions('part', ctx?.property ?? '') : vocabularyOptions(q.needs, hintText);
    return {header: id, question: repeated(texts[i]) ? `${texts[i]}\n${q.key.file}` : texts[i], options: [...options, {...NOT_SURE}], multiSelect: false};
  });
  if (questions.length) noteAsked(opts.root, questions.map((q) => q.header), {now: opts.now instanceof Date ? opts.now : new Date(), waitMs: opts.lock?.waitMs});
  return {input: {questions}, unknown: found.filter((f) => !f.q).map((f) => f.id), over: open.slice(MAX_QUESTIONS).map((f) => f.id)};
}

/**
 * The value a picked label (or a typed "Other") records for a question that needs `needs`, null for "Not sure yet",
 * or undefined when it names nothing.
 * @param {'kind'|'use'|'family'|'part'} needs
 * @param {string} label
 * @returns {string|null|undefined}
 */
export function pickedValue(needs, label) {
  const text = String(label ?? '').trim();
  if (text.toLowerCase() === NOT_SURE.label.toLowerCase()) return null;
  if (needs === 'kind') return kindOfLabel(text) ?? undefined;
  const hit = OPTIONS[needs]?.find(([value, l]) => l.toLowerCase() === text.toLowerCase() || value.toLowerCase() === text.toLowerCase());
  return hit ? hit[0] : undefined;
}
