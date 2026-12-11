/**
 * ld-foundry behind ld-kit's finding shape. The CLIs keep parsing, file
 * walking, the added-line ratchet, exceptions and rendering; every color and
 * spacing decision is one checkDeclaration call, quoted as it is.
 *
 * Defensive on purpose:
 * - without the @walmart/ld-foundry package, nothing is judged and the
 *   report says how to install it;
 * - without the LD4 theme in light and dark (`LD4 Walmart US` and
 *   `LD4 Walmart US (dark)`, or an older kit's `LD4` and `LD4 Dark`, see
 *   data.mjs; with their page color and primitives) the data is reported as
 *   unsupported and nothing is judged;
 * - what the release could not check (a `kind` finding: unverified color,
 *   unsupported theme, no themes, internal error), a call that throws and a
 *   stylesheet the reader cannot read (nesting, SCSS) are `unverified` entries,
 *   never a lost finding or a crashed check.
 *
 * The theme data (data.mjs), the call input (input.mjs) and the kit policy
 * (policy.mjs) live in their own modules and are re-exported here.
 */

import {checkDeclaration, findingText} from './foundry.mjs';
import {buildInput, isSentProperty} from './input.mjs';
import {KIT_POLICY} from './policy.mjs';
import {cssRules, locator, unsupportedConstructs} from './rules.mjs';
import {MESSAGE_MODES} from './switch.mjs';

export {BASE_CSS, LD4_CSS, LD4_THEMES, THEMES_DIR, THEMES_INDEX, loadDesignData, themeFiles} from './data.mjs';
export {buildInput} from './input.mjs';
export {KIT_POLICY} from './policy.mjs';

/** The component or pattern folder a stylesheet belongs to (`Tag`, `FilterChip`), else null. */
export function componentOf(file) {
  return /^src\/(?:components|patterns)\/([^/]+)\//.exec(file)?.[1] ?? null;
}

/** The intent doc path for a component file, else null. */
export function intentPathOf(file) {
  const m = /^src\/(components|patterns)\/([^/]+)\//.exec(file);
  return m ? `src/${m[1]}/${m[2]}/${m[2]}.intent.md` : null;
}

/**
 * `{wordings: {declarative, verbose}}`: a finding's text in each wording, from ld-foundry's `findingText(f, mode)`
 * (`declarative` the action alone, `verbose` the action then the explanation), so the post-edit, `check` and
 * `vibe --design` lines say what the Stop's `summarizeAnswers` says. Empty when the release has no findingText (older
 * than 0.17.0): the line then keeps its message and fix.
 */
function wordingsOf(f) {
  if (typeof findingText !== 'function') return {};
  return {wordings: Object.fromEntries(MESSAGE_MODES.map((mode) => [mode, findingText(f, mode)]))};
}

/**
 * Check a stylesheet's declarations.
 * @param {{file: string, text: string, data: ReturnType<typeof import('./data.mjs').loadDesignData>, intent?: string|null,
 *   lines?: Set<number>|null, answers?: {kind?: string, use?: string}, component?: string|null}} input
 *   `lines`: 1-based lines to check (the ratchet); null checks every declaration.
 *   A stylesheet with a construct the reader does not support (nesting, SCSS, `@scope`) is not run: no findings, and one
 *   `unverified` entry `{kind: 'unsupported-construct', error: 'not run: ...; flat CSS only'}`.
 *   `component`: undefined takes the folder name of `file`; null sends no component (an app's own CSS has no kit component).
 * @returns {{findings: object[], unverified: object[], asked: object[], checked: number, suppressed: Record<string, number>}}
 */
export function designCheck({file, text, data, intent = null, lines = null, answers = {}, component: given}) {
  const out = {findings: [], unverified: [], asked: [], checked: 0, suppressed: {}};
  if (!data?.supported) return out;
  // The reader is flat-CSS only: nested CSS would read as a declaration named `span { color`, which is "checked" and
  // says nothing. A stylesheet it cannot read is not run, and the report says so (prescribe.mjs gates the same way).
  const unsupported = unsupportedConstructs(text)[0];
  if (unsupported) {
    if (!lines || lines.size) {
      out.unverified.push({
        file, line: unsupported.line, col: 1, declaration: 'this stylesheet', kind: 'unsupported-construct',
        error: `not run: ${unsupported.detail} (line ${unsupported.line}); flat CSS only`,
      });
    }
    return out;
  }
  const rules = cssRules(text);
  const at = locator(text);
  const component = given === undefined ? componentOf(file) : given;
  rules.forEach((rule, index) => {
    for (const decl of rule.declarations) {
      if (lines && !lines.has(decl.line)) continue;
      if (!isSentProperty(decl.property)) continue;
      out.checked += 1;
      let result;
      try {
        const input = buildInput({component, rule, index, rules, property: decl.property, data, intent, answers});
        result = checkDeclaration({...input, value: decl.value});
      } catch (error) {
        out.unverified.push({file, line: decl.line, col: decl.col, declaration: `${decl.property}: ${decl.value}`, error: String(error?.message ?? error)});
        continue;
      }
      const kept = [];
      for (const f of result.findings) {
        const offset = Math.max(0, f.offset ?? 0);
        const pos = at(decl.valueIndex + offset);
        const finding = {
          check: f.check,
          // The ld-foundry rule the finding rests on, as checkDeclaration gives it (null when it names none).
          rule: f.rule ?? null,
          severity: f.severity,
          file,
          line: pos.line,
          col: pos.col,
          selector: rule.selector,
          property: decl.property,
          message: f.message,
          // What to change, in ld-foundry's words (its `action`; a token fix as `var()` code), and the finding's whole text
          // in each wording (wordingsOf). A question has neither: ld-foundry's action for it drops the choices.
          ...(typeof f.action === 'string' && f.action && f.fix?.kind !== 'question' && {action: f.action, ...wordingsOf(f)}),
          ...(f.fix && {fix: f.fix.text, fixKind: f.fix.kind}),
          ...(f.fix?.token && {token: f.fix.token}),
          ...(f.fix?.needed && {token: f.fix.needed}),
          ...(f.fix?.needs && {needs: f.fix.needs}),
          detail: f.why,
        };
        const policy = KIT_POLICY.find((p) => p.drop(finding, rule, decl, offset));
        if (policy) out.suppressed[policy.id] = (out.suppressed[policy.id] ?? 0) + 1;
        // What the release could not check (`unverified`, `unsupported-theme`, `no-themes`, `internal`) is not a pass.
        else if (f.kind) out.unverified.push({file, line: pos.line, col: pos.col, declaration: `${decl.property}: ${decl.value}`, kind: f.kind, error: `${f.kind}: ${f.message}`});
        else kept.push(finding);
      }
      out.findings.push(...kept);
      // A question is asked only while a kept finding still needs its answer.
      for (const q of result.asked) {
        if (kept.some((f) => f.check === q.check && f.needs === q.needs)) out.asked.push({file, line: decl.line, ...q});
      }
    }
  });
  return out;
}
