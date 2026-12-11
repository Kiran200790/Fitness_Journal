# CountryCodePhoneInput

**Import:** `import { CountryCodePhoneInput } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Phone field with a country-code selector opening CountrySelectBottomSheet; onChange = phone string

## Props

- `label`: string
- `value`: string
- `onChange`: (value: string) => void
- `selectedCountry`: Country
- `onCountryChange`: (country: Country) => void
- `countries`: Country[]
- `disabled`: boolean
- `readOnly`: boolean
- `error`: boolean
- `helperText`: string
- `errorText`: string
- `placeholder`: string
- `id`: string

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
