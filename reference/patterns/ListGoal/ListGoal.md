# ListGoal

**Import:** `import { ListGoal } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Goal list item with status tag, progress bar, AI insight, alert and navigation chevron

## Props

- `goalName`: string (required)
- `sidekick`: boolean
- `statusTag`: boolean
- `tagEmphasis`: TagStatusEmphasis
- `tagTone`: TagStatusTone
- `tagVariant`: TagVariant — LD3.5 tag variant.
- `tagColor`: TagColor — LD3.5 tag color.
- `tagLabel`: string
- `navigation`: boolean
- `onNavigate`: () => void
- `progressBar`: boolean
- `progressTitle`: string
- `progressValue`: number
- `progressLabel`: string
- `progressValueLabel`: string
- `content`: boolean
- `children`: ReactNode
- `insight`: boolean
- `insightLabel`: string
- `alert`: boolean
- `alertMessage`: string
- `alertAction`: string
- `onAlertAction`: () => void
- `divider`: boolean