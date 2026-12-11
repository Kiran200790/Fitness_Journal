/**
 * The `doctor` rows for ld-foundry: whether the kit still has every name the foundry's rules depend on.
 *
 * ld-foundry's rules name tokens (the focus ring, the page every surface sits on, the families of the token grammar),
 * components (the family table, the reuse check) and themes. Tokens live in a database and change, so a rename in the kit
 * can leave a rule with nothing to apply. `checkProfile` compares the two at the kit's current version, and this lists
 * what it finds missing. Read at each call from the same files the design check reads (design/data.mjs).
 *
 * Opted out, there are no rows and the package is never imported.
 * Imported by `doctor` only.
 */

import {foundryMode, useProject} from './design/switch.mjs';
import {themeReader} from './design/project.mjs';

/** How many missing names one row spells out; the rest are counted. */
const SPELLED = 5;

/** One name the rules depend on, as a fact: `<area> <name> (<what uses it>)`. */
const spell = ({area, name, usedFor}) => `${area} ${name} (${usedFor})`;

/**
 * @param {string} root  the project root
 * @returns {Promise<Array<[string, boolean|'warn', string]>>}  `doctor` rows: name, ok (false fails the run), detail
 */
export async function foundryChecks(root) {
  useProject(root);
  if (!foundryMode({root}).on) return [];
  const foundry = await import('./design/foundry.mjs');
  if (foundry.FOUNDRY_STATUS !== 'ok') return [['ld-foundry', 'warn', foundry.FOUNDRY_REASON ?? `not usable (${foundry.FOUNDRY_STATUS})`]];
  const rows = [['ld-foundry', foundry.FOUNDRY_VERSION === foundry.FOUNDRY_PIN ? true : 'warn', foundry.FOUNDRY_NOTE ?? `${foundry.FOUNDRY_VERSION} is loaded (the pin)`]];
  if (typeof foundry.checkProfile !== 'function') return [...rows, ['ld-foundry profile', 'warn', `${foundry.FOUNDRY_VERSION} has no checkProfile, so the kit's names are not compared`]];
  const {loadDesignData} = await import('./design/data.mjs');
  const data = loadDesignData(themeReader(root));
  if (!data.supported) return [...rows, ['ld-foundry profile', 'warn', `not compared: ${data.reason}`]];
  const profile = foundry.checkProfile({
    tokenNames: data.stylesheetTokenNames,
    components: data.components ?? undefined,
    themes: Object.keys(data.themes),
  });
  const compared = profile.compared.join(', ');
  // checkProfile asks for the themes the foundry judges when it is not told which (its THEMES.checked: `LD4`, `LD4 Dark`).
  // Every checkStylesheet and checkDeclaration call names its themes (`checkedThemes`), and a supported load has them
  // all, so a default the kit does not have is not missing.
  const defaults = new Set(foundry.THEMES?.checked ?? []);
  const missing = profile.missing.filter((x) => !(x.area === 'theme' && defaults.has(x.name)));
  if (!missing.length) {
    return [...rows, ['ld-foundry profile', true, `every name the rules depend on is in the kit (compared: ${compared}; themes judged: ${data.checkedThemes.join(', ')})`]];
  }
  const named = missing.slice(0, SPELLED).map(spell).join('; ');
  const more = missing.length > SPELLED ? `; ${missing.length - SPELLED} more` : '';
  return [...rows, ['ld-foundry profile', false, `${missing.length} name${missing.length === 1 ? '' : 's'} the rules depend on, not in the kit: ${named}${more}`]];
}
