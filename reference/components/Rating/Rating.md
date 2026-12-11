# Rating

**Import:** `import { Rating } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Star rating display or interactive input (half-star display, one-decimal score; whole-star picker)

## Props

- `type`: "display" | "interactive" — Display vs interactive input.
- `value`: number — Rating value from 0–5.
- `defaultValue`: number — Uncontrolled initial value when `type="interactive"`.
- `onChange`: (value: number) => void — Called when the interactive value changes.
- `size`: "small" | "large" | DeprecatedRatingSize — Size of the star row (and Body text in display mode).
- `inverse`: boolean — Inverse palette for dark / brand-bold surfaces.
- `disabled`: boolean — Disables interactive input.
- `showValue`: boolean — When true (display only), renders the numeric score (e.g.
- `showReviewCount`: boolean — When true (display only), renders the review count in parentheses after the score.
- `reviewCount`: string — Review quantity shown inside parentheses when `showReviewCount` is true (e.g.
- `'aria-label'`: string — Accessible name.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
