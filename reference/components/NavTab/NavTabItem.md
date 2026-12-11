# NavTabItem

**Import:** `import { NavTabItem } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Tab strip above the content it switches: in-page panels (tablist) or links to sibling pages

## Composition

`NavTabItem` is part of a compound component. Use together with: `NavTab`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The tab's text label.
- `href`: string — The href for the tab item.
- `leadingIcon`: ReactNode — Icon shown before the label.
- `trailingBadge`: ReactNode — A trailing `Badge` shown after the label.
- `selected`: boolean — Marks the tab as the current selection.
- `target`: string — The target for the tab item.
- `onClick`: (event: MouseEvent<HTMLElement>) => void — The callback fired when the tab is activated.
- `'aria-label'`: string — An accessible name for the tab, overriding the visible label — required when `trailingBadge` is p...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
