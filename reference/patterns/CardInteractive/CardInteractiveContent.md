# CardInteractiveContent

**Import:** `import { CardInteractiveContent } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Clickable card for one action, with optional image media, or a static card holding several controls

## Composition

`CardInteractiveContent` is part of a compound component. Use together with: `CardInteractiveHeader`, `CardInteractiveFooter`, `CardInteractive`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The content slot — accepts media, body text, images, or arbitrary markup.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
