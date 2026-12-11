# Living Design Scaffold

> **This README describes a project scaffolded from `@walmart/ld-kit`** — an app that *consumes* Living Design. Everything below applies to that generated project, not to the `ld-kit` repo that produces it. If you are contributing to `ld-kit` itself (adding or changing Living Design components), read `AGENTS.md` at the root of the `ld-kit` repo instead — the rules there are different, and in several places the opposite of these.

A standalone Vite + React + Tailwind scaffold pre-loaded with Living Design components. Use it with Claude Code, Cursor, or any IDE to vibe quickly with the Living Design system.

## Prerequisites

- **Node.js 22** (see `.nvmrc`)
- **npm**

## Getting Started

### macOS / Linux

```bash
# Point nvm at the Walmart Node.js mirror so installs work on-network
export NVM_NODEJS_ORG_MIRROR="https://repository.walmart.com/content/repositories/nodejs/"
nvm install          # install Node 22 (see .nvmrc) from the Walmart mirror
nvm use              # switch to Node 22
npm install          # install dependencies (registry + proxy are pinned in .npmrc)
npm run dev          # start dev server on http://localhost:3099
```

### Windows

1. Install **Node.js 22 LTS** with the official Windows installer (`.msi`) from
   [nodejs.org](https://nodejs.org/en/download). Keep the default options; the
   installer puts both `node` and `npm` on your `PATH`.
2. Open a **new** PowerShell or Command Prompt window (so it picks up the new
   `PATH`), go to the project folder, and run:

   ```powershell
   node --version       # should print v22.x (or newer)
   npm install          # install dependencies (registry + proxy are pinned in .npmrc)
   npm run dev          # start dev server on http://localhost:3099
   ```

Alternative: **nvm-windows** (a separate project from macOS/Linux `nvm`). It
does **not** read `.nvmrc`. On the Walmart network, point it at Walmart's
Artifactory Node.js mirror. Do not use the `repository.walmart.com` mirror from
the macOS/Linux steps: its `index.json` is out of date, so nvm-windows rejects
every Node 22 release from it. `nvm use` creates a symlink, so it needs Windows
Developer Mode or an admin prompt.

```powershell
nvm node_mirror https://generic.artifacts.walmart.com/artifactory/nodejs-releases-generic-release-remote/
nvm install 22
nvm use 22
```

Off the Walmart network, run `nvm node_mirror` with no URL to go back to
nodejs.org.

Every npm script and agent hook in this project is plain `node …`, so
PowerShell, Command Prompt and Git Bash all work. The browser used by the
accessibility scan (Chromium) is **not** downloaded during `npm install`; it is
fetched automatically the first time `npm run a11y:scan` runs. If `HTTPS_PROXY`
is not set, the download uses the proxy from `.npmrc`, then retries without it.
If it still fails, the message explains how to set a proxy.

## Project Structure

```
src/
  App.tsx                  # Your starting point — edit this!
  main.tsx                 # React root mount (no need to touch)
  styles/
    index.css              # Tailwind directives + project-level CSS overrides
reference/                  # Generated, read-only docs for every component/pattern/util
components.json              # Machine-readable manifest backing scripts/ld/
```

Components, patterns, hooks, and shared utilities are **not** copied into this
project — they come from the `@walmart/ld-kit` npm package (already added as a
dependency in `package.json`). `reference/` holds generated, read-only
documentation for everything the package ships, so you can look up prop APIs
before installing anything.

## Using Components

Import components and patterns directly from `@walmart/ld-kit`; import shared
utilities from their public subpath (shown by `node scripts/ld/cli.mjs show <Name>`):

```tsx
import { Button, Card, TextField, Accordion } from '@walmart/ld-kit';
import { Header, OrderCard } from '@walmart/ld-kit';
import { useInitializeTheming } from '@walmart/ld-kit/theming';
import { useHeaderCartBindings } from '@walmart/ld-kit/store';
import '@walmart/ld-kit/styles.css'; // once, in your app entry
```

Skim `.cursor/rules/components-index.mdc` (or `.claude/rules/components-index.md`) for the component catalogue. For prop API + usage notes on a specific component, read `reference/<category>/<Name>/<Name>.md` (the `docPath` in `components.json`) or run `node scripts/ld/cli.mjs show <Name>`.

## Adding New Components

Living Design components and patterns are library code, installed via
`node_modules/@walmart/ld-kit` — never edit them there, and never recreate them
locally. Build your own app-specific components in your own files, composing
the library's public exports.

## Context & Guidelines

### The context engine

`scripts/ld/` is a small, dependency-free CLI that answers "which rules and
components apply to this task?" It reads this project's own `rules/` and
`components.json`, so its answers always match the kit version you have.

```bash
node scripts/ld/cli.mjs context "build a PDP with product cards"
node scripts/ld/cli.mjs search bottom drawer     # rules AND components, ranked
node scripts/ld/cli.mjs show ProductService      # full API for one thing
node scripts/ld/cli.mjs rule a11y#forms          # one rule section
node scripts/ld/cli.mjs utils                    # what runtime services exist
node scripts/ld/cli.mjs token "padding: 16px; color: #333"   # the token for a raw value
node scripts/ld/cli.mjs doctor                   # is it all wired up?
```

There are `npm run ld*` aliases for these (see Scripts), but the `node` form is
what the agent rules use: it needs no install and works from **any** working
directory, since the engine locates its own project from its own path. That
matters when your editor is open on the folder *above* this one.

**For humans:** `npm run ld:menu` browses the rules and dry-runs what a given
ask would retrieve, with scores. `node scripts/ld/cli.mjs explain "<ask>"` is
the same thing non-interactively.

Your agent also gets a short, advisory context block injected on each turn (see
`.claude/settings.json` → `UserPromptSubmit`). It is de-duplicated across the
session, so a long conversation does not keep paying for the same rules. Set
`LD_CONTEXT_OFF=1` to turn it off; the accessibility loop is independent and
unaffected.

### Rule files

- `rules/` — canonical, always visible to any tool
- `.cursor/rules/` — Cursor (auto-loaded)
- `.claude/rules/` + `.claude/CLAUDE.md` — Claude Code
- `.github/instructions/` + `.github/copilot-instructions.md` — Copilot
- `AGENTS.md` — general agent orientation

All of them are generated from one source, so they never disagree. Session state
for the context engine lives in `.ld/` (gitignored).

## Accessibility runtime scanner (dev only)

This scaffold ships a dev-only accessibility scanner that runs in the browser and **covers the app with an unmissable red panel** whenever it detects common a11y defects (missing alt, unlabeled buttons, multiple `<h1>`, duplicate ids, clickable non-interactive elements, form controls without labels, etc.).

When violations exist you'll see:

- **In-page overlay** — a centered card titled `LD A11Y` listing every violation, with a "Copy violations" button. If a coding agent missed a defect, copy the panel contents and paste them back into your prompt.
- **`npm run dev` terminal banner** — violations print as a red `[LD A11Y]` block with numbered issues.

To inspect violations without opening DevTools:

```bash
# Machine-readable snapshot, written on every scan
cat .ld-a11y-report.json                 # PowerShell: Get-Content .ld-a11y-report.json

# Live snapshot served by the dev server
curl http://localhost:3099/__ld_a11y_report   # PowerShell: curl.exe http://localhost:3099/__ld_a11y_report
```

The scanner runs inside the browser, so the page must actually be loaded for violations to surface — a bare `curl /` won't trigger it. Use a browser, a browser-automation tool, or any agent that executes the page's JavaScript.

See `.cursor/rules/a11y.mdc` (or `.claude/rules/a11y.md`) for the full accessibility directive and the `unsafeDecorative={{ reason }}` opt-out contract.

## Usage analytics

This app reports usage to the Living Design team, which uses it for aggregate
adoption metrics: which apps exist, which `@walmart/ld-kit` versions they run,
when they upgrade, who works on them and on which days. Reporting starts with `ld-kit init`
itself. Reporting is part of every Living Design app, and there is no opt-out.
The notice tells you what is sent; it doesn't ask for permission. Unless
reporting was off (see below), `ld-kit init` printed it when it
created the app, or the app's own install printed it during `init`. A fresh
checkout (a clone, or a collaborator's machine) prints it once to stderr on its
first `npm install`, `npm ci` or `npm run dev`. So does this checkout if `init`
didn't get to print it, for example because `init` was stopped, its install
failed, or reporting was off only at the time. A checkout used only through an
agent may report before the notice is shown.

### What is sent

A run sends at most one event, as one HTTPS `POST`:

| Event | Sent when | `user` | `occurredAt` |
|---|---|---|---|
| `app.scaffolded` | Once per app, after `ld-kit init` | OS user ID | Scaffold time (`ldKit.scaffoldedAt`) |
| `ldkit.version_changed` | The installed ld-kit version differs from the one this checkout last saw | OS user ID | UTC day |
| `app.joined` | The first run in a checkout by someone other than its scaffolder (a clone or a collaborator) | OS user ID | UTC day |
| `app.active` | The first run on a UTC day when nothing else is due (not sent by an `npm install` or `npm ci` with no OS user ID, such as an image build) | OS user ID | UTC day |

Every event also carries:

- `app`: the `ldKit` block from `package.json`, that is `id` (a random UUID), `name` (at most 100 characters), `scaffoldedAt` and `scaffoldVersion`
- `ldKit.version`: the installed version, plus `previousVersion` on `ldkit.version_changed`
- `trigger`: `type` (`init`, `install`, `dev` or `agent`), `agent` (`claude`, `wibey` or `null`) and `skillVersion` (the Living Design skill version, if the skill set `LD_KIT_SKILL_VERSION` when it scaffolded the app; no skill sets it yet, so it is `null`)
- `env`: the OS platform (`darwin`, `win32`, `linux`) and the Node version
- `delivery`: counts of failed attempts by kind (`dns`, `connect`, `tls`, `timeout`, `http`) and of abandoned events since the last delivery, with no timestamps. An attempt cut off before it finished, for example by a hook timeout, counts as `timeout`
- `schemaVersion`, `eventType`, and an `eventId` derived from the app and the event, which the server uses to discard duplicates

**The OS user ID** is the login name of the account running the process
(`os.userInfo().username`, the same as `whoami`), lowercased and without any
`DOMAIN\` prefix. It is never read from git. Generic and service accounts (`root`, `admin`,
`runner`, `node`, `docker`, `nobody`, `www-data`, `svc_*` and similar) and names that aren't a plain ID, such
as an email address, are sent as `{"id": null, "source": "unavailable"}`.

**Activity names a person, one per app per day.** `app.active` carries the OS
user ID like every other event, but its `eventId` is the same for every checkout
of the app on that day. The server keeps the first one it receives and discards
the rest, so an app worked on by several people that day is recorded once,
under whoever reported first. Everyone who works on the app is still named
once, by `app.scaffolded` or `app.joined`.

The data is used for aggregate adoption metrics, not to track individuals.

**Never sent:** file paths, hostnames, git remotes, source code, prompts, agent
output, your dependency list, or environment variables (the one exception is
the skill version above, read from `LD_KIT_SKILL_VERSION`).

### When it runs

| Trigger | Wired as |
|---|---|
| `ld-kit init` | Part of `init`; adds at most 2 s, plus the app's own install trigger |
| `npm install`, `npm ci` | `scripts.install` in `package.json` |
| `npm run dev` | `scripts.predev` in `package.json` |
| Agent turns | Claude Code and Wibey `UserPromptSubmit` hooks on each prompt (3 s timeout) |

Each trigger is a guarded one-line `node -e` command. It can't fail the install,
the dev server or the agent turn, and it writes nothing to stdout. A 5 s
watchdog ends it in practice, but it can't interrupt a DNS lookup already in
progress, so on a slow resolver a run can take longer. Claude Code and Wibey
stop waiting for the hook after 3 s whatever happens. The reporter
finds the app by walking up from the current folder to the nearest
`package.json` with `ldKit.appId`, so a hook fired from `src/` still counts.
Most runs have nothing due and exit without touching the network. A run that
sends gives up after 1.5 s (prompts and `npm run dev`) or 2 s (`init` and
installs), and after a failure the next attempt waits at least an hour.

Some work isn't seen straight away, or at all:

- `npm install <package>` (for example an agent upgrading ld-kit) runs no root scripts. The new version is reported at the next trigger.
- The `install` and `predev` triggers rely on npm's lifecycle scripts. Yarn Berry (v2 and later) skips `pre*` scripts, so `yarn dev` doesn't report, and pnpm's handling varies by version. With those package managers, reporting relies on the agent hooks.
- Agent hooks fire only when the session is rooted in the app or one of its subfolders, not in a parent folder.
- npm hides the install output of a workspace package, so an `npm install` started outside the app (for example at a monorepo root) leaves the notice for the next `npm run dev`.
- The reporter trusts Node's own certificates, `NODE_EXTRA_CA_CERTS`, the OS certificate store (where Node can load it, 22.19 and 24.5 onward) and the Walmart root CA it ships with, so the Walmart-issued endpoint certificate verifies on any supported Node, managed machine or not. These are added only for the report; your app's own connections are unaffected.

### When it doesn't report

There is no opt-out: `DO_NOT_TRACK` and similar settings are not read.
Reporting is switched off where no person is at work, or where the data would be
wrong:

- in CI (any of `CI`, `GITHUB_ACTIONS`, `JENKINS_URL`, `BUILD_ID`, `BUILD_NUMBER`, `TF_BUILD`, `CONCORD_TX_ID`, `LOOPER_BUILD_ID`)
- under `node --test`
- in apps without an `ldKit.appId`, such as apps created before this feature

A run can also send nothing for a narrower reason, such as the endpoint having
paused reporting or `.ld/` being a symlink. `LD_KIT_ANALYTICS_DEBUG=1` shows
which one (see [Debugging](#debugging)). As a safety rule, the reporter never
sends over a connection it can't verify, so it also stands down in a process
where certificate checks have been switched off. That is not a way to opt out:
turning certificate checks off exposes every other connection the process makes.

**Deleting `.ld/` doesn't stop reporting.** `.ld/analytics.json` (gitignored) holds
only this checkout's throttling and delivery state. Deleting it resets
throttling: the notice shows again, and the next runs may resend events the
server already has, which it discards by `eventId`. Reporting carries on.

### Attribution is best-effort

The data is self-reported and approximate:

- the OS user ID may not match your Walmart user ID on every machine, and generic accounts are `unavailable`
- `trigger.agent` only records which hook fired. Cursor also runs the Claude Code hooks in `.claude/settings.json`, so prompts in Cursor are recorded as `claude`
- a copied (not cloned) folder, or a new app started from a copy of an existing one, shares its source's `appId`, so both are counted as one app from then on
- switching between branches that pin different ld-kit versions is reported as a version change, at most once a day for each pair of versions
- your own second checkout of an app sends one redundant `app.joined`
- on an app several people use, each day's activity is credited to one of them

### Debugging

```bash
node -p 'require("./package.json").ldKit'   # this app's identity
cat .ld/analytics.json                       # throttling, failure counts by kind, noticeShown
LD_KIT_ANALYTICS_DEBUG=1 npm run dev         # prints [ld-kit analytics] {"status":"…"} to stderr
LD_KIT_ANALYTICS_DRY_RUN=1 npm run dev       # prints the payload it would send, and sends nothing
```

Both variables must be exactly `1`. The debug line comes from the trigger
commands (install, dev and agent hooks), not from `ld-kit init`. Common
statuses are `sent`, `nothing-due`, `backoff` (waiting after a failure, or paced
by the server), `failed`, `rejected` (the endpoint or a gateway refused the
event; retried daily, then dropped after a week), `dropped` (given up, or the
event itself was invalid) and `disabled:<reason>`, where the reason is
`ci`, `test`, `tls-bypass`, `invalid-endpoint`,
`insecure-endpoint` or `server`. Rarer ones: `dry-run`, `no-app-id` (this app
has no `ldKit.appId`), `locked` (another trigger is sending right now),
`unsafe-state-dir` (`.ld/`, its state file or its lock file is a symlink, so the
reporter won't touch it) and `state-newer` (a newer ld-kit wrote
`.ld/analytics.json`, so this older reporter leaves it alone and sends nothing).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server (port 3099) |
| `npm run build` | Type-check + production build |
| `npm run preview` | Preview production build |
| `npm run ld:context -- "<ask>"` | Rules + APIs that apply to one ask |
| `npm run ld:search -- <keywords>` | Ranked search over rules and components |
| `npm run ld:utils` | List the runtime utilities available |
| `npm run ld:menu` | Interactive rule browser + retrieval dry-run (humans) |
| `npm run ld:doctor` | Self-check the context engine |
| `npm run a11y:scan` | One-off accessibility scan (downloads Chromium the first time) |
| `npm run a11y:endhook` | Run the accessibility end-hook manually |

The `ld:*` aliases exist for convenience. Prefer `node scripts/ld/cli.mjs …`
in anything an agent reads — it avoids npm's `--` passthrough and its stdout
banner, and it works from any directory.
