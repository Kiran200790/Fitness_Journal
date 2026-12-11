# IconSelector

**Import:** `import { IconSelector } from "@walmart/ld-kit"`
**Category:** components
**Intent:** On/off toggle as a paired icon set (outline/filled); announces as a switch (a11yLabel required)

## Props

- `a11yLabel`: string (required) — The accessible label for the icon selector.
- `iconSelected`: ReactNode (required) — The icon shown when the selector is **selected** (the "on" state).
- `iconUnselected`: ReactNode (required) — The icon shown when the selector is **unselected** (the "off" state).
- `color`: "default" | "white" | "primary" — The color of the icon selector.
- `selectionType`: "icon-filled" | "icon-filled-bordered" — The selected-state treatment.
- `defaultSelected`: boolean — The default selected state (uncontrolled).
- `disabled`: boolean — If the icon selector is disabled.
- `onSelectedChange`: (selected: boolean) => void — The callback fired when the selected state changes.
- `selected`: boolean — The selected state (controlled).
- `size`: "large" | "medium" | "small" | "xsmall" — The size for the icon selector.
- `shape`: IconSelectorShape — The shape for the icon selector.
- `variant`: "round" | "full"

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
