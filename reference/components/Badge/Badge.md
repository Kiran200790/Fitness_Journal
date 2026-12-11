# Badge

**Import:** `import { Badge } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Status overlay on a host's corner: presence dot, count, short label (e.g. "NEW") or Mark shape

## Props

- `a11yLabel`: string — Accessible name.
- `children`: ReactNode — The host element to anchor the badge to.
- `count`: number | string — The number to display.
- `decorative`: boolean — Marks a standalone `dot`/`shape` badge as decorative — hidden from assistive tech.
- `label`: string — The text to display.
- `position`: "topLeft" | "topRight" | "bottomLeft" | "bottomRight" — Which corner of `children` the badge overlays.
- `size`: "default" | "small" | DeprecatedBadgeSize — `medium` is the deprecated LD3.5 name of `default`.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
