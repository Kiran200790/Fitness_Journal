# Mark

**Import:** `import { Mark } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Compact semantic status indicator (info/success/warning/attention/AI)

## Props

- `a11yLabel`: string — Accessible name when the mark conveys meaning on its own.
- `decorative`: boolean — Marks the control as decorative — hidden from assistive tech.
- `inverse`: boolean — When `true`, flips circle/glyph colors for use on strong or inverse fills (for example Banner).
- `size`: "small" | "medium" — Visual size.
- `variant`: "info-neutral" | "info-brand" | "info-branded" | "success" | "warning" | "attention" | "ai" — Semantic meaning of the mark.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
