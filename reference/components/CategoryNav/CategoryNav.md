# CategoryNav

**Import:** `import { CategoryNav } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Category browse strip: at 900px and wider, overflow moves into a More menu; narrower, it scrolls

## Props

- `items`: CategoryNavItem[] — All navigation items, in order.
- `activeItem`: string — Currently active item label
- `moreLabel`: string — Label of the disclosure that holds the items that do not fit.
- `expandedItem`: string — Label of the currently expanded chevron item.
- `onItemClick`: (label: string) => void — Click handler for nav items
- `onBrowseClick`: () => void — Click handler for the mobile browse button (replaces Departments/Services)
- `browseHref`: string — Href for the mobile browse button
- `browseLabel`: string — Name of the mobile browse button.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
