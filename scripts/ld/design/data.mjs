/**
 * The token data ld-foundry judges against: the theme stylesheets under
 * src/themes, read once per run and handed to every call. Without the LD4
 * theme in light and dark (with its page color and primitives) the data is
 * reported as unsupported, and nothing is judged.
 *
 * The LD4 theme is `LD4 Walmart US`, in two modes (ld-kit 9.1): its blocks set
 * only what it changes over LD Base, whose light tokens are `:root` and dark
 * ones `[data-ld-mode="dark"]` (dark.css). Each mode is judged as the page shows
 * it: the foundry cascades the layers (`themesFromCss(css, {cascade: true})`)
 * and keys the two modes `LD4 Walmart US` and `LD4 Walmart US (dark)`. Those two
 * are `checkedThemes`, the themes every checkDeclaration and checkStylesheet
 * call judges. A kit before 9.1 has whole
 * `LD4` and `LD4 Dark` blocks instead, and those two are judged.
 *
 * Two things the foundry is given, and why they differ:
 * - `themes` comes from every theme file index.css imports, so a var() fallback
 *   is drift only when it matches none of them;
 * - `tokenNames`, the names a token may be chosen from or checked against,
 *   comes from LD4 and the `:root` defaults only (ld4.css and base.css). A name
 *   that only another brand's theme or an agent overlay declares is not a name
 *   an LD4 component may use.
 *
 * Parsing the themes costs tens of milliseconds, so it happens once per process
 * for the same CSS text, however many times loadDesignData is called.
 */

import {
  FOUNDRY_REASON, FOUNDRY_STATUS, FOUNDRY_VERSION, borderWidthScaleFromCss, breakpointScaleFromCss, radiusScaleFromCss, releaseProblem, spaceScaleFromCss, themeAlphaOf, themesFromCss, tokenNamesFromCss,
} from './foundry.mjs';
import {COMPONENTS_DIR, COMPONENTS_FILE} from './project.mjs';

export const THEMES_DIR = 'src/themes';
export const THEMES_INDEX = `${THEMES_DIR}/index.css`;
export const LD4_CSS = `${THEMES_DIR}/ld4.css`;
export const BASE_CSS = `${THEMES_DIR}/base.css`;
/** The motion intents (`--ld-semantic-motion-*`) live here, not in a theme file. */
export const MOTION_CSS = 'src/motion/motion-tokens.css';
/** Where the component registry is when a project does not carry it at its root: the ld-kit repo builds it here. */
const REPO_COMPONENTS_FILE = `living-design/${COMPONENTS_FILE}`;
/**
 * The themes judged, light then dark: the LD4 theme's two modes as the foundry keys them (ld-kit 9.1 and later), else the
 * whole `LD4` and `LD4 Dark` blocks of an older kit. Every other theme is sent too, so a var() fallback is drift only when
 * it matches none of them.
 */
export const LD4_THEMES = Object.freeze(['LD4 Walmart US', 'LD4 Walmart US (dark)']);
const LEGACY_LD4_THEMES = Object.freeze(['LD4', 'LD4 Dark']);
const PAGE = '--ld-semantic-color-background';
const PRIMITIVE = '--ld-primitive-color-';

/** The theme stylesheets in cascade order: the `./x.css` imports of src/themes/index.css, else base.css then ld4.css. */
export function themeFiles(read) {
  const index = read(THEMES_INDEX) ?? '';
  const files = [...index.matchAll(/@import\s+(?:url\()?\s*['"]\.\/([\w.-]+\.css)['"]/g)].map((m) => `${THEMES_DIR}/${m[1]}`);
  return files.length ? files : [BASE_CSS, LD4_CSS];
}

/** Parsed results by the CSS text they came from: a hook or a CLI run asks for the same data more than once. */
const PARSED = new Map();
const PARSED_MAX = 4;

function parsedOnce(kind, key, parse) {
  const id = `${kind}\0${key}`;
  if (!PARSED.has(id)) {
    if (PARSED.size >= PARSED_MAX) PARSED.delete(PARSED.keys().next().value);
    PARSED.set(id, parse());
  }
  return PARSED.get(id);
}

/** The names LD4 and the `:root` defaults declare: the order ld4.css, then base.css, each name once. */
function tokenNamesOf(ld4Css, baseCss) {
  return [...new Set([...tokenNamesFromCss(ld4Css), ...tokenNamesFromCss(baseCss)])];
}

/**
 * The kit's component names, for the reuse check and `checkProfile`: the folders of `src/components` (the kit's own, or
 * the installed kit's in an app) and the registry's `components` category (the parts a component is made of, such as
 * AccordionItem). The registry alone leaves out components it has no entry for, so it is not the list. Null when neither
 * can be read, so reuse is not judged rather than judged against a list that is not the kit's.
 * @param {((path: string) => string|null) & {list?: (dir: string) => string[]|null}} read
 * @returns {string[]|null}
 */
export function componentNamesOf(read) {
  const names = new Set(typeof read.list === 'function' ? read.list(COMPONENTS_DIR) ?? [] : []);
  const text = read(COMPONENTS_FILE) ?? read(REPO_COMPONENTS_FILE);
  if (typeof text === 'string') {
    try {
      const entries = JSON.parse(text)?.components;
      for (const e of Array.isArray(entries) ? entries : []) if (e?.category === 'components' && typeof e.name === 'string') names.add(e.name);
    } catch {
      // An unreadable registry adds nothing; the folders still name the components.
    }
  }
  return names.size ? [...names] : null;
}

/**
 * Token data for the foundry, read once per run.
 *
 * `themes` holds opaque `#RRGGBB` values only. `alpha` lists the tokens each theme declares transparent (`clear`) or
 * translucent (the foundry's themeAlphaOf; `{}` on a release without it), so a token LD4 sets to `rgba(…, 0)` is not
 * read as one LD4 does not set, which would give it the `:root` color.
 * `checkedThemes` is light then dark, so `checkedThemes[0]` is the theme a component is judged in.
 * A release older than FIRST_SUPPORTED_RELEASE is unsupported too (foundry.mjs `releaseProblem`).
 * @param {(path: string) => string|null} read repo-relative reader
 * @param {{version?: string}} [opts]  `version`: the installed release (for tests)
 * @returns {{supported: true, version: string, themes: object, alpha: Record<string, Record<string, 'clear'|'translucent'>>, tokenNames: string[], checkedThemes: readonly string[], stylesheetTokenNames: string[], spaceTokens: object[]|null, radiusTokens: object[]|null, borderWidthTokens: object[]|null, breakpointTokens: object[]|null, components: string[]|null} | {supported: false, version: string, reason: string}}
 */
export function loadDesignData(read, {version = FOUNDRY_VERSION} = {}) {
  if (FOUNDRY_STATUS !== 'ok') return {supported: false, version, reason: FOUNDRY_REASON};
  const old = releaseProblem(version);
  if (old) return {supported: false, version, reason: old};
  const css = themeFiles(read).map((file) => read(file) ?? '').join('\n');
  const ld4 = read(LD4_CSS);
  if (!ld4) return {supported: false, version, reason: `${LD4_CSS} not found: role checks need the LD4 themes`};
  const themes = parsedOnce('themes', css, () => themesFromCss(css, {cascade: true}));
  const checkedThemes = LD4_THEMES.every((n) => themes[n]) ? LD4_THEMES : LEGACY_LD4_THEMES;
  for (const name of checkedThemes) {
    const values = themes[name];
    if (!values) return {supported: false, version, reason: `${LD4_CSS} has no [data-ld-theme="${LD4_THEMES[0]}"] block in light and dark (nor an older [data-ld-theme="${name}"] one)`};
    if (!values[PAGE]) return {supported: false, version, reason: `${name} does not set ${PAGE}`};
    if (!Object.keys(values).some((k) => k.startsWith(PRIMITIVE))) {
      return {supported: false, version, reason: `${name} declares no primitives; its colors cannot be classified`};
    }
  }
  const base = read(BASE_CSS) ?? '';
  // A copy each call: the parsed list is shared, and a caller may sort or reverse what it is given.
  const tokenNames = [...parsedOnce('names', `${ld4}\0${base}`, () => tokenNamesOf(ld4, base))];
  // Not cached here: the foundry keeps it with `themes` and returns a small copy, and a third cache entry per theme text
  // would evict the first text's parse (PARSED_MAX).
  const alpha = typeof themeAlphaOf === 'function' ? themeAlphaOf(themes) : {};
  return {supported: true, version, themes, alpha, tokenNames, checkedThemes, ...kitInputs(read, css, tokenNames)};
}

/**
 * What `checkStylesheet` is given besides the themes, all read from the kit at this call and none assumed (tokens live in a
 * database and change). The scales are read from the same theme CSS the themes are; a release without a reader gives no
 * scale, and that dimension is then not judged.
 * - `stylesheetTokenNames`: `tokenNames` (LD4 and the `:root` defaults: the font and elevation tokens are in them) and the
 *   motion intents, which live in src/motion/motion-tokens.css;
 * - `spaceTokens`, `radiusTokens`, `borderWidthTokens`, `breakpointTokens`: the scales, as `{name, px}` (the breakpoints
 *   are in base.css; a release before 0.15.0 has no reader, and media query widths are then not judged);
 * - `components`: the kit's component names, or null when the registry is not readable (reuse is then not judged).
 */
function kitInputs(read, css, tokenNames) {
  const scale = (fn) => (typeof fn === 'function' ? fn(css) : null);
  const motion = read(MOTION_CSS);
  return {
    stylesheetTokenNames: typeof motion === 'string' ? [...new Set([...tokenNames, ...tokenNamesFromCss(motion)])] : [...tokenNames],
    spaceTokens: scale(spaceScaleFromCss),
    radiusTokens: scale(radiusScaleFromCss),
    borderWidthTokens: scale(borderWidthScaleFromCss),
    breakpointTokens: scale(breakpointScaleFromCss),
    components: componentNamesOf(read),
  };
}
