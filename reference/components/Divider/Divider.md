# Divider

**Import:** `import { Divider } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Line between groups after background and spacing; strong on bg-secondary; resizable panel handle

## Props

- `orientation`: "horizontal" | "vertical" — The divider direction.
- `strong`: boolean — Draws the line in `--ld-semantic-color-border-subtle`, the stronger line, instead of `--ld-semant...
- `title`: string — The title for the divider.
- `resizable`: boolean — Renders the divider as a drag handle for resizing adjacent panels, matching Figma's `[LD4] Divide...
- `snapPoints`: number[] — Percentage sizes a double-click on a `resizable` divider snaps the panel before it to: the neares...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
