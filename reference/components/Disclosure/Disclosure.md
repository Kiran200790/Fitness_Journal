# Disclosure

**Import:** `import { Disclosure } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Single expandable row that shows or hides optional detail under a header; use Accordion for 2+ rows

## Props

- `children`: ReactNode — Content revealed inside the panel when the row is open.
- `defaultOpen`: boolean — Initial open state when uncontrolled.
- `disabled`: boolean — Disables the trigger — it is excluded from keyboard focus and cannot be toggled, matching Figma's...
- `divider`: boolean — Renders the bottom divider line, matching Figma's `Divider` boolean property on `[LD4] Accordion ...
- `headingLevel`: 1 | 2 | 3 | 4 | 5 | 6 — Wraps the trigger button in an `<hN>` of this level, as the WAI-ARIA accordion pattern requires.
- `onClick`: MouseEventHandler<HTMLButtonElement> — Called when the trigger is clicked, before the row toggles.
- `onOpenChange`: (open: boolean) => void — Called with the next open state whenever the trigger is activated.
- `open`: boolean — Open state, controlled.
- `panelRole`: "region" | "none" — The role of the open panel.
- `panelProps`: Omit<ComponentPropsWithoutRef<"div">, "children" | "className" | "id" | "style"> — Extra attributes for the panel element, applied after its default role and `aria-labelledby` (pas...
- `title`: ReactNode (required) — The row's clickable label.
- `triggerTitle`: string — The trigger button's native `title` attribute (tooltip text).

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
