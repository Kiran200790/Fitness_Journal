# usePageSectionHeadingId

**Import:** `import { usePageSectionHeadingId } from "@walmart/ld-kit"`
**Category:** patterns · React hook
**Intent:** A part inside a PageSection can call this to name itself with the section's heading via aria-labe...

## Signature

```ts
usePageSectionHeadingId(): string | undefined
```

## Options

_(takes no arguments)_

## Returns

`string | undefined`

## Usage notes

A part inside a PageSection can call this to name itself with the section's heading via aria-labelledby, so a
composition needs no id wiring. A top-level PageSection's `<section>` is the named region; a part inside it must
not create a second region with the same name.
