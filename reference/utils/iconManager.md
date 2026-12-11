# iconManager

**Import:** `import { ... } from "@walmart/ld-kit/utils/iconManager"`
**Category:** utils · runtime utility
**Intent:** Look up icon names available in the active theme icon font

## API

- `FONT_CSS_CLASS`: Record<string, string>
- `getCommonIcons`: () => string[] — Icon names present in every icon font — safe to use regardless of theme.
- `getIconFontInfo`: (font: IconFontKey) => IconFontInfo
- `getIconsForTheme`: (theme: ThemeName) => string[] — Names of icons available in the theme's primary icon font.
- `getThemeIconCssPrefix`: (theme: ThemeName) => string
- `getThemePrimaryIconFont`: (theme: ThemeName) => string
- `hasIcon`: (font: IconFontKey, name: string) => boolean
- `hasIconForTheme`: (theme: ThemeName, name: string) => boolean
- `listIconFonts`: () => IconFontKey[]
- `listIcons`: (font: IconFontKey) => string[]
- `loadIconFont`: (fontKey: string) => void
- `resolveIconFont`: (theme: ThemeName, name: string) => IconFontKey | null — Returns the first font in the theme's fallback order that has `name`, or `null` when no icon font...
- `searchIcons`: (font: IconFontKey, query: string) => string[]
- `THEME_FONT_CONFIG`: Record<"LD4 Walmart US" | "Walmart" | "Sam's Club" | "Sam's Club Maverick" | "Walmart B2B" | "Bodega" | "Cashi MX" | "Data Ventures" | "Wal…
- `useThemeIconPrefix`: () => string
- `useThemeMediaKey`: () => string

## Types

- `IconFontInfo`
- `IconFontKey`
