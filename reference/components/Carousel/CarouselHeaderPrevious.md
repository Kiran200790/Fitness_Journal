# CarouselHeaderPrevious

**Import:** `import { CarouselHeaderPrevious } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Scrolling row of slots; presets item-tile, link-tile-row, card-row and ads; Grid's sibling

## Composition

`CarouselHeaderPrevious` is part of a compound component. Use together with: `Carousel`, `CarouselContent`, `CarouselItem`, `CarouselPrevious`, `CarouselNext`, `CarouselPagination`, `CarouselSection`, `CarouselHeaderNext`, `CarouselProgressBar`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `disabled`: boolean — Forwarded to the underlying IconButton.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
