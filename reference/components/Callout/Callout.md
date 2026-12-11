# Callout

**Import:** `import { Callout } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Anchored onboarding callout that points at a control, with steps, actions and dismiss

## Composition

`Callout` is part of a compound component. Use together with: `CalloutLink`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `a11yContentLabel`: string (required) — The accessibility label describing the content of the callout.
- `children`: ReactNode (required) — The message content for the callout.
- `isOpen`: boolean — If the callout is open.
- `position`: CalloutPosition — The position for the callout.
- `trigger`: ReactElement (required) — The trigger for the callout.
- `triggerRef`: RefObject<HTMLElement> (required) — The trigger ref for the callout.
- `actions`: ReactNode — Custom actions rendered in the callout footer (right-aligned).
- `contentMotion`: "forward" | "back" | null — Direction of the latest step change.
- `contentMotionKey`: number — Changes whenever step content changes, so the crossfade can restart.
- `closeButtonProps`: CalloutCloseButtonProps — The props spread to the callout's dismiss IconButton.
- `messageId`: string — Id for the live message pane, so `aria-labelledby` on the trigger never resolves to the outgoing ...
- `dismissible`: boolean — When `true` (default), renders a dismiss control.
- `onClose`: (event: MouseEvent) => void — The callback fired when the callout requests to close.
- `stepIndicator`: ReactNode — Optional step indicator (e.g.
- `title`: ReactNode — Optional title rendered in the header (Label 2).

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
