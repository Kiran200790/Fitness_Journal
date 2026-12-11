# CardMedia

**Import:** `import { CardMedia } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Card media slot (image/video), inset or flush, cropped to 16:9, 4:3 or 1:1

## Composition

`CardMedia` is part of a compound component. Use together with: `CardActions`, `CardContent`, `CardHeader`, `Card`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The media content — typically an `img` or `video` filling the slot.
- `ratio`: "16:9" | "4:3" | "1:1" — The crop of the media.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
