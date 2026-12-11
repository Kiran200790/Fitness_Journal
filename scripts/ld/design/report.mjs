/**
 * `vibe.mjs --design`: ld-foundry's role-based findings on a project's CSS,
 * printed after the vibe contract. Opt-in and advisory: it never changes
 * the exit code, and nothing runs it by default until LD4 becomes the default
 * theme. Shared by the ld-kit repo and scaffolded apps: the ld-kit repo has the
 * theme files at src/themes/; an app reads them from the installed kit
 * (project.mjs `themeReader`).
 */

import {LD4_CSS, designCheck, intentPathOf, loadDesignData} from './adapter.mjs';
import {FOUNDRY_NOTE} from './foundry.mjs';
import {themeReader} from './project.mjs';
import {messagesMode, wordingOf} from './switch.mjs';

const CSS = /\.(?:css|scss)$/;

/**
 * Design findings for `files`.
 * @param {string[]} files project-relative paths (non-CSS paths are skipped)
 * @param {(path: string) => string|null} read project-relative reader
 * @param {{root?: string}} [opts] root: the project root; theme files the project lacks are read from the installed kit
 * @returns {{supported: boolean, version: string, note?: string, reason?: string, source?: string, wording: string, findings: object[], unverified: object[], suppressed: Record<string, number>}}
 *   `note`: present only when the installed release is not the pinned one (version skew); `wording`: the project's
 *   `messages` setting (switch.mjs messagesMode), which renderDesignReport follows. Each finding is whole (`--json`).
 */
export function designReport(files, read, {root} = {}) {
  const themes = root ? themeReader(root) : null;
  const data = loadDesignData(themes ? (p) => read(p) ?? themes(p) : read);
  const wording = messagesMode(root ? {root} : {}).mode;
  const out = {supported: data.supported, version: data.version, ...(FOUNDRY_NOTE && {note: FOUNDRY_NOTE}), source: LD4_CSS, wording, findings: [], unverified: [], suppressed: {}};
  if (!data.supported) return {...out, reason: data.reason};
  for (const file of files.filter((f) => CSS.test(f))) {
    const text = read(file);
    if (text === null) continue;
    const intentPath = intentPathOf(file);
    const r = designCheck({file, text, data, intent: intentPath ? read(intentPath) : null});
    out.findings.push(...r.findings);
    out.unverified.push(...r.unverified);
    for (const [id, n] of Object.entries(r.suppressed)) out.suppressed[id] = (out.suppressed[id] ?? 0) + n;
  }
  return out;
}

/**
 * Text lines for a report; advisory wording, one line per finding plus its fix. A finding with ld-foundry's `wordings`
 * (designCheck: its `findingText(f, mode)` per wording) says the text for the report's `wording` in its place: the action
 * alone, or, verbose, the action then its explanation. Any other, a question included, says its message and its fix.
 */
export function renderDesignReport(report) {
  if (!report.supported) return [`design (ld-foundry ${report.version}): not run: ${report.reason}`, ...(report.note ? [`design: note: ${report.note}`] : [])];
  const lines = [];
  for (const f of report.findings) {
    // The ld-foundry rule the finding rests on, by its id (checkDeclaration's `rule`): `[design.primitive D02-semantic-not-primitive]`.
    const at = `  ${f.file}:${f.line}:${f.col} [${f.check}${f.rule ? ` ${f.rule}` : ''}]`;
    const said = wordingOf(f, report.wording);
    if (said !== null) {
      lines.push(`${at} ${said}`);
      continue;
    }
    lines.push(`${at} ${f.message}`);
    if (f.fix) lines.push(`      → ${f.fix}`);
  }
  for (const u of report.unverified) lines.push(`  ${u.file}:${u.line}:${u.col} [design.unverified] could not judge ${u.declaration} (${u.error})`);
  const n = report.findings.length + report.unverified.length;
  if (report.note) lines.push(`design: note: ${report.note}`);
  lines.push(`design (ld-foundry ${report.version}, advisory): ${n ? `${n} suggestion${n === 1 ? '' : 's'}` : 'nothing to suggest'}`);
  return lines;
}
