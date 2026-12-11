# Browse

**Import:** `import { Browse } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Browse section: toolbars, facet rail, shelves and Pagination as props; presets are named prop sets

## Props

- `preset`: "basic" | "shop" | "search" | "category" — A named set of the properties below (see `BROWSE_PRESET_TABLE`); explicit props override it. basi...
- `label`: string — The text of the section's visually hidden h2, which names the region.
- `filters`: boolean — Turns the filters toolbar (the facet pills, Clear all and sort) on or off, overriding the preset.
- `search`: boolean — Turns the search toolbar (a SearchBar over the shelf) on or off, overriding the preset.
- `links`: boolean — Turns the links toolbar (link tiles in a small-link-row Grid) on or off, overriding the preset.
- `rail`: boolean — Turns the facet rail beside the shelves on or off, overriding the preset.
- `heading`: string (required) — The main shelf's heading, an h3 nested under the section's hidden h2, such as "Results for 'tvs'".
- `count`: number | string — Result count after the main shelf's heading in parentheses, as `442` or `"1,000+"`.
- `description`: string — The line under the main shelf's heading, such as "Uses item details.
- `facetMenuProps`: Omit<FacetMenuProps, "display" | "selected" | "onFacetChange" | "id"> — FacetMenu's own props for the facets: `facets`, `defaultOpenFacets`, `label`, `legendPrefix`, `al...
- `toolbarProps`: Omit<BrowseToolbarsProps, "filters" | "sort" | "onClearAll" | "links"> — BrowseToolbars' own props for the toolbars' settings: `query`, `onQueryChange`, `onClear`, `place...
- `linkTiles`: readonly LinkTileProps[] — The link tiles of the links toolbar: each entry is a LinkTile's own props (`label`, `href`, `imag...
- `linksLabel`: string — Names the links toolbar's list.
- `searchLabel`: string — Names the search toolbar's field.
- `tiles`: readonly ItemTileProps[] — The main shelf's results, each an ItemTile's own props, rendered unchanged by `<Grid preset="item...
- `shelves`: readonly BrowseShelf[] — Extra shelves after the main one, in reading order.
- `relatedSearches`: readonly BrowseRelatedSearch[] — Related searches after the shelves: link chips in a nested PageSection (an h3).
- `relatedSearchesLabel`: string — The heading of the related searches.
- `sort`: BrowseSort — Sort control at the end of the filters toolbar.
- `selected`: BrowseSelection — The selected values per facet, keyed by the facet's `label`, when the host holds the selection (c...
- `defaultSelected`: BrowseSelection — The selection to start from when Browse holds it, keyed by the facet's `label`.
- `onSelectedChange`: (facet: string, selected: string[]) => void — Called with the facet's `label` and the values now selected in it, whenever the selection changes.
- `countStatusLabel`: string — Word after the count in the polite status announced when the count changes, such as "442 results".
- `emptyMessage`: string — Visible message when no tile matches, such as after filtering.
- `filteredByLabel`: string — Words between the count and the applied filters in the status message: "24 results, filtered by C...
- `andLabel`: string — The word joining the last two applied filters in the status message.
- `filtersButtonLabel`: string — Text of the button that opens the rail below 600px when there are no pills.
- `pagination`: ReactNode — Pagination last, under the shelves; it pages the main shelf, such as ld-kit's Pagination.
- `loading`: boolean — Loading state: one gray slot per tile in place of the main shelf's results, the grid marked `aria...
- `loadingLabel`: string — Accessible name of the loading state.
- `loadingCount`: number — Number of slots shown while `loading`.
- `children`: ReactNode — Your own tiles for the main shelf, one per child, in place of `tiles`.