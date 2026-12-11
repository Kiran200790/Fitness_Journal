# LinkTile

**Import:** `import { LinkTile } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Link tile to a category, brand or department, not a product; in a Grid or Carousel in a PageSection

## Props

- `media`: ReactNode — Decorative square content, hidden from assistive technology; the label names the link: an `Image`...
- `imageSrc`: string — Decorative image URL, shown `contain` so the whole image shows; shorthand for `media`.
- `imageAlt`: string — Alt text for `imageSrc`; leave unset unless the image says more than the label (a price, a date).
- `text`: string — Decorative type face (always `aria-hidden`; the label names the link); use it instead of media.
- `fill`: "blue" | "blue-subtle" | "cyan" | "cyan-subtle" | "gray" | "gray-subtle" | "green" | "green-subtle" | "orange" | "orange-subtle" | "pink" | "pink-subtle" | "purple" | "purple-subtle" | "red" | "red-subtle" | "spark" | "spark-subtle" | "teal" | "teal-subtle" | "yellow" | "yellow-subtle" — Draws a colored ground behind the square's content: an LD fill-accent token name ('blue-subtle', ...
- `label`: string — Destination name, not a sales line ("Backpacks"); it is the tile's accessible name, shown under t...
- `href`: string — Where the tile leads: a department, a shelf or a search.
- `mediaAspect`: "1:1" | "3:4" — The media frame's aspect ratio: `1:1` (square) or `3:4` (portrait, as in a gift row).

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
