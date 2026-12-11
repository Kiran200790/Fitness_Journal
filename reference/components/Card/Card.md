# Card

**Import:** `import { Card } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Static container for related content, media and actions; standard, horizontal, background or custom

## Composition

`Card` is part of a compound component. Use together with: `CardMedia`, `CardActions`, `CardContent`, `CardHeader`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The content for the card.
- `variant`: "standard" | "custom" | "horizontal" | "background" — The container structure for the card. - `"standard"` — composed of an optional media, optional he...
- `surface`: "primary" | "secondary" — The background surface. - `"primary"` — white fill.
- `border`: boolean — Whether the card draws a subtle border.
- `layout`: "inset" | "flush" — The media's relationship to the card's padding (`"standard"` variant only, and only while `media`...
- `header`: boolean — Shows a title row above the body content (`"standard"` variant only).
- `title`: ReactNode — The header's title content, shown when `header` is set.
- `media`: boolean — Shows a media row above the header/body content (`"standard"` variant only).
- `mediaContent`: ReactNode — The media content, shown when `media` is set.
- `mediaRatio`: "16:9" | "4:3" | "1:1" — The crop of the shorthand media (`CardMedia`'s `ratio`).
- `action`: boolean — Shows an action footer below the body content (`"standard"` variant only).
- `actions`: ReactNode — The footer content, shown when `action` is set — typically a `ButtonGroup`.
- `size`: "large" | "small" — LD3.5 card size.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
