# ProgressIndicator

**Import:** `import { ProgressIndicator } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Bar for known progress in info, success, warning or error, plus a category layout with values

## Props

- `a11yLabelledBy`: string — The accessible label reference IDs for the progress indicator (Required if omitting `label`).
- `label`: ReactNode
- `accentColor`: string — Color of the category dot and track fill (`category` layout only).
- `layout`: "default" | "category" — The layout for the progress indicator.
- `max`: number — The maximum value for the progress indicator.
- `min`: number — The minimum value for the progress indicator.
- `value`: number — The value for the progress indicator.
- `valueLabel`: string — The value label for the progress indicator.
- `valueText`: ReactNode — A secondary value shown before the value label in the `category` layout (e.g.
- `variant`: "error" | "info" | "success" | "warning" — The variant for the progress indicator.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
