# Banner

**Import:** `import { Banner } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Page-wide message at the top of the page: info, success, warning or error, with actions

## Props

- `a11yLabel`: string — Visually hidden prefix read by screen readers before the banner content, identifying the severity...
- `closeButtonProps`: BannerCloseButtonProps — The props spread to the banner's close button.
- `children`: ReactNode (required) — The message content for the banner.
- `dismissible`: boolean — When `true` (default), renders a dismiss control.
- `onClose`: (event: MouseEvent<HTMLButtonElement>) => void — The callback fired when the banner requests to close.
- `actions`: BannerActions — One or two text actions rendered under the message.
- `title`: ReactNode — Optional title rendered above the message in Label 2.
- `variant`: "error" | "info" | "success" | "warning" — The variant for the banner.
- `size`: "default" | "small"

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
