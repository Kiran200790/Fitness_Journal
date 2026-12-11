# TextField

**Import:** `import { TextField } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Single-line text input with label, helper or validation message, optional leading/trailing content

## Props

- `a11yMagicLabel`: string
- `disabled`: boolean — If the text field is disabled.
- `error`: ReactNode — LD3.5 error message.
- `helperText`: ReactNode — The helper text for the text field.
- `hideLabel`: boolean — Visually hides the label while keeping it as the field's accessible name.
- `id`: string — The id for the text field.
- `isMagic`: boolean
- `label`: ReactNode (required) — The label for the text field.
- `leadingIcon`: ReactNode — The leading icon for the text field.
- `onChange`: (event: ChangeEvent<HTMLInputElement>) => void (required) — The callback fired when the text field requests to change.
- `readOnly`: boolean — If the text field is read only.
- `size`: TextFieldSize — The size for the text field: `large` 56px, `medium` 40px, `small` 32px.
- `textFieldProps`: Omit<ComponentPropsWithoutRef<"input">, "placeholder"> & { placeholder?: string } — The props spread to the text field's input element.
- `trailing`: ReactNode — The trailing content for the text field.
- `type`: "email" | "number" | "password" | "search" | "tel" | "text" | "time" | "url" — The type for the text field.
- `validation`: "none" | "success" | "warning" | "error" — The validation status.
- `value`: string — The value for the text field.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
