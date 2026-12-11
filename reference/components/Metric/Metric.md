# Metric

**Import:** `import { Metric } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Compact value readout with optional trend mark (arrow/triangle); compose labels around it for a KPI

## Props

- `title`: ReactNode
- `timescope`: ReactNode
- `textLabel`: ReactNode
- `variant`: "negativeDown" | "negativeUp" | "neutral" | "positiveDown" | "positiveUp"
- `a11yTrendIndicatorLabel`: string
- `a11yLabel`: string — Accessible name for the purpose mark when its meaning is not already present in adjacent text.
- `direction`: "up" | "down" | "neutral" — Direction of change.
- `emphasis`: "subtle" | "prominent" — Visual weight.
- `glyph`: "arrow" | "triangle" | "none" — Purpose mark.
- `tone`: "auto" | "success" | "attention" | "neutral" — Semantic status of the mark.
- `unit`: ReactNode — Optional unit rendered immediately after `value` (e.g.
- `value`: ReactNode (required) — The measured value.

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
