# BottomSheet

**Import:** `import { BottomSheet } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Bottom modal sheet for a short task or decision; partial or full height, optional swipe to dismiss

## Props

- `actions`: ReactNode — The actions for the bottom sheet.
- `backButtonProps`: BottomSheetBackButtonProps — The props spread to the bottom sheet's back button.
- `children`: ReactNode (required) — The content for the bottom sheet.
- `closeButtonProps`: BottomSheetCloseButtonProps — The props spread to the bottom sheet's close button.
- `dragToDismiss`: boolean — Lets the user swipe the sheet down to dismiss it, and shows the grabber at the top of the sheet.
- `height`: "partial" | "full" — Whether the sheet hugs its content up to about 75% of the viewport (`partial`) or fills the avail...
- `isOpen`: boolean — If the bottom sheet is open.
- `onBack`: (event: MouseEvent<HTMLButtonElement>) => void — Called when the back button is activated.
- `onClose`: (event: BottomSheetCloseEvent) => void (required) — The callback fired when the bottom sheet requests to close.
- `onClosed`: () => void — The callback fired when the bottom sheet transition has ended.
- `showBack`: boolean — Shows a leading back button in the header.
- `showClose`: boolean — Shows the trailing close button in the header.
- `title`: ReactNode (required) — The title for the bottom sheet.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
