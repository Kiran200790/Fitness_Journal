/**
 * Which path a color declaration takes: shared by `design.prescribed` (prescribe.mjs: post-edit, Stop, the app Stop
 * pass), `token --for` (choose.mjs) and the open questions a hook restates (stillAsks), so a declaration is judged the
 * same way wherever it is asked about. Light: no theme data. The only foundry function it calls is `restSelectorOf`,
 * through foundry.mjs, which imports the package only when the project has opted in.
 *
 * - a written semantic token the theme has is judged by `checkDeclaration` only (written.mjs), which reads its role and
 *   state from the token itself. `chooseToken` is never asked about it: it ignores the value written, so it would ask
 *   which kind a declaration is that already says it (Badge.css `var(--ld-semantic-color-background, #ffffff)`), and
 *   it can prescribe another token for a kit token the check accepts (conformance.test.mjs EV-R3 lists where).
 * - a page-surface token (a part `checkDeclaration` does not judge by role: background, surface, scrim) is accepted
 *   as written unless its state is wrong.
 * - a literal color (a hex, a function, a CSS named color) outside any `var()`, or a `--ld-primitive-color-*` name,
 *   is asked of `chooseToken` (choose.mjs): its token, gap or question.
 * - a `--ld-semantic-color-*` or `--ld-primitive-color-*` name the theme lacks is not a token: it is never fed to
 *   `chooseToken` (that would turn a typo into a request for a new token), and no similar spelling is offered.
 * - a name only another theme declares (an agent overlay's magic-* tokens) is a real token an LD4 rule is not judged by: left alone.
 * - anything else is left alone: a component-local property (`--ld-tag-bg`), a non-color token
 *   (`--ld-semantic-motion-*`, an elevation) with whatever fallback it carries, `url(...)`, a `color-mix` of only
 *   currentColor and transparent.
 */

import {restSelectorOf} from './foundry.mjs';
import {isSentProperty} from './input.mjs';
import {cssRules} from './rules.mjs';

const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
// Values that choose no color: nothing for a token to replace.
const NO_COLOUR = /^\s*(?:inherit|initial|unset|revert|revert-layer|currentcolor|transparent|none)\s*(?:!important)?\s*$/i;

// The CSS named colors (not transparent or currentColor: they choose no color).
const NAMED_COLOURS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black', 'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood',
  'cadetblue', 'chartreuse', 'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan', 'darkgoldenrod', 'darkgray',
  'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink', 'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue',
  'firebrick', 'floralwhite', 'forestgreen', 'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow', 'grey',
  'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender', 'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral',
  'lightcyan', 'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon', 'lightseagreen', 'lightskyblue',
  'lightslategray', 'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime', 'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine',
  'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen', 'mediumslateblue', 'mediumspringgreen', 'mediumturquoise', 'mediumvioletred',
  'midnightblue', 'mintcream', 'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange', 'orangered', 'orchid',
  'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple',
  'rebeccapurple', 'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna', 'silver', 'skyblue',
  'slateblue', 'slategray', 'slategrey', 'snow', 'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat',
  'white', 'whitesmoke', 'yellow', 'yellowgreen',
];
// A whole word: `white-space`, `tan(` and `red-ish` are not colors.
const NAMED_COLOUR = new RegExp(`(?<![\\w-])(?:${NAMED_COLOURS.join('|')})(?![\\w(-])`, 'i');
// A property a named color can sit in (`font-family: tan` and `animation-name: gold` are not colors).
const COLOUR_PROPERTY = /^--|(?:^|-)(?:color|background|border|outline|fill|stroke|shadow|decoration|rule|filter|emphasis|accent|caret|scrollbar|gradient)(?:-|$)/;

const URL_CALL = /url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/gi;
const STRING = /"[^"]*"|'[^']*'/g;

const nameSets = new WeakMap();
/** `names` as a Set, built once per array. */
export const namesOf = (names) => {
  if (!nameSets.has(names)) nameSets.set(names, new Set(names));
  return nameSets.get(names);
};

const declaredSets = new WeakMap();
/** Every name any theme declares (`data.themes` holds every theme file's blocks), once per data object. */
export function declaredOf(data) {
  if (!declaredSets.has(data)) declaredSets.set(data, new Set(Object.values(data?.themes ?? {}).flatMap((values) => Object.keys(values ?? {}))));
  return declaredSets.get(data);
}

/** Index of the `)` closing the `(` at `open`, or the last character when it never closes. */
function balancedEnd(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i += 1) {
    if (s[i] === '(') depth += 1;
    else if (s[i] === ')' && --depth === 0) return i;
  }
  return s.length - 1;
}

/**
 * `value` with every `var()` taken out and what each said recorded in `found`. A `--ld-` var() goes whole, fallback
 * included: its name decides (a semantic or primitive color is judged, any other is a token or a component's own
 * property and no color of this declaration). A var() of any other name leaves its fallback in the text.
 */
function withoutVars(value, names, declared, found) {
  let rest = '';
  let last = 0;
  const re = /\bvar\(/gi;
  for (let m = re.exec(value); m; m = re.exec(value)) {
    const open = m.index + m[0].length - 1;
    const end = balancedEnd(value, open);
    const inner = value.slice(open + 1, end);
    const comma = inner.indexOf(',');
    const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
    rest += value.slice(last, m.index);
    if (!name.startsWith('--ld-')) {
      rest += ` ${comma < 0 ? '' : withoutVars(inner.slice(comma + 1), names, declared, found)} `;
    } else if (/^--ld-(?:semantic|primitive)-color-/.test(name)) {
      // A name only another theme declares (an agent overlay's magic-* tokens, which the kit uses with a literal fallback) is
      // a real token an LD4 rule may not be judged by: it is neither checked nor called unknown.
      if (names.has(name)) {
        if (name.startsWith('--ld-semantic-color-')) {
          found.check = true;
          found.written.push(name);
        } else found.primitive = true;
      } else if (!declared?.has(name)) found.unknown ??= name;
    }
    last = end + 1;
    re.lastIndex = last;
  }
  return rest + value.slice(last);
}

/** `value` with every color-mix() of only currentColor and transparent taken out: it mixes no color in. */
function withoutInertMixes(value) {
  let rest = '';
  let last = 0;
  const re = /\bcolor-mix\(/gi;
  for (let m = re.exec(value); m; m = re.exec(value)) {
    const open = m.index + m[0].length - 1;
    const end = balancedEnd(value, open);
    const colours = value.slice(open + 1, end)
      .replace(/\bin\s+[\w-]+(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/i, ' ')
      .replace(/[\d.]+%/g, ' ').replace(/[,\s]+/g, ' ').trim().toLowerCase().split(' ');
    rest += value.slice(last, m.index);
    if (!colours.length || colours.some((c) => c !== 'currentcolor' && c !== 'transparent')) rest += value.slice(m.index, end + 1);
    last = end + 1;
    re.lastIndex = last;
  }
  return rest + value.slice(last);
}

/**
 * Which path a declaration takes, and the unknown name when it is one.
 * `route`: 'check' (a written semantic color token), 'choose' (a color literal, or a primitive color), 'unknown-token' (a
 * semantic or primitive color name the theme lacks) or null (no color to judge).
 * @param {string} value
 * @param {Set<string>} names the token names an LD4 component may use (data.tokenNames)
 * @param {string|null} [property] when given, a named color counts only in a property that can hold one
 * @param {Set<string>|null} [declared] every name any theme declares (a superset of `names`); a name in it is a real token
 * @returns {{route: 'check'|'choose'|'unknown-token'|null, name: string|null, written: string[]}}
 *   `written`: the semantic color tokens the value names, in order (the route 'check' has at least one)
 */
export function routeDetail(value, names, property = null, declared = null) {
  if (NO_COLOUR.test(value)) return {route: null, name: null, written: []};
  const found = {unknown: null, check: false, primitive: false, written: []};
  const rest = withoutInertMixes(withoutVars(value.replace(URL_CALL, ' ').replace(STRING, ' '), names, declared, found));
  if (found.unknown) return {route: 'unknown-token', name: found.unknown, written: found.written};
  if (found.check) return {route: 'check', name: null, written: found.written};
  const literal = COLOUR_LITERAL.test(rest) || (NAMED_COLOUR.test(rest) && (property === null || COLOUR_PROPERTY.test(property)));
  return {route: found.primitive || literal ? 'choose' : null, name: null, written: found.written};
}

/** Which path a declaration takes (see routeDetail). */
export const routeOf = (value, names, property = null, declared = null) => routeDetail(value, names, property, declared).route;

// Every name counts as a token the theme has: a question is still open while a literal or a primitive is written, and
// a typo is no more an answer to it than a token is.
const ANY_NAME = Object.freeze({has: () => true});
// The properties a question's part is about (a part question is keyed by the property itself).
const PART_PROPERTIES = {
  text: /^(?:color|-webkit-text-fill-color|caret-color|text-decoration-color)$/,
  fill: /^background(?:-color)?$/, surface: /^background(?:-color)?$/, background: /^background(?:-color)?$/, scrim: /^background(?:-color)?$/,
  border: /^(?:border|outline)/, separator: /^(?:border|outline|column-rule)/, icon: /^(?:fill|stroke)$/,
};
const aboutPart = (part, property) => (!part ? true : PART_PROPERTIES[part] ? PART_PROPERTIES[part].test(property) : part.startsWith('--') ? property === part : true);

/**
 * Whether an open question still has a declaration to be asked about: one of its rule's (any state of its rest
 * selector) color declarations of its part that routes to 'choose'. False once every one is a written token (checked,
 * never asked), so a question recorded before a token was written is not asked again. True when the file cannot
 * be read or has no such declaration (it is not this function's to say a question is gone), and when the foundry is
 * not loaded (off, or not installed): `restSelectorOf` is its function, so nothing is judged without it.
 * @param {string|null} text  the stylesheet the question is about
 * @param {{restSelector: string, part?: string|null}} key  the question's key
 */
export function stillAsks(text, key) {
  if (typeof text !== 'string' || typeof restSelectorOf !== 'function') return true;
  const decls = cssRules(text).filter((r) => restSelectorOf(r.selector) === key.restSelector).flatMap((r) => r.declarations)
    .filter((d) => isSentProperty(d.property) && aboutPart(key.part ?? null, d.property))
    .map((d) => routeDetail(d.value, ANY_NAME, d.property).route)
    .filter(Boolean);
  return !decls.length || decls.includes('choose');
}
