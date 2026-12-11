# IconButton

**Import:** `import { IconButton } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Icon-only button for one compact action, such as search, close or edit (requires a11yLabel)

## Props

- `a11yLabel`: string — The accessible label for the icon button.
- `children`: ReactNode — The content for the icon button.
- `size`: "large" | "medium" | "small" | "xsmall" — The size for the icon button.
- `variant`: IconButtonVariant — The visual style for the icon button.
- `inverse`: boolean — Quaternary on a dark surface (bg-inverse): a transparent ghost button with an inverse icon.
- `color`: "default" | "white" | "primary" | "secondary" | "tertiary" — LD3.5 emphasis color.
- `href`: string (required) — The href for the icon button (Anchor only).
- `disabled`: boolean — If the icon button is disabled (Button only).

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
