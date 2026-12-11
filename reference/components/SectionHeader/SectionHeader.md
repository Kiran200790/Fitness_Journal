# SectionHeader

**Import:** `import { SectionHeader } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Section title with optional supporting text, tag, and one trailing action (Headline 2 by default)

## Props

- `variant`: "primary" | "secondary" | "tertiary" — The visual style for the title and supporting text.
- `title`: string (required) — The section's title text.
- `headingLevel`: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" — The HTML heading element rendered for `title`.
- `headingId`: string — Sets the `id` of the heading element, so a parent can name its region with `aria-labelledby` (for...
- `description`: string — Supporting text shown below the title.
- `tag`: ReactNode — Content rendered next to the title, such as a `<Tag>` (also for a count).
- `trailing`: ReactNode — Content rendered at the end of the header: one `Link`/`LinkButton`, one `Button`, or a group of `...
- `size`: "large" | "small"
- `count`: number | string — A count shown after the title in parentheses, such as (5).
- `actions`: ReactNode — Controls rendered at the end of the header, before any trailing link or chevron.
- `trailingLabel`: string — The label of the trailing LinkButton with `trailing="link"`.
- `trailingHref`: string — The address the trailing LinkButton opens with `trailing="link"`; unset, it renders a button.
- `onTrailingClick`: () => void — Called when the trailing LinkButton is clicked with `trailing="link"`.
- `expanded`: boolean — Whether the section is expanded, with `trailing="chevron"`.
- `onExpandChange`: (expanded: boolean) => void — Called when the chevron is toggled, with `trailing="chevron"`.
- `divider`: boolean — Renders a `Divider` below the header.
- `titleWrap`: boolean
- `inset`: "default" | "none"

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
