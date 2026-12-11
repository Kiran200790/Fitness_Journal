# FlashDealsCarousel

**Import:** `import { FlashDealsCarousel } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Homepage row of discounted items that scrolls sideways, with an Add button on each

## Props

- `onAddToCart`: (item: { sku: string; name: string; priceCents: number }) => void — Called when a deal's "Add" button is pressed, with the deal's cart identity.