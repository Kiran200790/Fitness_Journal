# PromptComposerDisclaimer

**Import:** `import { PromptComposerDisclaimer } from "@walmart/ld-kit"`
**Category:** components
**Intent:** AI agent chat input: attachments, dictation, slash/mention triggers, char counter, generate/stop

## Composition

`PromptComposerDisclaimer` is part of a compound component. Use together with: `PromptComposerSuggestions`, `PromptComposer`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode (required) — The disclaimer copy (may contain links).
- `icon`: ReactNode | boolean — Leading sparkle.
- `align`: "start" | "center" — Horizontal alignment of the caption.
- `size`: "caption" | "body-small" — Typography token to use for the disclaimer.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
