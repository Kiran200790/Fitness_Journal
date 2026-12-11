/**
 * The role-mode contract: what `ld token` in role mode returns, how a question
 * is named, and the `.ld/answers.json` store. Every renderer, hook and check
 * reads only a ChooseResult, so a change here is a change to all of them.
 *
 * This module imports no foundry code and never prints, so any command can
 * load it, with or without the @walmart/ld-foundry package.
 *
 * The implementations live beside it: `choose` in choose.mjs (it loads the
 * foundry) and the answers store in answers.mjs (`read`, `lookup`,
 * `recordPending`, `answer`). They import this module; it imports neither.
 *
 * Output invariants for every renderer:
 * - never print `var(<gap.needed>)`: a gap is a token that does not exist;
 * - never print a related token name that is not in `gap.related`.
 */

import {createHash} from 'node:crypto';

/**
 * @typedef {'token'|'gap'|'question'|'not-color'|'not-run'|'bad-target'} ChooseStatus
 *
 * @typedef {object} ChooseTarget
 * @property {string|null} file       repo-relative stylesheet path
 * @property {string|null} selector   the rule's selector, as written
 * @property {string|null} property   the CSS property
 * @property {number|null} line       1-based line of the declaration, when targeted by `file:line`
 * @property {string|null} component  the kit component sent to the foundry, or null
 *
 * @typedef {object} ChooseTuple       what the foundry read from the rule
 * @property {string|null} part
 * @property {string|null} role
 * @property {string|null} state
 * @property {string|null} family
 *
 * @typedef {object} ChooseGap         the token the role needs, which does not exist
 * @property {string}   needed            the missing token name; never rendered as var()
 * @property {string[]} related           the only other names a renderer may print
 * @property {true}     requiresApproval  a gap is asked about, never substituted
 *
 * @typedef {object} Suggestion        one answer the user could give, and what it would choose
 * @property {string}      kind
 * @property {string|null} token
 * @property {string|null} gap
 * @property {'foundry'}   source
 *
 * @typedef {object} ChooseQuestion
 * @property {string}       id           questionId(key + needs): `q-` + 8 hex characters
 * @property {string}       needs        what the answer supplies: `kind`, `use`, `family` or `part`
 * @property {AnswerKey}    key          where its answer is stored; callers record a pending question with it as given
 * @property {string}       text         the question, in the foundry's words
 * @property {Suggestion[]} suggestions  in KIND_VOCABULARY order
 * @property {string|null}  written      the one color the declaration has written (`#rrggbb`), else null; what an
 *                                       answer keeps or changes (ask-context.mjs)
 *
 * @typedef {object} ChooseAnswer      the stored answer this result applied
 * @property {string|null}       kind
 * @property {string|null}       use
 * @property {string|null}       family
 * @property {string|null}       part
 * @property {'agent'|'user'}    answeredBy
 * @property {string}            questionId
 *
 * @typedef {object} FoundryInfo
 * @property {string}  version       the installed release
 * @property {boolean} pinned        version === FOUNDRY_PIN
 * @property {string|null} familySource  FAMILY_BY_COMPONENT_SOURCE.commit
 *
 * @typedef {object} ChooseColour      the color already written, against the token chosen (intent.mjs)
 * @property {string}      written    the written color, `#rrggbb`
 * @property {string[]}    matching   the tokens of exactly that color this kind and state accept
 * @property {string|null} chosen     the token returned, or null for a gap. When `chosen` is not in `matching`
 *                                    the token changes the color on screen: a renderer says so and names `matching`
 *
 * @typedef {object} ChooseResult
 * Every key is always present; a part that does not apply is null.
 * @property {ChooseColour|null}    colour  set for a token or a gap whose declaration has one written color that the
 *                                          role's own pick does not keep; null otherwise
 * @property {{token: string, ok: boolean}|null} written  set when the declaration already names a semantic color token
 *                                          (`token`), which is checked, never re-chosen: `ok` true means it stays (the
 *                                          result's token is it, exit 0); false means its role or state needs the
 *                                          result's token, or a gap. Null for every declaration that names none
 * @property {'role'}               mode
 * @property {ChooseStatus}         status
 * @property {0|2|3|4|5|6}          exit    EXIT_BY_STATUS[status]
 * @property {ChooseTarget}         target
 * @property {ChooseTuple|null}     tuple
 * @property {string|null}          token   set only when status is `token`
 * @property {ChooseGap|null}       gap     set only when status is `gap`
 * @property {ChooseQuestion|null}  question  set only when status is `question`
 * @property {ChooseAnswer|null}    answer
 * @property {string}               reason  short machine-stable cause ('' when status is `token`)
 * @property {string}               why     the foundry's explanation, quoted
 * @property {string|null}          rule    the ld-foundry rule id the answer rests on (`D01-token-by-role`): chooseToken's
 *                                          `rule`, or, for a token already written, the `rule` of the check finding
 *                                          whose fix is the answer; null when the foundry gave none (not run, bad target)
 * @property {FoundryInfo|null}     foundry null only when no release was loaded
 */

/**
 * `.ld/answers.json`, committed with the app.
 * @typedef {object} AnswerKey
 * @property {string}      file
 * @property {string}      restSelector  the selector with its state pseudo-classes removed
 * @property {string|null} part          null: the answer covers the whole rest selector. For a `needs: part`
 *                                         question it is the property asked about (`--x-bg`), so each custom
 *                                         property of a rule gets its own answer
 *
 * @typedef {object} AnswerRecord
 * @property {AnswerKey}      key
 * @property {string|null}    kind         null when the record answers only `use`, `family` or `part`
 * @property {string|null}    use
 * @property {string|null}    family
 * @property {string|null}    part         the answered part, when the question needed one (`needs: 'part'`);
 *                                         not the scope, which is `key.part`
 * @property {'agent'|'user'} answeredBy   'user' only when every answered field is the user's
 * @property {string}         questionId   the latest question this record answered
 * @property {Partial<Record<'kind'|'use'|'family'|'part', 'agent'|'user'>>} [by]  who gave each field
 * @property {Partial<Record<'kind'|'use'|'family'|'part', string>>} [questionIds]  the question each field answered
 * @property {string}         [session]    the session whose prompt gave a user answer (evidence, not proof)
 * @property {string}         [promptSha]  sha256 of that prompt, first 12 hex characters (the prompt is not stored)
 * @property {string}         [via]        how a user answer that named no question id was paired (VIA); absent when
 *                                         the prompt named the id
 * @property {'sure'|'guess'} [confidence] 'guess' when the person asked for the likeliest kind ("best guess"): it is
 *                                         used, and review lists it for a second look. Absent means 'sure'
 * @property {{kind: string, by: 'agent'|'user', at: string, confidence?: 'guess'}|null} [previous]  the kind this
 *                                         record held before its last change (one level), so a change is visible and
 *                                         "undo" can restore it. Absent means null
 * @property {string}         foundry      the release version that asked
 * @property {string}         at           ISO 8601 time
 *
 * @typedef {object} PendingRecord
 * @property {string}    questionId
 * @property {AnswerKey} key
 * @property {string}    needs
 * @property {string}    askedAt       ISO 8601 time
 *
 * @typedef {object} AnswersStore
 * @property {1}               version
 * @property {AnswerRecord[]}  answers
 * @property {PendingRecord[]} pending
 *
 * Lookup: an answer with the exact `part`, else the selector-wide one (`part: null`).
 * One answer covers every state of its rest selector.
 */

export const STATUS = Object.freeze({
  token: 'token', gap: 'gap', question: 'question', notColor: 'not-color', notRun: 'not-run', badTarget: 'bad-target',
});

/** Process exit code for each STATUS key. */
export const EXIT = Object.freeze({token: 0, gap: 2, question: 3, notRun: 4, badTarget: 5, notColor: 6});

/** STATUS value → exit code: `EXIT_BY_STATUS['not-run'] === 4`. */
export const EXIT_BY_STATUS = Object.freeze(Object.fromEntries(Object.entries(STATUS).map(([key, status]) => [status, EXIT[key]])));

export const ANSWERED_BY = Object.freeze({agent: 'agent', user: 'user'});

/**
 * How a user answer that named no question id was paired with its question (AnswerRecord.via):
 * `only-open-question` (one kind, one question open), `part-named` (parts named with kinds, one rule open),
 * `all-open` ("both brand": every open question, one rule), `picker` (chosen in the AskUserQuestion picker: the
 * label shown is the label recorded), `relayed` (the agent recorded it with the user's own words, which the prompt hook
 * saw as a message the user typed: heard.mjs).
 */
export const VIA = Object.freeze(['only-open-question', 'part-named', 'all-open', 'picker', 'relayed']);

/** How sure an answer is (AnswerRecord.confidence). */
export const CONFIDENCE = Object.freeze(['sure', 'guess']);

/**
 * The answerable kinds, in the fixed order suggestions are listed. The foundry
 * exports no list of its own: ROLE_KINDS also has `categorical`, which names no
 * role token and asks for another kind (INTEGRATING-A-CLI, "Answering a question").
 */
export const KIND_VOCABULARY = Object.freeze(['brand', 'action', 'info', 'positive', 'negative', 'warning', 'spark', 'neutral', 'structural']);

// ── The kinds in a person's words ────────────────────────────────────────────
// Text addressed to the person (the picker, a receipt, the end-of-turn note) never says "kind" or "role": it asks what
// the color is for, in these words. Code, JSON, flags and text for the assistant keep the vocabulary word.
// The wording is a draft for the Living Design team to confirm (ld-foundry's PROCEDURE.md gives examples only).

/**
 * What each kind is called in the picker and in a receipt. `brand` is named after the app's brand when it is known
 * (kindLabel), so "Walmart brand" never shows in a Sam's Club app.
 */
export const KIND_LABEL = Object.freeze({
  brand: 'Brand', action: 'Something you press', info: 'Information', positive: 'Success', negative: 'Error or danger',
  warning: 'Warning', spark: 'Spark (Walmart yellow accent)', neutral: 'Plain text, borders and surfaces',
  structural: 'Quieter, secondary text and dividers',
});

/** One line per kind: what it is for. Shown beside a question and when someone asks what the choices mean. */
export const KIND_MEANING = Object.freeze({
  brand: "the brand's own color (brand accents, brand marks)",
  action: 'things you press: buttons and other controls',
  info: 'neutral status messages and highlights',
  positive: 'success and confirmation',
  negative: 'errors and destructive actions',
  warning: 'caution',
  spark: "Walmart's yellow accent (no text or border token)",
  neutral: 'ordinary text, borders and surfaces',
  structural: 'quieter, secondary text and dividers',
});

/**
 * Everyday words for a kind, mapped onto the vocabulary before anything reaches `choose`: the recorded kind is always
 * the vocabulary word. Ambiguous words ("accent", "status", "highlight", color names) are never mapped, and neither is
 * "done", which a person types to say they are finished.
 */
export const KIND_SYNONYMS = Object.freeze({
  error: 'negative', danger: 'negative', destructive: 'negative',
  success: 'positive',
  caution: 'warning',
  button: 'action', primary: 'action', cta: 'action',
  secondary: 'structural', subtle: 'structural', muted: 'structural',
  default: 'neutral', plain: 'neutral',
});

/** The vocabulary kind a word names (a kind or a synonym, any case), else null. */
export function kindOfWord(word) {
  const w = String(word ?? '').trim().toLowerCase();
  if (KIND_VOCABULARY.includes(w)) return w;
  return Object.hasOwn(KIND_SYNONYMS, w) ? KIND_SYNONYMS[w] : null;
}

/**
 * The label a person sees for `kind`. `brand` is "<brand> brand" when the app's brand is known, else "Brand".
 * @param {string} kind
 * @param {{brand?: string|null}} [opts]
 */
export function kindLabel(kind, {brand = null} = {}) {
  if (kind === 'brand') return brand ? `${brand} brand` : KIND_LABEL.brand;
  return KIND_LABEL[kind] ?? kind;
}

/** The kind a picker label (any brand's "… brand", or a KIND_LABEL) or a typed word names, else null. */
export function kindOfLabel(label) {
  const text = String(label ?? '').trim();
  // "<brand> brand": a brand name of a few words, never a negation ("not brand").
  if (/^(?:[\p{L}\d'’+&. -]{1,30}\s)?brand$/iu.test(text) && !/\b(?:not|no|never|nor|isn['’]?t|don['’]?t)\b/i.test(text)) return 'brand';
  const exact = Object.entries(KIND_LABEL).find(([, l]) => l.toLowerCase() === text.toLowerCase());
  return exact ? exact[0] : kindOfWord(text);
}

export const ANSWERS_FILE = '.ld/answers.json';
export const ANSWERS_VERSION = 1;

/** A fresh, empty answers store. */
export const emptyStore = () => ({version: ANSWERS_VERSION, answers: [], pending: []});

/**
 * The stable id of a question: `q-` + the first 8 hex characters of
 * sha1(file \0 restSelector \0 part \0 needs). A null part is the empty string.
 * @param {{file: string, restSelector: string, part?: string|null, needs: string}} key
 */
export function questionId({file, restSelector, part = null, needs}) {
  for (const [name, v] of Object.entries({file, restSelector, needs})) {
    if (typeof v !== 'string' || !v) throw new TypeError(`questionId: ${name} must be a non-empty string`);
  }
  if (part !== null && typeof part !== 'string') throw new TypeError('questionId: part must be a string or null');
  return `q-${createHash('sha1').update([file, restSelector, part ?? '', needs].join('\0')).digest('hex').slice(0, 8)}`;
}

/** `selector` cut at its top-level commas: not inside `()`, `[]` or a string, and never at an escaped comma. */
function splitList(selector) {
  const parts = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const c = selector[i];
    if (c === '\\') i += 1;
    else if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) { parts.push(selector.slice(from, i)); from = i + 1; }
  }
  parts.push(selector.slice(from));
  return parts;
}

/** One selector with a single space around each `>`, `+` and `~` combinator, but not inside `[...]`, `(...)` or a string. */
function spaceCombinators(selector) {
  let out = '';
  let depth = 0;
  let quote = '';
  for (let i = 0; i < selector.length; i += 1) {
    const c = selector[i];
    if (c === '\\') { out += c + (selector[i + 1] ?? ''); i += 1; continue; }
    if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === '>' || c === '+' || c === '~')) { out += ` ${c} `; continue; }
    out += c;
  }
  return out.replace(/\s+/g, ' ').trim();
}

const withoutComments = (selector) => selector.replace(/\/\*[\s\S]*?\*\//g, ' ');

/**
 * A selector in one spelling, so two writings of the same selector compare equal: comments dropped, whitespace
 * collapsed, one space around each combinator (not inside `[...]` or `(...)`), a list joined as `a, b`.
 * States are kept (`.a:hover` stays `.a:hover`). The rest selector an answer is stored under, with every state removed, is
 * ld-foundry's `restSelectorOf` (design/foundry.mjs): one rule for the foundry and for the CLI that records the answer.
 * @param {string} selector
 */
export function normalizeSelector(selector) {
  return splitList(withoutComments(String(selector))).map(spaceCombinators).filter(Boolean).join(', ');
}

/**
 * A ChooseResult with every key present: `status` sets `exit`, `fields` fill the rest.
 * @param {ChooseStatus} status
 * @param {Partial<ChooseResult>} [fields]
 * @returns {ChooseResult}
 */
export function makeResult(status, fields = {}) {
  if (!Object.hasOwn(EXIT_BY_STATUS, status)) throw new TypeError(`makeResult: unknown status ${status}`);
  const {target = {}, ...rest} = fields;
  return {
    mode: 'role', status, exit: EXIT_BY_STATUS[status],
    target: {file: null, selector: null, property: null, line: null, component: null, ...target},
    tuple: null, token: null, gap: null, question: null, answer: null, colour: null, written: null, reason: '', why: '', rule: null, foundry: null,
    ...rest,
  };
}
