# AutoCareModals

**Import:** `import { AutoCareModals } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Auto Care demo modals (check-in/reschedule/details) switched by openModal. Demo/prototype pattern

## Props

- `openModal`: "checkIn" | "reschedule" | "viewDetails" | null (required)
- `onClose`: () => void (required)
- `onSwitchToCheckIn`: () => void (required)
- `onSwitchToReschedule`: () => void (required)
- `serviceDetails`: ServiceDetails
- `location`: string
- `statusHeading`: string
- `orderTotal`: string