# AvatarImage

**Import:** `import { AvatarImage } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Avatar — who someone is: photo, initials or icon, with an optional badge or clock indicator

## Composition

`AvatarImage` is part of a compound component. Use together with: `Avatar`, `AvatarFallback`, `AvatarButton`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `onLoadingStatusChange`: (status: "idle" | "loading" | "loaded" | "error") => void — Fires whenever the underlying <img> moves between load states.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
