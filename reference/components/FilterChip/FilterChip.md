# FilterChip

**Import:** `import { FilterChip } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Filter trigger chip: opens a filter dropdown, sheet or panel (neutral/brand, applied count)

## Props

- `children`: ReactNode — The label for the chip.
- `count`: number — The number of filters applied.
- `disabled`: boolean — If the chip is disabled.
- `isAllFilters`: boolean — The "All filters" chip: a filter glyph before the label and no chevron.
- `leading`: ReactNode — An optional 16px icon shown before the label.
- `onClick`: (event: MouseEvent<HTMLButtonElement>) => void — The callback fired when the chip is clicked.
- `open`: boolean — If the filter surface this chip controls is open.
- `selected`: boolean — If a filter value is applied (Figma's `Modified`).
- `showCount`: boolean — Show the applied-filter count as "(n)" after the label.
- `variant`: FilterChipVariant — The visual style.
- `onSelectedChange`: (selected: boolean) => void
- `isOpen`: boolean
- `isMultiSelect`: boolean
- `iconLeading`: ReactNode
- `iconTrailing`: ReactNode
- `showLabel`: boolean

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
