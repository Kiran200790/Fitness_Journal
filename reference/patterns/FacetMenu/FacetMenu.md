# FacetMenu

**Import:** `import { FacetMenu } from "@walmart/ld-kit"`
**Category:** patterns
**Intent:** Facets of a search or browse page: an Accordion of checkbox, radio, switch or range-slider groups

## Props

- `facets`: readonly Facet[] (required) — The facets, one accordion item each in the rail, one pill each (those marked `pill`) in the pills.
- `display`: "rail" | "pills" — How the facets are drawn, both from the same `facets` and the same selection.
- `allFiltersLabel`: string — Text of the "All filters" chip and the title of its Panel.
- `defaultOpenFacets`: readonly number[] — Which facets start open, as indexes into `facets`.
- `selected`: Readonly<Record<string, readonly string[]>> — The selected values per facet, keyed by the facet's `label`, when the host holds the selection.
- `onFacetChange`: (facet: string, selected: string[]) => void — Called with the facet's `label` and the values now selected in it.
- `label`: string — Names the menu: the rail's landmark, or the pills' group.
- `legendPrefix`: string — Hidden text before each facet group's legend, so the group reads "Filter by Brand" when a screen ...
- `showMoreLabel`: string — Text of the button that shows every option of a `maxVisible` facet.
- `showLessLabel`: string — Text of the button that folds a `maxVisible` facet back to its first options.
- `noMatchesLabel`: string — Line shown when a `filterable` facet's field matches no option.
- `id`: string