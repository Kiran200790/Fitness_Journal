/**
 * The values a use, family or part question offers, with the plain label and one-line meaning the picker shows
 * (design/ask.mjs) and the value `token --for` lists as the question's options (ask-rule.mjs). No imports.
 */

/** `[value, label, description]`, in the order offered when nothing points at one. */
export const USE_OPTIONS = Object.freeze([
  ['body', 'Body text', 'Paragraphs and longer reading.'],
  ['label', 'A short label', 'Labels on tags, badges and chips.'],
  ['heading', 'A heading', 'Titles and section headings.'],
  ['button-label', 'A button label', 'The words on a button.'],
  ['link', 'A link', 'A link that stands on its own.'],
  ['inline-link', 'A link in a sentence', 'A link inside body text.'],
  ['caption', 'A caption', 'Small supporting text.'],
  ['input', 'Typed input', 'What someone types into a field.'],
  ['placeholder', 'Placeholder text', 'The hint inside an empty field.'],
  ['nav', 'Navigation', 'Navigation items.'],
  ['tag', 'A tag', 'Text on a tag.'],
  ['display', 'Display text', 'Very large headline text.'],
  ['disabled', 'Turned off', 'Text of something that cannot be used now.'],
  ['incidental', 'Incidental', 'Decorative text nobody needs to read.'],
]);
export const FAMILY_OPTIONS = Object.freeze([
  ['action', 'A button or other control you press', 'Buttons, icon buttons and similar controls.'],
  ['input', 'A text input', 'Places where someone types.'],
  ['field', 'A form field', 'The frame around a form control.'],
  ['filter', 'A filter', 'Filter chips and toggles that narrow a list.'],
  ['topNav', 'The top navigation', 'The bar along the top of the page.'],
  ['pageNav', 'Navigation within a page', 'Tabs and in-page navigation.'],
  ['bottomNav', 'The bottom navigation', 'The bar along the bottom of a mobile screen.'],
  ['switch', 'A switch', 'An on/off switch.'],
  ['notice', 'A notice or alert', 'Banners and alerts that tell someone something.'],
  ['progress', 'Progress', 'Progress bars and steps.'],
  ['rating', 'A rating', 'Stars and other ratings.'],
  ['chart', 'A chart', 'Charts and data graphics.'],
  ['loading', 'Loading', 'Spinners and loading placeholders.'],
  ['link', 'A link', 'Links.'],
]);
export const PART_OPTIONS = Object.freeze([
  ['text', 'Text', 'The words themselves.'],
  ['fill', 'A fill', 'The inside of a shape, such as a button.'],
  ['border', 'A border', 'The outline around something.'],
  ['icon', 'An icon', 'An icon or other small graphic.'],
  ['surface', 'A surface', 'A card, panel or sheet things sit on.'],
  ['background', 'The page background', 'Behind everything else.'],
  ['separator', 'A divider', 'A line between things.'],
  ['scrim', 'A dimming overlay', 'The shade behind a dialog.'],
  ['inset', 'An inset', 'A recessed area inside something.'],
  ['gap', 'A gap', 'The space between things.'],
]);
export const OPTIONS = Object.freeze({use: USE_OPTIONS, family: FAMILY_OPTIONS, part: PART_OPTIONS});
