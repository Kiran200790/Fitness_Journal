# SellerCenterTemplate

**Import:** `import { SellerCenterTemplate } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Seller Center screen frame; layout is default, account, takeover, takeoverPanel, loggedOut or custom

## Props

- `layout`: "custom" — Which Seller Center screen this is: default, account, takeover, takeoverPanel, loggedOut, or custom.
- `header`: ReactNode — The bar across the top: a Masthead, or a task bar with close.
- `sideNav`: ReactNode — Columns before the content: a SidebarShell rail (default) or an account menu (account).
- `panel`: ReactNode — A panel after the content, such as task progress or settings.
- `panelLabel`: string — Accessible name for the panel.
- `footer`: ReactNode — A bar pinned below the content, such as Cancel / Back / Next.
- `contentWidth`: "full" | "centered" — Set by named layouts (centered for takeover and loggedOut); only custom may choose.
- `as`: "main" | "div" — The content region's element.
- `skipLinkLabel`: string
- `children`: ReactNode — The screen's content, starting with its one `<h1>`.