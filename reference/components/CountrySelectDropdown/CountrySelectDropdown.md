# CountrySelectDropdown

**Import:** `import { CountrySelectDropdown } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Dropdown to pick one or several countries, with search and keyboard support

## Props

- `countries`: Country[]
- `mode`: "single" | "multi"
- `value`: string | string[]
- `onChange`: (value: string | string[], countries: Country | Country[]) => void
- `placeholder`: string
- `showDialCode`: boolean
- `confirmLabel`: string
- `label`: string
- `disabled`: boolean
- `triggerWidth`: string | number
- `allowSpaceInSearch`: boolean — When `true`, the Space key types a space character in the search input (useful if searching for n...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
