# PromoBanner

**Import:** `import { PromoBanner } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Full-width promo plate: headline, one line, optional CTA; over an image, pick the tone that passes

## Props

- `href`: string — Where the plate leads.
- `ctaLabel`: string — The call to action's visible label.
- `ctaVariant`: "secondary" | "link" — The call to action's form: `secondary` renders the kit `Button`'s secondary pill; `link` renders ...
- `headline`: string — The offer, rendered as a real heading.
- `body`: string — The supporting line under the headline.
- `fillSrc`: string — The fill layer: full-bleed artwork behind the three slots.
- `fillMedia`: ReactNode — The fill layer as a node, for `fillSrc`'s place: a gray block in a layout prototype, a video, a p...
- `startArt`: PromoBannerArt — Side art in the start column: a decorative (`alt=""`) image in a 16:9 box, given as its URL, or a...
- `endArt`: PromoBannerArt — Side art in the end column, given as for `startArt`.
- `startMedia`: ReactNode — Start media as a node, for `startArt`'s place: it fills the same 16:9 art box, cropped the same w...
- `endMedia`: ReactNode — End media as a node, given as for `startMedia`.
- `size`: "default" | "hero" — `default` is the plate that repeats down a page.
- `headingLevel`: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" — Heading tag.
- `tone`: "high-key" | "low-key" — The style variant, named by how it looks: dark image, light text (`low-key`) is a dark ground wit...

## Common props

This component pipes props through `applyCommonProps`, so it also accepts:

- ⚠️ `className` and `style` are **omitted from this component's TS prop union** (e.g. `Omit<…, 'className' | 'style'>`). Use `UNSAFE_className` and `UNSAFE_style` — they pass through at runtime and are the only TS-safe options for this component.
- `UNSAFE_className` / `UNSAFE_style` — runtime aliases (the only TS-safe styling hooks here).
- Standard DOM attributes that match the underlying element (`id`, `data-*`, `aria-*`, event handlers, etc.).
