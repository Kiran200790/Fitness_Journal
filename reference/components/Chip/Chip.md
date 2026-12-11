# Chip

**Import:** `import { Chip } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Selection chip that toggles or picks one visible option (neutral/brand); not for filter triggers

## Composition

`Chip` is part of a compound component. Use together with: `ChipGroup`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The label for the chip.
- `disabled`: boolean — If the chip is disabled.
- `leading`: ReactNode — An optional 16px icon shown before the label.
- `onClick`: (event: MouseEvent<HTMLButtonElement>) => void — The callback fired when the chip is clicked.
- `selected`: boolean — If the chip is selected.
- `variant`: ChipVariant — The visual style.
- `size`: "large" | "medium" | "small"
- `pill`: boolean
- `selectionIndicator`: boolean
- `trailing`: ReactNode

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
