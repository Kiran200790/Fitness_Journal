/**
 * The one builder for what ld-foundry is sent about a declaration. Both calls
 * get the same object: checkDeclaration with `value` added by the caller, and
 * chooseToken without it. The CLI never adds `fill`; it adds `family` only from
 * a stored answer, passed in `answers`.
 */

// Not sent at all: a mask's color is not a color a person sees (INTEGRATING-A-CLI).
const MASK = /^(?:-webkit-)?mask(?:-|$)/;

/** False for a property the foundry must not be sent (mask colors). */
export const isSentProperty = (property) => !MASK.test(property);

/** A rule as the foundry reads it: selector, media and the declarations' property and value only. */
const plainRule = (r) => ({selector: r.selector, media: r.media, declarations: r.declarations.map(({property, value}) => ({property, value}))});

// cssRules() output → its plain form, built once per file however many declarations it has.
const plainCache = new WeakMap();
function plainRules(rules) {
  let plain = plainCache.get(rules);
  if (!plain) plainCache.set(rules, (plain = rules.map(plainRule)));
  return plain;
}

/**
 * The checkDeclaration input for one declaration, without `value`.
 * @param {{component: string|null, rule: {selector: string, media: string|null, declarations: object[]},
 *   index: number, rules: object[], property: string, data: {themes: object, tokenNames: string[], checkedThemes: readonly string[]},
 *   intent?: string|null, answers?: {kind?: string, use?: string, family?: string, part?: string}}} args
 *   `rule.media`: the enclosing at-rules joined by a space (`@media (min-width: 40em)`), or null outside any.
 *   `rules`: the file's cssRules(); `index`: the position of `rule` in it, or -1 for a rule the file does not have yet
 *   (every rule of the file is then a sibling).
 */
export function buildInput({component, rule, index, rules, property, data, intent = null, answers = {}}) {
  if (!Number.isInteger(index) || index < -1 || index >= rules.length) throw new RangeError(`buildInput: index ${index} is outside the file's ${rules.length} rules`);
  if (index >= 0 && rules[index] !== rule) throw new TypeError(`buildInput: rule is not rules[${index}]`);
  const plain = plainRules(rules);
  return {
    component, selector: rule.selector, property, media: rule.media,
    ruleTokens: (index >= 0 ? plain[index] : plainRule(rule)).declarations, siblingRules: plain.filter((_, j) => j !== index),
    themes: data.themes, tokenNames: data.tokenNames, checkedThemes: data.checkedThemes, intent, ...answers,
  };
}
