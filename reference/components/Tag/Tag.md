# Tag

**Import:** `import { Tag } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Short text tag: category (decorative, dismissible or link), status (tone) or signal (merch flag)

## Props

- `type`: "category" — The kind of tag: `category` (default) classifies content by topic, `status` communicates a semant...
- `color`: "blue" | "cyan" | "teal" | "purple" | "pink" | "orange" | "brand" | "brandBold" | "edited" | "gray" | "green" | "info" | "negative" | "neutral" | "positive" | "red" | "spark" | "warning" | "yellow" — The decorative color.
- `size`: "x-small" | "small" | "medium" | "large" — The size.
- `variant`: "default" | "primary" | "secondary" | "tertiary" — `default` is display-only.
- `children`: ReactNode — The label.
- `leading`: ReactNode — An optional icon shown before the label.
- `onDismiss`: (event: MouseEvent<HTMLButtonElement>) => void — Called when the tag is activated.
- `href`: string (required) — The destination.
- `tone`: "neutral" | "brand" | "success" | "warning" | "attention" — The semantic tone.
- `emphasis`: "strong" | "subtle" — `strong` is a filled tag for standalone or critical statuses; `subtle` is muted for repeated rows...
- `trailing`: ReactNode — An optional decorative icon shown after the label.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
