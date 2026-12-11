#!/usr/bin/env node
/**
 * The app Stop pass: when the agent stops, each stylesheet that changed since the last
 * Stop goes through ld-foundry's `checkStylesheet` (design/contract/adapter.mjs), and the agent
 * is shown ld-foundry's `summarizeAnswers` of what is new in the answers, as it is
 * (design/stop-summary.mjs). The full answers are kept: `runDesignStop` returns them, and
 * `--json` prints them with the text.
 *
 * Shared by the ld-kit repo and scaffolded apps; ships as scripts/ld/design-stop.mjs
 * and is wired as a second Stop hook beside the a11y one (scaffold/.claude/settings.json,
 * scaffold/.wibey/hooks/hooks.json). Dependency-free: node built-ins and ./ modules only;
 * the foundry is reached through ./design/, loaded only when a stylesheet changed.
 *
 * Contract:
 * - Advisory: a finding must never stop the agent from finishing. It never blocks and always
 *   exits 0. The note goes to stdout as the hook JSON `{"systemMessage": ...}` and is for the
 *   agent: the foundry's summary first, as written, then the CLI's own facts (stylesheets not
 *   judged yet, a note about the foundry or the answers store); stderr stays empty on every path,
 *   including a crash.
 * - Changed stylesheets: the Stop hook payload names no files, so the pass keeps its own
 *   snapshot, `.ld/design-stop.json`: the `mtime:size` of every `src/**` `.css` / `.scss`
 *   file at the last run. A file whose signature differs (or is new) is judged. This mirrors
 *   the a11y end-hook's fingerprint gate (scripts/a11y/util.mjs) and needs no git. Kit-generated
 *   sheets (`src/themes/`, `src/motion/`, `src/living-design.css`) are never judged.
 * - The first Stop in a big app (no snapshot, more than BASELINE_MIN stylesheets) judges nothing: it
 *   records every stylesheet as the baseline and says so in one line, because hundreds of
 *   suggestions about code nobody just changed are noise (and slow). Only later changes are judged.
 * - Time budget: judging stops after BUDGET_MS (the hook has a 10 s timeout and judging is
 *   synchronous, so a deadline timer could never fire); each call is given what is left of it as
 *   its `deadlineMs`. Files not judged yet, or not read, and files whose answer is not complete keep
 *   their old signature, so the next Stop continues with them; the message says how many are left.
 *   A stylesheet over MAX_BYTES is never judged; the message says so once per change.
 * - The snapshot: absent means a first Stop; one that cannot be read means every stylesheet is judged
 *   (never a baseline). It is written under a lock, as a temp file renamed over the old one, and not
 *   at all once the hook's deadline has won (nothing was shown).
 * - What is said: a finding still open (the foundry needs an answer, or the answers store still
 *   asks about its declaration) is said on every Stop that judges its file. Any other is said
 *   once: each file keeps the identities (the foundry's: key, check, rule and remedy) of what was
 *   already shown, a fix a receipt in this session already named is not said, and a fixed finding
 *   drops out of the list. The summary keeps to ld-foundry's default budget (no budget is passed;
 *   stop-summary.mjs summaryOptions) and counts what did not fit; the full answer (`--json`) has
 *   every finding, unfiltered. It is worded as `.ld/config.json` says (`"messages"`, switch.mjs
 *   messagesMode): each finding's action alone by default, its action then its explanation when verbose.
 * - Component: in an app `src/components/<Name>/` is the app's own code. A component is
 *   sent to the foundry only when a sibling script imports `<Name>` from `@walmart/ld-kit`
 *   (design/component.mjs); otherwise `component: null`, so no kit family is inherited.
 * - Degraded: without a usable foundry (not installed, too old, broken, or no LD4 themes) the
 *   pass prints design/report.mjs's own "not run" line once per reason and judges nothing;
 *   a project that has not opted in (design/switch.mjs) or has `LD_FOUNDRY_OFF=1` is silent and reads
 *   nothing. Cursor (which also runs the .claude hooks) gets nothing: its stop hook can only
 *   re-engage the agent, and this pass is advisory.
 */

import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {KIT_PACKAGE, componentFor, importsKitComponent, isKitRepo, kitComponentFor} from './design/component.mjs';
import {themeReader} from './design/project.mjs';
import {foundryMode, messagesMode, useProject} from './design/switch.mjs';

export {KIT_PACKAGE, importsKitComponent, kitComponentFor};
/** The theme reader the pass uses (the app's own src/themes, else the installed kit's copy). */
export const readerOf = themeReader;

export const STATE_FILE = '.ld/design-stop.json';
/** Bump only when an old snapshot would be misread: a `reported` id that matches nothing costs one repeated finding, no more. */
export const STATE_VERSION = 1;

/** More existing stylesheets than this and the first Stop records a baseline instead of judging them. */
export const BASELINE_MIN = 25;
/** Judging stops once this much time has passed; the hook's own timeout is 10 s. */
export const BUDGET_MS = 6000;

const STYLESHEET = /\.(?:css|scss)$/;
/**
 * Generated by the kit build and copied into every app by `ld-kit init` (scripts/build-kit.mjs), not the app's
 * own source: living-design.css, themes/ and motion/motion-tokens.css. (init leaves fonts/ out of an app, with
 * components/, patterns/ and the other library-provided folders.)
 */
const SKIPPED_FILES = new Set(['src/living-design.css']);
const SKIPPED_DIRS = new Set(['src/themes', 'src/motion']);
const MAX_SCANNED = 3000;
const MAX_BYTES = 1_000_000;


// ── changed stylesheets ──────────────────────────────────────────────────────

/** Every `src/**` stylesheet as `{file, sig}` (project-relative, `/`), skipping dot dirs, node_modules and the kit-generated sheets. */
export function stylesheetsIn(root) {
  const out = [];
  const stack = ['src'];
  while (stack.length && out.length < MAX_SCANNED) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(path.join(root, dir), {withFileTypes: true});
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) {
        if (!SKIPPED_DIRS.has(rel)) stack.push(rel);
      } else if (e.isFile() && STYLESHEET.test(e.name) && !SKIPPED_FILES.has(rel)) {
        try {
          const st = statSync(path.join(root, rel));
          out.push(st.size <= MAX_BYTES ? {file: rel, sig: `${st.mtimeMs}:${st.size}`} : {file: rel, sig: `${st.mtimeMs}:${st.size}`, tooBig: true});
        } catch {
          // gone between the listing and the stat
        }
      }
    }
  }
  return out.sort((a, b) => (a.file < b.file ? -1 : 1));
}

const emptyState = () => ({version: STATE_VERSION, files: {}, reported: {}, noted: []});

/**
 * The snapshot, and whether there is none (`absent`, only when the file does not exist). One that cannot be read or
 * parsed, or is of another version, is empty but not absent: every stylesheet is judged, none taken as a baseline.
 * Never throws.
 */
function loadState(root) {
  let raw;
  try {
    raw = readFileSync(path.join(root, STATE_FILE), 'utf8');
  } catch (e) {
    return {state: emptyState(), absent: e?.code === 'ENOENT'};
  }
  try {
    const s = JSON.parse(raw);
    if (s?.version === STATE_VERSION && s.files && typeof s.files === 'object' && s.reported && typeof s.reported === 'object' && Array.isArray(s.noted)) {
      return {state: {version: STATE_VERSION, files: s.files, reported: s.reported, noted: s.noted}, absent: false};
    }
  } catch {
    // not JSON: a write cut short
  }
  return {state: emptyState(), absent: false};
}

/** The snapshot, or an empty one when it is missing, unreadable or of another version. Never throws. */
export const readState = (root) => loadState(root).state;

/** How long a Stop waits for another Stop's snapshot write before it skips its own. */
export const STATE_LOCK_WAIT_MS = 1000;

/**
 * Best effort: a snapshot that cannot be written only means the next Stop judges more. Written under a lock, as a temp
 * file renamed over the old one (answers.mjs's), so two Stops at once never leave a torn file; a note the other Stop
 * recorded meanwhile is kept. Nothing is written once `signal` is aborted: the hook's deadline won and nothing was shown.
 */
async function writeState(root, state, signal) {
  if (signal?.aborted) return;
  try {
    const {STALE_MS, acquireLock, writeFileAtomic} = await import('./design/answers.mjs');
    const release = acquireLock(root, {waitMs: STATE_LOCK_WAIT_MS, staleMs: STALE_MS, file: `${STATE_FILE}.lock`});
    try {
      if (signal?.aborted) return;
      const noted = [...new Set([...loadState(root).state.noted, ...state.noted])];
      writeFileAtomic(path.join(root, STATE_FILE), `${JSON.stringify({...state, noted})}\n`);
    } finally {
      release();
    }
  } catch {
    // the app's own problem; never the hook's
  }
}

// ── the pass ─────────────────────────────────────────────────────────────────

/**
 * Judge the stylesheets that changed since the last run.
 *
 * @param {{root: string, session?: string, signal?: AbortSignal, deps?: {judge?: Function, now?: () => number, budgetMs?: number}}} opts
 *   session: the payload's session id (the version note is said once in it);
 *   signal: aborted when the hook's deadline won the race, so no snapshot is written for a note nobody was shown;
 *   deps: tests inject a judge in place of the adapter's call (`(sheet, {deadlineMs}) => answer`), a clock and a time budget
 * @returns {Promise<{text: string|null, judged: string[], findings: object[], answers: object[], summary: object|null, actions?: object[]}>}
 *   `text`: the message for the agent, or null when there is nothing to say; `findings`: the findings the summary was
 *   made from (what is new); `answers`: every stylesheet's full answer; `summary`: summarizeAnswers' whole result;
 *   `actions`: the ld-foundry actions the summary may say (stop-summary.mjs actionsOf), for the no-imperatives lint.
 */
export async function runDesignStop({root, session, signal, deps = {}}) {
  const none = {text: null, judged: [], findings: [], answers: [], summary: null};
  // Off: nothing is read, scanned or written. foundry.mjs is asked after this, so it is loaded for this project.
  useProject(root);
  if (!foundryMode({root}).on) return none;
  const now = deps.now ?? Date.now;
  const budgetMs = deps.budgetMs ?? BUDGET_MS;
  const started = now();
  const {state, absent} = loadState(root);
  const sheets = stylesheetsIn(root);
  const changed = sheets.filter((s) => state.files[s.file] !== s.sig);
  if (!changed.length) return none;

  const foundry = await import('./design/foundry.mjs');
  if (foundry.FOUNDRY_STATUS === 'off') return none;
  const {loadDesignData} = await import('./design/data.mjs');
  const data = loadDesignData(readerOf(root));
  if (!data.supported) {
    // Changed files are not marked seen: they are judged once the foundry is usable.
    const {renderDesignReport} = await import('./design/report.mjs');
    const line = renderDesignReport({supported: false, version: data.version, reason: data.reason})[0];
    if (state.noted.includes(line)) return none;
    await writeState(root, {...state, noted: [...state.noted, line]}, signal);
    return {...none, text: line};
  }

  const {INVOKE} = await import('./render.mjs');

  const snapshot = Object.fromEntries(sheets.map((s) => [s.file, s.sig]));
  if (absent && sheets.length > BASELINE_MIN) {
    await writeState(root, {...state, files: snapshot}, signal);
    // In the ld-kit repo the one-declaration command is the contributor CLI's; `scripts/ld/` exists only in apps.
    const cli = isKitRepo(root) ? 'node scripts/ldcontributor/cli.mjs' : INVOKE;
    const text = `Design check: ${sheets.length} existing stylesheets were recorded as the baseline; stylesheets that change from now on are judged. \`${cli} token --for <file>:<line>\` judges one declaration now.`;
    return {...none, text};
  }

  const {loadAdapter} = await import('./design/contract/adapter.mjs');
  const adapter = await loadAdapter({root});
  if (!adapter.on) {
    // As for missing themes: said once, and the changed files are judged once the call can be made.
    const line = `design (ld-foundry ${data.version}): not run: ${adapter.reason}`;
    if (state.noted.includes(line)) return none;
    await writeState(root, {...state, noted: [...state.noted, line]}, signal);
    return {...none, text: line};
  }
  const [{judgeStylesheet, newPartOf, summaryOf, idsOf, saidSoFar}, {intentPathOf}, answersStore, {readAsked}] = await Promise.all([
    import('./design/stop-summary.mjs'), import('./design/adapter.mjs'), import('./design/answers.mjs'), import('./design/asked.mjs'),
  ]);
  const {store, note: storeNote} = answersStore.readWithNote({root});
  // Kept every time: a finding still open. Kept once: one this session was not told, by an earlier Stop or a receipt.
  const said = saidSoFar({store, ledger: readAsked(root), session, restSelectorOf: adapter.restSelectorOf, stillOpen: answersStore.openStill(root)});
  const judge = deps.judge ?? ((sheet, {deadlineMs}) => judgeStylesheet(adapter, {data, store, sheet, deadlineMs}));
  const readOr = (rel) => {
    try {
      return rel ? readFileSync(path.join(root, rel), 'utf8') : null;
    } catch {
      return null;
    }
  };

  const next = {...state, files: snapshot, reported: {...state.reported}};
  const answers = [];
  const judged = [];
  let notJudged = 0;
  let tooBig = 0;
  // Left as it was at the last Stop (or absent), so the next Stop still sees it as changed.
  const keepOld = (file) => {
    if (file in state.files) next.files[file] = state.files[file];
    else delete next.files[file];
  };
  for (const {file, tooBig: big} of changed) {
    // Recorded, and said once per change: a stylesheet over MAX_BYTES is never judged.
    if (big) {
      tooBig += 1;
      continue;
    }
    // Every file, the first too: setup (imports, the answers lock) can spend the whole budget.
    if (now() - started >= budgetMs) {
      keepOld(file);
      notJudged += 1;
      continue;
    }
    let css;
    try {
      css = readFileSync(path.join(root, file), 'utf8');
    } catch {
      // Not recorded: it is tried again at the next Stop.
      keepOld(file);
      notJudged += 1;
      continue;
    }
    const sheet = {file, css, changedLines: null, component: componentFor(root, file), intent: readOr(intentPathOf(file))};
    const answer = judge(sheet, {deadlineMs: budgetMs - (now() - started)});
    answers.push(answer);
    judged.push(file);
    // Stopped early: the rest of the file was not checked, so the next Stop judges it again.
    if (answer?.complete === false) keepOld(file);
  }
  for (const file of Object.keys(next.reported)) if (!(file in next.files)) delete next.reported[file];

  // What this session was already shown, for the files judged now; a finding that is fixed is no longer in any answer.
  const before = new Set(judged.flatMap((file) => state.reported[file] ?? []));
  const {text: summaryText, shown, summary, actions} = summaryOf(adapter, answers, {seen: before, ...said, messages: messagesMode({root}).mode});
  const told = new Set([...before, ...shown]);
  for (const a of answers) if (typeof a.file === 'string') next.reported[a.file] = idsOf(a).filter((id) => told.has(id));
  // The version-skew line is said once per session, with the first message that is said at all.
  const skewKey = foundry.FOUNDRY_NOTE ? `${session ?? ''}\0${foundry.FOUNDRY_NOTE}` : null;
  const sayVersion = skewKey !== null && (summaryText !== null || notJudged > 0 || tooBig > 0) && !next.noted.includes(skewKey);
  if (sayVersion) next.noted = [...next.noted, skewKey];
  await writeState(root, next, signal);
  const findings = summaryText === null ? [] : answers.flatMap((a) => newPartOf(a, {seen: before, ...said}).findings);
  if (summaryText === null && !notJudged && !tooBig) return {...none, judged, answers};

  // The foundry's summary as it is, then the CLI's own facts.
  const lines = summaryText === null ? [] : [summaryText];
  if (notJudged) lines.push(`${notJudged} stylesheet${notJudged === 1 ? '' : 's'} not judged yet; ${notJudged === 1 ? 'it is' : 'they are'} judged on the next Stop.`);
  if (tooBig) lines.push(`${tooBig} stylesheet${tooBig === 1 ? '' : 's'} over ${MAX_BYTES / 1_000_000} MB ${tooBig === 1 ? 'was' : 'were'} not judged.`);
  if (sayVersion) lines.push(`note: ${foundry.FOUNDRY_NOTE}`);
  if (storeNote) lines.push(`note: ${storeNote}`);
  return {text: lines.join('\n'), judged, findings, answers, summary, actions};
}

// ── the hook ─────────────────────────────────────────────────────────────────

/** `LD_PROJECT_DIR`, else the project this file sits in (`<app>/scripts/ld`), else the nearest package.json above the cwd. */
export function projectRoot({env = process.env, cwd = process.cwd()} = {}) {
  if (env.LD_PROJECT_DIR) return path.resolve(env.LD_PROJECT_DIR);
  const self = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  if (existsSync(path.join(self, 'package.json'))) return self;
  let dir = path.resolve(cwd);
  for (let i = 0; i < 12; i += 1, dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, 'package.json'))) return dir;
    if (dir === path.dirname(dir)) break;
  }
  return self;
}

/** The most of the payload that is read; a Stop payload is a few hundred bytes. */
const MAX_PAYLOAD = 1_000_000;

/** The hook payload from stdin, best effort: `{}` for a terminal, nothing piped, text that is not JSON, or more than MAX_PAYLOAD bytes. */
async function readPayload() {
  if (process.stdin.isTTY) return {};
  try {
    const chunks = [];
    let size = 0;
    for await (const c of process.stdin) {
      size += c.length;
      if (size > MAX_PAYLOAD) {
        process.stdin.destroy();
        return {};
      }
      chunks.push(c);
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** The Stop hook's wire form of a note: the JSON field Claude Code and Wibey carry without acting on it. */
export const stopOutput = (text) => JSON.stringify({systemMessage: text});

/**
 * A backstop for the asynchronous parts (reading stdin, imports, the locks), counted from the hook's start. Judging
 * itself is synchronous, so a timer cannot interrupt it: that is what BUDGET_MS, checked inside the loop, is for.
 * LD_STOP_DEADLINE_MS (a whole number of ms) overrides it; it exists for tests, and nothing in the kit sets it.
 */
const DEADLINE_MS = Number.isInteger(Number(process.env.LD_STOP_DEADLINE_MS)) && Number(process.env.LD_STOP_DEADLINE_MS) > 0 ? Number(process.env.LD_STOP_DEADLINE_MS) : 8000;

async function main(argv) {
  let timer;
  const late = new AbortController();
  const TIMED_OUT = {text: null};
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      late.abort();
      process.stdin.destroy();
      resolve(TIMED_OUT);
    }, DEADLINE_MS);
  });
  try {
    const agent = argv.includes('--agent') ? argv[argv.indexOf('--agent') + 1] : null;
    const payload = await Promise.race([readPayload(), deadline]);
    // Cursor runs the .claude hooks too; its stop hook can only re-engage the agent, which this advisory pass never does.
    if (agent === 'cursor' || payload?.cursor_version) return;
    const session = typeof payload?.session_id === 'string' && payload.session_id ? payload.session_id : undefined;
    const run = payload === TIMED_OUT ? TIMED_OUT : runDesignStop({root: projectRoot(), session, signal: late.signal});
    const {text, answers = []} = await Promise.race([run, deadline]);
    // `--json`: the text and every stylesheet's full answer, for a person or a tool, not the hook's wire form.
    if (argv.includes('--json')) process.stdout.write(`${JSON.stringify({text: text ?? null, answers})}\n`);
    else if (text) process.stdout.write(stopOutput(text));
  } catch {
    // never fail the hook, never write stderr
  } finally {
    clearTimeout(timer);
    process.exitCode = 0;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  await main(process.argv.slice(2));
}
