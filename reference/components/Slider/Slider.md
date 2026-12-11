# Slider

**Import:** `import { Slider } from "@walmart/ld-kit"`
**Category:** components
**Intent:** Draggable slider for one value or a two-handle range within bounds (brand or neutral)

## Props

- `min`: number — Minimum value.
- `max`: number — Maximum value.
- `step`: number — Step increment.
- `value`: number[] — Controlled value.
- `defaultValue`: number[] — Uncontrolled default value.
- `onValueChange`: (value: number[]) => void — Callback fired on value change.
- `disabled`: boolean — Disable the slider.
- `variant`: SliderVariant — Colour style.
- `label`: ReactNode — Label rendered at the top-left of the slider.
- `valueLabel`: ReactNode | boolean — Value rendered at the top-right of the slider.
- `formatValue`: (value: number) => string — Formats a single handle's value for the value bubble shown while dragging, for `valueLabel={true}...
- `minLabel`: ReactNode — Supporting value rendered at the bottom-left (e.g. the minimum).
- `maxLabel`: ReactNode — Supporting value rendered at the bottom-right (e.g. the maximum).
- `name`: string — Hidden input name for form submission.
- `ariaLabel`: string — Accessible name for the slider.
- `ticks`: boolean — Show tick marks at fixed 10% intervals along the track (9 ticks, 10%–90%).
- `size`: "large" | "small" — LD3.5 size.
- `orientation`: "horizontal" | "vertical" — LD3.5 orientation.
- `isRequired`: boolean — LD3.5 required marker (a `*` after the label).
- `tooltip`: string — LD3.5 info-icon tooltip next to the label.