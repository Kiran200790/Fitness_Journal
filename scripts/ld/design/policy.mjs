/**
 * Findings dropped before they reach a contributor, each with the reason: a
 * concern another ld-kit check already owns (so one line never gets two
 * answers), or a declaration INTEGRATING-A-CLI tells the adapter not to send to
 * that check. `suppressed` in designCheck's result counts what each one hid.
 */

/** The last compound selector of each selector in a list: `.a > .b-flag svg, .c` → ['svg', '.c']. */
const subjects = (selector) => selector.split(',').map((s) => s.trim().split(/\s*[>+~]\s*|\s+/).pop());
// A sized child that is media, not a control: `-flag`, `__icon`, `triggerFlag`, `svg`.
const MEDIA_PART = /(?:^|[-_.])(?:flag|icon|img|image|svg|picture|avatar|logo|illustration)(?![a-z])|[a-z](?:Flag|Icon|Img|Image|Svg|Avatar|Logo|Illustration)(?![a-z])/;

// Parts drawn inside a control that is itself the hit box. Exact selectors, so a real `-thumb`, `-toggle` or `-indicator`
// control (Slider thumb, Menubar indicator, a toggle button) is still checked.
const DECORATIVE_PARTS = new Set([
  '.ld-checkbox-indicator', '.ld-checkbox-small .ld-checkbox-indicator',
  '.ld-chip-leading', '.ld-chip-trailing', '.ld-chip-leading > *', '.ld-chip-trailing > *',
  '.ld-filterchip-leading', '.ld-filterchip-chevron', '.ld-filterchip-leading > *', '.ld-filterchip-chevron > *',
  '.ld-select-dropdown-radio-control', '.ld-tree-node-toggle',
  '.ld-switch-thumb', '.ld-switch-on .ld-switch-thumb',
  // The small visible control/box has pointer-events: none (the 24px hidden input is the target). Not the base
  // `.ld-radio-control` / `.ld-checkbox-box`, whose Touch findings stay.
  '.ld-radio-small .ld-radio-control', '.ld-checkbox-small .ld-checkbox-box',
]);

/** True when `offset` in `value` falls in the fallback of a semantic token's var(): `var(--ld-semantic-color-text, <here>)`. */
function inSemanticFallback(value, offset) {
  for (const m of value.matchAll(/var\(\s*--ld-semantic-[\w-]+\s*,/g)) {
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < value.length && depth; i += 1) depth += value[i] === '(' ? 1 : value[i] === ')' ? -1 : 0;
    if (offset >= m.index + m[0].length && offset < i) return true;
  }
  return false;
}

export const KIT_POLICY = Object.freeze([
  {
    id: 'fallback-owned',
    why: 'fallback.mismatch owns var() fallbacks that drift from the token (a finding with a token fix); a fallback equal to the token (a dead copy, ld-foundry 0.13.0\'s fallback.copy) has the same fix and stays hidden, as it was before that release',
    drop: (f) => f.check === 'design.fallback' && f.fixKind === 'token',
  },
  {
    id: 'fallback-uncompared',
    why: 'a fallback of a token no theme declares (a component-local --ld-* name) has no value to compare with; #642 stops reporting it upstream',
    // The release's "could not compare" finding is the one fallback finding with no fix (0.13.0 gives every other one a
    // token fix, and no longer gives this one). Keyed on its shape, never its wording. Counted here, so the kit still sees how many there are.
    drop: (f) => f.check === 'design.fallback' && !f.fix,
  },
  {
    id: 'primitive-in-fallback',
    why: 'a primitive that is only a semantic token\'s var() fallback is not what the component uses',
    drop: (f, rule, decl, offset) => f.check === 'design.primitive' && inSemanticFallback(decl.value, offset),
  },
  {
    id: 'target-media',
    why: 'a hit box belongs to a control; a flag, icon or image child is not one',
    drop: (f, rule) => f.check === 'design.target' && subjects(rule.selector).every((s) => MEDIA_PART.test(s)),
  },
  {
    id: 'target-decorative',
    why: 'an indicator, thumb or icon slot drawn inside a control is not its hit box; named selectors only, so real controls stay checked',
    drop: (f, rule) => f.check === 'design.target'
      && rule.selector.split(',').every((s) => DECORATIVE_PARTS.has(s.trim().replace(/\s+/g, ' '))),
  },
]);
