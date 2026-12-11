---
description: 'Styling with design tokens instead of hardcoded values and inline styles — CSS classes, when inline style is acceptable, and how to find the token for a px or hex value'
applyTo: 'src/**/*.tsx,src/**/*.css'
---

# Styling

## Rules

- **MUST** use a Living Design token — `var(--ld-…)` — for every colour, spacing, radius, font size, line height, font weight, border width, elevation (`box-shadow`), duration and easing.
- **NEVER** hardcode a hex, `rgb()`, `hsl()` or named colour, or a px/rem value that has a token.
- **MUST** put styles in a CSS file next to the component, import it, and apply it with `className`. **NEVER** use `style={{ }}` for static styling.
- **NEVER** invent a token name. Look it up (below). Names that sound right — `--ld-semantic-color-background-primary` — usually do not exist.
- **NEVER** infer a token name from a sibling. `borderRadius-200` existing does not mean `borderRadius-100` does, nor does `duration-300` vouch for `duration-600`. Scales skip steps.
- **NEVER** write a token name from memory or from an earlier project. Every `var(--ld-…)` you write MUST come from `node scripts/ld/cli.mjs token` output in this task.
- **NEVER** use a `var()` fallback to cover an unverified name — `var(--ld-primitive-easing-standard, ease)` is still an invented token. If the lookup finds nothing, write the literal.
- **MUST** run `node scripts/ld/cli.mjs token --check <files>` on every CSS/TSX file you wrote or changed, and fix every unknown name before you finish (see [Verify](#verify-before-you-finish)).

### When inline `style` is acceptable

Inline is the exception. Use it only for:

1. A value computed at runtime — a width from data, a position from scroll or drag, a progress percentage.
2. Handing a runtime value to CSS as a custom property (preferred over styling the property directly).
3. A genuine one-off with no token and no class worth naming.

Tokens still apply inside it: `style={{ gap: 'var(--ld-primitive-scale-space-200)' }}`, never `style={{ gap: 16 }}`.

```tsx
// WRONG — static values, hardcoded
<div style={{ padding: 16, borderRadius: 8, background: '#f8f8f8' }}>

// CORRECT — a class built from tokens
<div className="product-panel">
```

```css
.product-panel {
  padding: var(--ld-primitive-scale-space-200);
  border-radius: var(--ld-primitive-scale-borderRadius-100);
  background: var(--ld-semantic-color-surface-subtle);
}
```

```tsx
// ACCEPTABLE — the value only exists at runtime; the styling stays in CSS
<div className="meter" style={{ '--meter-pct': `${pct}%` } as React.CSSProperties} />
```

## Find the token — do not read the CSS

The theme stylesheet is too large to read and the names are not guessable. Ask for the value instead:

```bash
node scripts/ld/cli.mjs token padding 16px
node scripts/ld/cli.mjs token "padding: 16px 24px; border-radius: 7px; color: #333"
node scripts/ld/cli.mjs token "{ padding: 12, gap: 10, color: '#333' }"
node scripts/ld/cli.mjs token - < styles.css
node scripts/ld/cli.mjs token border-radius
```

Look up **every** value you were about to hardcode, in one call. CSS, a React style object, JSON, one declaration per line or per argument, and `-` (stdin, for a pasted block) all work. The output ends with a **Suggested CSS** block you can paste into your class.

Reading the result:

| Output | What to do |
|--------|------------|
| Exact token(s) listed | Use the first. For spacing it is the `--ld-primitive-scale-space-N` scale. |
| "no exact token. Snap to the nearest step" | Use the nearest step unless the design genuinely needs the exact value. A 7px radius becomes 8px. |
| "TOKEN GAP" or "nothing close" | Keep the literal, add `/* TOKEN GAP: <value> */`, and say so in your summary. Do not borrow a distant token or invent a name. |
| `0`, unitless `line-height`, `%`, `vh`, `fr`, `auto`, `z-index`, `opacity` | Stay literal; they have no token. |
| "no token of a matching kind" | No token exists for this kind of value. Keep the literal. Do not go looking for a name that fits. |

To confirm a name you already have, pass it: `node scripts/ld/cli.mjs token --ld-primitive-scale-borderRadius-100`. It says `exists` or `NOT A TOKEN` with the nearest real names.

**Do not grep `tokens-reference` to find or confirm a token.** An empty grep does not mean the token is missing, and a match does not mean you spelled it right. Use `node scripts/ld/cli.mjs token`, which answers both.

## Which token

- **Spacing** — `--ld-primitive-scale-space-N` for `padding`, `margin`, `gap`.
- **Colour** — `--ld-semantic-color-<role>-…`, chosen by role (`text`, `surface`, `border`, `fill`…). Primitives only when no semantic token exists. Do not use `-hovered`/`-pressed`/`-disabled` variants in page code; components handle their own states.
  - A colour lookup often lists many tokens with the same value. Pick the one whose role matches the property — `text` for `color`, `surface` for `background`, `border` for `border-color` — not simply the first.
  - Need a variant (`-subtle`, `-strong`)? Search for it by name — `node scripts/ld/cli.mjs token text subtle` — and copy the exact string it prints.
- **Breakpoints** — `@media` cannot use `var()`. Use only the rem literals from `node scripts/ld/cli.mjs rule tokens-reference`. **NEVER** invent a width such as `40rem`; if no breakpoint fits, use the nearest one.

Every value and name is listed in `node scripts/ld/cli.mjs rule tokens-reference`.

## Verify before you finish

A mistyped or invented `var(--ld-…)` fails silently at runtime — the property just drops. Nothing else will catch it, so check every file you touched:

```bash
node scripts/ld/cli.mjs token --check src/components/MyCard src/pages/HomePage.css
```

It exits non-zero and prints `file:line:col  <name> is not a token → did you mean …` for each bad reference. Replace each one with a name it suggests, or with the literal plus `/* TOKEN GAP */` if none fits. Do not report the work as done until it prints `ok`.

## Prefer the library to styling

Most inline styles are hand-built layout. Before writing spacing or alignment CSS, check whether `Container`, `Grid`/`GridColumn` or a component prop already does it — `node scripts/ld/cli.mjs rule spacing`.
