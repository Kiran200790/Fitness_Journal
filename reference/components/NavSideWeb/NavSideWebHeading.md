# NavSideWebHeading

**Import:** `import { NavSideWebHeading } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Left-side app navigation: grouped destinations, one nested level, collapsible to an icon rail

## Composition

`NavSideWebHeading` is part of a compound component. Use together with: `NavSideWeb`, `NavSideWebItem`, `NavSideWebControl`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The heading text.
- `leadingIcon`: ReactNode — Icon shown before the heading text.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
