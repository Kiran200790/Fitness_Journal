/**
 * The one standing rule for color questions, and the facts-only line every per-item output uses.
 *
 * The rule is said once per session, never per question:
 * - in ld-kit: AGENTS.md "Color questions" (a drift test keeps it equal to askRule(LDC)), and the SessionStart hook
 *   after a compaction or a resume, when the agent has lost it;
 * - in an app: the prompt hook adds it once per session, the first time a question is open (src/context/ is another
 *   team's), and `token rule` prints it for hosts without hooks.
 *
 * A per-item output (`token --for`, post-edit, Stop) says only facts: `ASK q-… <where> (<part>, <state>)`, the options
 * on one line, and at most one pointer to the rule (rulePointer). A test fails if a rule sentence appears in one.
 *
 * Light: vocab.mjs only (constants), outside design/, so token-render.mjs imports it at load without loading design/.
 */

import {OPTIONS} from './vocab.mjs';

export const RULE_TITLE = 'Color questions';

/**
 * The rule, one instruction per line, with the commands of `invoke` (the repo's or the app's CLI).
 * @param {string} invoke
 * @returns {string[]}
 */
export function askRule(invoke) {
  return [
    '`ASK q-…` marks a color only the user can decide: what it is for (its kind). The line gives where, the part and state, and the options.',
    `Ask the user in plain words: list the options (never say "kind" or "role" to the user) and let them reply in their own words. With the picker on (\`"picker": "on"\` in \`.ld/config.json\`), \`${invoke} token ask <ids…>\` prints AskUserQuestion input instead: pass it unchanged.`,
    'Leave the line as written until it is answered, and never choose the kind yourself. "Not sure" leaves it as written, and the question is not asked again in this session.',
    `Record the user's reply with \`${invoke} token answer <id> --kind <kind> "<their reply, word for word>"\` (or --use, --family or --part, as the line says): with their words, as the prompt hook heard them in the last 30 minutes, it is recorded as theirs; otherwise, by hand too, it is recorded as the agent's, flagged as not the user's words. With the picker on, the hooks record a picker choice or a typed reply themselves, and "undo" takes the last one back. \`${invoke} answers --md\` lists every recorded answer, who gave it and how sure, for review.`,
    `After a receipt, show it to the user as written, then run \`${invoke} token --for <file:line>\` and write the token it prints.`,
  ];
}

/** The rule as one block for a hook or `token rule`: the title, then the lines. */
export const renderRule = (invoke) => [`${RULE_TITLE}:`, ...askRule(invoke).map((l) => `- ${l}`)].join('\n');

/** Where the rule is, in one line: AGENTS.md in ld-kit (its CLI lives in scripts/ldcontributor), else `token rule`. */
export const rulePointer = (invoke) => (/scripts\/ldcontributor\//.test(invoke) ? `Rule: AGENTS.md "${RULE_TITLE}"` : `Rule: ${invoke} token rule`);

/** `(fill, rest)`, or '' when neither is known. */
const aboutOf = (part, state) => {
  const about = [part, state].filter(Boolean).join(', ');
  return about ? `(${about})` : '';
};

/** `ASK q-… (fill)`: the tag a post-edit finding ends with. A question that needs more than a kind says what it needs. */
export const askTag = ({id, part = null, state = null, needs = 'kind'}) => [`ASK ${id}`, aboutOf(part, state), needs !== 'kind' && `needs ${needs}`].filter(Boolean).join(' ');

/**
 * `<file:line> <selector> <property> (<part>, <state>)`: where an item is, each part only when known.
 * @param {{file?: string|null, line?: number|null, selector?: string|null, property?: string|null, part?: string|null, state?: string|null}} at
 */
export function whereOf({file = null, line = null, selector = null, property = null, part = null, state = null}) {
  const at = file ? `${file}${line ? `:${line}` : ''}` : null;
  return [at, selector, property, aboutOf(part, state)].filter(Boolean).join(' ');
}

/**
 * `ASK q-… <file:line> <selector> <property> (<part>, <state>) [<rule>]`: one open question, as `token --for` and Stop
 * say it. `rule` is the ld-foundry rule id the question rests on (ChooseResult.rule), when known.
 * @param {{id: string, needs?: string, rule?: string|null} & Parameters<typeof whereOf>[0]} q
 */
export const askLine = (q) => [`ASK ${q.id}`, whereOf(q), q.needs && q.needs !== 'kind' && `needs ${q.needs}`, q.rule && `[${q.rule}]`].filter(Boolean).join(' ');

/**
 * `options: brand, action, …`: what the user may answer, or null when none was worked out. A kind question lists the
 * kinds the foundry has a token for (its suggestions); a use, family or part question lists its vocabulary.
 * @param {{needs: string, suggestions?: Array<{kind: string, token?: string|null}>}} question
 */
export function optionsLine({needs, suggestions = []}) {
  const values = needs === 'kind' ? suggestions.filter((s) => s.token).map((s) => s.kind) : (OPTIONS[needs] ?? []).map(([value]) => value);
  return values.length ? `options: ${values.join(', ')}` : null;
}
