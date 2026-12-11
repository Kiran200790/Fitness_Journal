# Grid

**Import:** `import { Grid } from "@walmart/ld-kit"`
**Category:** components
**Intent:** 12-column layout (set hasGutter) or equal items per row with presets; Carousel's sibling

## Composition

`Grid` is part of a compound component. Use together with: `GridColumn`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `gap`: "spacing-25" | "spacing-50" | "spacing-100" | "spacing-150" | "spacing-200" | "spacing-250" | "spacing-300" | "spacing-400" | "spacing-500" | "spacing-600" | "spacing-700" | "spacing-800" | "spacing-900" | "spacing-1000" — The space between slots: a spacing scale token name (`'spacing-200'` is `--ld-primitive-scale-spa...
- `preset`: "basic" — The named configuration.
- `mediaAspect`: "square" | "portrait" — The aspect of the media in every slot: `square` (1 / 1) or `portrait` (3 / 4).
- `across`: GridAcross — Slots per row: a whole number or one per width (`sm` under 600px, `md` from 600px, `lg` from 900p...
- `spacing`: "constant" | "distribute" — How the leftover space between slots is derived.
- `variant`: "items" — `items` constructs a grid of slots, one slot per child.
- `insertions`: GridInsertion[] — Full-width rows between rows of slots (see `GridInsertion`).
- `as`: "ul" | "ol" | "div" — The element of the list.
- `hasGutter`: boolean
- `children`: ReactNode (required) — The content for the grid: `GridColumn` elements.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
