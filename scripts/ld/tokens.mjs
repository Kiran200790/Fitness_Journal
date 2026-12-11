/**
 * cli/ld/tokens.mjs — raw CSS value → Living Design token lookup.
 *
 * Agents hardcode `padding: 16px` because the token that means 16px lives in a
 * 350KB stylesheet they cannot afford to read. `token padding 16px` answers that
 * one question in a few lines: the exact token(s) for the value, or the nearest
 * scale step when there is none.
 *
 * Pure: no I/O. `indexTokens` runs at build time (scripts/extract-guidelines)
 * over src/themes/base.css and the result ships as reference/themes/tokens.json;
 * `findTokens` runs in the CLI over that JSON. Ships verbatim into generated
 * projects as scripts/ld/tokens.mjs.
 */

const STATE_VARIANT = /-(hovered|focused|pressed|disabled|activated)(-|$)/;

/** Ordered: first match wins, so the more specific patterns come first. */
export const KIND_BY_NAME = [
  // Text styles: `font` shorthands over the font tokens (Airtable TEXT type).
  [/-textstyle-/, 'font'],
  [/borderradius/, 'radius'],
  [/borderwidth/, 'border-width'],
  [/-color-/, 'color'],
  [/breakpoint/, 'breakpoint'],
  [/scale-space-/, 'space'],
  [/lineheight/, 'line-height'],
  [/font-weight|-font-.*-weight/, 'font-weight'],
  [/font-size|-font-.*-size/, 'font-size'],
  [/family/, 'font-family'],
  [/letterspacing/, 'letter-spacing'],
  [/elevation/, 'elevation'],
  [/duration/, 'duration'],
  [/timing/, 'timing'],
  [/scale-(icon|pictogram)/, 'size'],
  // Stacking order. Classified so the index stays complete; z-index is not in
  // PROPERTY_KINDS, so a `z-index` query is still skipped rather than matched.
  [/-z-index-/, 'z-index'],
];

const LENGTH_KINDS = new Set(['space', 'radius', 'border-width', 'font-size', 'line-height', 'letter-spacing', 'breakpoint', 'size']);
const NUMBER_KINDS = new Set(['font-weight']);

/** CSS property (kebab, longhands folded to their family) → token kinds. */
export const PROPERTY_KINDS = {
  padding: ['space'],
  margin: ['space'],
  gap: ['space'],
  inset: ['space'],
  top: ['space'],
  right: ['space'],
  bottom: ['space'],
  left: ['space'],
  width: ['space'],
  height: ['space'],
  'min-width': ['space', 'breakpoint'],
  'max-width': ['space', 'breakpoint'],
  'min-height': ['space'],
  'max-height': ['space'],
  'border-radius': ['radius'],
  'border-width': ['border-width'],
  'outline-width': ['border-width'],
  'outline-offset': ['border-width', 'space'],
  border: ['border-width', 'color'],
  outline: ['border-width', 'color'],
  'font-size': ['font-size'],
  'line-height': ['line-height'],
  'font-weight': ['font-weight'],
  'font-family': ['font-family'],
  'letter-spacing': ['letter-spacing'],
  font: ['font'],
  color: ['color'],
  background: ['color'],
  'background-color': ['color'],
  'border-color': ['color'],
  'outline-color': ['color'],
  fill: ['color'],
  stroke: ['color'],
  'box-shadow': ['elevation'],
  transition: ['duration', 'timing'],
  'transition-duration': ['duration'],
  'animation-duration': ['duration'],
  'transition-timing-function': ['timing'],
  'animation-timing-function': ['timing'],
};

/** Longhands that collapse to a family above, e.g. padding-inline-start → padding. */
const PROPERTY_FAMILIES = [
  [/^padding-/, 'padding'],
  [/^margin-/, 'margin'],
  [/^(row|column)-gap$/, 'gap'],
  [/^inset-/, 'inset'],
  [/^border-.*-radius$/, 'border-radius'],
  [/^border-.*-width$/, 'border-width'],
  [/^border-.*-color$/, 'border-color'],
  [/^border-(top|right|bottom|left|block|inline)(-start|-end)?$/, 'border'],
];

/** Color roles (`--ld-semantic-color-<role>-…`) that fit a property, best first. */
export const COLOR_ROLES = {
  color: ['text', 'link'],
  background: ['surface', 'fill', 'background'],
  'background-color': ['surface', 'fill', 'background'],
  'border-color': ['separator', 'border'],
  border: ['separator', 'border'],
  outline: ['border'],
  'outline-color': ['border'],
  fill: ['fill', 'text'],
  stroke: ['border', 'text'],
};

/** Normalise `paddingTop`, `padding-top:`, `PADDING` → a known family, or null. */
export function normalizeProperty(word) {
  const kebab = word
    .replace(/:$/, '')
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase();
  if (PROPERTY_KINDS[kebab]) return kebab;
  for (const [re, family] of PROPERTY_FAMILIES) if (re.test(kebab)) return family;
  return null;
}

/** The CSS named colors (CSS Color Module Level 4), `name:rrggbb`. `transparent` and `currentColor` are not among them. */
const CSS_COLOR_NAMES =
  'aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4 black:000000 ' +
  'blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 ' +
  'chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b ' +
  'darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b ' +
  'darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 darksalmon:e9967a ' +
  'darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:00ced1 ' +
  'darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969 dodgerblue:1e90ff ' +
  'firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 ' +
  'goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4 ' +
  'indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5 lawngreen:7cfc00 ' +
  'lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff lightgoldenrodyellow:fafad2 lightgray:d3d3d3 ' +
  'lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa ' +
  'lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 ' +
  'linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa mediumblue:0000cd mediumorchid:ba55d3 ' +
  'mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc ' +
  'mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead ' +
  'navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 ' +
  'palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 ' +
  'peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f ' +
  'royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d ' +
  'silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f ' +
  'steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 ' +
  'white:ffffff whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32';

const NAMED_COLORS = Object.fromEntries(
  CSS_COLOR_NAMES.split(' ').map((pair) => {
    const [name, hex] = pair.split(':');
    return [name, [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).concat(1)];
  }),
);

/**
 * `white` and `black` are colors on their own (`token white`). Every other
 * name (`red`, `tan`, `blue`…) is also a word in token names (`token accent blue` searches names), so it is a color
 * only beside a property (`color: red`, `border 1px solid red`).
 */
const BARE_COLOR_NAMES = new Set(['white', 'black']);

function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    return (l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))) * 255;
  };
  return [f(0), f(8), f(4)];
}

function hexToColor(hex) {
  let h = hex.toLowerCase();
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
  if (h.length !== 6 && h.length !== 8) return null;
  const n = (i) => Number.parseInt(h.slice(i, i + 2), 16);
  return {type: 'color', rgba: [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1]};
}

/**
 * Parse one CSS value into something comparable. Returns null for anything that
 * isn't a single color, length, duration or number (shadows, families, curves).
 */
export function parseCssValue(raw) {
  const v = String(raw).trim().toLowerCase();
  let m;
  if ((m = v.match(/^#([0-9a-f]{3,8})$/))) return hexToColor(m[1]);
  if ((m = v.match(/^rgba?\(([^)]*)\)$/))) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const ch = (p) => (p.endsWith('%') ? (Number.parseFloat(p) / 100) * 255 : Number.parseFloat(p));
    const a = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? Number.parseFloat(parts[3]) / 100 : Number.parseFloat(parts[3]);
    const rgba = [ch(parts[0]), ch(parts[1]), ch(parts[2]), a].map((x) => (Number.isFinite(x) ? x : 0));
    return {type: 'color', rgba};
  }
  if (v === 'transparent') return {type: 'color', rgba: [0, 0, 0, 0]};
  if (Object.hasOwn(NAMED_COLORS, v)) return {type: 'color', rgba: [...NAMED_COLORS[v]]};
  if ((m = v.match(/^hsla?\(([^)]*)\)$/))) {
    const [h, s, l, a] = m[1].split(/[\s,/]+/).filter(Boolean);
    const alpha = a === undefined ? 1 : a.endsWith('%') ? Number.parseFloat(a) / 100 : Number.parseFloat(a);
    const [r, g, b] = hslToRgb(Number.parseFloat(h) || 0, Number.parseFloat(s) / 100, Number.parseFloat(l) / 100);
    return {type: 'color', rgba: [r, g, b, Number.isFinite(alpha) ? alpha : 1]};
  }
  if ((m = v.match(/^(-?\d*\.?\d+)(px|rem|em)$/))) {
    const n = Number.parseFloat(m[1]);
    return {type: 'length', px: m[2] === 'px' ? n : n * 16};
  }
  if ((m = v.match(/^(-?\d*\.?\d+)(ms|s)$/))) {
    const n = Number.parseFloat(m[1]);
    return {type: 'duration', ms: m[2] === 'ms' ? n : n * 1000};
  }
  if ((m = v.match(/^-?\d*\.?\d+$/))) return {type: 'number', n: Number.parseFloat(v)};
  return null;
}

/** `var(--a, var(--b, 1rem))` → `1rem`, following references through `defs`. */
function resolveValue(raw, defs, seen = new Set()) {
  const v = raw.trim();
  const m = v.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]*))?\)$/);
  if (!m) return v;
  const [, ref, fallback] = m;
  if (fallback !== undefined && fallback.trim()) return resolveValue(fallback, defs, seen);
  if (seen.has(ref) || defs[ref] === undefined) return v;
  seen.add(ref);
  return resolveValue(defs[ref], defs, seen);
}

const DECL_RE = /^\s*(--ld-[\w-]+)\s*:\s*([^;]+);/gm;

/** `@media (<width query>) { :root { … } }` blocks. Other media (reduced-motion) do not vary by viewport. */
function viewportBlocks(cssText) {
  const css = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [];
  for (const m of css.matchAll(/@media\s*([^{]+)\{/g)) {
    const media = m[1].trim();
    if (!/\b(?:min|max)-width\b/.test(media)) continue;
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < css.length && depth; i += 1) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') depth -= 1;
    }
    const root = css.slice(m.index + m[0].length, i - 1).match(/(?:^|[\s,}]):root\s*\{([^}]*)\}/);
    if (!root) continue;
    const defs = {};
    for (const d of root[1].matchAll(DECL_RE)) defs[d[1]] = d[2];
    blocks.push({media, defs});
  }
  return blocks;
}

/**
 * Build the shipped index from base.css. The first `:root` block is the default
 * value; density modes and reduced-motion must not shadow it. Viewport-width
 * `@media` overrides are kept as `responsive: [{media, value}]` so a lookup
 * never presents a token that changes size as a fixed match.
 *
 * @param {string} cssText
 * @returns {{name: string, kind: string, value: string, responsive?: {media: string, value: string}[]}[]}
 */
export function indexTokens(cssText) {
  const start = cssText.indexOf(':root');
  if (start === -1) return [];
  const end = cssText.indexOf('\n}', start);
  const block = cssText.slice(start, end === -1 ? undefined : end);

  const defs = {};
  for (const m of block.matchAll(DECL_RE)) defs[m[1]] = m[2];
  const viewports = viewportBlocks(cssText);

  return Object.entries(defs).map(([name, raw]) => {
    const lower = name.toLowerCase();
    const kind = KIND_BY_NAME.find(([re]) => re.test(lower))?.[1] ?? 'other';
    const value = resolveValue(raw, defs);
    const responsive = viewports
      .filter((v) => v.defs[name] !== undefined)
      .map((v) => ({media: v.media, value: resolveValue(v.defs[name], {...defs, ...v.defs})}))
      .filter((r) => r.value !== value);
    return responsive.length ? {name, kind, value, responsive} : {name, kind, value};
  });
}

/** `2rem → 2.625rem @ (min-width: 56.25rem)`: every value a token takes. */
export function tokenValueLabel(t) {
  return [t.value, ...(t.responsive ?? []).map((r) => `${r.value} @ ${r.media}`)].join(' → ');
}

function tierRank(name) {
  if (name.includes('-semantic-')) return 0;
  if (name.includes('-primitive-')) return 2;
  return 1;
}

function colorRole(name) {
  const m = name.match(/^--ld-semantic-color-([a-z]+)/);
  return m ? m[1] : null;
}

/** Lower is better. Prefers tokens named for the property's role. */
function preference(token, property) {
  let score = tierRank(token.name) * 10;
  // Icon/pictogram sizes are for icons; a bare length prefers the spacing scale.
  if (token.kind === 'size') score += 30;
  if (token.kind === 'color') {
    const roles = COLOR_ROLES[property];
    const role = colorRole(token.name);
    const idx = roles && role ? roles.indexOf(role) : -1;
    score += idx === -1 ? 5 : idx;
  }
  return score;
}

/** Two colors are the same when every rgba component is: sRGB distance is not a measure of how alike two colors look. */
const sameColor = (a, b) => a.rgba.length === b.rgba.length && a.rgba.every((c, i) => c === b.rgba[i]);

/** Distance between two lengths, durations or numbers; a color has none. */
function distance(a, b) {
  if (a.type === 'length') return Math.abs(a.px - b.px);
  if (a.type === 'duration') return Math.abs(a.ms - b.ms);
  return Math.abs(a.n - b.n);
}

/** Which kinds a parsed value can be compared against. */
function kindsForValue(parsed, propertyKinds) {
  const byType =
    parsed.type === 'color'
      ? ['color']
      : parsed.type === 'length'
        ? [...LENGTH_KINDS]
        : parsed.type === 'duration'
          ? ['duration']
          : [...NUMBER_KINDS];
  return propertyKinds ? byType.filter((k) => propertyKinds.includes(k)) : byType;
}

/** Comparable form of a token, or null. Cached on the token object. */
function parsedToken(t) {
  if (!('_parsed' in t)) Object.defineProperty(t, '_parsed', {value: parseCssValue(t.value)});
  return t._parsed;
}

/** Functions rgb/hsl are values; every other call (var, calc, cubic-bezier…) is carried through untouched. */
const TOKEN_RE =
  /(?:rgba?|hsla?)\([^)]*\)|[A-Za-z-]+\([^)]*\)|#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:[a-zA-Z]+|%)?|[A-Za-z][\w-]*/g;

/** In `transition: opacity 0.2s` the word `opacity` is a value, not a new property. */
const NO_SPLIT_PROPERTIES = new Set(['transition', 'animation']);

/** Properties where a negative length is valid CSS. */
const NEGATABLE = new Set(['margin', 'inset', 'top', 'right', 'bottom', 'left', 'outline-offset']);

function isValueToken(tok) {
  return (
    /^(?:rgba?|hsla?)\(/i.test(tok) ||
    tok.startsWith('#') ||
    /^-?\d*\.?\d+(?:[a-zA-Z]+|%)?$/.test(tok) ||
    Object.hasOwn(NAMED_COLORS, tok.toLowerCase()) ||
    tok.toLowerCase() === 'transparent'
  );
}

/** `weak`: a named color other than white and black, which is a value only when its declaration names a property. */
const isWeakColorName = (tok) => Object.hasOwn(NAMED_COLORS, tok.toLowerCase()) && !BARE_COLOR_NAMES.has(tok.toLowerCase());
const partOf = (text) => ({text, isValue: isValueToken(text), ...(isWeakColorName(text) && {weak: true})});

/**
 * A weak color name is a value only in a declaration whose property takes a color. Elsewhere (no property: `accent blue`;
 * `font-family: tan`) it is an ordinary word, and the words of a name search are collected in `words`.
 */
function demoteColorWords(parts, property, words) {
  if (property && (property === 'box-shadow' || PROPERTY_KINDS[property].includes('color'))) return parts;
  return parts.map((p) => {
    if (!p.weak) return p;
    words.push(p.text);
    return {text: p.text, isValue: false};
  });
}
const partsOf = (s) => [...s.matchAll(TOKEN_RE)].map((m) => partOf(m[0]));

/**
 * Split on top-level `;` and newlines, and on a comma only when a new `key:`
 * follows it — so `{ padding: 16, color: '#333' }` splits but
 * `transition: a 0.2s, b 0.3s` and `rgb(0, 0, 0)` do not.
 */
function splitDeclarations(query) {
  const text = query
    .replace(/\b(?:style|sx|css)\s*=/gi, ' ')
    .replace(/!important/gi, '')
    .replace(/[{}]/g, '\n');
  const out = [];
  let cur = '';
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    const boundary =
      depth === 0 &&
      (ch === ';' || ch === '\n' || (ch === ',' && /^\s*["'`]?[A-Za-z-]+["'`]?\s*[:=]/.test(text.slice(i + 1))));
    if (boundary) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/**
 * One declaration → zero or more `{property, source, parts}`.
 *
 * `key: value` (CSS, React object, JSON) fixes the property. Without a key the
 * words decide: `padding 16px margin 8px` is two declarations, and `16px
 * padding` attaches the value to the property that follows it.
 */
function parseDeclaration(segment) {
  const text = segment.replace(/["'`]/g, ' ').replace(/\s+/g, ' ').trim();
  const keyed = text.match(/^([A-Za-z][\w-]*)\s*[:=]\s*(.*)$/);
  if (keyed) {
    const property = normalizeProperty(keyed[1]);
    if (!property) return {decls: [], skipped: [keyed[1]], words: []};
    const words = [];
    const parts = demoteColorWords(partsOf(keyed[2]), property, words);
    return {decls: [{property, source: `${property}: ${keyed[2]}`.trim(), parts}], skipped: [], words};
  }

  const decls = [];
  const words = [];
  let cur = {property: null, parts: []};
  for (const part of partsOf(text)) {
    if (!part.isValue && /^[A-Za-z][\w-]*$/.test(part.text)) {
      const prop = normalizeProperty(part.text);
      if (prop && !NO_SPLIT_PROPERTIES.has(cur.property)) {
        if (cur.property) {
          decls.push(cur);
          cur = {property: prop, parts: []};
        } else {
          cur.property = prop;
        }
        continue;
      }
      words.push(part.text);
    }
    cur.parts.push(part);
  }
  decls.push(cur);
  // A color word with no property in its declaration is part of a name search (`accent blue`), not a value.
  for (const d of decls) d.parts = demoteColorWords(d.parts, d.property, words);
  // `z-index 10`: a word in front of a value with no known property is an
  // unsupported property, not a name search and not a bare value.
  const skipped = [];
  const kept = [];
  for (const d of decls) {
    const word = !d.property && d.parts.some((p) => p.isValue) && d.parts.find((p) => !p.isValue && /^[A-Za-z][\w-]*$/.test(p.text));
    if (word) {
      skipped.push(word.text);
      words.splice(words.indexOf(word.text), 1);
    } else if (d.property || d.parts.some((p) => p.isValue)) {
      kept.push({...d, source: [d.property, ...d.parts.map((p) => p.text)].filter(Boolean).join(' ')});
    }
  }
  return {decls: kept, skipped, words};
}

/**
 * Split a free-form ask into declarations. Accepts CSS (`padding: 16px 24px;
 * color: #333`), React inline (`{ borderRadius: 8, color: '#333' }`), JSON,
 * several declarations on separate lines or arguments, or a bare value.
 */
export function parseTokenQuery(query) {
  const declarations = [];
  const skipped = [];
  const words = [];
  for (const segment of splitDeclarations(query)) {
    const r = parseDeclaration(segment);
    declarations.push(...r.decls);
    skipped.push(...r.skipped);
    words.push(...r.words);
  }
  return {declarations, skipped, words};
}

/**
 * `#rrggbb` for an opaque color, else null (a translucent color has no hex the foundry can place on a stop).
 * @param {{type: string, rgba: number[]}|null|undefined} value a parseCssValue result
 */
export function opaqueHex(value) {
  if (value?.type !== 'color' || value.rgba[3] !== 1) return null;
  return `#${value.rgba.slice(0, 3).map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

/** Does a free-form query hold a color value? Decided before the index is searched, so role mode knows whether to load the foundry. */
export function queryHasColor(query) {
  return parseTokenQuery(query).declarations.some((d) => d.parts.some((p) => p.isValue && parseCssValue(p.text)?.type === 'color'));
}

/** One value looked up against the index. A color with `roleOf` is not looked up by value: it is handed to roleOf. */
function matchValue(index, prop, raw, limit, roleOf) {
  const parsed = parseCssValue(raw);
  if (roleOf && parsed?.type === 'color') {
    return {property: prop, raw, value: parsed, exact: [], exactTotal: 0, nearest: [], responsive: [], role: roleOf(parsed, prop)};
  }
  const lengthish = prop && PROPERTY_KINDS[prop].some((k) => LENGTH_KINDS.has(k));
  // A unitless line-height is a multiplier; no token carries one.
  if (prop === 'line-height' && parsed?.type === 'number') {
    return {property: prop, raw, exact: [], exactTotal: 0, nearest: [], responsive: [], unparsed: true};
  }
  // React inline styles treat a bare number on a length property as px.
  const value = parsed?.type === 'number' && lengthish ? {type: 'length', px: parsed.n} : parsed;
  if (!value) return {property: prop, raw, exact: [], exactTotal: 0, nearest: [], responsive: [], unparsed: true};
  if (value.type === 'length' && value.px === 0) {
    return {property: prop, raw, value, exact: [], exactTotal: 0, nearest: [], responsive: [], literal: true};
  }
  // Tokens are all positive: a negative offset is a negated token, and a
  // negative size or padding is invalid CSS with nothing to match.
  if (value.type === 'length' && value.px < 0) {
    if (prop && !NEGATABLE.has(prop)) {
      return {property: prop, raw, value, exact: [], exactTotal: 0, nearest: [], responsive: [], invalid: true};
    }
    return {...matchValue(index, prop, raw.trim().replace(/^-/, ''), limit, roleOf), raw, negated: true};
  }

  const kinds = kindsForValue(value, prop ? PROPERTY_KINDS[prop] : null);
  const pool = index.filter((t) => kinds.includes(t.kind) && parsedToken(t)?.type === value.type);
  const byPref = (a, b) =>
    preference(a.token, prop) - preference(b.token, prop) ||
    a.token.name.length - b.token.name.length ||
    a.token.name.localeCompare(b.token.name);
  const isPublic = (s) => !STATE_VARIANT.test(s.token.name) && colorRole(s.token.name) !== 'chart';

  // A token whose value changes by viewport is never an exact or nearest match;
  // it is listed separately when any of its values equals the query.
  const same = (a, b) => (a.type === 'color' ? sameColor(a, b) : distance(a, b) < 0.5);
  const hitsAnyValue = (t) =>
    [t.value, ...t.responsive.map((r) => r.value)].some((v) => {
      const p = parseCssValue(v);
      return p?.type === value.type && same(value, p);
    });
  const responsiveAll = pool.filter((t) => t.responsive?.length && hitsAnyValue(t)).map((t) => ({token: t})).sort(byPref);
  const responsive = (responsiveAll.some(isPublic) ? responsiveAll.filter(isPublic) : responsiveAll).slice(0, limit).map((s) => s.token);

  const scored = pool.filter((t) => !t.responsive?.length).map((t) => ({token: t, same: same(value, parsedToken(t)), d: value.type === 'color' ? null : distance(value, parsedToken(t))}));

  // State variants and chart colors are component-internal; only offer them
  // when nothing else carries the value.
  const exactAll = scored.filter((s) => s.same).sort(byPref);
  const exactPublic = exactAll.filter(isPublic);
  const exact = exactPublic.length ? exactPublic : exactAll;
  if (exact.length) {
    return {property: prop, raw, value, exact: exact.slice(0, limit).map((s) => s.token), exactTotal: exact.length, nearest: [], responsive};
  }

  // A color with no exact match has no nearest one: how close two colors look is not a distance in sRGB.
  if (value.type === 'color') return {property: prop, raw, value, exact: [], exactTotal: 0, nearest: [], responsive, snap: false};

  // Nearest distinct values: the closest step below and above.
  const pub = scored.filter(isPublic);
  const candidates = pub.length ? pub : scored;
  const groups = new Map();
  for (const s of candidates) {
    const p = parsedToken(s.token);
    // Group by the parsed value, so `0.2s` and `0.20s` are one step.
    const key = String(Math.round(signedDelta(value, p) * 1000));
    if (!groups.has(key)) groups.set(key, {value: s.token.value, d: s.d, signed: signedDelta(value, p), tokens: []});
    groups.get(key).tokens.push(s);
  }
  const ordered = [...groups.values()].sort((a, b) => a.d - b.d);
  const below = ordered.find((g) => g.signed < 0);
  const above = ordered.find((g) => g.signed > 0);
  const picked = [below, above].filter(Boolean).sort((a, b) => a.d - b.d);
  const nearest = picked.map((g) => ({
    value: g.value,
    delta: g.signed,
    distance: g.d,
    tokens: g.tokens.sort(byPref).slice(0, Math.max(1, Math.ceil(limit / 2))).map((s) => s.token),
  }));
  return {property: prop, raw, value, exact: [], exactTotal: 0, nearest, responsive, snap: isSnappable(value, nearest[0])};
}

/** The token to write in place of a value, or null when it should stay literal. */
function chosenToken(m) {
  if (m.exact.length) return {token: m.exact[0], snapped: false};
  if (m.snap) return {token: m.nearest[0].tokens[0], snapped: true};
  return null;
}

/**
 * @param {{name: string, kind: string, value: string}[]} index
 * @param {string} query
 * @param {{limit?: number, colorRole?: (value: object, property: string|null) => object}} [opts]
 *   colorRole: role mode. A color is not ranked by value (a token for a color is chosen by its role, which a value does
 *   not say): its match carries `role: colorRole(value, property)` and no token. Omit it for the value lookup (`--by-value`).
 */
export function findTokens(index, query, {limit = 5, colorRole} = {}) {
  const {declarations, skipped, words} = parseTokenQuery(query);
  const valued = declarations.filter((d) => d.parts.some((p) => p.isValue));
  // `font` is a shorthand: its tokens are whole text styles, which no single part
  // matches. A query of only `font:` declarations lists them instead.
  const withValues = valued.every((d) => d.property === 'font') ? [] : valued;

  // No value to match: properties alone list their family; bare words search names.
  if (withValues.length === 0) {
    const props = [...new Set(declarations.map((d) => d.property).filter(Boolean))];
    if (props.length) {
      const families = props.map((property) => {
        const kinds = PROPERTY_KINDS[property];
        const hits = index
          .filter((t) => kinds.includes(t.kind) && !STATE_VARIANT.test(t.name))
          .sort((a, b) => preference(a, property) - preference(b, property) || a.name.localeCompare(b.name));
        return {property, total: hits.length, tokens: hits.slice(0, limit * 4)};
      });
      return {mode: 'family', families, skipped};
    }
    // Only unsupported properties were asked about: nothing to search by name.
    if (words.length === 0 && skipped.length) return {mode: 'value', declarations: [], matches: [], skipped};
    const needles = words.map((w) => w.toLowerCase());
    const hits = index
      .filter((t) => needles.every((n) => t.name.toLowerCase().includes(n)))
      .sort((a, b) => STATE_VARIANT.test(a.name) - STATE_VARIANT.test(b.name) || a.name.length - b.name.length);
    return {mode: 'name', words, total: hits.length, tokens: hits.slice(0, limit * 4), skipped};
  }

  const matches = [];
  const results = withValues.map((d, idx) => {
    // Repeated values (`padding: 16px 16px`) are looked up once per declaration.
    const cache = new Map();
    const notes = [];
    let replaced = 0;
    const out = d.parts.map((p) => {
      if (!p.isValue) return p.text;
      const key = p.text.toLowerCase();
      if (!cache.has(key)) {
        const m = {...matchValue(index, d.property, p.text, limit, colorRole), decl: idx};
        cache.set(key, m);
        matches.push(m);
      }
      const m = cache.get(key);
      const pick = chosenToken(m);
      if (pick) {
        replaced += 1;
        if (pick.snapped) notes.push(`was ${p.text}`);
        return m.negated ? `calc(-1 * var(${pick.token.name}))` : `var(${pick.token.name})`;
      }
      if (m.invalid) notes.push(`negative ${d.property} is invalid CSS`);
      else if (!m.literal && !m.unparsed && !m.role) notes.push(`no token for ${p.text}`);
      return p.text;
    });
    const css = d.property && replaced > 0 ? `${d.property}: ${out.join(' ')};${notes.length ? `  /* ${notes.join('; ')} */` : ''}` : null;
    return {index: idx, property: d.property, source: d.source, suggestion: css};
  });

  return {mode: 'value', declarations: results, matches, skipped};
}

function signedDelta(query, token) {
  if (query.type === 'length') return token.px - query.px;
  if (query.type === 'duration') return token.ms - query.ms;
  return token.n - query.n;
}

/** Every `--ld-*` custom property declared anywhere in `cssTexts`, sorted. */
export function collectTokenNames(cssTexts) {
  const names = new Set();
  for (const css of cssTexts) for (const m of css.matchAll(/(--ld-[\w-]+)\s*:/g)) names.add(m[1]);
  return [...names].sort();
}

const WEIGHT_WORDS = {
  thin: '100',
  hairline: '100',
  extralight: '200',
  light: '300',
  normal: '400',
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
  heavy: '900',
};

/** `font-weight-bold` → `[…, font, weight, 700]`; `space-050` → `[…, space, 50]`. */
function nameSegments(name) {
  const segs = name.toLowerCase().replace(/^--ld-/, '').split('-').filter(Boolean);
  return segs.map((s, i) => {
    if (/^\d+$/.test(s)) return String(Number(s));
    if (segs[i - 1] === 'weight' && WEIGHT_WORDS[s]) return WEIGHT_WORDS[s];
    return s;
  });
}

function levenshtein(a, b) {
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function segmentSimilarity(q, c) {
  if (q === c) return 1;
  if (Math.min(q.length, c.length) >= 3 && (c.includes(q) || q.includes(c))) return 0.75;
  const sim = 1 - levenshtein(q, c) / Math.max(q.length, c.length);
  return sim >= 0.5 ? sim * 0.7 : 0;
}

/** Tier/scale words say little about which token was meant; the rest of the name does. */
const segmentWeight = (s) => (s === 'primitive' || s === 'semantic' || s === 'scale' ? 0.3 : 1);
const totalWeight = (segs) => segs.reduce((n, s) => n + segmentWeight(s), 0);

/** 0–1: how well each query segment finds a counterpart, penalising extra segments either side. */
function nameSimilarity(qs, cs) {
  const used = new Set();
  let sum = 0;
  for (const q of qs) {
    let best = 0;
    let bestIdx = -1;
    cs.forEach((c, i) => {
      if (used.has(i)) return;
      const s = segmentSimilarity(q, c);
      if (s > best) [best, bestIdx] = [s, i];
    });
    if (bestIdx !== -1) used.add(bestIdx);
    sum += best * segmentWeight(q);
  }
  return sum / Math.max(totalWeight(qs), totalWeight(cs));
}

/** Real token names closest to a mistyped one, best first. */
export function suggestTokenNames(name, known, limit = 3) {
  const qs = nameSegments(name);
  const lower = name.toLowerCase();
  return known
    .map((k) => ({name: k, score: nameSimilarity(qs, nameSegments(k)), lev: levenshtein(lower, k.toLowerCase())}))
    .filter((s) => s.score >= 0.5)
    .sort((a, b) => b.score - a.score || a.lev - b.lev || a.name.length - b.name.length)
    .slice(0, limit)
    .map((s) => s.name);
}

/**
 * Design-system tokens only. Component-local custom properties
 * (`--ld-button-gap`) are declared by their own CSS and are not checked.
 * Names cut short by interpolation (`--ld-…-categorical-${i}`) never match.
 */
const SYSTEM_TOKEN_USE = /--ld-(?:primitive|semantic)-[\w-]*\w(?![\w-]|\s*:|\$\{)/g;

/**
 * Every system-token reference in `files` that is not a real token.
 *
 * @param {string[]} known every declared token name (tokens.json `names`)
 * @param {{path: string, text: string}[]} files
 * @returns {{checked: number, unknown: {file: string, line: number, column: number, name: string, suggestions: string[]}[]}}
 */
export function checkTokenUsages(known, files) {
  const knownSet = new Set(known);
  // A file may declare its own override; that name then resolves.
  for (const f of files) for (const m of f.text.matchAll(/(--ld-[\w-]+)\s*:/g)) knownSet.add(m[1]);

  const suggestions = new Map();
  const unknown = [];
  let checked = 0;
  for (const f of files) {
    const lineStarts = [0];
    for (let i = 0; i < f.text.length; i += 1) if (f.text[i] === '\n') lineStarts.push(i + 1);
    for (const m of f.text.matchAll(SYSTEM_TOKEN_USE)) {
      checked += 1;
      const name = m[0];
      if (knownSet.has(name)) continue;
      if (!suggestions.has(name)) suggestions.set(name, suggestTokenNames(name, known));
      let line = lineStarts.length - 1;
      while (lineStarts[line] > m.index) line -= 1;
      unknown.push({file: f.path, line: line + 1, column: m.index - lineStarts[line] + 1, name, suggestions: suggestions.get(name)});
    }
  }
  return {checked, unknown};
}

/**
 * Whether the nearest step is close enough to replace the value. A 7px radius
 * should become 8px; a 320px width should not become 80px.
 */
function isSnappable(value, best) {
  if (!best) return false;
  const base = value.type === 'length' ? value.px : value.type === 'duration' ? value.ms : value.n;
  const floor = value.type === 'length' ? 4 : value.type === 'duration' ? 100 : 0;
  return Math.abs(best.delta) <= Math.max(floor, Math.abs(base) * 0.25);
}
