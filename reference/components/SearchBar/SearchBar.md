# SearchBar

**Import:** `import { SearchBar } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Deprecated: use SearchWeb. A search field with a clear button and an optional Cancel button

## Props

- `value`: string (required)
- `onChange`: (value: string) => void (required)
- `onClear`: () => void
- `onCancel`: () => void
- `placeholder`: string
- `disabled`: boolean
- `variant`: "rounded" | "squared" — Visual treatment.
- `size`: "xsmall" | "small" | "medium" | "large" — Height of the field.
- `leadingIcon`: ReactNode — Leading icon shown before the input.
- `trailingIcon`: ReactNode — Trailing icon shown after the input when the field is empty.
- `trailingActions`: SearchBarTrailingActions — Structured action content rendered after the input and optional Clear button.
- `showMic`: boolean — Add the built-in voice-search action to the structured trailing group.
- `showBarcode`: boolean — Add the built-in barcode-scan action to the structured trailing group.
- `onMicClick`: () => void
- `onBarcodeClick`: () => void
- `showClear`: boolean — Whether to show the clear (×) button when the field has a value.
- `showCancel`: boolean — Whether to show the activated Cancel control.
- `simulateFocused`: boolean — Force the activated visual state without moving browser focus.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
