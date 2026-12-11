# AvatarButton

**Import:** `import { AvatarButton } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Avatar — who someone is: photo, initials or icon, with an optional badge or clock indicator

## Composition

`AvatarButton` is part of a compound component. Use together with: `Avatar`, `AvatarImage`, `AvatarFallback`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `size`: AvatarSizeInput
- `shape`: "circular" | "square"
- `color`: "brand" | "subtle"
- `indicator`: "none" | "badge" | "clock"
- `clockState`: "active" | "subtle"
- `clockLabel`: string
- `badgeContent`: number | string
- `badgeLabel`: string
- `name`: string
- `icon`: ReactNode
- `image`: { src: string; alt?: string }
- `disabled`: boolean
- `'aria-label'`: string — Accessible label for the button (person's name).
- `children`: ReactNode

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- `className` — the canonical hook for adding a CSS class. **Prefer this.**
- ⚠️ `style` is **omitted from this component's TS prop union**. Use `UNSAFE_style` — it passes through at runtime and is the only TS-safe option for inline styles.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases. Use whichever the TS types block (see above); the unblocked one is preferred.
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
