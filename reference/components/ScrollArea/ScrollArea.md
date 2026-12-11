# ScrollArea

**Import:** `import { ScrollArea } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Keyboard-focusable scrollable region with edge fades and a hideable scrollbar (pair with ScrollBar)

## Composition

`ScrollArea` is part of a compound component. Use together with: `ScrollBar`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required)
- `a11yLabel`: string — Accessible label for the scrollable region.
- `focusable`: boolean — Whether the viewport itself takes a tab stop.
- `fade`: "start" | "end" | "both" — Which ends of the content fade out while there is more to scroll toward them: top and bottom when...
- `scrollbar`: "interaction" | "hidden" — When the scrollbar shows.
- `scrollbarSpace`: "content" | "padding" — Where the scrollbars take their room from, on systems where scrollbars take space at all.
- `viewportRef`: Ref<HTMLDivElement> — The element that scrolls, for callers that read or set its position.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
