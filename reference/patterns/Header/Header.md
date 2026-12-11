# Header

**Import:** `import { Header } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Full site header with search, cart and account; has its own CategoryNav, so skip a standalone one.

## Props

- `categoryNavItems`: CategoryNavProps["items"] — The items of the category nav, passed unchanged to both the desktop and the mobile `CategoryNav`;...
- `cartCount`: number
- `cartPrice`: string
- `mobileVariant`: "classic" | "topnav-blue" | "topnav-white" | "native-android" | "native-ios"
- `accountName`: string — `native-ios` only: the signed-in customer's first name; the top row then reads "Hi, <name>" inste...
- `showLogo`: boolean — Brand mark/logo.
- `showLeadingAction`: boolean — Mobile leading menu/action button.
- `showSearch`: boolean — Search field.
- `showGic`: boolean — GIC / pickup-or-delivery UI.
- `showActions`: boolean — Desktop account/reorder actions.
- `showCart`: boolean — Cart action.
- `showLocationCallout`: boolean — The "Is this the right location?" callout under the desktop GIC.
- `showLanguageSelector`: boolean — A third desktop utility button — language selector.
- `searchBrand`: string — Brand name used in the search placeholder.
- `showDesktopSubNav`: boolean — Renders `CategoryNav` internally; pass `categoryNavItems` to feed it custom items.
- `showMobileSubNav`: boolean — The category/department nav strip below the mobile top bar.
- `showMobileDeliveryBanner`: boolean — The GIC (pickup/delivery + location) banner on the topnav mobile web variants.
- `a11yNavLabel`: string — Override the desktop nav landmark label ("Account and Cart").
- `a11yMobileSearchLabel`: string — Override the search form landmark label, on mobile and on desktop.
- `a11yCategoryNavLabel`: string — Override the category nav landmark label.
- `categoryNavActiveItem`: { label: string; href: string } — The page's own entry in the category nav, marked as the current page.
- `a11yCameraSearchLabel`: string — Override the name of the camera search button of the iOS native variant.
- `a11ySearchLabel`: string — Override the desktop search form landmark label only.