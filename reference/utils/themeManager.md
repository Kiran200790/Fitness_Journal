# themeManager

**Import:** `import { ... } from "@walmart/ld-kit/utils/themeManager"`
**Category:** utils · runtime utility
**Intent:** Look up and switch brand themes — the list of supported themes and their metadata

## API

- `AGENT_THEME_CHANGE_EVENT`: "ld-kit-agent-theme-change"
- `AGENT_THEME_NAMES`: readonly ["customer", "partner", "associate", "developer", "wibey-light", "wibey"]
- `cleanAgentTheme`: () => void — Removes the app-wide `data-agent-theme` attribute from `<html>` and clears any persisted agent-th...
- `COLOR_MODE_CHANGE_EVENT`: "ld-kit-color-mode-change"
- `COLOR_MODES`: readonly ["light", "dark"]
- `ColorMode`: any
- `DEFAULT_COLOR_MODE`: "light" | "dark"
- `DEFAULT_THEME`: "LD4 Walmart US" | "Walmart" | "Sam's Club" | "Sam's Club Maverick" | "Walmart B2B" | "Bodega" | "Cashi MX" | "Data Ventures" | "Walmart+" …
- `getAgentTheme`: () => AgentThemeName
- `getColorMode`: () => ColorMode
- `getMegaMode`: () => boolean
- `getTheme`: () => string
- `getThemeNames`: () => string[]
- `initAgentTheme`: () => void
- `initColorMode`: () => void
- `initMegaMode`: () => void
- `initTheme`: () => void — Applies the stored theme, or DEFAULT_THEME.
- `MEGA_CHANGE_EVENT`: "ld-kit-mega-change"
- `setAgentTheme`: (name: AgentThemeName) => void
- `setColorMode`: (mode: ColorMode) => void
- `setMegaMode`: (enabled: boolean) => void
- `setTheme`: (name: string) => void
- `THEME_FONT_CONFIG`: Record<"LD4 Walmart US" | "Walmart" | "Sam's Club" | "Sam's Club Maverick" | "Walmart B2B" | "Bodega" | "Cashi MX" | "Data Ventures" | "Wal…
- `THEME_PRESETS`: Record<string, ThemePreset>
- `ThemePreset`: any

## Types

- `AgentThemeName`
