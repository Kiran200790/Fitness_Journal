# AgentFrameworkWorkspace

**Import:** `import { AgentFrameworkWorkspace } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Arrangeable group of AgentFramework cards — drag to split or stack, resize, maximize, open/close

## Props

- `items`: AgentFrameworkItem[] (required)
- `onReorder`: (next: AgentFrameworkItem[]) => void (required)
- `activeId`: string | null (required)
- `onActiveChange`: (id: string) => void (required)
- `onClose`: (id: string) => void
- `onAdd`: () => void
- `maxItems`: number
- `allowCloseLast`: boolean
- `framed`: boolean
- `caption`: ReactNode
- `panelPadding`: number
- `disableCloseAnimation`: boolean
- `onExitStart`: (id: string) => void
- `stackSecondFramework`: boolean
- `gapStack`: boolean
- `overlayExpanded`: boolean
- `onExpand`: () => void
- `onMaximizedIdChange`: (id: string | null) => void
- `a11yLabel`: string