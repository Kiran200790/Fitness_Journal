# ActiveCurbsideCard

**Import:** `import { ActiveCurbsideCard } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Compact curbside card: status, pickup tracker, product thumbnails, Check in and View details

## Props

- `storeName`: string (required)
- `status`: string (required)
- `products`: CurbsideProduct[] (required)
- `onCheckIn`: () => void