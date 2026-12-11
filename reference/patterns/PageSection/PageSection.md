# PageSection

**Import:** `import { PageSection } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Page section: an h2-named region or nested unnamed group with optional description, link, one part

## Props

- `heading`: string (required) — The section's heading.
- `count`: number | string — A count after the heading, in parentheses, such as the number of results.
- `description`: string — Text below the heading.
- `actions`: ReactNode — Controls at the end of the heading row that act on the section's part, such as a sort menu or a F...
- `link`: PageSectionLink — A link at the end of the heading row, for example to the full list.
- `headingId`: string — The `id` of the heading, which names the section through `aria-labelledby`.
- `headingVisuallyHidden`: boolean — Hides the heading visually.
- `children`: ReactNode (required) — The one part this section holds: a Carousel, Collage, prose block, search results.
- `as`: "section" | "div" — The element rendered.