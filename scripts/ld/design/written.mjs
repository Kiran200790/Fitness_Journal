/**
 * The check of a semantic color token already written (route.mjs route 'check'), shared by `design.prescribed`
 * (prescribe.mjs) and `token --for` (choose.mjs): `checkDeclaration` reads the token's role and state from the token
 * itself, so it is never re-chosen. Apart from route.mjs because it loads the foundry; route.mjs stays light enough for
 * the prompt hook.
 */

import {designCheck} from './adapter.mjs';
import {namesOf} from './route.mjs';

/**
 * Check the written semantic tokens of some declarations: one `designCheck` over their lines, and per declaration every
 * finding the foundry has for it, else none. A page-surface token gets no role finding (checkDeclaration does not judge
 * the role of a background, surface or scrim), so it is accepted as written unless the foundry finds something else.
 * @param {{file: string, text: string, data: object, intent?: string|null, component?: string|null,
 *   entries: Array<{rule: object, decl: object, span: [number, number]}>, unverified?: boolean}} args
 *   `unverified`: a wrong part counts too.
 * @returns {Array<{entry: object, problems: Array<{kind: 'wrong-token'|'gap'|'other', token: string|null, message: string, line: number, col: number, selector: string, rule?: string|null, action?: string}>}>}
 *   `token`: for a wrong token, the token to write; for a gap, the name that does not exist (never to be written);
 *   `other`: a finding that names no token. `rule`: the ld-foundry rule id the finding cites (a wrong part has none).
 *   `action`: the finding's ld-foundry action, when it has one, and `wordings`, its text in each wording (designCheck).
 *   An empty `problems`: the written token is right where it is.
 */
export function checkWritten({file, text, data, intent = null, component, entries, unverified = false}) {
  if (!entries.length) return [];
  const problems = new Map(entries.map((e) => [e, []]));
  const names = namesOf(data.tokenNames ?? []);
  const r = designCheck({file, text, data, intent, lines: new Set(entries.map((e) => e.decl.line)), component});
  const entryAt = (line) => entries.find((e) => line >= e.span[0] && line <= e.span[1]);
  // A wrong part is reported as unverified (the release does not judge a token outside its part), but it is no fit.
  for (const u of unverified ? r.unverified.filter((x) => x.kind === 'wrong-part') : []) {
    const entry = entryAt(u.line);
    if (entry) problems.get(entry).push({kind: 'other', token: null, message: u.error, line: u.line, col: u.col, selector: entry.rule.selector});
  }
  for (const f of r.findings) {
    // designCheck judges every declaration on a checked line, so a finding of another declaration on the same line (a
    // `font-weight` beside the color) is not this token's problem: it belongs to the entry of its own property.
    const entry = entries.find((e) => f.line >= e.span[0] && f.line <= e.span[1] && e.decl.property === f.property);
    if (!entry) continue;
    const at = {line: f.line, col: f.line === entry.decl.line ? f.col : entry.decl.col, selector: f.selector, rule: f.rule ?? null, ...(f.action && {action: f.action}), ...(f.wordings && {wordings: f.wordings})};
    if (f.fixKind === 'token' && names.has(f.token)) problems.get(entry).push({kind: 'wrong-token', token: f.token, message: f.message, ...at});
    else if (f.fixKind === 'gap') problems.get(entry).push({kind: 'gap', token: f.token, message: f.message, ...at});
    else problems.get(entry).push({kind: 'other', token: null, message: f.message, ...at});
  }
  return entries.map((entry) => ({entry, problems: problems.get(entry)}));
}
