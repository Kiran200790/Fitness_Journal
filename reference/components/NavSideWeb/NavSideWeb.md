# NavSideWeb

**Import:** `import { NavSideWeb } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Left-side app navigation: grouped destinations, one nested level, collapsible to an icon rail

## Composition

`NavSideWeb` is part of a compound component. Use together with: `NavSideWebHeading`, `NavSideWebItem`, `NavSideWebControl`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `'aria-label'`: string — The accessible label for the navigation landmark.
- `'aria-labelledby'`: string — The id of an element that labels the navigation landmark, in place of `aria-label`.
- `children`: ReactNode — `NavSideWebHeading` and `NavSideWebItem` elements that make up the scrollable body of the navigat...
- `collapsed`: boolean — Collapses the whole navigation to its icon-only rail: headings hide entirely, and items hide thei...
- `control`: ReactNode — A `NavSideWebControl` rendered as a fixed footer below the scrollable item list.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
