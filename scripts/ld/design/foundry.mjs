/**
 * The one import point for ld-foundry, the published `@walmart/ld-foundry`
 * package. Nothing else imports it: an upgrade changes FOUNDRY_PIN here and the
 * matching pins in package.json, scaffold/package.json and package-lock.json
 * (foundry.test.mjs keeps the four in step).
 *
 * cli/ld stays dependency-free: the package is a devDependency of ld-kit and of
 * scaffolded apps, and only the opt-in design check and role mode load it. A
 * module that does not need the foundry never imports this file (`ld search`
 * does not); callers that do need it import it dynamically.
 *
 * This file never throws at load. Whatever goes wrong becomes a status and a
 * reason, and the functions below are then undefined:
 *   missing  the package is not installed
 *   broken   it is installed but does not load, or is not a foundry release
 *   too-old  it loads but has no `chooseToken` (a release before 0.11.0)
 *   off      the project has not opted in, or LD_FOUNDRY_OFF is set (switch.mjs): the package is not even imported
 * Nothing here prints: notes go to the command's own output (FOUNDRY_NOTE).
 *
 * Only the foundry entry is called. Never copy a threshold out of the release:
 * call the function and quote its answer.
 */

import {createRequire} from 'node:module';

import {foundryMode} from './switch.mjs';

export const FOUNDRY_PACKAGE = '@walmart/ld-foundry';
/** The release ld-kit pins and KIT_POLICY was measured against. */
export const FOUNDRY_PIN = '0.18.0';

/** The first release with `chooseToken`: older ones cannot choose a token by role. */
const FIRST_CHOOSING_RELEASE = '0.11.0';
/**
 * The first release that can judge the kit's LD4 theme as data.mjs sends it: `themesFromCss` reads `{cascade: true}` (since
 * 0.17.0; an older one reads each theme block alone, so the dark mode, a block of only what dark changes, would be judged
 * without its base), and `checkStylesheet` passes `checkedThemes` on (since 0.18.0; an older one judges only themes named
 * `LD4` and `LD4 Dark`, else every theme given). No export tells them apart, so the version does.
 */
export const FIRST_SUPPORTED_RELEASE = '0.18.0';
// `checkStylesheet` (the whole-stylesheet call) is not required to load: a release without it still loads, and the adapter
// says "not checked" (design/contract/adapter.mjs) rather than refusing to start.
/** The names the design check calls; a release without them is not usable at all. */
const REQUIRED = ['checkDeclaration', 'themesFromCss', 'tokenNamesFromCss'];

const installLine = () => `npm install --save-dev --save-exact ${FOUNDRY_PACKAGE}@${FOUNDRY_PIN}`;

/** `x.y.z` as three numbers (a pre-release tag ignored), or null when it is not one. */
const releaseParts = (version) => {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version ?? ''));
  return m ? m.slice(1).map(Number) : null;
};

/**
 * Why a release cannot judge the LD4 theme as data.mjs sends it (it is older than FIRST_SUPPORTED_RELEASE), or null when
 * it can or its version is not known (then nothing says it is older).
 * @param {string} version
 * @returns {string|null}
 */
export function releaseProblem(version) {
  const have = releaseParts(version);
  const need = releaseParts(FIRST_SUPPORTED_RELEASE);
  if (!have) return null;
  const i = have.findIndex((n, k) => n !== need[k]);
  if (i < 0 || have[i] > need[i]) return null;
  return `${FOUNDRY_PACKAGE} ${version} cannot be told which themes to judge, so it would not judge the LD4 theme in light and dark under its own name: ld-kit needs ${FIRST_SUPPORTED_RELEASE} or newer; \`${installLine()}\` installs ${FOUNDRY_PIN}`;
}

/** True only when the package itself cannot be found, not when something it imports cannot. */
const isMissing = (err) =>
  (err?.code === 'ERR_MODULE_NOT_FOUND' || err?.code === 'MODULE_NOT_FOUND') && String(err.message).includes(`Cannot find package '${FOUNDRY_PACKAGE}'`);

/** One short line of an error, for a reason that a report prints. */
function oneLine(err) {
  const text = String(err?.message ?? err).split('\n')[0].trim();
  return `${err?.code ?? err?.name ?? 'Error'}: ${text.length > 160 ? `${text.slice(0, 157)}...` : text}`;
}

/** The installed package's version, or null when its package.json cannot be read. */
function installedVersion() {
  try {
    const {version} = createRequire(import.meta.url)(`${FOUNDRY_PACKAGE}/package.json`);
    return typeof version === 'string' && version ? version : null;
  } catch {
    return null;
  }
}

/**
 * @typedef {{status: 'ok'|'missing'|'broken'|'too-old'|'off', mod: object, version: string, reason: string|null, loaded: boolean}} Release
 * `loaded`: a release was imported, so its version and family table are known.
 */

/** @returns {Promise<Release>} */
async function importRelease() {
  const none = (status, reason, version = FOUNDRY_PIN) => ({status, mod: {}, version, reason, loaded: false});
  const mode = foundryMode();
  if (!mode.on) return none('off', mode.reason);
  let mod;
  try {
    mod = await import(FOUNDRY_PACKAGE);
  } catch (err) {
    if (isMissing(err)) return none('missing', `${FOUNDRY_PACKAGE} is not installed; \`${installLine()}\` adds it`);
    return none('broken', `${FOUNDRY_PACKAGE} is installed but does not load (${oneLine(err)}); \`${installLine()}\` replaces it`, installedVersion() ?? FOUNDRY_PIN);
  }
  const version = installedVersion() ?? 'unknown';
  const loaded = {mod, version, loaded: true};
  if (typeof mod.chooseToken !== 'function') {
    if (typeof mod.checkDeclaration === 'function') {
      return {...loaded, status: 'too-old', reason: `${FOUNDRY_PACKAGE} ${version} has no chooseToken, so it cannot choose a token by role: ld-kit needs ${FIRST_CHOOSING_RELEASE} or newer; \`${installLine()}\` installs ${FOUNDRY_PIN}`};
    }
    return {...loaded, status: 'broken', mod: {}, reason: `${FOUNDRY_PACKAGE} ${version} exports neither chooseToken nor checkDeclaration, so it is not an ld-foundry release; \`${installLine()}\` replaces it`};
  }
  const absent = REQUIRED.filter((name) => typeof mod[name] !== 'function');
  if (absent.length) {
    return {...loaded, status: 'broken', mod: {}, reason: `${FOUNDRY_PACKAGE} ${version} does not export ${absent.join(', ')}; \`${installLine()}\` replaces it`};
  }
  return {...loaded, status: 'ok', reason: null};
}

const release = await importRelease();

/** The installed release (FOUNDRY_PIN when no release was loaded and its version is not known). */
export const FOUNDRY_VERSION = release.version;
/** How the release loaded: 'ok' | 'missing' | 'broken' | 'too-old' (no chooseToken) | 'off' (not opted in, or LD_FOUNDRY_OFF). */
export const FOUNDRY_STATUS = release.status;
/** Why the status is not `ok` (what is wrong and the command that fixes it, as a fact), else null. */
export const FOUNDRY_REASON = release.reason;
/**
 * An alias of FOUNDRY_REASON, kept so existing imports keep working. Despite the name it also holds the
 * broken, too-old and off reasons, not only "missing"; new code uses FOUNDRY_REASON.
 */
export const FOUNDRY_MISSING = FOUNDRY_REASON;
/** One line when the installed release differs from FOUNDRY_PIN (results may differ from what KIT_POLICY was measured on), else null. */
export const FOUNDRY_NOTE = release.status === 'ok' && release.version !== FOUNDRY_PIN
  ? `ld-foundry ${release.version} is installed but ld-kit is pinned to ${FOUNDRY_PIN}: findings may differ from the measured ones; \`${installLine()}\` installs ${FOUNDRY_PIN}`
  : null;
export const {
  checkDeclaration, checkStylesheet, chooseToken, roleFromCss, roleOfToken, themesFromCss, themeAlphaOf, tokenNamesFromCss, tokensOnStop,
  spaceScaleFromCss, radiusScaleFromCss, borderWidthScaleFromCss, breakpointScaleFromCss, restSelectorOf, summarizeAnswers, findingText, actionOf, checkProfile, ANSWER_PARAMS, THEMES,
  TEXT_USE_BY_COMPONENT, ROLE_KINDS, TOKEN_ROLES, FAMILY_BY_COMPONENT_SOURCE, RULES,
} = release.mod;

/**
 * The `foundry` field of a ChooseResult (contract.mjs FoundryInfo), or null
 * when no release was loaded (missing, off, or broken before it loaded).
 * `pinned` is false when the installed version differs from FOUNDRY_PIN.
 * @returns {{version: string, pinned: boolean, familySource: string|null}|null}
 */
export function foundryInfo() {
  if (!release.loaded) return null;
  return {version: FOUNDRY_VERSION, pinned: FOUNDRY_VERSION === FOUNDRY_PIN, familySource: FAMILY_BY_COMPONENT_SOURCE?.commit ?? null};
}
