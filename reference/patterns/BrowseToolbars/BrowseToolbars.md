# BrowseToolbars

**Import:** `import { BrowseToolbars } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Browse toolbars: filter pills with Clear all and sort, a local search field, and a link-tile row

## Props

- `query`: string — Query shown in the search field row (back button and SearchBar).
- `onQueryChange`: (value: string) => void — Called as the user edits the query.
- `onClear`: () => void — Called when the clear (×) button is pressed.
- `onBack`: () => void — Called when the back button is pressed.
- `backLabel`: string — Names the back button.
- `placeholder`: string — Placeholder shown when the field is empty.
- `label`: string — Names the search landmark.
- `filters`: ReactNode — The filter pills at the start of the filters toolbar, such as FacetMenu with `display="pills"`.
- `sort`: ReactNode — The sort control at the end of the filters toolbar, such as a Select.
- `onClearAll`: () => void — Shows the Clear all button after the pills and calls this when it is pressed.
- `clearAllLabel`: string — Text of the Clear all button.
- `links`: ReactNode — The links toolbar, a row of link tiles such as `<Grid preset="small-link-row">` holding LinkTiles.