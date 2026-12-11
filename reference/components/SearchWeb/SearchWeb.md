# SearchWeb

**Import:** `import { SearchWeb } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Desktop/web search field, optionally scoped to a category

## Props

- `value`: string (required) — Current value of the search input (controlled).
- `onChange`: (value: string) => void (required) — Called as the user types.
- `onClear`: () => void — Called when the clear (×) button is pressed.
- `placeholder`: string — Placeholder shown when the field is empty.
- `small`: boolean — Figma's "Small" variant — 32px row height instead of 40px.
- `scoped`: boolean — Figma's "Scoped" variant.
- `scopeOptions`: SearchWebScopeOption[] — Choices for the scope-select dropdown.
- `scopeValue`: string — Controlled selected scope value.
- `defaultScopeValue`: string — Uncontrolled initial scope value, used only on the first render.
- `onScopeChange`: (value: string) => void — Called when a scope option is chosen.
- `isMagic`: boolean — Figma's "isMagic" variant — swaps the leading glyph for the AI "Magic" icon and accents the borde...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
