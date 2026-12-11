# SearchMobile

**Import:** `import { SearchMobile } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Mobile search field with leading search icon and optional trailing voice/barcode actions

## Props

- `value`: string (required) — Current value of the search input (controlled).
- `onChange`: (value: string) => void (required) — Called as the user types.
- `onClear`: () => void — Called when the clear (×) button is pressed.
- `placeholder`: string — Placeholder shown when the field is empty.
- `leading`: boolean — Show the leading search icon.
- `trailing`: boolean — Show the trailing action group: a vertical divider followed by the voice action (only when `onMic...
- `multiple`: boolean — Also show a "scan barcode" action in the trailing group.
- `onMicClick`: () => void — Called when the voice-search action is pressed.
- `onBarcodeClick`: () => void — Called when the barcode-scan action is pressed.
- `userInput`: boolean — Figma's "User input" variant — an accented dual-stroke ring shown around the field, independent o...
- `disabled`: boolean

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
