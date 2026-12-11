# Accordion

**Import:** `import { Accordion } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Stacked expandable sections (FAQs, optional details); several open at once, or single-open

## Composition

`Accordion` is part of a compound component. Use together with: `AccordionHeader`, `AccordionPanel`, `AccordionItem`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required)
- `collapsible`: boolean
- `defaultOpenItems`: Array<string | number>
- `divider`: boolean — Draws a line above the first row and below every row, all 1px in `border-subtlest`, so a three-ro...
- `headingLevel`: AccordionHeadingLevel — Heading level (1-6) of every AccordionHeader in this Accordion.
- `multiple`: boolean — Lets several rows stay open at once, so opening one row never closes another or moves its header ...
- `onToggle`: (openItems: Array<string | number>) => void
- `openItems`: Array<string | number>
- `panelRole`: AccordionPanelRole — The role of every open AccordionPanel.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
