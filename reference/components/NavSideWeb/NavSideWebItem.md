# NavSideWebItem

**Import:** `import { NavSideWebItem } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Left-side app navigation: grouped destinations, one nested level, collapsible to an icon rail

## Composition

`NavSideWebItem` is part of a compound component. Use together with: `NavSideWeb`, `NavSideWebHeading`, `NavSideWebControl`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode — The item's label, plus any nested `NavSideWebItem` elements.
- `href`: string — The href for the item.
- `leadingIcon`: ReactNode — Icon shown before the label.
- `onClick`: (event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void — The callback fired when the item is activated, in addition to or instead of `href`.
- `onToggleExpand`: () => void — Callback fired when the expand/collapse chevron is activated.
- `expanded`: boolean — Whether the item's nested children are visible.
- `selected`: boolean — Marks the item as the current page: sets `aria-current="page"` and the selected visual treatment.
- `child`: boolean — Forces the child (nested-item) visual treatment — the indent-aligning placeholder icon — outside ...
- `railLabel`: boolean — Whether the small label caption below the icon is shown when the parent `NavSideWeb` is collapsed...
- `'aria-label'`: string — An accessible name for the underlying link/button, overriding the visible label.
- `target`: string — The target for the item, when `href` is provided.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
