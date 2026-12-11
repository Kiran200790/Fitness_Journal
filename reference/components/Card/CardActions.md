# CardActions

**Import:** `import { CardActions } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Card action footer: at most two actions, one primary, filling the row 8px apart

## Composition

`CardActions` is part of a compound component. Use together with: `CardMedia`, `CardContent`, `CardHeader`, `Card`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The content for the card actions — typically a `ButtonGroup`.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
