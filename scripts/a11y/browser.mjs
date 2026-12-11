/**
 * scripts/a11y/browser.mjs
 *
 * Lazy Chromium provisioning for the a11y scanner.
 *
 * The scaffold used to run `playwright install chromium || true` as an npm
 * postinstall. That broke `npm install` on Windows (cmd.exe has no `true`, so
 * a failed download failed the whole install) and silently hid failures on
 * macOS. Instead the browser is fetched the first time it is needed:
 *
 *   - `npm run a11y:scan` downloads it in the FOREGROUND with visible progress
 *     and a clear message on failure.
 *   - the agent hooks (run-endhook.mjs) must never stall a turn, so when the
 *     browser is missing they start a DETACHED background download, skip this
 *     turn with a one-line note on stderr, and scan normally once it lands.
 *     A failed background download is reported on the next turn.
 *
 * Every spawn here runs `process.execPath` + Playwright's own cli.js — never
 * `npx`/`playwright` through a shell — so there is no `.cmd` shim or shell
 * quoting involved on Windows.
 */

import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isMainModule, projectRoot, statePath } from './util.mjs';

const require = createRequire(import.meta.url);

/** A background download older than this is assumed dead and may be retried. */
const BACKGROUND_STALE_MS = 15 * 60_000;
const MARKER = 'chromium-install.json';
const LOG = 'chromium-install.log';

/**
 * chromiumStatus() -> { playwright, installed, executablePath }
 * `playwright` false = the npm package itself is missing (run `npm install`).
 */
export async function chromiumStatus() {
  try {
    const { chromium } = await import('playwright');
    const executablePath = chromium.executablePath();
    return { playwright: true, installed: Boolean(executablePath) && existsSync(executablePath), executablePath };
  } catch {
    return { playwright: false, installed: false, executablePath: null };
  }
}

/** Absolute path to Playwright's cli.js (not in its `exports`, so go via package.json). */
export function playwrightCli() {
  return join(dirname(require.resolve('playwright/package.json')), 'cli.js');
}

/** The exact argv used to install Chromium. Exported for tests. */
export function installArgs() {
  return [playwrightCli(), 'install', 'chromium'];
}

/** Proxy variables Playwright's downloader reads. It does not read npm's config. */
const PROXY_ENV = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy'];

/** Minimal .npmrc reader: `key=value` lines, `#`/`;` comments, keys lowercased. */
export function parseNpmrc(text) {
  const out = {};
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) out[line.slice(0, eq).trim().toLowerCase()] = line.slice(eq + 1).trim();
  }
  return out;
}

/**
 * npmProxy(env, npmrcText) -> { proxy, noProxy } | null
 *
 * The proxy npm itself uses, for when the user has not set HTTPS_PROXY. On the
 * Walmart network a fresh laptop (Windows especially) usually has no proxy
 * variable, so `npm install` works through the project's .npmrc proxy while
 * the browser download fails with ENOTFOUND. `npm run` exports that proxy as
 * npm_config_https_proxy; agent hooks run plain `node`, so fall back to the
 * project's .npmrc text.
 */
export function npmProxy(env = process.env, npmrcText = '') {
  const rc = parseNpmrc(npmrcText);
  const proxy = env.npm_config_https_proxy || env.npm_config_proxy || rc['https-proxy'] || rc.proxy || '';
  if (!proxy) return null;
  const noProxy = env.npm_config_noproxy || env.npm_config_no_proxy || rc.noproxy || rc.no_proxy || '';
  return { proxy, noProxy };
}

/**
 * downloadEnvs(env, npmrcText) -> env[]
 * The environments to try the download with, in order. A proxy variable the
 * user set always wins (one attempt). Otherwise npm's proxy goes first and a
 * direct attempt follows, which is what works off the corporate network.
 */
export function downloadEnvs(env = process.env, npmrcText = '') {
  if (PROXY_ENV.some((k) => env[k])) return [env];
  const npm = npmProxy(env, npmrcText);
  if (!npm) return [env];
  const keepNoProxy = env.NO_PROXY || env.no_proxy || !npm.noProxy;
  return [{ ...env, HTTPS_PROXY: npm.proxy, ...(keepNoProxy ? {} : { NO_PROXY: npm.noProxy }) }, env];
}

function readNpmrc(root) {
  try {
    return readFileSync(join(projectRoot(root), '.npmrc'), 'utf8');
  } catch {
    return '';
  }
}

function note(stdio, text) {
  if (stdio === 'inherit') process.stderr.write(text);
  else if (Array.isArray(stdio) && typeof stdio[2] === 'number') writeSync(stdio[2], text);
}

/**
 * installChromium({ stdio, root, env }) -> { ok, status, error }
 * Synchronous foreground install. `stdio` defaults to inheriting so the user
 * sees Playwright's download progress.
 *
 * Without a proxy variable, the download goes through npm's proxy first (see
 * downloadEnvs). If that fails, which is expected off the corporate network
 * where the proxy is unreachable, it retries once without it.
 */
export function installChromium({ stdio = 'inherit', root, env = process.env } = {}) {
  let args;
  try {
    args = installArgs();
  } catch (e) {
    return { ok: false, status: null, error: e };
  }
  const attempts = downloadEnvs(env, readNpmrc(root));
  let result;
  for (const [i, childEnv] of attempts.entries()) {
    if (i > 0) note(stdio, `[a11y] Download through npm's proxy (${attempts[0].HTTPS_PROXY}) failed; retrying without a proxy.\n`);
    const r = spawnSync(process.execPath, args, { stdio, windowsHide: true, env: childEnv });
    result = { ok: r.status === 0 && !r.error, status: r.status, error: r.error ?? null };
    if (result.ok) break;
  }
  return result;
}

/** Multi-line, copy-pasteable help for a failed download. */
export function installFailureHelp(prefix, result = {}) {
  const why = result.error ? `${result.error.code ?? 'error'}: ${result.error.message}` : `exit ${result.status}`;
  return [
    `${prefix} Could not download Chromium for the accessibility scanner (${why}).`,
    `${prefix} This is almost always a network or proxy problem. To retry by hand, run:`,
    `${prefix}     npx playwright install chromium`,
    `${prefix} Behind a corporate proxy, set HTTPS_PROXY first:`,
    `${prefix}     PowerShell:   $env:HTTPS_PROXY = "http://<proxy-host>:<port>"`,
    `${prefix}     macOS/Linux:  export HTTPS_PROXY=http://<proxy-host>:<port>`,
    `${prefix} If your network mirrors browser downloads, set PLAYWRIGHT_DOWNLOAD_HOST instead.`,
    '',
  ].join('\n');
}

function readMarker(root) {
  try {
    return JSON.parse(readFileSync(statePath(MARKER, root), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * ensureChromiumInBackground({ root }) -> { state, note }
 *
 * For the agent hooks. Never blocks, never throws. `state` is one of:
 *   'installed'   browser present, scan away (note = null)
 *   'no-playwright' the npm package is missing
 *   'missing'     browser missing and LD_A11Y_BROWSER_INSTALL=0 forbids a download
 *   'started'     a background download was just launched
 *   'running'     a background download is already in flight
 *   'failed'      the last background download failed (note says how to fix);
 *                 a new attempt is started so a transient failure self-heals
 */
export async function ensureChromiumInBackground({ root } = {}) {
  try {
    const status = await chromiumStatus();
    if (status.installed) return { state: 'installed', note: null };
    if (!status.playwright) {
      return {
        state: 'no-playwright',
        note: '[a11y] Accessibility check skipped: the `playwright` package is not installed. Run `npm install`.\n',
      };
    }

    // Opt-out for metered / locked-down networks, and for checks that must not
    // start a 100+ MB download as a side effect.
    if (process.env.LD_A11Y_BROWSER_INSTALL === '0') {
      return {
        state: 'missing',
        note: '[a11y] Accessibility check skipped: Chromium is not installed and LD_A11Y_BROWSER_INSTALL=0 disables the automatic download. Run `npm run a11y:scan` once to install it.\n',
      };
    }

    const marker = readMarker(root);
    const fresh = marker && Date.now() - (marker.startedAt ?? 0) < BACKGROUND_STALE_MS;
    if (fresh && marker.status === undefined) {
      return { state: 'running', note: '[a11y] Accessibility check skipped: Chromium is still downloading in the background.\n' };
    }

    const failedBefore = marker && marker.status !== undefined && marker.status !== 0;
    startBackgroundInstall(root);
    if (failedBefore) {
      return {
        state: 'failed',
        note:
          `[a11y] Accessibility check skipped: the background Chromium download failed (see ${statePath(LOG, root)}). Retrying in the background.\n` +
          installFailureHelp('[a11y]', { status: marker.status }),
      };
    }
    return {
      state: 'started',
      note: '[a11y] Accessibility check skipped this turn: Chromium was missing, so it is now downloading in the background. Or run `npm run a11y:scan` once to download it in the foreground.\n',
    };
  } catch {
    return { state: 'failed', note: null };
  }
}

/** Launch `node browser.mjs --background-install <root>` fully detached. */
function startBackgroundInstall(root) {
  const markerPath = statePath(MARKER, root);
  writeFileSync(markerPath, JSON.stringify({ startedAt: Date.now() }));
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--background-install', root ?? ''], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

/** Body of the detached child: install, log output, record the exit status. */
function runBackgroundInstall(root) {
  const resolvedRoot = root || undefined;
  const logFd = openSync(statePath(LOG, resolvedRoot), 'w');
  let result;
  try {
    result = installChromium({ stdio: ['ignore', logFd, logFd], root: resolvedRoot });
  } finally {
    closeSync(logFd);
  }
  const prev = readMarker(resolvedRoot) ?? {};
  writeFileSync(
    statePath(MARKER, resolvedRoot),
    JSON.stringify({ ...prev, finishedAt: Date.now(), status: result.ok ? 0 : (result.status ?? 1) }),
  );
}

if (isMainModule(import.meta.url) && process.argv[2] === '--background-install') {
  runBackgroundInstall(process.argv[3]);
}
