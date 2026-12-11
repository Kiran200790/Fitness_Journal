# DataTableConfigPanel

**Import:** `import { DataTableConfigPanel } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Deprecated: use Panel. A side panel to show, hide, pin and reorder the columns of a table

## Props

- `isOpen`: boolean (required)
- `onClose`: () => void (required)
- `title`: string
- `columns`: DataTableColumnConfig[] (required)
- `onApply`: (columns: DataTableColumnConfig[]) => void (required)