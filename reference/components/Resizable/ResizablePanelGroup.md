# ResizablePanelGroup

**Import:** `import { ResizablePanelGroup } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Resizable panel groups for split panes, inspector layouts and adjustable work surfaces

## Composition

`ResizablePanelGroup` is part of a compound component. Use together with: `ResizablePanel`, `ResizableHandle`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `direction`: "horizontal" | "vertical" — AX/PX legacy alias for 's `orientation` prop. v4 of `react-resizable-panels` renamed `direction` ...
- `orientation`: "horizontal" | "vertical"
- `groupRef`: RefObject<GroupImperativeHandle | null> — Imperative ref for programmatic layout control (e.g.