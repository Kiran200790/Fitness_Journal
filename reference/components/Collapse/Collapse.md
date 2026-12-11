# Collapse

**Import:** `import { Collapse } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Expand / collapse inline content

## Props

- `fade`: boolean — Fades the content in and slides it down 0.5rem into place as it expands, and fades it back out an...
- `isOpen`: boolean — Whether the content is expanded.
- `onEntered`: () => void — Called once the content has finished expanding.
- `onExited`: () => void — Called once the content has finished collapsing, just before it unmounts — where to take a step t...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
