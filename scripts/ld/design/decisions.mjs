/**
 * `ld answers [--since <ref>] [--md]` (and `ldcontributor answers`): the color decisions in `.ld/answers.json` as a
 * table people read, so nobody reviews a JSON diff. Each row says what was answered, who answered it (the user, or
 * the agent), how sure (sure, best guess, not confirmed) and whether it changed, from what. `--since <ref>` keeps
 * the rows that are new or different since that commit (`git show <ref>:.ld/answers.json`): the decisions in a
 * branch, ready for its pull request. `--md` prints a Markdown table.
 */

import {spawnSync} from 'node:child_process';
import {basename} from 'node:path';

import {ANSWERS_FILE} from './contract.mjs';
import {NEEDS, parseStore, readWithNote} from './answers.mjs';

/**
 * @typedef {object} DecisionRow
 * @property {string} file
 * @property {string} selector
 * @property {string|null} part
 * @property {'kind'|'use'|'family'|'part'} field
 * @property {string} value
 * @property {'user'|'agent'} who   the words the store (`answeredBy`), the receipts and `token --for` use
 * @property {'sure'|'best guess'|'not confirmed'} sure
 * @property {string|null} from   what it replaced, or null
 * @property {string|null} note   "worth a look" (a best guess), "not the user's words" (the agent's), or null: facts
 */

const sameOn = (a, b, field) => a && b && a[field] === b[field] && a.by?.[field] === b.by?.[field] && (field !== 'kind' || (a.confidence ?? 'sure') === (b.confidence ?? 'sure'));
/** The record for exactly this key (not lookup's selector-wide fallback: a new part answer is a new row). */
const exact = (store, key) => store.answers.find((a) => a.key.file === key.file && a.key.restSelector === key.restSelector && (a.key.part ?? null) === (key.part ?? null)) ?? null;

/**
 * The rows for `store`: every answered field, or with `base` (the store at an earlier commit) only those that are new
 * or different since. Sorted by file, rule and part.
 * @param {import('./contract.mjs').AnswersStore} store
 * @param {import('./contract.mjs').AnswersStore|null} [base]
 * @returns {DecisionRow[]}
 */
export function decisionRows(store, base = null) {
  const rows = [];
  for (const record of store.answers) {
    const before = base ? exact(base, record.key) : null;
    for (const field of NEEDS) {
      const value = record[field];
      if (value === null || value === undefined) continue;
      if (base && sameOn(before, record, field)) continue;
      const user = record.by[field] === 'user';
      const guess = field === 'kind' && record.confidence === 'guess';
      const earlier = before?.[field] && before[field] !== value ? before[field] : field === 'kind' && record.previous && record.previous.kind !== value ? record.previous.kind : null;
      rows.push({
        file: record.key.file, selector: record.key.restSelector, part: record.key.part ?? null, field, value,
        who: user ? 'user' : 'agent',
        sure: !user ? 'not confirmed' : guess ? 'best guess' : 'sure',
        from: earlier,
        note: !user ? "not the user's words" : guess ? 'worth a look' : null,
      });
    }
  }
  const order = (r) => `${r.file}\0${r.selector}\0${r.part ?? ''}\0${NEEDS.indexOf(r.field)}`;
  return rows.sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
}

const answerOf = (r) => (r.field === 'kind' ? r.value : `${r.field} ${r.value}`);
const statusOf = (r) => (r.from ? `changed from ${r.from} by ${r.who}${r.sure === 'sure' ? '' : ` · ${r.sure}`}` : `${r.who} · ${r.sure}`);

/** The table as text: one aligned row per decision, the file by its name. */
function textTable(rows) {
  const cells = rows.map((r) => [basename(r.file), r.selector, r.part ?? '-', answerOf(r), `${statusOf(r)}${r.note ? `  ← ${r.note}` : ''}`]);
  const widths = cells[0].map((_, i) => Math.max(...cells.map((c) => c[i].length)));
  return cells.map((c) => c.map((v, i) => (i === c.length - 1 ? v : v.padEnd(widths[i]))).join('  '));
}

const mdCell = (v) => String(v).replaceAll('|', '\\|');

function mdTable(rows) {
  return [
    '| File | Rule | Part | Answer | Who | How sure | Changed | Note |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| \`${mdCell(r.file)}\` | \`${mdCell(r.selector)}\` | ${r.part ?? ''} | ${mdCell(answerOf(r))} | ${r.who} | ${r.sure} | ${r.from ? `from ${r.from}` : ''} | ${r.note ?? ''} |`),
  ];
}

/**
 * The whole report.
 * @param {DecisionRow[]} rows
 * @param {{since?: string|null, md?: boolean, open?: number, notes?: string[]}} [how]  open: questions still unanswered
 */
export function renderDecisions(rows, {since = null, md = false, open = 0, notes = []} = {}) {
  const title = since ? `Color decisions since ${since}` : `Color decisions in ${ANSWERS_FILE}`;
  const lines = [md ? `### ${title}` : title];
  if (!rows.length) lines.push(since ? 'None: no color was decided or changed since then.' : 'None yet.');
  else lines.push(...(md ? ['', ...mdTable(rows)] : textTable(rows)));
  if (open) lines.push(`${md ? '\n' : ''}${open} question${open === 1 ? ' is' : 's are'} still open.`);
  lines.push(...notes.map((n) => `note: ${n}`));
  return `${lines.join('\n')}\n`;
}

/** The store at `ref`, or why it cannot be read. A commit without the file is an empty store. */
function storeAt(root, ref) {
  const git = (args) => spawnSync('git', args, {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  const commit = git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  if (commit.error || commit.status !== 0) return {error: `${ref} is not a commit here (git rev-parse --verify ${ref})`};
  const shown = git(['show', `${commit.stdout.trim()}:./${ANSWERS_FILE}`]); // ./ : relative to root, not the repo top
  return shown.status === 0 ? parseStore(shown.stdout) : {store: null, note: null};
}

/**
 * `answers [--since <ref>] [--md]`, for ld (app) and ldcontributor (repo). Exit 0 printed; 1 a usage error (`error`).
 * @param {{root: string, rest?: string[], flags?: {since?: string, md?: boolean}}} opts
 * @returns {{code: number, text: string, error?: string}}
 */
export function runAnswers({root, rest = [], flags = {}}) {
  if (rest.length) return {code: 1, text: '', error: `\`answers\` takes no arguments, got: ${rest.join(' ')}. Use --since <ref> and --md.`};
  const since = typeof flags.since === 'string' && flags.since ? flags.since : null;
  const {store, note} = readWithNote({root});
  let base = null;
  const notes = note ? [note] : [];
  if (since) {
    const at = storeAt(root, since);
    if (at.error) return {code: 1, text: '', error: at.error};
    base = at.store ?? {version: store.version, answers: [], pending: []};
    if (at.note) notes.push(`at ${since}: ${at.note}`);
  }
  const open = store.pending.filter((p) => !base || !base.pending.some((q) => q.questionId === p.questionId)).length;
  return {code: 0, text: renderDecisions(decisionRows(store, base), {since, md: Boolean(flags.md), open, notes})};
}
