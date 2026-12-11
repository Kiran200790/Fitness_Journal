# Greeting

**Import:** `import { Greeting } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Empty-state greeting for a new or reset agent chat — avatar, heading, composer, suggestions slot

## Props

- `avatar`: ReactNode — The agent avatar shown above the greeting text — any node (an icon, image, Lottie mark, `Avatar`,...
- `greeting`: ReactNode — The greeting statement (e.g. "Hi Mariah" or "Hi there").
- `headingLevel`: "h1" | "h2" | "h3" — Heading level for the greeting, so it fits the host page's heading outline (e.g.
- `supportText`: ReactNode — Optional supporting copy shown beneath the greeting statement.
- `composer`: ReactNode (required) — The Prompt Composer (or other input surface) for this greeting.
- `composerPosition`: "auto" | "centered" | "bottom" — Pins the composer's position independent of container width — see .
- `showMagicSurface`: boolean — Shows the ambient MagicSurface wash behind the content.
- `disclaimer`: ReactNode — An optional legal / safety caption — pass a real `PromptComposerDisclaimer` (Greeting only lays i...
- `children`: ReactNode — Flexible content shown below the composer — suggested prompts, buttons, cards, or any other team-...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
