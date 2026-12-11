# NavTab

**Import:** `import { NavTab } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Tab strip above the content it switches: in-page panels (tablist) or links to sibling pages

## Composition

`NavTab` is part of a compound component. Use together with: `NavTabItem`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `'aria-label'`: string — The accessible label for the tablist.
- `'aria-labelledby'`: string — The id of an element that labels the tablist, in place of `aria-label`.
- `children`: ReactNode — `NavTabItem` elements that make up the tab strip.
- `fillSpace`: boolean — Controls how each `NavTabItem` sizes itself within the container.
- `pattern`: "tablist" | "navigation" — The ARIA pattern to use.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
