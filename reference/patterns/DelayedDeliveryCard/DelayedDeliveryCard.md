# DelayedDeliveryCard

**Import:** `import { DelayedDeliveryCard } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Order card for a delayed delivery — warning banner, tracker, and reschedule/pickup/cancel actions

## Props

- `statusHeading`: string (required)
- `delayEstimate`: string (required)
- `products`: OrderProduct[] (required)
- `orderTotal`: string
- `onReschedule`: () => void
- `onPickupInstead`: () => void
- `onViewDetails`: () => void
- `onCancelOrder`: () => void