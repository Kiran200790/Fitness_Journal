# Collage

**Import:** `import { Collage } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Collage: five linked image cards in four ratios, copy over each, laid out by its own width

## Props

- `cards`: CollageCards (required) — Five cards in reading order: lead, wide, small start, small end, tall.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
