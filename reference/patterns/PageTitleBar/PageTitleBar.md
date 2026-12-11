# PageTitleBar

**Import:** `import { PageTitleBar } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Page header with title, actions, alert, filters/search and metrics ribbon

## Props

- `variant`: "1-row" | "2-row" | "3-row" — Controls which rows are rendered. - '1-row': page header + alert only - '2-row': page header + al...
- `title`: string (required) — Page title displayed in the title row.
- `headingLevel`: 1 | 2 | 3 | 4 | 5 | 6 — Heading level for the title.
- `supportingText`: string — Supporting text displayed below the title row.
- `breadcrumbs`: PageTitleBarBreadcrumb[] — Breadcrumb items rendered above the title row.
- `backButtonA11yLabel`: string — Accessible label for the back button.
- `infoTooltipText`: string — Text shown in a tooltip on the info icon next to the title.
- `tagLabel`: string — Tag label displayed next to the title.
- `actions`: PageTitleBarAction[] — Action buttons rendered in the trailing slot.
- `alert`: PageTitleBarAlert | null — When provided, renders an Alert below the page header.
- `filters`: PageTitleBarFilter[] — Filter pill buttons rendered in the page scope row.
- `searchPlaceholder`: string — Placeholder text for the search field.
- `searchButtonLabel`: string — Label for the search submit button.
- `searchValue`: string — Current search text.
- `defaultSearchValue`: string — Initial search text when `searchValue` is not provided.
- `onSearchChange`: (value: string) => void — Called as the user types.
- `onSearch`: (value: string) => void — Called when the search button is clicked or Enter is pressed.
- `timeRangeLabel`: string — Label for the time range selector button.
- `onTimeRangeClick`: () => void — Called when the time range button is clicked.
- `metrics`: PageTitleBarMetric[] — Metric blocks rendered in the data ribbon.