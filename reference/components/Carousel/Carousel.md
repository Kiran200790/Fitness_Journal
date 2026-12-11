# Carousel

**Import:** `import { Carousel } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Scrolling row of slots; presets item-tile, link-tile-row, card-row and ads; Grid's sibling

## Composition

`Carousel` is part of a compound component. Use together with: `CarouselContent`, `CarouselItem`, `CarouselPrevious`, `CarouselNext`, `CarouselPagination`, `CarouselSection`, `CarouselHeaderPrevious`, `CarouselHeaderNext`, `CarouselProgressBar`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `preset`: "basic" — The named configuration.
- `slot`: CarouselSlot — The slot recipe: `open` (the default) accepts any children; declared slots (`item-tile`, `link-ti...
- `across`: CarouselAcross — The most items in view, a number or one per breakpoint (`{sm, md, lg}`: under 600px, from 600px, ...
- `gap`: CarouselGap — The space between slots: a semantic spacing token name (`'spacing-200'` is `--ld-semantic-spacing...
- `children`: ReactNode (required)
- `orientation`: "horizontal" | "vertical"
- `'aria-labelledby'`: string — Names the carousel by the id of a visible heading.
- `controlLabels`: CarouselControlLabels — The text the carousel shows to assistive technology: the Previous and Next buttons, the name of t...
- `loading`: boolean — Shows the loading state instead of the items: `loadingCount` gray slots in the same arrangement, ...
- `loadingCount`: number — The number of slots shown while `loading`.
- `loadingLabel`: string — The text announced once, politely, while `loading`.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
