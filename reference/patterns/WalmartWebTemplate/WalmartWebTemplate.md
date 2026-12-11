# WalmartWebTemplate

**Import:** `import { WalmartWebTemplate } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Walmart Web frame: Header and Footer around an open main for any sections; mount once above routes

## Props

- `headerProps`: HeaderProps — Props passed to the Walmart Header the template renders above the content.
- `footerProps`: FooterProps — Props passed to the Walmart Footer the template renders below the content.
- `children`: ReactNode — The route's page: the kit's `<Page>` holding sections placed straight in `main`, or one component...