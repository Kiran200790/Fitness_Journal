# motionTokens

**Import:** `import { ... } from "@walmart/ld-kit/utils/motionTokens"`
**Category:** utils · runtime utility
**Intent:** Read a motion token's duration or easing at an element for JS timers and the Web Animations API

## API

- `maxMotionMs`: (el: Element | null | undefined, tokens: readonly string[], fallbackMs: number) => number — Longest leading duration among `tokens`, used when a timeout must wait for both a transform and a...
- `motionTokenEasing`: (el: Element | null | undefined, token: string, fallback: string) => string — Easing of a motion duration-plus-easing token as resolved at `el`, for the Web Animations API, wh...
- `motionTokenMs`: (el: Element | null | undefined, token: string, fallbackMs: number) => number — Leading duration of a motion token (`--ld-semantic-motion-*` or `--ld-primitive-motion-*`) as res...
