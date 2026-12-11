/**
 * The input of one `checkStylesheet` call: the stylesheet and what the CLI knows about it, plus everything the foundry
 * must be told about the kit, because it assumes none of it (tokens live in a database and change).
 *
 * Nothing here is hard-coded. The kit's data is `loadDesignData`'s (design/data.mjs), read at each call from the project's
 * own theme, motion and registry files, or from the installed kit in an app: the themes, the token names (with the font
 * and elevation tokens, which are in base.css and ld4.css, and the motion intents), the space, radius, border-width and
 * breakpoint scales, and the component names. `visuallyHidden`, `grid` and `rtl` are not sent, nor a component's
 * `provides` (`{name, provides: ['visually-hidden']}`): the kit has `VisuallyHidden` and `Grid` components, but
 * no hand-authored data that names either as the one to use (the registry, components.json, is generated from the
 * components' source and has no such field), and the kit is not RTL-checked. A part the kit does not give is left out of the input, so the foundry says that
 * dimension was not judged, which is true, instead of judging against a default. The recorded answers are the store's
 * (adapter.mjs `answersForContract`).
 *
 * Pure: it reads nothing itself and imports no foundry code.
 */

import {answersForContract} from './adapter.mjs';

/**
 * @param {{
 *   data: {supported: true, themes: object, checkedThemes?: readonly string[], stylesheetTokenNames?: string[], tokenNames?: string[], spaceTokens?: object[]|null,
 *          radiusTokens?: object[]|null, borderWidthTokens?: object[]|null, breakpointTokens?: object[]|null, components?: string[]|null},
 *   css: string, file: string, component?: string|null, intent?: string|null, changedLines?: number[]|null,
 *   store?: {answers?: object[]}|null, options?: {deadlineMs?: number}
 * }} args  `data` is a supported `loadDesignData` result
 * @returns {import('./types.mjs').StylesheetInput}
 */
export function stylesheetInput({data, css, file, component = null, intent = null, changedLines = null, store = null, options}) {
  const given = {css, file, component, themes: data.themes, tokenNames: data.stylesheetTokenNames ?? data.tokenNames};
  if (Array.isArray(data.checkedThemes)) given.checkedThemes = [...data.checkedThemes];
  if (typeof intent === 'string') given.intent = intent;
  if (Array.isArray(changedLines)) given.changedLines = changedLines;
  for (const scale of ['spaceTokens', 'radiusTokens', 'borderWidthTokens', 'breakpointTokens', 'components']) {
    if (Array.isArray(data[scale])) given[scale] = data[scale];
  }
  const answers = answersForContract(store, file);
  if (answers.length) given.answers = answers;
  if (options) given.options = options;
  return given;
}
