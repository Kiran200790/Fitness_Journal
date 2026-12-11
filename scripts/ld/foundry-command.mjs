/**
 * `ld foundry on|off|status`: turn ld-foundry on or off for this project, or say which it is and why.
 * `ld foundry picker on|off`: turn the picker flow for color questions on or off (design/switch.mjs pickerMode).
 * `ld foundry messages declarative|verbose`: how ld-foundry's findings are worded (design/switch.mjs messagesMode).
 *
 * `on`, `off`, `picker on|off` and `messages …` write into the project's `.ld/config.json` (design/switch.mjs, where the
 * order of the settings is). `status` reads it. `status` imports the foundry only when the project is on, so asking
 * whether a project is off never loads the package.
 *
 * Exit codes: 0 done, 1 a usage error (on stderr).
 */

import {CONFIG_FILE, MESSAGE_MODES, VALUES, foundryMode, messagesMode, pickerMode, setFoundry, setMessages, setPicker, useProject} from './design/switch.mjs';

const ARGS = ['on', 'off', 'status'];

/** What the installed release is, or null when the foundry is off (nothing is loaded to ask). */
async function releaseOf(mode) {
  if (!mode.on) return null;
  const f = await import('./design/foundry.mjs');
  return {status: f.FOUNDRY_STATUS, version: f.FOUNDRY_VERSION, pin: f.FOUNDRY_PIN, reason: f.FOUNDRY_REASON ?? null};
}

function textOf({mode, release, picker, messages}) {
  const lines = [`foundry: ${mode.on ? 'on' : 'off'} (${mode.source === 'config' ? CONFIG_FILE : mode.source === 'env' ? 'LD_FOUNDRY_OFF' : 'not set'})`];
  if (!mode.on) lines.push(`  ${mode.reason}`);
  else if (release.status === 'ok') lines.push(`  ld-foundry ${release.version} is loaded${release.version === release.pin ? '' : ` (ld-kit is pinned to ${release.pin})`}`);
  else lines.push(`  ld-foundry is not usable (${release.status}): ${release.reason}`);
  // The picker line only where it can matter: an off project prints what it printed before. The same shape as the
  // foundry line (state, then where it comes from), with no command in it.
  if (mode.on) lines.push(`picker: ${picker.on ? 'on' : 'off'} (${picker.why})`);
  if (mode.on) lines.push(`messages: ${messages.mode} (${messages.why})`);
  return `${lines.join('\n')}\n`;
}

/** `picker on|off` or `messages declarative|verbose`: the setting to write, or null when `rest` is neither. */
function settingOf([action, ...extra]) {
  if (extra.length !== 1) return null;
  if (action === 'picker' && VALUES.includes(extra[0])) return {write: setPicker, value: extra[0]};
  if (action === 'messages' && MESSAGE_MODES.includes(extra[0])) return {write: setMessages, value: extra[0]};
  return null;
}

/**
 * @param {{root: string, rest?: string[], flags?: {json?: boolean}, env?: Record<string, string|undefined>}} opts
 * @returns {Promise<{code: number, text: string, error?: string}>}
 */
export async function runFoundry({root, rest = [], flags = {}, env = process.env}) {
  const [action, ...extra] = rest;
  const setting = settingOf(rest);
  if (!setting && (!ARGS.includes(action) || extra.length)) return {code: 1, text: '', error: `usage: foundry on|off|status, foundry picker on|off, or foundry messages ${MESSAGE_MODES.join('|')} (got ${rest.length ? rest.join(' ') : 'nothing'})`};
  useProject(root);
  if (action !== 'status') {
    try {
      if (setting) setting.write(root, setting.value);
      else setFoundry(root, action);
    } catch (e) {
      return {code: 1, text: '', error: String(e?.message ?? e)};
    }
  }
  const mode = foundryMode({root, env});
  const picker = pickerMode({root, env});
  const messages = messagesMode({root});
  const release = await releaseOf(mode);
  const json = {foundry: mode.on ? 'on' : 'off', source: mode.source, reason: mode.reason, release, ...(mode.on ? {picker: picker.on ? 'on' : 'off', messages: messages.mode} : {})};
  // A setting written while the foundry is off says so: the status lines below leave the messages line out when off.
  const note = action === 'on' && !mode.on && mode.source === 'env' ? '  the setting is written, and LD_FOUNDRY_OFF wins while it is set\n'
    : action === 'messages' && !mode.on ? `  messages: ${setting.value} is written; it applies once the foundry is on\n`
      : '';
  return {code: 0, text: flags.json ? `${JSON.stringify(json, null, 2)}\n` : `${textOf({mode, release, picker, messages})}${note}`};
}
