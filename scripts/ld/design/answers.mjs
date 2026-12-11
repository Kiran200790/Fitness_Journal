/**
 * The answers store: `.ld/answers.json`, the committed record of who
 * answered which color question and what they said.
 *
 * A question is asked by the foundry when a rule's role cannot be read from the
 * CSS (`needs: kind | use | family | part`). The answer is kept per
 * `(file, restSelector, part)`, so compaction or a new session never asks twice,
 * and every state of a rule reads the same answer.
 *
 * Who answered is the point, and it is kept per field: `by: {kind: 'user', family:
 * 'agent'}`, with `questionIds` naming the question each field answered.
 * `answeredBy` is 'user' only when every answered field is the user's, and
 * `questionId` is the latest question answered, for readers that want one id.
 * `ld token answer` records `agent`. Only the user's own prompt, seen by a
 * UserPromptSubmit hook, records or upgrades a field to `user` (captureFromPrompt,
 * below). An agent answer is honoured but flagged. An agent never overwrites a
 * field the user gave.
 *
 * This is an honesty mechanism, not a security boundary. An agent with a shell
 * can pipe a made-up payload into the hook or edit the JSON. What the store does
 * is keep the agent's own answers visible as the agent's, and a user upgrade
 * carries evidence for a later audit: `session` (the payload's session id, when
 * it had one) and `promptSha` (the first 12 hex characters of the sha256 of the
 * prompt; the prompt itself is never stored).
 *
 * Imports node built-ins, contract.mjs and route.mjs. The only foundry function in
 * that chain is `restSelectorOf` (one rule, ld-foundry's), reached through
 * foundry.mjs: it never throws at load, and imports the package only when the
 * project has opted in. So `foundry` (the installed version recorded in an
 * answer) is an optional argument; absent, it is read from the installed
 * package's package.json, else 'unknown'.
 *
 * Libraries never print. A store that is unusable reads as empty with one note
 * line (readWithNote); the hook decides where the note goes, never stderr.
 *
 * Reading is forgiving, writing is careful. On read: a record that fails the
 * rules `answer()` applies to its input is dropped, and several records for one
 * key (an accept-both git merge) collapse into one, per field the user's value
 * first, then the latest. A store that does not parse (conflict markers), is from
 * a newer kit (`version` above ours) or cannot be read is read-only: every write
 * refuses with ANSWERS_IO, so committed answers are never replaced by an empty
 * store. Entries dropped or merged on read are kept in a timestamped backup
 * `answers.json.corrupt-<time>` before the next write.
 *
 * Writes take an exclusive lockfile (`.ld/answers.json.lock`), re-read the
 * store inside the lock, merge, and write temp file + rename. Two writers
 * therefore never lose each other's answer. Only the lock-break after a crash
 * (a lock older than STALE_MS) is not airtight: two processes that break the
 * same stale lock in the same instant can both proceed.
 */

import {closeSync, constants, copyFileSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeSync} from 'node:fs';
import {join} from 'node:path';
import {createHash, randomBytes} from 'node:crypto';

import {ANSWERED_BY, ANSWERS_FILE, ANSWERS_VERSION, CONFIDENCE, KIND_LABEL, KIND_SYNONYMS, KIND_VOCABULARY, VIA, emptyStore, kindOfWord, questionId} from './contract.mjs';
import {RECENT_MS, askedAtMs, contextOf, deferredIn, noteAsked, readAsked} from './asked.mjs';
import {stillAsks} from './route.mjs';

export {ASKED_FILE, RECENT_MS, deferAsked, noteAsked} from './asked.mjs';

export const LOCK_FILE = `${ANSWERS_FILE}.lock`;

/** The lock wait when no `lock.waitMs` is given: env LD_ANSWERS_LOCK_WAIT_MS (a whole number of ms), else 2000. */
export function lockWaitFrom(raw) {
  const ms = raw === undefined || String(raw).trim() === '' ? NaN : Number(raw);
  return Number.isFinite(ms) && ms >= 0 ? Math.floor(ms) : 2000;
}

/**
 * How long a writer waits for the lock before it gives up. Under the app hook's 2.5 s deadline.
 * LD_ANSWERS_LOCK_WAIT_MS overrides it, read once when this module loads. It exists for tests, so a
 * test that holds the lock does not wait two seconds; nothing in the kit sets it.
 */
export const LOCK_WAIT_MS = lockWaitFrom(process.env.LD_ANSWERS_LOCK_WAIT_MS);
/** A lock older than this was left by a crashed process and may be broken. */
export const STALE_MS = 10_000;
/** The largest stylesheet openStill reads (design-stop.mjs's MAX_BYTES). */
const MAX_SHEET_BYTES = 1_000_000;

/** What a question can ask for; also the fields an answer may carry. */
export const NEEDS = Object.freeze(['kind', 'use', 'family', 'part']);

const QUESTION_ID = /^q-[0-9a-f]{8}$/;
const QUESTION_ID_IN_TEXT = /(?<![\w-])q-[0-9a-f]{8}(?![\w-])/gi;
const FREE_VALUE = /^[A-Za-z0-9][\w.-]{0,63}$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isString = (v) => typeof v === 'string' && v.length > 0;
const isQuestionId = (v) => typeof v === 'string' && QUESTION_ID.test(v);
const nullable = (v) => v === null || typeof v === 'string';
const clone = (v) => JSON.parse(JSON.stringify(v));
const WHO = Object.values(ANSWERED_BY);

// ── Shapes ───────────────────────────────────────────────────────────────────

/** A project-relative path with `/`: not absolute, no `..` segment, no backslash, so a committed store never points a read outside the project. */
const projectPath = (f) => isString(f) && !f.startsWith('/') && !/^[A-Za-z]:/.test(f) && !f.includes('\\') && !f.split('/').includes('..');
const validKey = (k) => isObject(k) && projectPath(k.file) && isString(k.restSelector) && nullable(k.part);

/** A stored field value passes the rules `answer()` applies to its input (checkFields); null and an absent value are fine. */
const validField = (name, v) => v === null || v === undefined || checkFields({[name]: v}) === null;

const validAnswer = (a) =>
  isObject(a) && validKey(a.key) && a.kind !== undefined && NEEDS.every((n) => validField(n, a[n]))
  && WHO.includes(a.answeredBy) && isQuestionId(a.questionId)
  && (a.by === undefined || (isObject(a.by) && Object.entries(a.by).every(([k, v]) => NEEDS.includes(k) && WHO.includes(v))))
  && (a.questionIds === undefined || (isObject(a.questionIds) && Object.entries(a.questionIds).every(([k, v]) => NEEDS.includes(k) && isQuestionId(v))))
  && (a.session === undefined || typeof a.session === 'string') && (a.promptSha === undefined || typeof a.promptSha === 'string')
  && (a.via === undefined || VIA.includes(a.via))
  && (a.confidence === undefined || CONFIDENCE.includes(a.confidence))
  && (a.informed === undefined || typeof a.informed === 'boolean')
  && (a.previous === undefined || a.previous === null || validPrevious(a.previous));

/** The kind a record held before its last change: `{kind, by, at}`, and `confidence: 'guess'` when it was a guess. */
const validPrevious = (p) => isObject(p) && KIND_VOCABULARY.includes(p.kind) && WHO.includes(p.by) && typeof p.at === 'string'
  && (p.confidence === undefined || CONFIDENCE.includes(p.confidence));
const normalPrevious = (p) => (validPrevious(p) ? {kind: p.kind, by: p.by, at: p.at, ...(p.confidence === 'guess' && {confidence: 'guess'})} : null);

const validPending = (p) => isObject(p) && isQuestionId(p.questionId) && validKey(p.key) && NEEDS.includes(p.needs);

const normalKey = (k) => ({file: k.file, restSelector: k.restSelector, part: k.part ?? null});

/**
 * One AnswerRecord, in its stored shape. `by` and `questionIds` hold the answered fields only; a field with no
 * `by` of its own (a record from before per-field provenance) was answered by the record's `answeredBy`.
 * `answeredBy` is derived: 'user' only when every answered field is the user's.
 */
function assemble(p) {
  const rec = {key: normalKey(p.key), kind: p.kind ?? null, use: p.use ?? null, family: p.family ?? null, part: p.part ?? null};
  const by = {};
  const ids = {};
  for (const n of NEEDS) {
    if (rec[n] === null) continue;
    by[n] = p.by?.[n] ?? p.answeredBy;
    ids[n] = p.questionIds?.[n] ?? questionId({...rec.key, needs: n});
  }
  const who = Object.values(by);
  const answeredBy = who.length === 0 ? p.answeredBy : who.every((w) => w === ANSWERED_BY.user) ? ANSWERED_BY.user : ANSWERED_BY.agent;
  const out = {...rec, answeredBy, by, questionId: p.questionId, questionIds: ids, foundry: p.foundry, at: p.at};
  if (typeof p.session === 'string') out.session = p.session;
  if (typeof p.promptSha === 'string') out.promptSha = p.promptSha;
  if (VIA.includes(p.via)) out.via = p.via;
  // Stored only when they say something: an absent `confidence` is 'sure', an absent `previous` is null. So a store
  // written before them reads unchanged, and an older kit that reads this one only drops what it does not know.
  if (rec.kind !== null && p.confidence === 'guess') out.confidence = 'guess';
  // The user saw what their kind does to the color on screen (the picker option or the receipt said it): consent to
  // that change, so the next check writes the token instead of asking again (prescribe.mjs colourChangeOf).
  if (rec.kind !== null && p.informed === true && by.kind === ANSWERED_BY.user) out.informed = true;
  const previous = rec.kind !== null ? normalPrevious(p.previous) : null;
  if (previous) out.previous = previous;
  return out;
}

const normalAnswer = (a) => assemble({...a, foundry: typeof a.foundry === 'string' ? a.foundry : 'unknown', at: typeof a.at === 'string' ? a.at : ''});

const normalPending = (p) => ({questionId: p.questionId, key: normalKey(p.key), needs: p.needs, askedAt: typeof p.askedAt === 'string' ? p.askedAt : ''});

const sameKey = (a, b) => a.file === b.file && a.restSelector === b.restSelector && (a.part ?? null) === (b.part ?? null);

/**
 * The one picker for several records of one key: per field the user's value, else the latest `at` (a later
 * record in the file wins a tie). The merged record's `at`, `foundry` and `questionId` are the latest record's;
 * the evidence (`session`, `promptSha`) is the latest that backs a user field.
 */
function mergeRecords(records) {
  if (records.length === 1) return records[0];
  const ordered = records.map((r, i) => [r, i]).sort(([a, i], [b, j]) => (a.at < b.at ? -1 : a.at > b.at ? 1 : i - j)).map(([r]) => r);
  const latest = ordered.at(-1);
  const fields = {};
  const by = {};
  const questionIds = {};
  const backing = [];
  for (const n of NEEDS) {
    const given = ordered.filter((r) => r[n] !== null);
    const users = given.filter((r) => r.by[n] === ANSWERED_BY.user);
    const won = (users.length ? users : given).at(-1);
    if (!won) continue;
    fields[n] = won[n];
    by[n] = won.by[n];
    questionIds[n] = won.questionIds[n];
    if (won.by[n] === ANSWERED_BY.user) backing.push(won);
  }
  const evidence = ordered.filter((r) => backing.includes(r) && typeof r.promptSha === 'string').at(-1);
  // How sure the kind is, and what it replaced, go with the record whose kind won.
  const kindFrom = ordered.filter((r) => r.kind !== null && r.kind === fields.kind && r.by.kind === by.kind).at(-1);
  return assemble({
    ...fields, key: latest.key, by, questionIds, answeredBy: latest.answeredBy, questionId: latest.questionId, foundry: latest.foundry, at: latest.at,
    session: evidence?.session, promptSha: evidence?.promptSha, via: evidence?.via, confidence: kindFrom?.confidence, informed: kindFrom?.informed, previous: kindFrom?.previous,
  });
}

// ── Reading ──────────────────────────────────────────────────────────────────

const storePath = (root) => join(root, ANSWERS_FILE);

/** @returns {{store: object, note: string|null, corrupt: boolean, readonly: string|null}} readonly: why every write is refused */
function readStore(root) {
  const unusable = (why, refusal) => ({
    store: emptyStore(), corrupt: refusal !== null, readonly: refusal,
    note: `${ANSWERS_FILE} is unusable (${why}); treating it as empty.${refusal === null ? '' : ' It is left as it is, and answers are not recorded until it parses.'}`,
  });
  let text;
  try {
    text = readFileSync(storePath(root), 'utf8');
  } catch (e) {
    if (e?.code === 'ENOENT') return {store: emptyStore(), note: null, corrupt: false, readonly: null};
    return unusable(`could not be read: ${e?.code ?? 'error'}`, `it could not be read (${e?.code ?? 'error'})`);
  }
  return storeFromText(text, unusable);
}

/**
 * A store from the text of an answers.json, as readWithNote reads the file: for a store from elsewhere, such as
 * `git show <ref>:.ld/answers.json` (`ld answers --since`). Never throws.
 * @param {string} text
 * @returns {{store: import('./contract.mjs').AnswersStore, note: string|null}}
 */
export function parseStore(text) {
  const {store, note} = storeFromText(String(text ?? ''), (why) => ({store: emptyStore(), note: `${ANSWERS_FILE} is unusable (${why}); treating it as empty.`}));
  return {store, note};
}

function storeFromText(text, unusable) {
  if (!text.trim()) return unusable('empty file', null); // nothing in it to lose: the next write replaces it
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return unusable('not valid JSON', 'it does not parse');
  }
  if (!isObject(data)) return unusable('not an object', 'it is not an answers store');
  if (typeof data.version === 'number' && data.version > ANSWERS_VERSION) {
    return unusable(`version ${data.version}, this kit reads ${ANSWERS_VERSION}`, 'it is from a newer kit');
  }
  if (data.version !== ANSWERS_VERSION) return unusable(`version ${JSON.stringify(data.version)}, expected ${ANSWERS_VERSION}`, `its version is ${JSON.stringify(data.version)}`);
  if (!Array.isArray(data.answers) || !Array.isArray(data.pending)) return unusable('answers and pending must be lists', 'it is not an answers store');
  const valid = data.answers.filter(validAnswer).map(normalAnswer);
  const groups = [];
  for (const r of valid) {
    const group = groups.find((g) => sameKey(g[0].key, r.key));
    if (group) group.push(r); else groups.push([r]);
  }
  const answers = groups.map(mergeRecords);
  const pending = data.pending.filter(validPending).map(normalPending);
  const dropped = data.answers.length - valid.length + data.pending.length - pending.length;
  const merged = valid.length - answers.length;
  const notes = [];
  if (dropped) notes.push(`${ANSWERS_FILE} has ${dropped} malformed ${dropped === 1 ? 'entry' : 'entries'}; ignoring ${dropped === 1 ? 'it' : 'them'}.`);
  if (merged) notes.push(`${ANSWERS_FILE} has ${merged} duplicate ${merged === 1 ? 'record' : 'records'} for one question; using the user's answer, else the latest.`);
  return {store: {version: ANSWERS_VERSION, answers, pending}, note: notes.join(' ') || null, corrupt: notes.length > 0, readonly: null};
}

/**
 * The store, plus one note line when it was unusable, had malformed entries or had duplicate records
 * (the store is then empty or the good entries only). Never throws, never prints.
 * @param {{root: string}} opts
 * @returns {{store: import('./contract.mjs').AnswersStore, note: string|null}}
 */
export function readWithNote({root}) {
  const {store, note} = readStore(root);
  return {store, note};
}

/** @param {{root: string}} opts @returns {import('./contract.mjs').AnswersStore} */
export function read(opts) {
  return readWithNote(opts).store;
}

/**
 * The answer that applies to `key`: the record with the exact `part`, else the
 * selector-wide one (`part: null`). One answer covers every state of its rest
 * selector, so the key is the rest selector, never a state selector.
 * @param {import('./contract.mjs').AnswersStore} store
 * @param {{file: string, restSelector: string, part?: string|null}} key
 * @returns {import('./contract.mjs').AnswerRecord|null}
 */
export function lookup(store, key) {
  if (!store || !Array.isArray(store.answers) || !isObject(key)) return null;
  const want = {file: key.file, restSelector: key.restSelector, part: key.part ?? null};
  const found = (part) => {
    const same = store.answers.filter((a) => isObject(a) && isObject(a.key) && sameKey(a.key, {...want, part}));
    return same.length ? mergeRecords(same.map((a) => (isObject(a.by) ? a : normalAnswer(a)))) : null;
  };
  const hit = want.part === null ? found(null) : found(want.part) ?? found(null);
  return hit ? clone(hit) : null;
}

// ── Writing: lock, merge, atomic write ───────────────────────────────────────

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function ioError(message, cause) {
  const err = new Error(message, {cause});
  err.code = 'ANSWERS_IO';
  return err;
}

/**
 * Take the lock, or throw ANSWERS_IO after `waitMs`. Returns the release function.
 * `file`: the project-relative lockfile, LOCK_FILE unless another `.ld` file is being written (design-stop.mjs's snapshot).
 */
export function acquireLock(root, {waitMs, staleMs, file = LOCK_FILE}) {
  const lock = join(root, file);
  try {
    mkdirSync(join(root, '.ld'), {recursive: true});
  } catch (err) {
    throw ioError(`cannot create ${join(root, '.ld')}: ${err.message}`, err);
  }
  const token = `${process.pid}.${randomBytes(6).toString('hex')}`;
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      const fd = openSync(lock, 'wx');
      try { writeSync(fd, token); } finally { closeSync(fd); }
      return () => {
        try {
          if (readFileSync(lock, 'utf8') === token) rmSync(lock, {force: true});
        } catch { /* already gone or taken over after a stale break */ }
      };
    } catch (e) {
      if (e?.code !== 'EEXIST') throw ioError(`${file}: ${e?.code ?? e}`, e);
    }
    try {
      if (Date.now() - statSync(lock).mtimeMs > staleMs) {
        const away = `${lock}.stale-${token}`;
        renameSync(lock, away); // one winner per stale inode
        rmSync(away, {force: true});
        continue;
      }
    } catch { /* released between our open and our stat: retry at once */ continue; }
    if (Date.now() >= deadline) throw ioError(`${file} is held by another process`);
    sleep(5 + Math.floor(Math.random() * 20));
  }
}

/** Write `text` to `target` through a temp file beside it, synced, then renamed over it: a reader sees the old file or the new one, never part of one. Throws the fs error. */
export function writeFileAtomic(target, text) {
  const tmp = `${target}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    const fd = openSync(tmp, 'w');
    try {
      writeSync(fd, text);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmp, target);
  } catch (e) {
    rmSync(tmp, {force: true});
    throw e;
  }
}

function writeAtomic(root, store) {
  try {
    writeFileAtomic(storePath(root), `${JSON.stringify(store, null, 2)}\n`);
  } catch (e) {
    throw ioError(`${ANSWERS_FILE}: ${e?.code ?? e}`, e);
  }
}

/** Keep what a write is about to drop (malformed entries, merged duplicates) as `answers.json.corrupt-<time>`; never overwrites a backup. */
function backUp(root, stamp) {
  const from = storePath(root);
  const name = `${from}.corrupt-${stamp.replace(/:/g, '-')}`;
  for (let n = 0; n < 100; n += 1) {
    try {
      copyFileSync(from, n ? `${name}-${n}` : name, constants.COPYFILE_EXCL);
      return;
    } catch (e) {
      if (e?.code !== 'EEXIST') throw ioError(`${ANSWERS_FILE} was not changed: it could not be backed up first (${e?.code ?? e})`, e);
    }
  }
  throw ioError(`${ANSWERS_FILE} was not changed: it could not be backed up first (too many backups of the same moment)`);
}

/**
 * Lock, read the current store, let `fn` change it, write if it said so.
 * `fn(store, info)` returns `{result, write}`; `write` is true when `store` changed.
 * A store with malformed entries or duplicate records is copied to `answers.json.corrupt-<time>`
 * before it is replaced. A store that is read-only (unparseable, newer, unreadable) is never written:
 * this throws ANSWERS_IO, as it does when the lock or the write fails.
 */
function mutate(opts, fn) {
  const {root, lock = {}} = opts;
  if (!isString(root)) throw new TypeError('answers: root must be a non-empty string');
  const release = acquireLock(root, {waitMs: lock.waitMs ?? LOCK_WAIT_MS, staleMs: lock.staleMs ?? STALE_MS});
  try {
    const {store, note, corrupt, readonly} = readStore(root);
    if (readonly) throw ioError(`${ANSWERS_FILE} was not changed: ${readonly}`);
    const {result, write} = fn(store, {note});
    if (write) {
      if (corrupt) backUp(root, nowOf(opts));
      writeAtomic(root, store);
    }
    return result;
  } finally {
    release();
  }
}

// ── Values ───────────────────────────────────────────────────────────────────

/** The version of the installed ld-foundry, read without importing it; null when not found. */
export function installedFoundryVersion(root) {
  try {
    const v = JSON.parse(readFileSync(join(root, 'node_modules', '@walmart', 'ld-foundry', 'package.json'), 'utf8')).version;
    return isString(v) ? v : null;
  } catch {
    return null;
  }
}

const foundryOf = (opts) => (isString(opts.foundry) ? opts.foundry : installedFoundryVersion(opts.root) ?? 'unknown');
const nowOf = (opts) => (opts.now instanceof Date ? opts.now : new Date()).toISOString();

/**
 * Why `fields` is not an answer, or null when it is one. At least one of
 * kind|use|family|part and nothing else; `kind` is in KIND_VOCABULARY; the rest
 * are short names.
 * @param {unknown} fields
 * @returns {string|null}
 */
export function checkFields(fields) {
  if (!isObject(fields)) return 'an answer is an object with kind, use, family or part';
  const keys = Object.keys(fields);
  if (!keys.length) return 'an answer needs one of kind, use, family or part';
  const unknown = keys.filter((k) => !NEEDS.includes(k));
  if (unknown.length) return `unknown answer field ${unknown.join(', ')}; expected kind, use, family or part`;
  for (const k of keys) {
    const v = fields[k];
    if (k === 'kind' && !KIND_VOCABULARY.includes(v)) return `kind must be one of ${KIND_VOCABULARY.join(', ')}`;
    if (k !== 'kind' && !(typeof v === 'string' && FREE_VALUE.test(v))) return `${k} must be a short name (letters, digits, dot, dash, underscore)`;
  }
  return null;
}

/** What `record`'s kind was, as a `previous`. */
const previousOf = (record) => ({kind: record.kind, by: record.by.kind, at: record.at, ...(record.confidence === 'guess' && {confidence: 'guess'})});

/** The one record stored under `key`, or null. Reading collapses duplicates, so there is at most one. */
const recordFor = (store, key) => store.answers.find((a) => sameKey(a.key, key)) ?? null;

/**
 * The question `id` names, from `pending` or from an answer already given: `{key, needs, answered}`, where
 * `answered` is the record under the question's key (it may answer other fields only); else null.
 * A question is found by its key and `needs` (the id is questionId of both), never by the record's one
 * `questionId`, which names only the latest question the record answered.
 * @param {import('./contract.mjs').AnswersStore} store
 * @param {string} id
 */
export function questionFor(store, id) {
  const p = store.pending.find((q) => q.questionId === id);
  if (p) return {key: p.key, needs: p.needs, answered: recordFor(store, p.key)};
  for (const a of store.answers) {
    const needs = NEEDS.find((n) => a[n] !== null && questionId({...a.key, needs: n}) === id);
    if (needs) return {key: a.key, needs, answered: a};
  }
  return null;
}

/**
 * Apply an answer to `store` (already locked). Returns the record, or null when refused.
 * A write by the agent never changes a field the user gave. A write by the user
 * replaces the fields it gives. Provenance is per field; the record's answeredBy follows from it.
 * `evidence` ({session, promptSha, via}) is a user write's; an agent write adds none and leaves the user's in place.
 */
function applyAnswer(store, opts, id, fields, by, evidence = {}) {
  const q = questionFor(store, id);
  if (!q || !(q.needs in fields)) return null;
  const prev = recordFor(store, q.key);
  const keepsUser = (k) => by === ANSWERED_BY.agent && prev?.by[k] === ANSWERED_BY.user;
  if (Object.entries(fields).some(([k, v]) => keepsUser(k) && prev[k] !== v)) return null;
  // An agent restating only what the user gave changes nothing, not even the record's time: the user's last answer
  // ("undo", lastUserWrite) stays the one the user gave last.
  if (prev && Object.keys(fields).every(keepsUser)) {
    store.pending = store.pending.filter((p) => p.questionId !== id);
    return prev;
  }
  const next = {
    ...(prev ?? {}), key: q.key, answeredBy: by, by: {...prev?.by}, questionIds: {...prev?.questionIds},
    questionId: id, foundry: foundryOf(opts), at: nowOf(opts),
  };
  if (by === ANSWERED_BY.user) Object.assign(next, {session: evidence.session, promptSha: evidence.promptSha, via: evidence.via});
  if ('kind' in fields) {
    // A kind that changes value or who gave it keeps what it replaced, one level; how sure it is is the writer's.
    if (prev?.kind != null && (prev.kind !== fields.kind || prev.by.kind !== by)) next.previous = previousOf(prev);
    next.confidence = by === ANSWERED_BY.user && evidence.confidence === 'guess' ? 'guess' : 'sure';
    next.informed = by === ANSWERED_BY.user && evidence.informed === true;
  }
  for (const [k, v] of Object.entries(fields)) {
    next[k] = v;
    if (keepsUser(k)) continue; // an agent restating what the user said does not take it over
    next.by[k] = by;
    next.questionIds[k] = questionId({...q.key, needs: k});
  }
  const record = assemble(next);
  const at = store.answers.findIndex((a) => sameKey(a.key, q.key));
  if (at >= 0) store.answers[at] = record; else store.answers.push(record);
  const answeredIds = new Set(Object.keys(fields).map((k) => questionId({...q.key, needs: k})).concat(id));
  store.pending = store.pending.filter((p) => !answeredIds.has(p.questionId));
  return record;
}

// ── The frozen API ───────────────────────────────────────────────────────────

/**
 * Note that a question was asked, so a later `answer` can find its key and
 * `needs`. Idempotent: an id already pending returns the existing record; an id
 * already answered returns null. Returns null for input it cannot name, and when
 * the store cannot be written (best effort: the question is still shown).
 *
 * A pending question (new, or already pending) is also stamped in `.ld/asked.json`
 * (asked.mjs), best effort: that ledger, not the committed `askedAt`, says how
 * recently it was shown (recentQuestions). `pending.context` (ask-context.mjs:
 * what each answer would do) goes to the ledger only, never to the store.
 * @param {{root: string, lock?: object, now?: Date}} opts
 * @param {{questionId: string, key: {file: string, restSelector: string, part?: string|null}, needs: string, context?: object}} pending
 * @returns {import('./contract.mjs').PendingRecord|null}
 */
export function recordPending(opts, pending) {
  if (!isObject(pending) || !isQuestionId(pending.questionId) || !validKey(pending.key) || !NEEDS.includes(pending.needs)) return null;
  const record = {questionId: pending.questionId, key: normalKey(pending.key), needs: pending.needs, askedAt: ''};
  let result;
  try {
    result = mutate(opts, (store) => {
      const given = recordFor(store, record.key);
      if (given && given[record.needs] !== null) return {result: null, write: false};
      const existing = store.pending.find((p) => p.questionId === record.questionId);
      if (existing) return {result: clone(existing), write: false};
      record.askedAt = nowOf(opts);
      store.pending.push(record);
      return {result: clone(record), write: true};
    });
  } catch (e) {
    if (e?.code === 'ANSWERS_IO') return null;
    throw e;
  }
  if (result) {
    const context = isObject(pending.context) ? {[result.questionId]: pending.context} : {};
    noteAsked(opts.root, [result.questionId], {now: opts.now instanceof Date ? opts.now : new Date(), context, waitMs: opts.lock?.waitMs});
  }
  return result;
}

/**
 * Whether an open question's declaration is still one to ask about (route.mjs stillAsks), each stylesheet read once:
 * a question recorded before its color was written as a token is not restated. Never throws.
 * @param {string} root
 * @returns {(key: {file: string, restSelector: string, part?: string|null}) => boolean}
 */
export function openStill(root) {
  const texts = new Map();
  const textOf = (file) => {
    if (!texts.has(file)) {
      try {
        // A regular file under the size a stylesheet has: a FIFO or a device would block the hook, a huge file stall it.
        const path = join(root, file);
        const st = statSync(path);
        texts.set(file, projectPath(file) && st.isFile() && st.size <= MAX_SHEET_BYTES ? readFileSync(path, 'utf8') : null);
      } catch {
        texts.set(file, null);
      }
    }
    return texts.get(file);
  };
  return (key) => stillAsks(textOf(key.file), key);
}

/**
 * The questions still open that were shown within `withinMs` (`.ld/asked.json`), newest first, and still asked about
 * (openStill): `{questionId, key,
 * needs, shownAt}`. A question the person put off in `opts.session` is left out. Reads the ledger and an unlocked peek
 * of the store only; never writes, never throws.
 * @param {{root: string, session?: string, now?: Date}} opts
 * @param {{withinMs?: number}} [within]
 */
export function recentQuestions(opts, {withinMs = RECENT_MS} = {}) {
  const ledger = readAsked(opts.root);
  if (!Object.keys(ledger.asked).length) return [];
  const now = (opts.now instanceof Date ? opts.now : new Date()).getTime();
  const deferred = deferredIn(ledger, opts.session);
  const {store} = readStore(opts.root);
  const asks = openStill(opts.root);
  return store.pending
    .map((p) => ({...clone(p), shownAt: askedAtMs(ledger, p.questionId)}))
    .filter((p) => p.shownAt !== null && now - p.shownAt <= withinMs && now >= p.shownAt - 60_000 && !deferred.has(p.questionId))
    .filter((p) => asks(p.key))
    .sort((a, b) => b.shownAt - a.shownAt)
    .map((p) => ({questionId: p.questionId, key: p.key, needs: p.needs, shownAt: new Date(p.shownAt).toISOString()}));
}

/**
 * Record an answer to a question. Moves it from `pending` to `answers`, under
 * the key the question was asked for.
 *
 * Returns the AnswerRecord, or null when refused: unknown question id, `by` not
 * 'agent' or 'user', fields that fail checkFields (call that for the reason),
 * fields that lack what the question needs, or an agent trying to change a field
 * the user gave. Nothing is written when it returns null. Throws (code
 * ANSWERS_IO) when the store cannot be written, including a store that is
 * read-only (see the top of this file): an answer is never dropped silently.
 *
 * An id that is already answered still names its question, so the user can change
 * the answer and the agent can restate its own.
 * @param {{root: string, foundry?: string, lock?: object, now?: Date}} opts
 * @param {string} id
 * @param {{kind?: string, use?: string, family?: string, part?: string}} fields
 * @param {'agent'|'user'} by
 * @returns {import('./contract.mjs').AnswerRecord|null}
 */
export function answer(opts, id, fields, by) {
  if (!isQuestionId(id) || !WHO.includes(by) || checkFields(fields) !== null) return null;
  return mutate(opts, (store) => {
    const record = applyAnswer(store, opts, id, fields, by);
    return {result: record ? clone(record) : null, write: record !== null};
  });
}

// ── The user's own prompt ────────────────────────────────────────────────────

/** Every word that names a kind: the vocabulary, then its synonyms (KIND_SYNONYMS). */
const KIND_WORDS = Object.freeze([...KIND_VOCABULARY, ...Object.keys(KIND_SYNONYMS)]);

/**
 * The distinct kinds `text` names, whole words, case-insensitive, in KIND_VOCABULARY order. A synonym counts as the
 * kind it maps to ("error" is `negative`).
 */
export function kindWordsIn(text) {
  const lower = String(text).toLowerCase();
  const named = new Set(KIND_WORDS.filter((word) => new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(lower)).map(kindOfWord));
  return KIND_VOCABULARY.filter((k) => named.has(k));
}

/** Question ids named in `text`, lower-cased, in order, without repeats. */
export const questionIdsIn = (text) => [...new Set((String(text).match(QUESTION_ID_IN_TEXT) ?? []).map((id) => id.toLowerCase()))];

/**
 * An id typed without its `q-`: 8 hex characters standing alone. Not after `#` (a hex color, `#0053e2ff`), a word
 * character or `-` (inside `q-…`, a sha, a token name). A bare id counts only when it names a question in the store.
 */
const BARE_ID_IN_TEXT = /(?<![#\w-])[0-9a-f]{8}(?![\w-])/gi;

/** Every id in `text`, typed with or without `q-`, in order: `{id: 'q-…', index, length}`. */
function idsAt(text) {
  const found = [...text.matchAll(QUESTION_ID_IN_TEXT)].map((m) => ({id: m[0].toLowerCase(), index: m.index, length: m[0].length}));
  for (const m of text.matchAll(BARE_ID_IN_TEXT)) found.push({id: `q-${m[0].toLowerCase()}`, index: m.index, length: m[0].length});
  return found.sort((a, b) => a.index - b.index);
}

// A pair names a kind by its vocabulary word or a synonym (KIND_SYNONYMS); either is recorded as the vocabulary word.
const KINDS = KIND_WORDS.join('|');
const GAP = '\u0000'; // stands where quoted text was removed, so the words around it are not adjacent
const CONNECT = String.raw`(?:it\s+(?:is|should\s+be|will\s+be)|it[’']s|is|use|as|be|should\s+be|to\s+be|will\s+be)`;
const LIST = String.raw`(?:,|/|&|\bor\b|\band\b)`;
const NOT_WORD = String.raw`(?<![\w-])`;
/** The parts a reply may name: the foundry's color parts, and the words people use for them. */
const PART_WORDS = Object.freeze(['text', 'fill', 'background', 'border', 'outline', 'icon', 'surface', 'separator']);
const PARTS = PART_WORDS.join('|');
/** A part label after an id, as the end-of-turn reply line writes it: `q-… (border) brand`. */
const PART_LABEL = String.raw`\(\s*((?:${PARTS})\b[^()]{0,30})\)\s*`;
/** The kind right after an id: `id brand`, `id: brand`, `id = brand`, `id is brand`, `id -> use brand`, `id (border) brand`. */
const KIND_AFTER_ID = new RegExp(String.raw`^[)"”'’]?\s*(?:${PART_LABEL})?(?:(?:->|=>|[:=→—–-])\s*)?(?:${CONNECT}\s+)*(${KINDS})(?![\w-])`, 'i');
/** `brand for id`, `use brand for question id`, read backwards from the id. */
const KIND_BEFORE_ID = new RegExp(String.raw`${NOT_WORD}(${KINDS})\s+for\s+(?:question\s+)?["“'(]?$`, 'i');
const ANOTHER_KIND_AFTER = new RegExp(String.raw`^\s*${LIST}\s*(?:${CONNECT}\s+)*(${KINDS})(?![\w-])`, 'i');
const ANOTHER_KIND_BEFORE = new RegExp(String.raw`${NOT_WORD}(${KINDS})\s*${LIST}\s*$`, 'i');
const NEGATIONS = String.raw`(?:not|no|never|don[’']?t|doesn[’']?t|didn[’']?t|isn[’']?t|aren[’']?t|can[’']?t|cannot|won[’']?t|shouldn[’']?t|without)`;
const NEGATION_BEFORE = new RegExp(String.raw`\b${NEGATIONS}\b\W*(?:\w+\W+){0,2}$`, 'i');
const NEGATION_IN = new RegExp(String.raw`\b${NEGATIONS}\b`, 'i');
/** The rest of a kind's clause: up to a comma or the end of a sentence, or the next id. */
const CLAUSE_END = /[,.;!?\n]|q-[0-9a-f]{8}(?![\w-])/i;
/** In the kind's own clause, a rejection (`id brand is wrong`) or another kind word (`id brand then info`) means it is not the answer. */
const REJECTED = new RegExp(String.raw`\b(?:${NEGATIONS}|wrong|incorrect)\b|${NOT_WORD}(?:${KIND_VOCABULARY.join('|')})(?![\w-])`, 'i');
/**
 * A synonym is a common word ("button", "primary"), so after an id it pairs only where the clause ends:
 * `q-… error` pairs, `q-… button looks too dark` does not. A vocabulary word pairs whatever follows it.
 */
const SYNONYM_ENDS = new RegExp(String.raw`^\s*(?:$|[,.;!)\n${GAP}]|\b(?:and|or|please|thanks|thank\s+you)\b|q-[0-9a-f]{8}\b)`, 'i');
const QUESTION_BEFORE = /\b(?:which|what|why|how|whether)\b\W*(?:\w+\W+){0,2}$/i;
/** The CLI's own phrasing: `... , for example "q-… brand"`. A user who pastes it has not answered. */
const EXAMPLE_BEFORE = /(?:for\s+(?:example|instance)|e\.g\.?|such\s+as)\W*$/i;
const ASKS = /^\s*\?/;

/** `text` without fenced code, inline code and `>`-quoted lines; each removed piece leaves a GAP. */
function withoutQuoted(text) {
  const out = [];
  let fence = null;
  for (const line of String(text).split(/\r?\n/)) {
    const opens = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (opens && opens[1][0] === fence[0] && opens[1].length >= fence.length) fence = null;
      out.push(GAP);
    } else if (opens && !opens[2].includes(opens[1])) {
      fence = opens[1];
      out.push(GAP);
    } else if (/^\s*>/.test(line)) {
      out.push(GAP);
    } else {
      out.push(line.replace(/(`+)[\s\S]*?\1/g, ` ${GAP} `));
    }
  }
  return out.join('\n');
}

/**
 * The answers a prompt gives: one `{id, kind}` per question id that is paired with exactly one kind.
 * A pair is a kind ADJACENT to its id: `id brand`, `id: brand`, `id is brand`, `For id use brand`, `brand for id`.
 * Nothing else counts: not a kind elsewhere in the sentence, not one after a negation, not an id with a question
 * (`what is id?`, `id brand?`), not text in code or a quote, not the CLI's own `for example "id brand"`.
 * Ids are matched in any case, with or without `q-` (a bare id is a candidate only: captureFromPrompt keeps it when
 * the store knows the question). A part label may sit between id and kind (`id (border) brand`); a label with a
 * negation in it (`id (border, not text) brand`) does not pair. A synonym counts as its kind (`id error` is
 * `negative`) where the clause ends after it. Two different kinds for one id (`id brand or info`, `id brand` and
 * `info for id`) make the id ambiguous: it is left out.
 * @param {string} text
 * @returns {{id: string, kind: string}[]}
 */
export function answersIn(text) {
  const clean = withoutQuoted(text);
  const kindsById = new Map();
  const add = (id, ...kinds) => kindsById.set(id, new Set([...(kindsById.get(id) ?? []), ...kinds.map(kindOfWord)]));
  for (const m of idsAt(clean)) {
    const id = m.id;
    const before = clean.slice(Math.max(0, m.index - 80), m.index);
    const after = clean.slice(m.index + m.length, m.index + m.length + 120);
    if (EXAMPLE_BEFORE.test(before)) continue;
    const next = KIND_AFTER_ID.exec(after);
    const [, label, word] = next ?? [];
    if (next && !(label && NEGATION_IN.test(label)) && (kindOfWord(word) === word.toLowerCase() || SYNONYM_ENDS.test(after.slice(next[0].length)))) {
      const rest = after.slice(next[0].length);
      const another = ANOTHER_KIND_AFTER.exec(rest)?.slice(1) ?? [];
      if (!ASKS.test(rest) && (another.length || !REJECTED.test(rest.split(CLAUSE_END)[0]))) add(id, word, ...another);
    }
    const back = KIND_BEFORE_ID.exec(before);
    if (back && !ASKS.test(after)) {
      const pre = before.slice(0, back.index);
      if (!NEGATION_BEFORE.test(pre) && !QUESTION_BEFORE.test(pre)) add(id, back[1], ...(ANOTHER_KIND_BEFORE.exec(pre)?.slice(1) ?? []));
    }
  }
  return [...kindsById].filter(([, kinds]) => kinds.size === 1).map(([id, kinds]) => ({id, kind: [...kinds][0]}));
}

// ── Replies that name no id ──────────────────────────────────────────────────
// Each is a whole-message shape, read only against the questions shown recently (recentQuestions); a shape that
// could mean more than one question records nothing, and the miss note (reply.mjs missNote) asks the assistant to ask instead.

const POLITE = String.raw`(?:\s*,?\s*(?:please|thanks|thank\s+you))?\s*[.!]?`;
/** The whole message is one kind: `brand`, `it's error`, `go with info please`. */
const LONE_KIND = new RegExp(String.raw`^(?:(?:it[’']?s|it\s+is|use|make\s+it|go\s+with|answer)\s+)?(${KINDS})${POLITE}$`, 'i');
/** Every open question one kind, anywhere in the message: `both brand`, `all of them are info`, `All info: …`. */
const ALL_OPEN = new RegExp(String.raw`${NOT_WORD}(?:both|all)(?:\s+(?:of\s+them|three|four))?(?:\s+(?:are|as|is|should\s+be))?(?:\s*[:=])?\s+(${KINDS})(?![\w-])`, 'gi');
/** The same, kind first: `brand for both`, `use info for all of them`. */
const KIND_FOR_ALL = new RegExp(String.raw`${NOT_WORD}(${KINDS})\s+for\s+(?:both|all)(?:\s+of\s+them)?(?![\w-])`, 'gi');
/** A part named with its kind: `the border is brand`, `text: info`, `border brand`. */
const PART_THEN_KIND = new RegExp(String.raw`${NOT_WORD}(?:the\s+)?(${PARTS})(?!\w)(?:\s+(?:colou?r|one))?\s*(?:(?:->|=>|[:=→—–-])\s*)?(?:${CONNECT}\s+)*(${KINDS})(?![\w-])`, 'gi');
/** The question parts a part word can mean, besides its own name. */
const PART_MEANS = Object.freeze({outline: ['border'], background: ['background', 'fill', 'surface']});
const partMeans = (word, part) => part === word || (PART_MEANS[word] ?? []).includes(part);

/**
 * Whether the user's own words give this answer to question `id` (`q`, from questionFor): the check behind an answer the
 * agent records with them (heard.mjs). For a kind: the words pair it with the id (answersIn) or with the question's part
 * ("the border is brand"), or, naming no part, they name that kind and no other, by its word, a synonym or the label
 * the user was shown ("Something you press"). For a use, family or part: the words hold the value as a whole word.
 * Text in code or a quote does not count. A question mark, a negation or a second kind makes it false.
 * @param {string} text
 * @param {string} id
 * @param {{key: {part?: string|null}, needs: string}|null} q
 * @param {Record<string, string>} fields  the one field the question needs
 */
export function wordsGive(text, id, q, fields) {
  const [field, value] = Object.entries(fields ?? {})[0] ?? [];
  if (!q || field !== q.needs || !isString(value)) return false;
  const clean = withoutQuoted(text);
  if (clean.includes('?')) return false; // a question back is not an answer: `brand?`, `a heading?`
  if (field !== 'kind') return new RegExp(String.raw`(?<![\w-])${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\w-])`, 'i').test(clean);
  if (answersIn(text).some((p) => p.id === id && p.kind === value)) return true;
  const parts = partKindsIn(text);
  if (parts === null) return false;
  if (parts.length) return parts.some((p) => partMeans(p.part, q.key?.part ?? null) && p.kind === value);
  if (NEGATION_IN.test(clean)) return false;
  const lower = clean.toLowerCase();
  const named = new Set([...kindWordsIn(clean), ...KIND_VOCABULARY.filter((k) => lower.includes(KIND_LABEL[k].toLowerCase()))]);
  return named.size === 1 && named.has(value);
}

/** The kind a whole message names on its own (`brand`, `it's an error`… see LONE_KIND), else null. */
export function loneKindIn(text) {
  const m = LONE_KIND.exec(String(text).trim());
  return m ? kindOfWord(m[1]) : null;
}

/** Kinds a pattern pairs in `clean`, skipping a match after a negation or a question word, or asked (`… brand?`). */
function pairedKinds(clean, pattern) {
  const kinds = [];
  for (const m of clean.matchAll(pattern)) {
    const pre = clean.slice(Math.max(0, m.index - 40), m.index);
    const rest = clean.slice(m.index + m[0].length);
    const word = m[m.length - 1];
    if (NEGATION_BEFORE.test(pre) || QUESTION_BEFORE.test(pre) || ASKS.test(rest) || ANOTHER_KIND_AFTER.test(rest)) continue; // `both brand or info`
    if (kindOfWord(word) !== word.toLowerCase() && !SYNONYM_ENDS.test(rest)) continue; // `all primary actions …`
    kinds.push({at: m, kind: kindOfWord(word)});
  }
  return kinds;
}

/**
 * The kind a message gives every open question (`both brand`, `All info: it's a status message.`, `brand for all`),
 * else null: not after a negation or a question word, not in code or a quote, and null when it names two kinds.
 */
export function allOpenKindIn(text) {
  const clean = withoutQuoted(text);
  const kinds = new Set([...pairedKinds(clean, ALL_OPEN), ...pairedKinds(clean, KIND_FOR_ALL)].map((p) => p.kind));
  return kinds.size === 1 ? [...kinds][0] : null;
}

/**
 * The parts a message names with one kind each, `[{part, kind}]` in order: "the border is brand and the text is
 * info", "border brand, text info". Not after a negation or a question word, not in code or a quote. A part named
 * with two different kinds makes the whole message unclear: null. No part named: [].
 */
export function partKindsIn(text) {
  const kinds = new Map();
  for (const {at, kind} of pairedKinds(withoutQuoted(text), PART_THEN_KIND)) {
    const part = at[1].toLowerCase();
    kinds.set(part, new Set([...(kinds.get(part) ?? []), kind]));
  }
  if ([...kinds.values()].some((set) => set.size > 1)) return null;
  return [...kinds].map(([part, set]) => ({part, kind: [...set][0]}));
}

/**
 * The distinct kinds `text` names where a reply puts them, in KIND_VOCABULARY order: the whole message is one kind
 * (`brand`, `go with info please`), `both brand`, `border brand`, or a kind next to a question id (`q-… brand`,
 * `brand for q-…`). A kind word anywhere else is part of the sentence, not a reply: "make the button blue" names none.
 * Unlike answersIn it does not judge the reply (a negation, an ambiguous pair); it says only what looks like one.
 */
export function replyKindsIn(text) {
  const clean = withoutQuoted(text);
  const kinds = new Set();
  const lone = loneKindIn(text);
  if (lone) kinds.add(lone);
  const all = allOpenKindIn(text);
  if (all) kinds.add(all);
  for (const {kind} of partKindsIn(text) ?? []) kinds.add(kind);
  for (const m of idsAt(clean)) {
    const after = clean.slice(m.index + m.length, m.index + m.length + 120);
    const next = KIND_AFTER_ID.exec(after);
    const word = next?.[2];
    if (word && (kindOfWord(word) === word.toLowerCase() || SYNONYM_ENDS.test(after.slice(next[0].length)))) kinds.add(kindOfWord(word));
    const back = KIND_BEFORE_ID.exec(clean.slice(Math.max(0, m.index - 80), m.index));
    if (back) kinds.add(kindOfWord(back[1]));
  }
  return KIND_VOCABULARY.filter((k) => kinds.has(k));
}

const oneRule = (qs) => qs.length > 0 && qs.every((q) => q.key.file === qs[0].key.file && q.key.restSelector === qs[0].key.restSelector);

/** How long after a user answer a reply that names no id can still change it ("Actually, make the text info."). */
export const CHANGE_MS = 10 * 60 * 1000;

/**
 * The kind questions this session's user answered in the last `withinMs`, from their own prompt or the picker:
 * `{questionId, key, needs: 'kind', answeredAt}`, newest first. Needs `opts.session`: without one, none.
 * @param {{root: string, session?: string, now?: Date}} opts
 */
export function recentAnswers(opts, {withinMs = CHANGE_MS} = {}) {
  if (!isString(opts.session)) return [];
  const now = (opts.now instanceof Date ? opts.now : new Date()).getTime();
  return readStore(opts.root).store.answers
    .filter((a) => a.kind !== null && a.by.kind === ANSWERED_BY.user && a.session === opts.session)
    .map((a) => ({questionId: a.questionIds.kind, key: a.key, needs: 'kind', answeredAt: Date.parse(a.at)}))
    .filter((a) => Number.isFinite(a.answeredAt) && now - a.answeredAt <= withinMs && now >= a.answeredAt - 60_000)
    .sort((a, b) => b.answeredAt - a.answeredAt)
    .map((a) => ({...a, answeredAt: new Date(a.answeredAt).toISOString()}));
}

/**
 * Pairs for a reply that names no id, each with `via`. The candidates are the questions shown recently
 * (recentQuestions) and those this session's user answered in the last ten minutes (recentAnswers), so a reply
 * can change what was just said:
 *   - `only-open-question`: the message is one kind (loneKindIn) and there is exactly one candidate, a kind question;
 *   - `all-open`: `both/all <kind>` (allOpenKindIn), and every candidate is a kind question on one rule;
 *   - `part-named`: the message names parts (partKindsIn), every candidate is a kind question on one rule, and
 *     each named part means exactly one of them. A part that means none, or several, records nothing.
 * A message that names a `q-` id is read by answersIn only. Reads nothing when no shape matches.
 * @returns {{id: string, kind: string, via: string}[]}
 */
function openPairs(opts, text) {
  if (questionIdsIn(text).length) return [];
  const lone = loneKindIn(text);
  const all = lone ? null : allOpenKindIn(text);
  const parts = lone || all ? [] : partKindsIn(text);
  if (!lone && !all && !parts?.length) return [];
  const shown = recentQuestions(opts);
  const given = recentAnswers(opts).filter((a) => !shown.some((q) => q.questionId === a.questionId));
  const open = [...shown, ...given];
  const kindOnly = open.length > 0 && open.every((q) => q.needs === 'kind');
  if (lone) return open.length === 1 && kindOnly ? [{id: open[0].questionId, kind: lone, via: 'only-open-question'}] : [];
  if (!kindOnly || !oneRule(open)) return [];
  if (all) return open.map((q) => ({id: q.questionId, kind: all, via: 'all-open'}));
  const pairs = [];
  for (const {part, kind} of parts) {
    const meant = open.filter((q) => partMeans(part, q.key.part));
    if (meant.length !== 1 || pairs.some((p) => p.id === meant[0].questionId)) return [];
    pairs.push({id: meant[0].questionId, kind, via: 'part-named'});
  }
  return pairs;
}

// ── "Best guess" and "undo" ──────────────────────────────────────────────────

/** "best guess", "use the likely one": the person asks for the likeliest kind. */
const GUESS = /\b(?:(?:your|a|the|my)\s+)?best\s+guess\b|\b(?:use|go\s+with|pick|take|choose)\s+the\s+(?:likely|likeliest|most\s+likely)\s+one\b/i;
/** The whole message takes back the last answer: `undo`, `undo that`, `take that back`. */
const UNDO = new RegExp(String.raw`^(?:undo(?:\s+(?:that|it))?|take\s+(?:that|it)\s+back)${POLITE}$`, 'i');

/** True when the whole message is "undo" or "take that back". */
export const isUndo = (text) => UNDO.test(String(text).trim());

/** True when the message asks for the likeliest kind, not after a negation and not in code or a quote. */
export function asksForGuess(text) {
  const clean = withoutQuoted(text);
  const m = GUESS.exec(clean);
  // A negation counts in the same clause only: "I don't know, use your best guess" asks for one.
  const clause = m ? clean.slice(Math.max(0, m.index - 40), m.index).split(/[,.;!?\n]/).at(-1) : '';
  return Boolean(m) && !NEGATION_BEFORE.test(clause);
}

/**
 * Pairs for "best guess": each question gets the first kind its context offers (the order `token ask` shows:
 * color-keeping tokens first; ask-context.mjs), with `guess: true`. The questions are the ids the message names, else
 * every question shown recently when all are kind questions on one rule. A question with no context is left out:
 * there is nothing to guess from.
 */
function guessPairs(opts, text) {
  if (!asksForGuess(text)) return [];
  const named = questionIdsIn(text);
  const shown = named.length ? [] : recentQuestions(opts);
  if (!named.length && (!shown.length || !shown.every((q) => q.needs === 'kind') || !oneRule(shown))) return [];
  const via = named.length ? undefined : shown.length === 1 ? 'only-open-question' : 'all-open';
  const ledger = readAsked(opts.root);
  return (named.length ? named : shown.map((q) => q.questionId)).flatMap((id) => {
    const likely = contextOf(ledger, id)?.options.find((o) => o.token && KIND_VOCABULARY.includes(o.kind));
    return likely ? [{id, kind: likely.kind, guess: true, ...(via && {via})}] : [];
  });
}

/**
 * The records the user's last prompt in this session wrote in the last CHANGE_MS: the latest by `at`, and every one
 * that prompt wrote with it (same promptSha). Only a record whose last write answered its kind (`questionId`, the latest
 * question answered): one whose family or part was written since, by the agent or the picker, is not a kind to take back.
 */
function lastUserWrite(store, opts) {
  if (!isString(opts.session)) return [];
  const now = (opts.now instanceof Date ? opts.now : new Date()).getTime();
  const mine = store.answers.filter((a) => a.kind !== null && a.by.kind === ANSWERED_BY.user && a.session === opts.session && a.questionId === a.questionIds.kind
    && isString(a.promptSha) && now - Date.parse(a.at) <= CHANGE_MS && now >= Date.parse(a.at) - 60_000);
  const latest = mine.reduce((l, a) => (!l || a.at > l.at ? a : l), null);
  return latest ? mine.filter((a) => a.promptSha === latest.promptSha) : [];
}

/**
 * "undo": put back what the user's last answer in this session replaced (`previous`), or, when it replaced nothing,
 * remove it and reopen the question. Only within CHANGE_MS of that answer. A restored kind no longer carries the
 * session and prompt hash (they were the undone answer's), so it is not taken back again; a second "undo" takes back
 * the user's answer before it in this session, if that one is still within CHANGE_MS.
 */
function undoLast(opts) {
  const none = {changes: [], note: null};
  if (!lastUserWrite(readStore(opts.root).store, opts).length) return none;
  const at = nowOf(opts);
  const reopened = [];
  const result = mutate(opts, (store, {note}) => {
    const changes = [];
    for (const rec of lastUserWrite(store, opts)) {
      const i = store.answers.indexOf(rec);
      const id = rec.questionIds.kind;
      const {session, promptSha, via, ...kept} = rec;
      if (rec.previous) {
        const p = rec.previous;
        // What the person was shown was about the kind taken back, not the one restored.
        store.answers[i] = assemble({...kept, kind: p.kind, by: {...rec.by, kind: p.by}, confidence: p.confidence, informed: false, previous: null, at: p.at});
        changes.push({questionId: id, kind: p.kind, outcome: 'undone', undid: rec.kind});
        continue;
      }
      const by = {...rec.by};
      delete by.kind;
      const rest = assemble({...kept, kind: null, by, previous: null, at});
      if (NEEDS.some((n) => rest[n] !== null)) store.answers[i] = rest;
      else store.answers.splice(i, 1);
      store.pending.push({questionId: id, key: rec.key, needs: 'kind', askedAt: at});
      reopened.push(id);
      changes.push({questionId: id, kind: null, outcome: 'undone', undid: rec.kind});
    }
    return {result: {changes, note}, write: changes.length > 0};
  });
  if (reopened.length) noteAsked(opts.root, reopened, {now: opts.now instanceof Date ? opts.now : new Date(), waitMs: opts.lock?.waitMs});
  return result;
}

/**
 * Capture an answer from the user's own prompt (call only with text the user
 * typed: a UserPromptSubmit payload's prompt, never anything the agent wrote).
 * This is the honesty mechanism, not a lock: see the top of this file.
 *
 * The rule: for each question id the prompt pairs with exactly one kind (answersIn
 * says what pairs), where the id is a known question (pending, or already
 * answered) whose `needs` is `kind`:
 *   - kind not yet answered             -> record it, by user             ('recorded')
 *   - kind answered by agent, same      -> the kind becomes the user's    ('upgraded')
 *   - kind answered by agent, another   -> the user's kind replaces it    ('replaced')
 *   - kind answered by user, another    -> the user's latest word wins    ('replaced')
 *   - kind answered by user, same       -> nothing                        ('unchanged')
 * Nothing else in the record changes: a family the agent answered stays the agent's.
 * No pair, an unknown id or a question that needs use, family or part: nothing
 * changes and the store is not written. A recorded or upgraded kind carries
 * `session` (opts.session, the payload's session id) and `promptSha` (first 12
 * hex characters of the sha256 of `text`); the prompt itself is never stored.
 *
 * A prompt that pairs no id is read against the questions shown recently
 * (openPairs): a lone kind, `both/all <kind>`, or parts named with kinds. Such
 * an answer also carries `via` (VIA), on the record and on its change.
 *
 * "best guess" / "use the likely one" records each question's likeliest kind
 * (guessPairs) as the user's, with `confidence: 'guess'` (also on the change).
 * A kind the user later states for sure upgrades a guess. A message that is only
 * "undo" or "take that back" undoes the user's last answer in this session
 * within CHANGE_MS (undoLast): changes with outcome 'undone', `kind` what is back
 * (null: unanswered again) and `undid` the kind taken back.
 *
 * Reads the store only when the prompt pairs an id with a kind, or has one of
 * those shapes and `.ld/asked.json` lists a question. Never throws: a store
 * that cannot be written yields no change and a note.
 * @param {{root: string, foundry?: string, session?: string, lock?: object, now?: Date}} opts
 * @param {string} text  the user's prompt
 * @returns {{changes: {questionId: string, kind: string, outcome: 'recorded'|'upgraded'|'replaced'|'unchanged', via?: string}[], note: string|null}}
 */
export function captureFromPrompt(opts, text) {
  const none = (note = null) => ({changes: [], note});
  const failed = (e) => none(`${ANSWERS_FILE} could not be updated (${e.message}); your answer was not recorded.`);
  if (isUndo(text)) {
    try {
      return undoLast(opts);
    } catch (e) {
      if (e?.code === 'ANSWERS_IO') return failed(e);
      throw e;
    }
  }
  const typed = answersIn(text);
  const guessed = typed.length ? [] : guessPairs(opts, text);
  const pairs = typed.length ? typed : guessed.length ? guessed : openPairs(opts, text);
  if (!pairs.length) return none();
  // Unlocked peek: a prompt that names no question we know changes nothing, and must not create `.ld/` or take the lock.
  const peek = readStore(opts.root);
  if (!pairs.some(({id}) => questionFor(peek.store, id)?.needs === 'kind')) return none(peek.corrupt || peek.readonly ? peek.note : null);
  return recordUserPairs(opts, pairs, String(text));
}

/**
 * Write what the user said, as the user: the shared half of captureFromPrompt and the picker (picker.mjs).
 * A pair is `{id, kind, via?, guess?}` for a kind question, or `{id, field, value, via?}` for a use, family or part
 * question (only the picker gives those: a typed message cannot say which field it answers). `source` is what the
 * evidence hash is taken of: the prompt, or the picker call. Never throws on a store that cannot be written.
 * @param {{root: string, foundry?: string, session?: string, lock?: object, now?: Date}} opts
 * @param {Array<{id: string, kind?: string, field?: string, value?: string, via?: string, guess?: boolean}>} pairs
 * @param {string} source
 */
export function recordUserPairs(opts, pairs, source) {
  const none = (note = null) => ({changes: [], note});
  const evidence = {
    session: typeof opts.session === 'string' && opts.session ? opts.session : undefined,
    promptSha: createHash('sha256').update(source).digest('hex').slice(0, 12),
  };
  // A kind whose effect on screen is known from when it was asked (ask-context.mjs) is shown to the person: as the
  // picker option's description, and in the receipt (reply.mjs colourLines). Answering then is consent to the change.
  const ledger = readAsked(opts.root);
  const informedOf = (id, kind) => {
    const ctx = contextOf(ledger, id);
    return Boolean(ctx?.written && ctx.options.some((o) => o.kind === kind && (o.token || o.gap)));
  };
  try {
    const result = mutate(opts, (store, {note}) => {
      const changes = [];
      for (const {id, kind, via, guess, field, value} of pairs) {
        const q = questionFor(store, id);
        if (!q) continue;
        if (q.needs !== 'kind') {
          if (field !== q.needs || !isString(value)) continue;
          const was = q.answered?.[field] ?? null;
          const one = (outcome) => changes.push({questionId: id, kind: null, field, value, outcome, ...(via ? {via} : {})});
          if (was === value && q.answered?.by?.[field] === ANSWERED_BY.user) one('unchanged');
          else if (applyAnswer(store, opts, id, {[field]: value}, ANSWERED_BY.user, {...evidence, via})) one(was === null ? 'recorded' : 'replaced');
          continue;
        }
        if (!kind) continue;
        const prev = q.answered;
        const had = prev?.kind ?? null;
        const by = prev?.by.kind;
        const confidence = guess ? 'guess' : 'sure';
        const said = {...evidence, via, confidence, informed: !guess && informedOf(id, kind)};
        const change = (outcome) => changes.push({questionId: id, kind, outcome, ...(via ? {via} : {}), ...(guess ? {confidence} : {})});
        const sameSure = (prev?.confidence ?? 'sure') === confidence;
        if (had === kind && by === ANSWERED_BY.user && (sameSure || guess)) {
          change('unchanged'); // a guess never downgrades what the user said for sure
        } else if (had === kind) {
          // The agent's kind becomes the user's, or the user's guess becomes sure: the value stays, who or how sure changes.
          const at = nowOf(opts);
          const previous = by === ANSWERED_BY.user ? prev.previous : previousOf(prev);
          store.answers[store.answers.indexOf(prev)] = assemble({...prev, by: {...prev.by, kind: ANSWERED_BY.user}, questionId: id, at, ...said, previous});
          change('upgraded');
        } else if (applyAnswer(store, opts, id, {kind}, ANSWERED_BY.user, said)) {
          change(had === null ? 'recorded' : 'replaced');
        }
      }
      return {result: {changes, note}, write: changes.some((c) => c.outcome !== 'unchanged')};
    });
    // The ledger's time is the prompt hooks' gate: an answer keeps it fresh, so "undo" right after it is heard.
    const answered = result.changes.filter((c) => c.outcome !== 'unchanged').map((c) => c.questionId);
    if (answered.length) noteAsked(opts.root, answered, {now: opts.now instanceof Date ? opts.now : new Date(), waitMs: opts.lock?.waitMs});
    return result;
  } catch (e) {
    if (e?.code === 'ANSWERS_IO') return none(`${ANSWERS_FILE} could not be updated (${e.message}); your answer was not recorded.`);
    throw e;
  }
}

/**
 * One line for a hook to print after captureFromPrompt, or null when there is
 * nothing to say. Never names a command: the agent already knows how to ask again.
 * @param {ReturnType<typeof captureFromPrompt>} result
 */
export function captureNote({changes, note}) {
  const done = changes.filter((c) => c.outcome !== 'unchanged');
  const parts = [];
  if (done.length) parts.push(`Recorded the user's answer from their message: ${done.map((c) => `${c.questionId} is ${c.kind} (answered by user)`).join('; ')}.`);
  if (note) parts.push(note);
  return parts.length ? parts.join(' ') : null;
}

export const answers = Object.freeze({read, lookup, recordPending, answer});
