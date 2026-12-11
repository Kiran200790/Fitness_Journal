# Radio

**Import:** `import { Radio } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Single-select choice among mutually exclusive options (shared name; FormGroup; brand or neutral)

## Props

- `a11yLabelledBy`: string — The accessible label reference IDs for the radio (Required if omitting `label`).
- `label`: ReactNode
- `checked`: boolean — If the radio is checked.
- `disabled`: boolean — If the radio is disabled.
- `id`: string — The id for the radio.
- `name`: string — The name for the radio.
- `onChange`: (event: ChangeEvent<HTMLInputElement>) => void — The callback fired when the radio requests to change.
- `radioProps`: ComponentPropsWithoutRef<"input"> — The props spread to the radio's input element.
- `size`: "small" | "large" | DeprecatedRadioSize — The size of the radio control.
- `variant`: "brand" | "neutral" — Colour style.
- `value`: number | string — The value for the radio.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- `className` — the canonical hook for adding a CSS class. **Prefer this.**
- ⚠️ `style` is **omitted from this component's TS prop union**. Use `UNSAFE_style` — it passes through at runtime and is the only TS-safe option for inline styles.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases. Use whichever the TS types block (see above); the unblocked one is preferred.
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
