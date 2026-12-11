/**
 * `.ld/asked.json`: when each color question was last shown, and which ones a person put off in a session.
 *
 * The committed store (`.ld/answers.json`) keeps a question's first `askedAt` and never refreshes it: refreshing would
 * churn git on every turn, and a question asked yesterday must not catch a lone "brand" typed today. This ledger is the
 * recency signal instead. It sits under `.ld/*`, which apps and the repo ignore, so it is never committed.
 *
 *   {version: 1, asked: {"q-xxxxxxxx": "<iso>"}, deferred: {"<session>": ["q-…"]},
 *    noted: {"<session>": ["q-a,q-b"]}, context: {"q-xxxxxxxx": AskContext}}
 *
 * `context` is what each answer would do (ask-context.mjs), kept from when the question was asked, for the receipt
 * and "best guess".
 *
 * `noted` holds, per session, each set of open questions a missed-answer note was already given for (reply.mjs), so
 * the same miss is noted once.
 *
 * Best effort everywhere: a ledger that cannot be read is empty, one that cannot be written is left as it was, and
 * nothing here throws. Each change is read and written under `.ld/asked.json.lock`, so hooks at once keep each other's
 * entries. Entries older than ASKED_TTL_MS are dropped on every write. Imports node built-ins only, so a
 * prompt hook can test REPLY_GATE and stat the ledger (askedRecently) without loading anything else.
 */

import {closeSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';

export const ASKED_FILE = '.ld/asked.json';
export const ASKED_VERSION = 1;
/** An entry older than this is dropped on the next write. */
export const ASKED_TTL_MS = 24 * 60 * 60 * 1000;
/** How recent a question must have been shown for a reply that does not name it to count, by default. */
export const RECENT_MS = 30 * 60 * 1000;

// ── The prompt hooks' cheap gate ─────────────────────────────────────────────
// A prompt that could be a reply to a color question. Literal on purpose: the hook tests it before importing
// anything; reply.test.mjs checks it covers KIND_VOCABULARY and KIND_SYNONYMS, and the repo hook keeps a copy that
// engine.test.mjs compares with this one.

/** "Not sure", "what's the difference", "which one": the person needs the choices explained, not a guess. */
export const UNSURE = /\b(?:not\s+sure|unsure|don[’']?t\s+know|no\s+idea|what[’']?s\s+the\s+difference|difference\s+between|which\s+one)\b/i;
/** "Ask me", "show me the choices": the person wants the picker. */
export const ASK_ME = /\b(?:ask\s+me|show\s+me\s+the\s+(?:choices|options)|(?:what|which)\s+are\s+the\s+(?:choices|options)|give\s+me\s+the\s+(?:choices|options))\b/i;

/** A question id, an id without `q-`, a kind word or synonym, UNSURE, ASK_ME, "undo" or "best guess". */
export const REPLY_GATE = /(?<![\w-])q-[0-9a-f]{8}(?![\w-])|(?<![#\w-])[0-9a-f]{8}(?![\w-])|(?<![\w-])(?:brand|action|info|positive|negative|warning|spark|neutral|structural|error|danger|destructive|success|caution|button|primary|cta|secondary|subtle|muted|default|plain)(?![\w-])|\b(?:not\s+sure|unsure|don[’']?t\s+know|no\s+idea|difference|which\s+one|ask\s+me|show\s+me|choices|options|undo|take\s+(?:that|it)\s+back|best\s+guess|likel(?:y|iest)\s+one)\b/i;

/**
 * Whether `.ld/asked.json` was written in the last `withinMs`: one stat, no read. False when it is missing.
 * @param {string} root
 * @param {{now?: number, withinMs?: number}} [opts]
 */
export function askedRecently(root, {now = Date.now(), withinMs = RECENT_MS} = {}) {
  try {
    return now - statSync(join(root, ASKED_FILE)).mtimeMs <= withinMs;
  } catch {
    return false;
  }
}

const QUESTION_ID = /^q-[0-9a-f]{8}$/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const timeOf = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};

export const emptyLedger = () => ({version: ASKED_VERSION, asked: {}, deferred: {}, noted: {}, context: {}});

/** A context as ask-context.mjs writes it: an object with an `options` array of objects that name a kind. */
const validContext = (c) => isObject(c) && Array.isArray(c.options) && c.options.every((o) => isObject(o) && typeof o.kind === 'string');

const NOTED_KEY = /^q-[0-9a-f]{8}(?:,q-[0-9a-f]{8})*$/;
/** The key a set of open questions is noted under: its ids, sorted. */
export const notedKey = (ids) => [...new Set(ids)].sort().join(',');

/** Per session, the entries of `field` that pass `ok`, without repeats; sessions left with none are dropped. */
function perSession(data, field, ok) {
  const out = {};
  for (const [session, list] of Object.entries(isObject(data[field]) ? data[field] : {})) {
    const good = Array.isArray(list) ? [...new Set(list.filter((v) => typeof v === 'string' && ok(v)))] : [];
    if (session && good.length) out[session] = good;
  }
  return out;
}

/** The ledger, with every malformed entry left out; empty when it is missing or unreadable. Never throws. */
export function readAsked(root) {
  let data;
  try {
    data = JSON.parse(readFileSync(join(root, ASKED_FILE), 'utf8'));
  } catch {
    return emptyLedger();
  }
  if (!isObject(data) || data.version !== ASKED_VERSION) return emptyLedger();
  const asked = {};
  for (const [id, at] of Object.entries(isObject(data.asked) ? data.asked : {})) {
    if (QUESTION_ID.test(id) && typeof at === 'string' && timeOf(at) !== null) asked[id] = at;
  }
  const context = Object.fromEntries(Object.entries(isObject(data.context) ? data.context : {}).filter(([id, c]) => id in asked && validContext(c)));
  return {
    version: ASKED_VERSION, asked,
    deferred: perSession(data, 'deferred', (id) => QUESTION_ID.test(id)),
    noted: perSession(data, 'noted', (key) => NOTED_KEY.test(key)),
    context,
  };
}

/** Drop asked entries older than the TTL, and deferrals, notes and contexts that name an id no longer in the ledger. */
function pruned(ledger, now) {
  const asked = Object.fromEntries(Object.entries(ledger.asked).filter(([, at]) => now - timeOf(at) <= ASKED_TTL_MS));
  const keep = (field, ok) => perSession({[field]: ledger[field]}, field, ok);
  return {
    version: ASKED_VERSION, asked,
    deferred: keep('deferred', (id) => id in asked),
    noted: keep('noted', (key) => key.split(',').every((id) => id in asked)),
    context: Object.fromEntries(Object.entries(ledger.context ?? {}).filter(([id]) => id in asked)),
  };
}

/** What each answer to `id` would do, kept from when it was asked (ask-context.mjs), or null. */
export const contextOf = (ledger, id) => ledger.context?.[id] ?? null;

export const LEDGER_LOCK_WAIT_MS = 1000;
const LEDGER_LOCK_STALE_MS = 2000;

/** The wait a caller asked for (`{waitMs}`, a hook's own deadline), else LEDGER_LOCK_WAIT_MS. */
const waitOf = (waitMs) => (Number.isFinite(waitMs) && waitMs >= 0 ? waitMs : LEDGER_LOCK_WAIT_MS);

/**
 * `change(ledger)` read and written under `.ld/asked.json.lock` (created with `wx`), so two hooks at once do not lose an
 * entry. Best effort, like the rest: a lock not had within `waitMs` still runs the change, and that write can lose
 * another hook's entry. A lock older than LEDGER_LOCK_STALE_MS is taken over whatever the wait, holder alive or not.
 * The CLI's wait, LEDGER_LOCK_WAIT_MS, must outlast a queue of hooks writing at once on a loaded machine; 1 s is the
 * Stop's own wait for its snapshot (design-stop.mjs STATE_LOCK_WAIT_MS). The wait is the caller's because a prompt hook
 * must stay inside its own deadline, so it passes a shorter one.
 * Returns what `change` returns.
 * @param {string} root
 * @param {(ledger: object) => any} change
 * @param {number} [waitMs]
 */
function underLock(root, change, waitMs = LEDGER_LOCK_WAIT_MS) {
  const lock = join(root, `${ASKED_FILE}.lock`);
  const until = Date.now() + waitOf(waitMs);
  let held = false;
  try { mkdirSync(join(root, '.ld'), {recursive: true}); } catch { /* the write below says so */ }
  while (!held) {
    try {
      closeSync(openSync(lock, 'wx'));
      held = true;
    } catch (e) {
      if (e?.code !== 'EEXIST' || Date.now() >= until) break;
      try { if (Date.now() - statSync(lock).mtimeMs > LEDGER_LOCK_STALE_MS) rmSync(lock, {force: true}); } catch { /* gone already */ }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
  try {
    return change(readAsked(root));
  } finally {
    if (held) try { rmSync(lock, {force: true}); } catch { /* best effort */ }
  }
}

/** Temp file, then rename. False when it could not be written; never throws. */
function writeLedger(root, ledger) {
  const target = join(root, ASKED_FILE);
  const tmp = `${target}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    mkdirSync(join(root, '.ld'), {recursive: true});
    writeFileSync(tmp, `${JSON.stringify(ledger)}\n`, 'utf8');
    renameSync(tmp, target);
    return true;
  } catch {
    try { rmSync(tmp, {force: true}); } catch { /* nothing to clean */ }
    return false;
  }
}

/**
 * Note that these questions were shown now (a new entry, or a refreshed time), with what each answer would do when it
 * is known (`context`, by id; a newer one replaces the older, unless it has no options and the older has). Best effort.
 * @param {string} root
 * @param {string[]} ids
 * @param {{now?: Date, context?: Record<string, object>, waitMs?: number}} [opts]  `waitMs`: how long to wait for the lock (underLock)
 * @returns {boolean} written
 */
export function noteAsked(root, ids, {now = new Date(), context = {}, waitMs} = {}) {
  const fresh = ids.filter((id) => QUESTION_ID.test(id));
  if (!fresh.length) return false;
  return underLock(root, (ledger) => {
    const at = now.toISOString();
    for (const id of fresh) {
      ledger.asked[id] = at;
      // A context with no options (a post-edit check skips the ten foundry calls that fill them) never replaces one that
      // has them: the receipt and "best guess" read the options, and without them the color change is not shown (reply.test.mjs F4).
      const known = ledger.context[id]?.options?.length > 0;
      if (validContext(context[id]) && (context[id].options.length > 0 || !known)) ledger.context[id] = context[id];
    }
    return writeLedger(root, pruned(ledger, now.getTime()));
  }, waitMs);
}

/**
 * The person put these questions off in this session ("Not sure yet"): they are not raised again in it. Best effort.
 * @param {string} root
 * @param {string} session
 * @param {string[]} ids
 * @param {{now?: Date, waitMs?: number}} [opts]  `waitMs`: how long to wait for the lock (underLock)
 * @returns {boolean} written
 */
export function deferAsked(root, session, ids, {now = new Date(), waitMs} = {}) {
  const fresh = ids.filter((id) => QUESTION_ID.test(id));
  if (!session || !fresh.length) return false;
  return underLock(root, (ledger) => {
    for (const id of fresh) if (!(id in ledger.asked)) ledger.asked[id] = now.toISOString();
    ledger.deferred[session] = [...new Set([...(ledger.deferred[session] ?? []), ...fresh])];
    return writeLedger(root, pruned(ledger, now.getTime()));
  }, waitMs);
}

/**
 * Note that a missed-answer note was given in `session` for this set of open questions. True only the first time,
 * so a caller prints the note only then; false when it was noted before. With no session there is nothing to dedupe
 * against: always true, and nothing is written. A ledger that cannot be written still returns true (best effort).
 * @param {string} root
 * @param {string|undefined} session
 * @param {string[]} ids
 * @param {{now?: Date, waitMs?: number}} [opts]  `waitMs`: how long to wait for the lock (underLock)
 */
export function noteMissed(root, session, ids, {now = new Date(), waitMs} = {}) {
  const key = notedKey(ids.filter((id) => QUESTION_ID.test(id)));
  if (!session || !key) return true;
  return underLock(root, (ledger) => {
    if ((ledger.noted[session] ?? []).includes(key)) return false;
    ledger.noted[session] = [...(ledger.noted[session] ?? []), key];
    writeLedger(root, pruned(ledger, now.getTime()));
    return true;
  }, waitMs);
}

/** The ids put off in `session`. */
export const deferredIn = (ledger, session) => new Set(session ? ledger.deferred[session] ?? [] : []);

/** When the question was last shown, in ms since the epoch, or null. */
export const askedAtMs = (ledger, id) => (id in ledger.asked ? timeOf(ledger.asked[id]) : null);
