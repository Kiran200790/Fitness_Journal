# CarouselProductCard

**Import:** `import { CarouselProductCard } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Small product card for scrolling rows: image, price and an Add button

## Props

- `image`: string (required)
- `name`: string (required)
- `price`: string (required)
- `cents`: string (required)
- `onAddToCart`: () => void
- `cartQty`: number
- `onCartQtyChange`: (qty: number) => void