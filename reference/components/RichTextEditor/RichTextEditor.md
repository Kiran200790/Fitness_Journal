# RichTextEditor

**Import:** `import { RichTextEditor } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Contenteditable rich-text field with formatting toolbar, helper/validation text, count; emits HTML

## Props

- `a11yMagicLabel`: string — LD3.5 accessible description for the AI ("magic") styling.
- `disabled`: boolean — If the editor is disabled.
- `editorProps`: HTMLAttributes<HTMLDivElement> — The props spread to the contenteditable region.
- `error`: ReactNode — LD3.5 error message.
- `helperText`: ReactNode — The helper text for the editor.
- `id`: string — The id for the editor.
- `isMagic`: boolean — LD3.5 AI ("magic") styling.
- `label`: ReactNode (required) — The label for the editor.
- `maxLength`: number — The maximum length for the editor (includes character counter).
- `maxLengthA11yAnnouncement`: string — The max length accessible announcement for the editor.
- `onChange`: (html: string) => void — The callback fired when the editor content changes.
- `placeholder`: string — The placeholder shown when the editor is empty.
- `readOnly`: boolean — If the editor is read only.
- `size`: "large" | "small" — The size for the editor.
- `toolbar`: "blockStyle" | "bulletList" | "numberList" | "bold" | "italic" | "code"[] — The formatting controls shown in the toolbar.
- `validation`: "none" | "success" | "warning" | "error" — The validation status.
- `value`: string — The initial HTML value for the editor.
- `warning`: ReactNode — LD3.5 warning message.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
