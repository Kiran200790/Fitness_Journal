# Tooltip

**Import:** `import { Tooltip } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Short hint on hover or focus for an icon or control, or a click-opened info tip with an action

## Props

- `children`: ReactElement (required)
- `content`: string (required)
- `variant`: "label" | "info" — Label is a short, non-interactive hover/focus hint.
- `position`: "above" | "below" | "before" | "after" | "left" | "right" | "topCenter" | "topLeft" | "topRight" | "bottomCenter" | "bottomLeft" | "bottomRight" | "topCenterOrLeft" — The side to open on.
- `relationship`: "label" | "description"
- `showDelay`: number
- `hideDelay`: number
- `title`: string — Header title for the info variant.
- `icon`: boolean — When `true` (default for info), renders a small inverse info Mark.
- `dismissible`: boolean — When `true` (default for info), renders a dismiss control.
- `action`: TooltipAction — Optional action shown under the info message, in the Notice action style (Label 2 with a state wa...
- `dismissA11yLabel`: string — Accessible name for the info dismiss control.
- `open`: boolean — Controlled visibility.
- `defaultOpen`: boolean
- `onOpenChange`: (open: boolean) => void
- `disabled`: boolean — Suppresses the tooltip entirely while `true` — it will not show on hover, focus or click (even wh...