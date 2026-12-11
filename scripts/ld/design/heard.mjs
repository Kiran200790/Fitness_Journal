/**
 * `.ld/heard.json`: a short hash of each message the user typed while a color question was open, so that an answer the
 * agent records with the user's own words (`token answer <id> --kind <k> "<their words>"`) can be the user's.
 *
 * With the picker flow off (switch.mjs pickerMode, the default), no hook reads answers out of the user's messages: the
 * agent asks in plain words and records the reply. The prompt hook only notes what it saw here, as a hash; the message
 * itself is never stored. `token answer` then records an answer as the user's when the words it is given hash to a
 * message noted in the last RECENT_MS and name the answer (answers.mjs wordsGive). Anything else stays the agent's answer.
 * An honesty mechanism like the rest of the store, not a security boundary: see answers.mjs.
 *
 *   {version: 1, heard: [{sha: "<12 hex>", session: "<id>"|null, at: "<iso>"}]}
 *
 * Best effort: a ledger that cannot be read is empty, one that cannot be written is left as it was, nothing throws, and
 * a project with no `.ld/` folder (so no open question) gets none.
 * The newest HEARD_KEEP entries younger than RECENT_MS are kept. Node built-ins only, so the prompt hook loads nothing
 * else; scripts/ldcontributor/hook.mjs keeps a copy of noteHeard (engine.test.mjs compares the two).
 */

import {createHash} from 'node:crypto';
import {existsSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

import {RECENT_MS} from './asked.mjs';

export const HEARD_FILE = '.ld/heard.json';
/** How many messages are kept. */
export const HEARD_KEEP = 20;

/** A message as it is compared: its words, whitespace collapsed, in lower case. */
export const heardText = (text) => String(text).trim().replace(/\s+/g, ' ').toLowerCase();

/** The hash a message is noted under: the first 12 hex characters of the sha256 of heardText, as a `promptSha` is. */
export const heardSha = (text) => createHash('sha256').update(heardText(text)).digest('hex').slice(0, 12);

/** The ledger's entries, or [] when it is missing or cannot be read. */
function entries(root) {
  try {
    const parsed = JSON.parse(readFileSync(join(root, HEARD_FILE), 'utf8'));
    return Array.isArray(parsed?.heard) ? parsed.heard.filter((e) => typeof e?.sha === 'string' && typeof e.at === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Note a message the user typed. Best effort, never throws.
 * @param {string} root
 * @param {string} text  the user's prompt
 * @param {{session?: string|null, now?: Date}} [opts]
 */
export function noteHeard(root, text, {session = null, now = new Date()} = {}) {
  try {
    if (!String(text).trim()) return;
    const at = now.getTime();
    const kept = entries(root).filter((e) => at - Date.parse(e.at) <= RECENT_MS);
    const heard = [...kept, {sha: heardSha(text), session: typeof session === 'string' && session ? session : null, at: now.toISOString()}].slice(-HEARD_KEEP);
    const file = join(root, HEARD_FILE);
    if (!existsSync(join(root, '.ld'))) return; // a project with no .ld/ has no open question: nothing is created
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify({version: 1, heard})}\n`);
    renameSync(tmp, file);
  } catch {
    // best effort
  }
}

/**
 * The noted message these words are, within RECENT_MS, newest first; else null.
 * @param {string} root
 * @param {string} text
 * @param {{now?: Date}} [opts]
 * @returns {{sha: string, session: string|null, at: string}|null}
 */
export function heardAs(root, text, {now = new Date()} = {}) {
  const sha = heardSha(text);
  const at = now.getTime();
  return entries(root).filter((e) => e.sha === sha && at - Date.parse(e.at) <= RECENT_MS && at >= Date.parse(e.at) - 60_000).at(-1) ?? null;
}
