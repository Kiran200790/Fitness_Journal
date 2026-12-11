# AgentChatSidebarProvider

**Import:** `import { AgentChatSidebarProvider } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Collapsible, resizable left rail for agent chat apps; for generic app navigation, use NavSideWeb

## Composition

`AgentChatSidebarProvider` is part of a compound component. Use together with: `AgentChatSidebarSeparator`, `AgentChatSidebar`, `AgentChatSidebarTrigger`, `AgentChatSidebarLockToggle`, `AgentChatSidebarHeader`, `AgentChatSidebarContent`, `AgentChatSidebarItem`, `AgentChatSidebarSection`, `AgentChatSidebarTextItem`, `AgentChatSidebarSegment`, `AgentChatSidebarFooter`.

All pieces import from the same path (`@walmart/ld-kit`). See each sibling's `.md` for its API.

## Props

- `children`: ReactNode
- `collapsed`: boolean — Controlled collapsed state.
- `defaultCollapsed`: boolean — Initial collapsed state when uncontrolled.
- `onCollapsedChange`: (collapsed: boolean) => void — Called when the collapsed state changes (controlled or uncontrolled).