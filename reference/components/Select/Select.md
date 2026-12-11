# Select

**Import:** `import { Select } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Single value from a predefined list via the native option list

## Props

- `a11yMagicLabel`: string — LD3.5 accessible description announced for `isMagic`.
- `children`: ReactNode (required) — The options for the select (`<option>` / `<optgroup>` elements).
- `disabled`: boolean — If the select is disabled.
- `error`: ReactNode — LD3.5 error message.
- `helperText`: ReactNode — The helper text for the select.
- `id`: string — The id for the select.
- `isMagic`: boolean — LD3.5 AI/magic styling.
- `label`: ReactNode — The label for the select.
- `leadingIcon`: ReactNode — The leading icon for the select.
- `onChange`: (event: ChangeEvent<HTMLSelectElement>) => void (required) — The callback fired when the select requests to change.
- `readOnly`: boolean — If the select shows its value but does not allow it to be changed.
- `selectProps`: ComponentPropsWithoutRef<"select"> — The props spread to the select's select element.
- `size`: "small" | "medium" | "large" — The size for the select.
- `validation`: "none" | "success" | "warning" | "error" — The validation state.
- `value`: string — The value for the select.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
