# Theming

**Import:** `import { ... } from "@walmart/ld-kit/theming"`
**Category:** utils · runtime utility
**Intent:** Theme runtime — initialize and switch the active brand theme for the whole app

## API

- `applyColorMode`: (mode: ColorMode) => void — Sets `data-ld-mode` on `<html>`.
- `applyTheme`: (theme: ThemeName) => void
- `COLOR_MODE_CHANGE_EVENT`: "ld-kit-color-mode-change"
- `COLOR_MODES`: readonly ["light", "dark"]
- `DEFAULT_COLOR_MODE`: "light" | "dark"
- `DEFAULT_THEME`: "LD4 Walmart US" | "Walmart" | "Sam's Club" | "Sam's Club Maverick" | "Walmart B2B" | "Bodega" | "Cashi MX" | "Data Ventures" | "Walmart+" …
- `FONT_CSS_CLASS`: Record<string, string>
- `getCurrentColorMode`: () => ColorMode
- `getCurrentTheme`: () => ThemeName
- `getThemeIconCssPrefix`: (theme: ThemeName) => string
- `getThemePrimaryIconFont`: (theme: ThemeName) => string — Returns the manifest key for the theme's primary icon font (e.g. 'wcp', 'bodega').
- `isColorMode`: (value: unknown) => value is ColorMode
- `loadIconFont`: (fontKey: string) => void
- `loadThemeFonts`: (theme: ThemeName) => void
- `resolveInitialColorMode`: () => ColorMode
- `THEME_FONT_CONFIG`: Record<"LD4 Walmart US" | "Walmart" | "Sam's Club" | "Sam's Club Maverick" | "Walmart B2B" | "Bodega" | "Cashi MX" | "Data Ventures" | "Wal…
- `THEME_NAMES`: readonly ["LD4 Walmart US", "Walmart", "Sam's Club", "Sam's Club Maverick", "Walmart B2B", "Bodega", "Cashi MX", "Data Ventures", "Walmart+…
- `THEME_PRESETS`: Record<string, ThemePreset>
- `useColorMode`: () => ColorMode — Returns the active colour mode and re-renders when it changes.
- `useCurrentTheme`: () => ThemeName — Returns the active theme name and re-renders when it changes.
- `useInitializeTheming`: (defaultTheme?: ThemeName, allowedThemes?: readonly ThemeName[]) => void
- `useThemeIconPrefix`: () => string
- `useThemeMediaKey`: () => string — Returns the active tenant's primary icon/media font key (e.g. 'wcp', 'sams-club', 'bodega').

## Types

- `ColorMode`
- `ThemeName`
- `ThemePreset`
