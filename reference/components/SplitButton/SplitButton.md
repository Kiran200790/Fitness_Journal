# SplitButton

**Import:** `import { SplitButton } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Main action with a menu of alternatives beside it

## Props

- `children`: ReactNode (required) — The main action's label.
- `onClick`: MouseEventHandler<HTMLButtonElement> — The main action.
- `menu`: ReactNode (required) — The menu's items: `MenuItem`s, as `Menu` takes them.
- `menuA11yLabel`: string (required) — Names the chevron for screen readers, e.g. "More allow options".
- `menuPosition`: "auto" | "bottom" | "top" — Which side of the button the menu opens on: `auto` opens below, or above when only above has room...
- `variant`: SplitButtonVariant — The variant for both halves.
- `size`: ButtonSize — The size for both halves.
- `shape`: ButtonShape — The shape of the outer corners.
- `disabled`: boolean — If both halves are disabled.
- `isLoading`: boolean — If the main action is in progress: the main half shows a spinner, and both halves are `aria-disab...
- `loadingLabel`: string — Visually-hidden label announced by screen readers during the loading state.
- `leading`: ReactNode — The leading content for the main half.
- `isFullWidth`: boolean — If the split button fills its container.
- `type`: ButtonType — The type for the main half.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
