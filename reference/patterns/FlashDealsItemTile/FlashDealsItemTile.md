# FlashDealsItemTile

**Import:** `import { FlashDealsItemTile } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Deal tile with price, was price, flag, heart and an Add or Options button

## Props

- `image`: string (required)
- `name`: string (required)
- `price`: string (required)
- `cents`: string (required)
- `originalPrice`: string
- `pricePrefix`: string
- `badge`: { label: string; type: BadgeType }
- `optionsText`: string
- `actionType`: "add" | "options" (required)
- `idx`: number (required)
- `onAddToCart`: () => void
- `hearted`: boolean
- `onHeartChange`: (hearted: boolean) => void
- `cartQty`: number
- `onCartQtyChange`: (qty: number) => void