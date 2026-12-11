# useSnackbar

**Import:** `import { useSnackbar } from "@walmart/ld-kit"`
**Category:** components · React hook
**Intent:** Snackbars provide brief, temporary feedback about an action or system outcome without interruptin...

## Signature

```ts
useSnackbar()
```

## Options

_(takes no arguments)_

## Usage notes

Snackbars provide brief, temporary feedback about an action or system
outcome without interrupting the current task. They may include one action.
Warning, error, and success include an inverse Mark; default does not.

`addSnack` queues: one snackbar shows at a time, and the next appears after
it leaves. Every snackbar dismisses itself after its display time.
