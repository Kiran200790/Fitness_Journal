/**
 * The color a declaration already has, read as the designer's intent, used only among tokens the role accepts.
 *
 * Choosing by role alone answers "which role and state", not "which emphasis": an error banner's background is
 * `fill-negative` by role, though the design wrote the light `fill-negative-subtle`. Both pass the role check, so the
 * role pick alone would silently change the color on screen. So, when a declaration has one written color (an opaque
 * hex, or a primitive color token), the tokens with exactly that LD4 color are judged with `checkDeclaration`:
 *
 * - exactly one is accepted for this declaration: it is the token (the role's own pick, or the gap, gave way to it);
 * - otherwise the role's answer stands, and `colour` says what the written color was and which accepted tokens keep it,
 *   so a renderer can tell the agent to ask before the color changes.
 *
 * The value never ranks tokens on its own: a token is only ever one the foundry's own check accepts here.
 */

import {buildInput} from './input.mjs';

const ROLE_CHECKS = new Set(['design.color-role', 'design.state']);
/** Parts that paint the same place: a background is a fill, a surface or a background; a line is a border or a separator. */
const SLOT = Object.freeze({fill: 'area', surface: 'area', background: 'area', scrim: 'area', border: 'line', separator: 'line', indicator: 'line'});
const MAX_CANDIDATES = 16;
const HEX = /#([0-9a-f]{3}|[0-9a-f]{6})\b/gi;
const PRIMITIVE = /var\(\s*(--ld-primitive-color-[\w-]+)\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g;
const SEMANTIC_VAR = /var\(\s*--ld-semantic-[\w-]+\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g;

/** `#abc` → `#aabbcc`, lower case; anything else null. */
export function normalHex(raw) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(raw ?? '').trim());
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`;
}

/** The LD4 theme in light, the theme a component is judged in: the first of loadDesignData's `checkedThemes`. */
const ld4Of = (data) => data?.checkedThemes?.[0];

/** 'clear' or 'translucent' when LD4 declares `token` with an alpha value (data.alpha), else undefined. */
const ld4Alpha = (data, token) => data?.alpha?.[ld4Of(data)]?.[token];

/** `token`'s LD4 hex, or null. */
const ld4Hex = (data, token) => normalHex(data?.themes?.[ld4Of(data)]?.[token]);

/** The colors written in `text`: its hex literals and its primitive color tokens' LD4 (else default) values. */
function coloursIn(text, data) {
  const primitives = [...text.matchAll(PRIMITIVE)].map((m) => m[1]);
  const literals = [...text.replace(PRIMITIVE, '').matchAll(HEX)].map((m) => normalHex(m[0]));
  return [...literals, ...primitives.map((p) => ld4Hex(data, p) ?? normalHex(data?.themes?.default?.[p]))];
}

/**
 * The one color written in `value` (a hex literal, or a primitive color token's LD4 value), else null. A color
 * outside every semantic var() is the written one; when there is none, the one color the semantic var()s fall back
 * to is (`var(--ld-semantic-color-background, #ffffff)` was written as white).
 */
export function writtenColour(value, data) {
  const plain = String(value ?? '').replace(/url\([^)]*\)/gi, '');
  const outside = coloursIn(plain.replace(SEMANTIC_VAR, ' '), data);
  const fallbacks = outside.length ? [] : [...plain.matchAll(SEMANTIC_VAR)].flatMap((m) => coloursIn(m[0].slice(m[0].indexOf(',') + 1 || m[0].length), data));
  const colours = outside.length ? outside : fallbacks;
  return colours.length === 1 && colours[0] ? colours[0] : null;
}

/**
 * Every color `token` has in the themes a written color is matched in: LD4 and the `:root` defaults (the values an app
 * shows before LD4 is its theme, and the values a design hand-off carries today). None for a token LD4 sets transparent
 * or translucent: in LD4 it shows what is behind it, never the opaque color its `:root` default has.
 */
const valuesOf = (data, token) => (ld4Alpha(data, token)
  ? []
  : [...new Set([ld4Hex(data, token), normalHex(data?.themes?.default?.[token])].filter(Boolean))]);

const byHexCache = new WeakMap();
/** The semantic color tokens of `data` by each of their intent-theme hexes, in tokenNames order. */
function tokensByHex(data) {
  if (!byHexCache.has(data)) {
    const map = new Map();
    for (const name of data.tokenNames ?? []) {
      if (!name.startsWith('--ld-semantic-color-')) continue;
      for (const hex of valuesOf(data, name)) map.set(hex, [...(map.get(hex) ?? []), name]);
    }
    byHexCache.set(data, map);
  }
  return byHexCache.get(data);
}

/**
 * The written color and the tokens of that color the role accepts here, or null when nothing is written.
 * A candidate also paints the same place as the role's tuple (when the foundry's `roleOfToken` can read it: a fill,
 * surface or background; a border or separator; a text; an icon), so an elevation or a text token of the same color is
 * never offered as this fill. Its state is left to checkDeclaration, which judges it.
 * @param {{decl: object|null, rule: object, index: number, rules: object[], property: string, data: object,
 *   component: string|null, answers?: object, check: Function, tuple?: object|null, roleOf?: Function}} args
 *   `check` is the foundry's checkDeclaration; `roleOf` its roleOfToken
 * @returns {{written: string, matching: string[]}|null}
 */
export function colourIntent({decl, rule, index, rules, property, data, component, answers = {}, check, tuple = null, roleOf = null}) {
  if (!decl || typeof check !== 'function') return null;
  const written = writtenColour(decl.value, data);
  if (!written) return null;
  const sameSlot = (name) => {
    if (!tuple?.part || typeof roleOf !== 'function') return true;
    const t = roleOf(name);
    return Boolean(t?.part) && (SLOT[t.part] ?? t.part) === (SLOT[tuple.part] ?? tuple.part);
  };
  const candidates = (tokensByHex(data).get(written) ?? []).filter(sameSlot).slice(0, MAX_CANDIDATES);
  const input = buildInput({component, rule, index, rules, property, data, intent: null, answers});
  const accepted = (token) => {
    try {
      return !check({...input, value: `var(${token})`}).findings.some((f) => ROLE_CHECKS.has(f.check) && f.severity !== 'info' && !f.kind);
    } catch {
      return false;
    }
  };
  return {written, matching: candidates.filter(accepted)};
}

/**
 * True when `token` shows `hex` in both the `:root` defaults and LD4 (where LD4 does not set the token, its default
 * shows there). A match in one alone changes the color in the other, so it does not keep it. A token LD4 sets
 * transparent or translucent is set there, so it never keeps an opaque color. LD4 Dark is not compared: a written
 * literal does not change in Dark either.
 */
export const keepsColour = (data, token, hex) => {
  if (!token || !hex || ld4Alpha(data, token)) return false;
  const root = normalHex(data?.themes?.default?.[token]);
  return root === hex && (ld4Hex(data, token) ?? root) === hex;
};

/**
 * Theme names that are not a brand an app picks: the defaults, LD4 and its modes, overlays, illustration sets, and a
 * brand in a mode (`Walmart (dark)`: the foundry keys each named theme in each mode a bare `[data-ld-mode]` block adds).
 */
const NOT_A_BRAND = /^(?:default|LD4(?: .*)?|Wireframe|agent:.*|ld-illustration:.*|.+ \((?:dark|light)\))$/;

/**
 * The brands (theme names) whose color for `token` differs from its `:root` default, `{name: '#rrggbb'}`. A brand that
 * does not set the token shows the default, so it is left out; so is one that sets it with an alpha value.
 */
export function brandColours(data, token) {
  const root = normalHex(data?.themes?.default?.[token]);
  const out = {};
  if (!token || !root) return out;
  for (const [name, values] of Object.entries(data?.themes ?? {})) {
    if (NOT_A_BRAND.test(name)) continue;
    const hex = normalHex(values?.[token]);
    if (hex && hex !== root) out[name] = hex;
  }
  return out;
}

/**
 * What a renderer names as "the color it shows": the LD4 hex of a token, `transparent` or `translucent` where LD4 sets
 * it with an alpha value, else its default hex, or null.
 */
export const valueOf = (data, token) => {
  const ld4 = ld4Hex(data, token);
  if (ld4) return ld4;
  const alpha = ld4Alpha(data, token);
  if (alpha) return alpha === 'clear' ? 'transparent' : 'translucent';
  return normalHex(data?.themes?.default?.[token]);
};
