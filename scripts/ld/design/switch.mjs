/**
 * The opt-in switch for ld-foundry: is the foundry on for this project?
 *
 * Order, first match wins:
 *   1. `LD_FOUNDRY_OFF` is 1, true or yes (any case): off. Beats everything, including the project's own setting.
 *   2. `.ld/config.json` in the project root has `"foundry": "on"`: on. `"off"`: off.
 *   3. Anything else (no file, no `foundry` key, a value that is not `on` or `off`, a file that is not valid JSON): off.
 *
 * A scaffolded app has no `.ld/config.json`, so it is off until `ld foundry on` writes one. The ld-kit repo commits one that
 * says on. There is no environment variable that turns the foundry on.
 *
 * The same file holds `"picker": "on"`, which turns on the picker flow for color questions (pickerMode); it is off unless
 * it says on, and off whenever the foundry is. And `"messages": "verbose"`, which gives each ld-foundry finding its
 * action then its explanation (messagesMode); the default, `declarative`, gives the action alone.
 *
 * This file is the only reader of the setting, and it imports nothing from ld-foundry. foundry.mjs asks it before it
 * imports the package, so an off project never loads the package, whichever command or hook is running.
 *
 * A process serves one project. `useProject(root)` names it; call it before foundry.mjs is imported. Without it the
 * project is `LD_PROJECT_DIR`, else the nearest directory above the cwd that has a package.json, else the cwd.
 */

import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import path from 'node:path';

import {isKitRepo} from './component.mjs';

export const KILL_SWITCH = 'LD_FOUNDRY_OFF';
/** The project's setting, relative to the project root. */
export const CONFIG_FILE = '.ld/config.json';
export const VALUES = ['on', 'off'];

/** `LD_FOUNDRY_OFF` is `1`, `true` or `yes` in any case. Any other value (`0`, `false`, `off`, ...) is not the kill switch. */
export const killSwitchSet = (env = process.env) => /^(?:1|true|yes)$/i.test(env[KILL_SWITCH] ?? '');

let named = null;

/** Name the project this process serves. Call before foundry.mjs is imported; a later call does not change a foundry already loaded. */
export function useProject(root) {
  named = root ? path.resolve(root) : null;
}

/** The project the switch is read for: the one `useProject` named, else LD_PROJECT_DIR, else the nearest package.json above the cwd. */
export function projectRoot({env = process.env, cwd = process.cwd()} = {}) {
  if (named) return named;
  if (env.LD_PROJECT_DIR) return path.resolve(env.LD_PROJECT_DIR);
  let dir = path.resolve(cwd);
  for (let i = 0; i < 12; i += 1, dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, 'package.json'))) return dir;
    if (dir === path.dirname(dir)) break;
  }
  return path.resolve(cwd);
}

/**
 * The setting that turns on the picker flow for color questions: the AskUserQuestion picker (`token ask` and its
 * PostToolUse capture), the answers read from the user's typed messages, and "undo". `"picker": "on"` only; anything
 * else, or no key, is off. It counts only while the foundry is on.
 */
export const PICKER_KEY = 'picker';

/**
 * The setting for how ld-foundry's findings are worded (its `summarizeAnswers` `mode`, and each finding's `action`):
 * `declarative`, the default, says each finding's action alone; `verbose` its action, then its explanation. A finding
 * with no action (a question, a line not checked) keeps its explanation in both.
 */
export const MESSAGES_KEY = 'messages';
export const MESSAGE_MODES = Object.freeze(['declarative', 'verbose']);
export const DEFAULT_MESSAGES = 'declarative';

/**
 * A finding's text in `mode`, from ld-foundry's `wordings` (its findingText per wording, design/adapter.mjs); the
 * declarative text for a mode it does not have; null for a finding with no wordings (it keeps its message and fix).
 * scripts/ldcontributor/render.mjs keeps a copy (it is on the prompt hook's path, which never loads the engine), and
 * engine.test.mjs holds the two equal.
 * @param {{wordings?: Record<string, string>}} f
 * @param {string} mode
 * @returns {string|null}
 */
export const wordingOf = (f, mode) => (f?.wordings ? f.wordings[mode] ?? f.wordings[DEFAULT_MESSAGES] ?? null : null);

/**
 * The project's `.ld/config.json`.
 * @returns {{value: 'on'|'off'|null, picker: 'on'|'off'|null, messages: 'declarative'|'verbose'|null, problem: string|null,
 *   messagesProblem: string|null, unreadable: boolean}}
 *   `value` (the foundry), `picker` and `messages` are null when the file does not say; `problem` says why a file that
 *   exists is not read (it is not JSON, or `foundry` is not `on` or `off`); `messagesProblem`, that `messages` is not one
 *   of MESSAGE_MODES; `unreadable`, that the file is not a JSON object at all, which `foundry on` will not write over.
 */
export function readSetting(root) {
  const file = path.join(root, CONFIG_FILE);
  const none = (problem = null, unreadable = false) => ({value: null, picker: null, messages: null, problem, messagesProblem: null, unreadable});
  if (!existsSync(file)) return none();
  let text;
  try {
    text = readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch (e) {
    return none(`${CONFIG_FILE} cannot be read (${e?.code ?? 'error'})`, true);
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch {
    return none(`${CONFIG_FILE} is not valid JSON`, true);
  }
  if (config === null || typeof config !== 'object' || Array.isArray(config)) return none(null, true);
  const picker = VALUES.includes(config[PICKER_KEY]) ? config[PICKER_KEY] : null;
  const messages = MESSAGE_MODES.includes(config[MESSAGES_KEY]) ? config[MESSAGES_KEY] : null;
  const messagesProblem = MESSAGES_KEY in config && !messages
    ? `${CONFIG_FILE} has "${MESSAGES_KEY}": ${JSON.stringify(config[MESSAGES_KEY])}; it must be ${MESSAGE_MODES.map((m) => `"${m}"`).join(' or ')}`
    : null;
  const read = {picker, messages, messagesProblem, unreadable: false};
  if (!('foundry' in config)) return {value: null, ...read, problem: null};
  if (!VALUES.includes(config.foundry)) return {value: null, ...read, problem: `${CONFIG_FILE} has "foundry": ${JSON.stringify(config.foundry)}; it must be "on" or "off"`};
  return {value: config.foundry, ...read, problem: null};
}

/**
 * The command that runs `foundry <args>` for `root`: `npm run ld --` in an app; in the ld-kit repo, where `npm run ld`
 * targets `living-design/`, the CLI itself with `--root .`.
 */
export const foundryCommand = (root, args) => (isKitRepo(root) ? `node cli/ld/cli.mjs foundry ${args} --root .` : `npm run ld -- foundry ${args}`);

/** A fact about the command, not an instruction (what the CLI prints is data; AGENTS.md says what to do with it). */
const howToOn = (root, args = 'on') => `\`${foundryCommand(root, args)}\` turns it on`;

/**
 * Is the foundry on, and if not, why not.
 * @param {{root?: string, env?: Record<string, string|undefined>}} [opts]
 * @returns {{on: boolean, source: 'env'|'config'|'default', reason: string|null}}
 */
export function foundryMode({root = projectRoot(), env = process.env} = {}) {
  if (killSwitchSet(env)) {
    return {on: false, source: 'env', reason: `ld-foundry is turned off (${KILL_SWITCH}=1); the design check and role mode stay off while it is set`};
  }
  const {value, problem} = readSetting(root);
  if (value === 'on') return {on: true, source: 'config', reason: null};
  if (value === 'off') return {on: false, source: 'config', reason: `ld-foundry is off for this project (${CONFIG_FILE} says "foundry": "off"); ${howToOn(root)}`};
  return {on: false, source: 'default', reason: `ld-foundry is not turned on for this project${problem ? ` (${problem})` : ''}; ${howToOn(root)}`};
}

/**
 * The commands that need the foundry on, as the help names them. `answers` is not one: it reads `.ld/answers.json`
 * whatever the foundry's state. `token answer` is: only the foundry makes the questions it answers.
 */
export const NEEDS_FOUNDRY = Object.freeze(['token --for', 'token --file', 'token answer', 'token ask']);

/**
 * The line the help prints before `Commands:` when the foundry is off: the commands that need it, and the command that
 * turns it on (with the kill switch set, that it stays off while it is set). Null when the foundry is on, so the help is
 * unchanged. A config that cannot be read names its problem instead of the command: `foundry on` refuses to write over
 * it (writeSetting).
 * @param {string} root the project
 * @param {{env?: Record<string, string|undefined>}} [opts]
 * @returns {string|null}
 */
export function foundryNote(root, {env = process.env} = {}) {
  const mode = foundryMode({root, env});
  if (mode.on) return null;
  const listed = NEEDS_FOUNDRY.map((c) => `\`${c}\``);
  const needs = `${listed.slice(0, -1).join(', ')} and ${listed.at(-1)} need it`;
  if (mode.source === 'env') return `ld-foundry: off (${KILL_SWITCH}=1); ${needs}; it stays off while ${KILL_SWITCH} is set`;
  const {problem, unreadable} = readSetting(root);
  if (unreadable) return `ld-foundry: off for this project (${problem ?? `${CONFIG_FILE} is not a JSON object`}); ${needs}`;
  return `ld-foundry: off for this project; ${needs}; ${howToOn(root)}`;
}

/**
 * Is the picker flow on, and if not, why not. On only when the foundry is on (so `LD_FOUNDRY_OFF` turns it off too) and
 * `.ld/config.json` has `"picker": "on"`.
 * @param {{root?: string, env?: Record<string, string|undefined>}} [opts]
 * @returns {{on: boolean, reason: string|null, why: string|null}} `reason` is for a refused command (with the command that
 *   turns it on); `why` is the bare fact, for `foundry status` (null when the foundry is off, which its own line says).
 */
export function pickerMode({root = projectRoot(), env = process.env} = {}) {
  const foundry = foundryMode({root, env});
  if (!foundry.on) return {on: false, reason: foundry.reason, why: null};
  if (readSetting(root).picker === 'on') return {on: true, reason: null, why: CONFIG_FILE};
  const why = `${CONFIG_FILE} has no "${PICKER_KEY}": "on"`;
  return {on: false, reason: `the picker is off for this project (${why}); ${howToOn(root, 'picker on')}`, why};
}

/**
 * How ld-foundry's findings are worded for this project: `.ld/config.json`'s `"messages"`, else `declarative`. Read
 * whatever the foundry's state: nothing is worded while it is off. A value that is not one of MESSAGE_MODES (`"Verbose"`)
 * is the default, and `why` says what the file has.
 * @param {{root?: string}} [opts]
 * @returns {{mode: 'declarative'|'verbose', why: string}} `why`: where the mode comes from, for `foundry status`
 */
export function messagesMode({root = projectRoot()} = {}) {
  const {messages, messagesProblem} = readSetting(root);
  if (messages) return {mode: messages, why: CONFIG_FILE};
  return {mode: DEFAULT_MESSAGES, why: messagesProblem ?? `${CONFIG_FILE} has no "${MESSAGES_KEY}": "verbose"`};
}

/** Write `"foundry": "on"|"off"` into the project's `.ld/config.json` (writeSetting). */
export const setFoundry = (root, value) => writeSetting(root, 'foundry', value);

/** Write `"picker": "on"|"off"` into the project's `.ld/config.json` (writeSetting). */
export const setPicker = (root, value) => writeSetting(root, PICKER_KEY, value);

/** Write `"messages": "declarative"|"verbose"` into the project's `.ld/config.json` (writeSetting). */
export const setMessages = (root, value) => writeSetting(root, MESSAGES_KEY, value, MESSAGE_MODES);

/**
 * Write `"<key>": <value>` into the project's `.ld/config.json`, keeping every other key; `value` is one of `allowed`
 * (`on` or `off` unless given). A file that exists but cannot be read, or is not a JSON object, is never written over (its
 * other keys would be lost): that throws, saying why, as does a `.ld` that is not a directory. Written whole through a
 * rename, so a reader never sees half a file.
 * @returns {{file: string, value: string}}
 */
function writeSetting(root, key, value, allowed = VALUES) {
  if (!allowed.includes(value)) throw new RangeError(`${key} must be ${allowed.map((v) => `"${v}"`).join(' or ')}, not ${JSON.stringify(value)}`);
  const file = path.join(root, CONFIG_FILE);
  let config = {};
  if (existsSync(file)) {
    let parsed = null;
    let why = 'it is not a JSON object';
    try {
      parsed = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
    } catch (e) {
      why = e instanceof SyntaxError ? 'it is not valid JSON' : `it cannot be read (${e?.code ?? 'error'})`;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${CONFIG_FILE} is not written: ${why}`);
    config = parsed;
  }
  try {
    mkdirSync(path.dirname(file), {recursive: true});
  } catch (e) {
    throw new Error(`${CONFIG_FILE} is not written: ${path.dirname(CONFIG_FILE)} is not a directory (${e?.code ?? 'error'})`);
  }
  const next = `${file}.${process.pid}.tmp`;
  writeFileSync(next, `${JSON.stringify({...config, [key]: value}, null, 2)}\n`);
  renameSync(next, file);
  return {file: CONFIG_FILE, value};
}
