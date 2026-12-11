/**
 * cli/ld/token-render.mjs — the `token` command's query assembly, token-name
 * verification and plain-text report, on top of the lookup engine in
 * tokens.mjs, and role mode: `token --for`, `token --file`, `token answer`.
 *
 * The value lookup is pure: the caller loads the index (reference/themes/tokens.json
 * in a scaffolded app, src/themes in the ld-kit repo), passes stdin in as a reader,
 * and prints the returned text. Role mode reads one stylesheet and the answers
 * store, through `runRole`; everything it prints is rendered here from a
 * ChooseResult (design/contract.mjs), the only thing the renderers read.
 *
 * `ld token` (cli.mjs) and the contributor CLI's `token` (scripts/ldcontributor,
 * via scripts/ldcontributor/engine.mjs) both render through here, so they answer
 * the same query with the same text. Ships verbatim into generated projects as
 * scripts/ld/token-render.mjs.
 *
 * Nothing under ./design is imported at load: `ld search` and every value lookup
 * must not resolve @walmart/ld-foundry (it is an optional devDependency). Role mode and a color value import
 * it dynamically, when asked.
 */

import {readFileSync, realpathSync} from 'node:fs';
import path from 'node:path';

import {findTokens, opaqueHex, parseTokenQuery, queryHasColor, suggestTokenNames, tokenValueLabel} from './tokens.mjs';
import {askLine, optionsLine, renderRule, rulePointer} from './ask-rule.mjs';

const TOKEN_NAME = /--ld-[\w-]*\w/g;

/**
 * Arguments → one query string. Several declarations may arrive as separate
 * quoted arguments (`token "padding: 16px" "color: #333"`) or as one string;
 * bare words (`token padding 16px`) are one declaration. `-` reads stdin, which
 * is the robust route for a pasted block that shell quoting would mangle.
 *
 * @param {string[]} rest positional arguments
 * @param {() => string} [readStdin] called only for `-`; may throw
 */
export function tokenQueryFrom(rest, readStdin = () => '') {
  if (rest[0] === '-') {
    try {
      return readStdin();
    } catch {
      return '';
    }
  }
  const structured = rest.length > 1 && rest.some((a) => /[:=;{]|\s/.test(a));
  return rest.join(structured ? '\n' : ' ');
}

/** Every distinct `--ld-*` name in a query, bare or inside `var()`. */
export function tokenNamesIn(query) {
  return [...new Set(query.match(TOKEN_NAME) ?? [])];
}

/** True when the query is nothing but token names, bare or wrapped in `var()`. */
export function isOnlyTokenNames(query) {
  return !query
    .replace(/var\(\s*--ld-[\w-]*\w\s*(?:,[^()]*)?\)/g, ' ')
    .replace(TOKEN_NAME, ' ')
    .replace(/[\s,;]+/g, '');
}

/**
 * Does each name exist? Unknown names carry the closest real names.
 *
 * @param {{name: string}[]} index
 * @param {string[]} named
 * @param {string[]|null} [known] every declared name (theme files declare more than base.css); defaults to the index
 */
export function verifyTokenNames(index, named, known = null) {
  const all = known ?? index.map((t) => t.name);
  const knownSet = new Set(all);
  const byName = new Map(index.map((t) => [t.name, t]));
  return named.map((name) => ({
    name,
    exists: knownSet.has(name),
    value: byName.has(name) ? tokenValueLabel(byName.get(name)) : null,
    suggestions: knownSet.has(name) ? [] : suggestTokenNames(name, all),
  }));
}

/** Several lookups share the screen, so show fewer alternatives for each. */
export function defaultTokenLimit(query) {
  const valueCount = parseTokenQuery(query).declarations.reduce((n, d) => n + d.parts.filter((p) => p.isValue).length, 0);
  return valueCount > 2 ? 3 : 5;
}

/**
 * Answer one query. Exit code 1 when any `--ld-*` name in it is not a token,
 * else 3 when a color was not ranked by value and its role is a question
 * (`colorRole`), else 0; a value with no token is an answer (TOKEN GAP), not a failure.
 *
 * @param {{query: string, index: object[], known?: string[]|null, limit?: number,
 *   colorRole?: (value: object, property: string|null) => object}} opts
 *   colorRole: from loadColorRoles(). Given, a color value is not ranked by value; omitted, the value lookup.
 * @returns {{kind: 'names', results: object[], code: number} |
 *   {kind: 'lookup', query: string, names: object[], result: object, code: number}}
 */
export function queryTokens({query, index, known = null, limit, colorRole}) {
  const named = tokenNamesIn(query);
  if (named.length && isOnlyTokenNames(query)) {
    const results = verifyTokenNames(index, named, known);
    return {kind: 'names', results, code: results.every((r) => r.exists) ? 0 : 1};
  }
  // Mixed input (`padding: var(--ld-…); margin: 8px`): verify each name, then look up the rest.
  const names = named.length ? verifyTokenNames(index, named, known) : [];
  const result = findTokens(index, query, {limit: limit ?? defaultTokenLimit(query), colorRole});
  const asks = result.matches?.some((m) => m.role) ?? false;
  return {kind: 'lookup', query, names, result, code: names.every((r) => r.exists) ? (asks ? 3 : 0) : 1};
}

/** The `--json` object for a report: plain data, without the parsed comparison values. */
export function tokenJson(report) {
  if (report.kind === 'names') return {mode: 'names', results: report.results};
  const {query, names, result} = report;
  const payload = names.length ? {query, names, ...result} : {query, ...result};
  return JSON.parse(JSON.stringify(payload, (k, v) => (k === 'value' && typeof v === 'object' ? undefined : v)));
}

const plain = (s) => s;

/** One verified name: `— exists`, or `NOT A TOKEN` with the closest real names. */
export function renderNameResult(r, byName, {invoke, dim = plain}) {
  if (r.exists) return `\nvar(${r.name})  ${dim(r.value ?? '(theme-scoped)')}  — exists`;
  const lines = [`\n${r.name} — NOT A TOKEN`];
  if (r.suggestions.length) {
    // Names that merely look alike: a color token is chosen by its role (`token --for`), never by how close its name is.
    // The role hint is for colors only: a mistyped spacing name has no role to ask about.
    const colour = [r.name, ...r.suggestions].some((n) => n.includes('-color-') || byName.get(n)?.kind === 'color');
    lines.push(`  similar names — not a recommendation${colour ? ` (a color token is chosen by role: \`token --for <file>:<line>\`)` : ''}:`);
    for (const s of r.suggestions) lines.push(`    ${s}  ${dim(byName.has(s) ? tokenValueLabel(byName.get(s)) : '')}`);
  } else {
    lines.push(`  nothing close — look it up by value: \`${invoke} token <prop> <value>\``);
  }
  return lines.join('\n');
}

/** `semantic`, `primitive` or `other`, from the token's name. */
export function tokenTier(name) {
  if (name.includes('-semantic-')) return 'semantic';
  if (name.includes('-primitive-')) return 'primitive';
  return 'other';
}

const TIER_HEADINGS = [
  ['semantic', 'SEMANTIC (prefer these — re-themeable):'],
  ['primitive', 'PRIMITIVE (fallback only — document why in PR):'],
  ['other', 'OTHER:'],
];

/**
 * Exact color matches under tier headings. Only colors: for lengths the
 * engine ranks the spacing scale above semantic icon sizes, and grouping by
 * tier would reverse that.
 */
function tieredLines(m, show) {
  const lines = [];
  for (const [tier, heading] of TIER_HEADINGS) {
    const tokens = m.exact.filter((t) => tokenTier(t.name) === tier);
    if (tokens.length) {
      lines.push(`  ${heading}`, ...tokens.map(show));
    } else if (tier === 'semantic' && m.exactTotal === m.exact.length) {
      // Only when every match is shown; a hidden one could be semantic.
      lines.push(`  SEMANTIC: none — use a primitive and note "TOKEN GAP: no semantic token for ${m.raw}" in the PR.`);
    }
  }
  return lines;
}

function matchStatus(m, invoke) {
  if (m.role) return ' — a color is chosen by its role, not by its value: no token is picked from the value';
  if (m.invalid) return ` — a negative ${m.property} is invalid CSS; no token applies`;
  const neg = m.negated ? ' — negative: matched by magnitude, write calc(-1 * var(…))' : '';
  if (m.exact.length) return neg;
  if (m.unparsed) return ' — no token family for this value (relative units and unitless multipliers stay literal)';
  if (m.literal) return ' — 0 needs no token';
  // A color has no nearest token: how alike two colors look is not a distance in sRGB.
  if (m.value?.type === 'color') return ` — no token has exactly this color; role mode chooses by role: \`${invoke} token --for <file>:<line>\``;
  if (m.nearest.length === 0) return neg + (m.responsive?.length ? ' — no fixed token' : ' — no token of a matching kind');
  if (m.snap) return `${neg} — no exact token. Snap to the nearest step:`;
  return `${neg} — nothing close; a one-off layout size may stay literal, otherwise pick a step:`;
}

/**
 * The plain-text report, exactly as `ld token` prints it: each entry is one
 * line, newline-terminated, so the caller writes the string as is.
 *
 * @param {ReturnType<typeof queryTokens>} report
 * @param {{index: object[], known?: string[]|null, invoke: string, dim?: (s: string) => string}} opts
 *   invoke: how to run the CLI, quoted in hints. dim: optional styling for secondary text.
 */
export function renderTokenResults(report, {index, known = null, invoke, dim = plain, note = null, byValueNote = null}) {
  const parts = [];
  const out = (s) => parts.push(s.endsWith('\n') ? s : `${s}\n`);
  const byName = new Map(index.map((t) => [t.name, t]));
  if (byValueNote) out(byValueNote);

  if (report.kind === 'names') {
    for (const r of report.results) out(renderNameResult(r, byName, {invoke, dim}));
    out('');
    return parts.join('');
  }

  const {names, result} = report;
  for (const r of names) out(renderNameResult(r, byName, {invoke, dim}));

  const line = (t) => `    var(${t.name})  ${dim(tokenValueLabel(t))}`;
  const skippedNote = () => {
    if (result.skipped?.length) out(dim(`No token family — keep the literal value: ${[...new Set(result.skipped)].join(', ')}`));
  };

  if (result.mode === 'family') {
    for (const f of result.families) {
      out(`\n${f.property} tokens — ${f.total} found\n`);
      for (const t of f.tokens) out(line(t));
      if (f.total > f.tokens.length) out(dim(`    … ${f.total - f.tokens.length} more — narrow the query`));
    }
    out('');
    skippedNote();
    return parts.join('');
  }

  if (result.mode === 'name') {
    out(`\ntokens matching "${result.words.join(' ')}" — ${result.total} found\n`);
    if (result.total === 0) {
      const near = suggestTokenNames(`--ld-${result.words.join('-')}`, known ?? index.map((t) => t.name));
      if (near.length) {
        out('  similar names — not a recommendation:');
        for (const n of near) out(line(byName.get(n) ?? {name: n, value: ''}));
      } else {
        out(`  (none — try a value instead, e.g. \`${invoke} token 16px\`)`);
      }
    }
    for (const t of result.tokens) out(line(t));
    if (result.total > result.tokens.length) out(dim(`    … ${result.total - result.tokens.length} more — narrow the query`));
    out('');
    skippedNote();
    return parts.join('');
  }

  for (const d of result.declarations) {
    const ms = result.matches.filter((m) => m.decl === d.index);
    const single = ms.length === 1;
    out(`\n${d.source}${single ? matchStatus(ms[0], invoke) : ''}`);
    for (const m of ms) {
      if (!single) out(`  ${m.raw}${matchStatus(m, invoke)}`);
      if (m.role) {
        for (const l of roleLines(m.role, dim)) out(l);
        continue;
      }
      const show = m.negated ? (t) => `    calc(-1 * var(${t.name}))  ${dim(`-(${tokenValueLabel(t)})`)}` : line;
      const isColor = m.value?.type === 'color';
      for (const l of isColor && m.exact.length ? tieredLines(m, show) : m.exact.map(show)) out(l);
      if (m.exactTotal > m.exact.length) out(dim(`    … ${m.exactTotal - m.exact.length} more with this value (--limit to see them)`));
      for (const g of m.nearest) {
        const unit = m.value.type === 'length' ? 'px' : m.value.type === 'duration' ? 'ms' : '';
        const delta = `${g.delta > 0 ? '+' : ''}${+g.delta.toFixed(2)}${unit}`;
        out(`  ${g.value} (${delta})`);
        for (const t of g.tokens) out(show(t));
      }
      if (m.responsive?.length) {
        out(`  responsive (changes with viewport width — use only if the size should scale):`);
        for (const t of m.responsive) out(show(t));
      }
    }
  }

  const suggestions = result.declarations.map((d) => d.suggestion).filter(Boolean);
  if (suggestions.length) {
    out('\nSuggested CSS (put it in a class, not style={{}}):');
    for (const s of suggestions) out(`  ${s}`);
  }
  if (result.matches.some((m) => m.role)) for (const l of roleQuestionLines(invoke)) out(l);
  out('');
  skippedNote();
  if (note) out(`note: ${note}`);
  return parts.join('');
}

/**
 * One value or name query, end to end, for `ld token` and the contributor's `token`: the report, its `--json` payload, its text
 * and the exit code. A color is not ranked by value when the foundry is usable; `byValue`, or a foundry that is not usable,
 * keeps the value lookup.
 *
 * @param {{query: string, index: object[], known?: string[]|null, limit?: number, byValue?: boolean,
 *   root: string, invoke: string, dim?: (s: string) => string}} opts  root: the project root (where src/themes is)
 * @returns {Promise<{report: object, payload: object, text: string, code: number}>}
 */
export async function lookupTokens({query, index, known = null, limit, byValue = false, root, invoke, dim = plain}) {
  // Off (not opted in, or the kill switch): a plain value lookup that says nothing about role mode.
  const {foundryMode, useProject} = await import('./design/switch.mjs');
  useProject(root);
  const off = !foundryMode({root}).on;
  const roles = !off && !byValue && queryHasColor(query) ? await loadColorRoles({root}) : null;
  const report = queryTokens({query, index, known, limit, colorRole: roles?.colorRole ?? undefined});
  const byValueNote = !off && listsColorTokens(report, index) ? byValueLine(invoke, roles?.unusable ?? null) : null;
  const payload = {...tokenJson(report), ...(byValueNote && {byValueNote})};
  return {report, payload, text: renderTokenResults(report, {index, known, invoke, dim, note: roles?.note ?? null, byValueNote}), code: report.code};
}

/**
 * Does this report list color tokens, chosen by a value or a name and not by a role? A color that is a question
 * (`m.role`) lists none; a name search or a property's family lists them whatever the words were.
 */
function listsColorTokens(report, index) {
  if (report.kind !== 'lookup') return false;
  const {result} = report;
  const isColor = (t) => t.kind === 'color' || index.find((i) => i.name === t.name)?.kind === 'color';
  if (result.mode === 'family') return result.families.some((f) => f.tokens.some(isColor));
  if (result.mode === 'name') return result.tokens.some(isColor);
  return result.matches.some((m) => !m.role && m.value?.type === 'color');
}

/** The one line printed above color tokens that were not chosen by role, and why role mode did not run when it could not. */
function byValueLine(invoke, unusable) {
  const line = `by value, not a role choice: a color token is chosen with \`${invoke} token --for <file>:<line>\``;
  return unusable ? `${line}; role mode is not available here: ${unusable}` : line;
}

// ── color values in role mode ────────────────────────────────────────────────

/** Candidate names shown per role before "+n more"; the JSON keeps them all. */
const CANDIDATES_SHOWN = 4;
const ROLES_SHOWN = 8;

/** The candidates of one color: `m.role` from loadColorRoles(). Names are printed bare, never as var(): they are not an answer. */
function roleLines(role, dim) {
  const lines = [];
  if (role.reason) lines.push(`  ${role.reason}`);
  if (!role.candidates?.length) {
    // A reason already says why there are none; saying it twice reads as two different problems.
    if (!role.reason) lines.push(dim('  No candidates are offered for this color.'));
    return lines;
  }
  if (role.limitedTo) lines.push(`  Listed for \`${role.property}\`: ${role.limitedTo.join(', ')} tokens only.`);
  lines.push('  Candidates for the user to choose a role from (not an answer; no token is chosen here):');
  const width = Math.max(...role.candidates.slice(0, ROLES_SHOWN).map((c) => c.role.length));
  for (const c of role.candidates.slice(0, ROLES_SHOWN)) {
    const shown = c.tokens.slice(0, CANDIDATES_SHOWN).join(', ');
    const more = c.tokens.length > CANDIDATES_SHOWN ? ` (+${c.tokens.length - CANDIDATES_SHOWN} more)` : '';
    lines.push(`    ${c.role.padEnd(width)}  ${shown}${more}`);
  }
  if (role.candidates.length > ROLES_SHOWN) lines.push(dim(`    … ${role.candidates.length - ROLES_SHOWN} more roles`));
  return lines;
}

/** The question a color value leaves: which role? It is the user's to answer. */
function roleQuestionLines(invoke) {
  return [
    '',
    'NO ROLE CHOSEN: only the user can say which.',
    'A color value does not say which token it wants: that depends on its role (text, fill or border) and kind (brand, info, negative, …) and on its state.',
    'The role and the rule it is in are the user\'s to give; no candidate here is an answer, and no token is chosen for this value.',
    `For a rule, \`${invoke} token --file <css> --selector <s> --property <p>\`: nothing needs to be written first, and the foundry reads the rule and chooses the token, or raises a question.`,
  ];
}

/**
 * The parts of a token name (`text`, `fill`, `border`…) a color property can take, so a bare value is offered only the
 * candidates that fit the property it is in. `color` is text; an icon's `fill` or `stroke` has no part of its own in the
 * theme, so it takes a fill or a text token. A property not listed here (or none) is not narrowed.
 */
const PARTS_FOR_PROPERTY = [
  [/^color$/, ['text']],
  [/^background/, ['fill', 'surface', 'background']],
  [/^(border|outline)|^box-shadow$/, ['border', 'separator', 'indicator']],
  [/^(fill|stroke)$/, ['icon', 'fill', 'text']],
];

/** Below this spread between the strongest and weakest channel a color is a grey: its hue is noise, so hue is no guide. */
const GREY_SPREAD = 20;

const isGrey = (hex) => {
  const ch = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...ch) - Math.min(...ch) < GREY_SPREAD;
};

/**
 * Color values in role mode, or a reason it is not available: when the foundry is not usable (not installed, too
 * old, broken, LD_FOUNDRY_OFF=1) a plain value query uses the value lookup, and says why.
 *
 * Imports the foundry, so call it only when the query has a color (queryHasColor).
 * @param {{root: string}} opts  the project root (where src/themes lives)
 * @returns {Promise<{colorRole: ((value: object, property: string|null) => object)|null, note: string|null, unusable: string|null}>}
 */
async function loadColorRoles({root}) {
  (await import('./design/switch.mjs')).useProject(root);
  let foundry;
  try {
    foundry = await import('./design/foundry.mjs');
  } catch (err) {
    return {colorRole: null, note: null, unusable: `ld-foundry could not be loaded (${err?.code ?? err?.name ?? 'error'})`};
  }
  if (foundry.FOUNDRY_STATUS !== 'ok' || typeof foundry.tokensOnStop !== 'function') {
    return {colorRole: null, note: null, unusable: foundry.FOUNDRY_REASON ?? 'the installed ld-foundry has no tokensOnStop'};
  }
  const {loadDesignData} = await import('./design/data.mjs');
  const {themeReader} = await import('./design/project.mjs');
  const data = loadDesignData(themeReader(root));
  // The candidates come from LD4, the theme a component is judged in.
  const values = data.supported ? data.themes[data.checkedThemes[0]] : null;
  const colorRole = (value, property) => {
    const hex = opaqueHex(value);
    if (!hex) return {hex: null, reason: 'A translucent color sits on no lightness stop, so it has no candidates.', candidates: null};
    if (!values) return {hex, reason: `Candidates are not available: ${data.reason}.`, candidates: null};
    const s = foundry.tokensOnStop(hex, values);
    const parts = property ? PARTS_FOR_PROPERTY.find(([re]) => re.test(property))?.[1] ?? null : null;
    const fits = (list) => (parts ? list.filter((e) => parts.includes(e.part)) : list);
    // Hue is a guide only for a color that has one: a grey's nearest hue is any other grey's.
    const near = isGrey(hex) ? [] : fits(s.nearHue ?? []);
    const entries = near.length ? near : fits(Object.values(s.groups).flat());
    const byRole = new Map();
    for (const e of entries) {
      if (!byRole.has(e.role)) byRole.set(e.role, []);
      if (!byRole.get(e.role).includes(e.name)) byRole.get(e.role).push(e.name);
    }
    // A role holding a token of exactly this color comes first: with many roles shown, it is the one least likely to be cut.
    const exact = new Set(entries.filter((e) => e.value === hex).map((e) => e.role));
    const candidates = [...byRole].map(([role, tokens]) => ({role, tokens})).sort((a, b) => Number(exact.has(b.role)) - Number(exact.has(a.role)));
    const scope = parts ? {limitedTo: parts, property} : {};
    const reason = candidates.length || !parts ? s.reason : `${s.reason} None of them is a ${parts.join(', ')} token, which is what \`${property}\` takes.`;
    return {hex, count: s.count, reason, candidates, ...scope};
  };
  return {colorRole, note: foundry.FOUNDRY_NOTE ?? null, unusable: null};
}

// ── role mode: `token --for`, `token --file`, `token answer` ─────────────────

const ANSWER_FIELDS = ['kind', 'use', 'family', 'part'];

const TARGET_FLAGS = ['for', 'file', 'selector', 'property'];

/**
 * Is this invocation role mode? `--for`, `--file`, `answer` as the first argument, or one of the flags only role mode
 * knows (`--selector`, `--property`, `--kind`, …): those are routed to runRole so that a stray one is a usage error and never
 * silently ignored. Decided from the flags alone, so a command that is not role mode never loads anything from ./design.
 */
export function wantsRole(flags, rest) {
  if (TARGET_FLAGS.some((f) => flags[f] !== undefined) || ANSWER_FIELDS.some((f) => flags[f] !== undefined)) return true;
  return rest[0] === 'answer' || rest[0] === 'ask' || (rest[0] === 'rule' && rest.length === 1);
}

/** Why a role-mode flag combination is a usage error (exit 1), or null. A usage error is the caller's to print on stderr. */
function roleUsageError(flags, rest) {
  const answering = rest[0] === 'answer';
  const given = ANSWER_FIELDS.filter((f) => flags[f] !== undefined);
  if (rest[0] === 'rule' && rest.length === 1) {
    return TARGET_FLAGS.some((f) => flags[f] !== undefined) || given.length || flags.byValue ? '`token rule` takes no target and no answer: it prints how color questions are asked.' : null;
  }
  if (rest[0] === 'ask') {
    if (flags.for !== undefined || flags.file !== undefined || flags.selector !== undefined || flags.property !== undefined || given.length || flags.byValue) return '`token ask` takes question ids only: the q-… ids the questions printed.';
    if (rest.length < 2) return '`token ask` needs at least one question id: the q-… a question printed.';
    const bad = rest.slice(1).filter((id) => !/^q-[0-9a-f]{8}$/.test(id));
    if (bad.length) return `\`token ask\` takes question ids (q- and 8 hex characters), got: ${bad.join(' ')}`;
    return null;
  }
  if (answering) {
    if (flags.for !== undefined || flags.file !== undefined || flags.selector !== undefined || flags.property !== undefined) return '`token answer` takes a question id and --kind, --use, --family or --part, not a target.';
    if (flags.byValue) return '--by-value belongs to a value lookup, not to `token answer`.';
    if (rest.length < 2 || !rest[1]) return '`token answer` needs a question id: the q-… the question printed.';
    // A third argument is the user's reply, word for word (runAnswer); a second question id is not.
    if (rest.length > 3 || (rest.length === 3 && /^q-[0-9a-f]{8}$/i.test(rest[2]))) return `\`token answer\` takes one question id, got: ${rest.slice(1).join(' ')}`;
    if (!given.length) return '`token answer <id>` needs one of --kind, --use, --family or --part: the user\'s answer.';
    return null;
  }
  if (given.length) {
    return `--${given[0]} is not accepted here: it answers a question, and the answer is the user's. Ask the user; the answer is recorded with \`token answer <id> --${given[0]} <value>\`.`;
  }
  const wantsTarget = flags.for !== undefined || flags.file !== undefined;
  if (!wantsTarget) {
    if (flags.selector !== undefined || flags.property !== undefined) return '--selector and --property name a rule: give --file <css> with them (or --for <file>:<line>).';
    return null;
  }
  if (flags.for !== undefined && flags.file !== undefined) return 'Give --for <file>:<line> or --file <css> --selector <s> --property <p>, not both.';
  if (flags.byValue) return '--by-value is the value lookup; --for and --file choose by role.';
  if (rest.length) return `${rest.join(' ')}: --for and --file take no other argument. A value lookup is \`token "<value>"\`.`;
  return null;
}

/** `file:line` or `file:line:col` (what `--check` prints) → `{file, line}`; a path with no line number is `{file, line: null}`. */
export function parseForTarget(value) {
  const m = /^(.+?):(\d+)(?::\d+)?$/.exec(String(value));
  return m ? {file: m[1], line: Number(m[2])} : {file: String(value), line: null};
}

/**
 * The stylesheet as the foundry sees it: repo-relative with `/`, and its text, or a null text when it cannot be read.
 * `outside` is set for a path that is not under the project root.
 */
function readTarget(root, cwd, file) {
  const abs = path.resolve(cwd, file);
  // Both sides are compared with their symlinks resolved: a root given as /var/… while the cwd is /private/var/… (macOS temp
  // directories, a symlinked checkout) is one place, not two. The file itself is resolved too, so a link inside the project
  // to a file outside it is outside, and the disk's own spelling of the name (Card.css, asked as card.css on a disk that
  // ignores case) gives one question id, not two.
  const real = (p) => {
    try {
      return realpathSync.native(p);
    } catch {
      return null;
    }
  };
  const rel = path.relative(real(root) ?? root, real(abs) ?? path.join(real(path.dirname(abs)) ?? path.dirname(abs), path.basename(abs))).split(path.sep).join('/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return {file, text: null, outside: true};
  try {
    return {file: rel, text: readFileSync(abs, 'utf8'), outside: false};
  } catch {
    return {file: rel, text: null, outside: false};
  }
}

const STYLESHEET = /\.s?css$/i;

const words = (list) => list.filter(Boolean).join(' · ');

/** `rule D01-token-by-role`: the ld-foundry rule a result rests on (ChooseResult.rule), or '' when none. */
const ruleWords = (rule) => (rule ? `rule ${rule}` : '');

/** `kind brand` · `family action`: what a stored answer says. */
const answerWords = (a) => ANSWER_FIELDS.filter((f) => a[f]).map((f) => `${f} ${a[f]}`).join(', ');

/** The line after a result that applied a stored answer. An agent's answer is honoured but flagged: not the user's words. */
function answerLines(a) {
  if (!a) return [];
  if (a.answeredBy === 'user') return [`Applied the user's answer ${a.questionId}: ${answerWords(a)}.`];
  return [`Applied answer ${a.questionId} (${answerWords(a)}), recorded by the agent; flagged: not the user's words.`];
}

const targetLine = (t) => [`${t.file ?? '(no file)'}${t.line ? `:${t.line}` : ''}`, t.selector, t.property].filter(Boolean).join('  ');

/**
 * What a token or a gap does to the color already written (ChooseResult.colour): nothing when the token keeps it;
 * otherwise the color changes on screen, which is the user's call, and the accepted tokens that keep it are named.
 */
function colourLines(colour, token) {
  if (!colour || (token && colour.matching.length === 1 && colour.matching[0] === token)) return [];
  const keep = colour.matching.filter((n) => n !== token);
  if (!token) {
    return keep.length
      ? ['', `The color written, ${colour.written}, is already the color of tokens this kind and state accept: ${keep.join(', ')}. One of them may be what the design meant.`]
      : [];
  }
  return [
    '',
    `COLOR CHANGE  ${token} is not the color written (${colour.written}): writing it changes what the user sees.`,
    keep.length
      ? `  Tokens this kind and state accept that keep ${colour.written}: ${keep.join(', ')}. If the design's color must stay, which one is the user's call.`
      : `  No token this kind and state accept has ${colour.written}; the color changes only if the user decides it.`,
  ];
}

/**
 * The text of a ChooseResult. Never prints `var(<gap.needed>)`, never prints a
 * related name that is not in `gap.related`, never a runnable `--kind` with a
 * kind filled in (a question is the user's to answer), and never lets a token
 * change the written color without saying so.
 *
 * @param {object} result a ChooseResult (design/contract.mjs)
 * @param {{invoke: string, note?: string|null, storeNote?: string|null, informed?: boolean}} opts
 *   note: the foundry's version-skew line. storeNote: the answers store's one-line note. informed: the token rests on
 *   the user's answer given with its color change shown, so the change is stated, not asked about again.
 * @returns {string} newline-terminated
 */
export function renderChoose(result, {invoke, note = null, storeNote = null, informed = false}) {
  const lines = [];
  const {status, target} = result;
  // The foundry's tuple calls it `role`; everything printed calls it the kind, the word the answers and flags use.
  const tuple = result.tuple ? words([result.tuple.part && `part ${result.tuple.part}`, result.tuple.role && `kind ${result.tuple.role}`, result.tuple.state && `state ${result.tuple.state}`, result.tuple.family && `family ${result.tuple.family}`]) : '';
  if (status === 'token' && result.written?.ok) {
    // A token already written that its role and state accept: nothing to choose, nothing to ask.
    lines.push(`✓ ${target.file ?? '(no file)'}${target.line ? `:${target.line}` : ''} already uses var(${result.token})`);
  } else if (status === 'token') {
    lines.push(targetLine(target), `var(${result.token})`);
    if (result.written) lines.push(`  replaces var(${result.written.token})`);
    if (tuple || result.rule) lines.push(`  ${words([tuple, ruleWords(result.rule)])}`);
    if (result.why) lines.push(`  ${result.why}`);
    if (!informed) lines.push(...colourLines(result.colour, result.token));
    else if (colourLines(result.colour, result.token).length) lines.push(`  changes the color written (${result.colour.written}); the user saw this when they answered`);
    lines.push(...answerLines(result.answer));
  } else if (status === 'gap') {
    const {needed, related} = result.gap;
    lines.push(targetLine(target), `TOKEN GAP  ${needed} does not exist.`);
    lines.push('It is not written, not put in var(), and no other token stands in for it.');
    if (tuple || result.rule) lines.push(`  ${words([tuple, ruleWords(result.rule)])}`);
    if (result.why) lines.push(`  ${result.why}`);
    lines.push(...colourLines(result.colour, null));
    if (related.length) {
      lines.push('', 'Related tokens that do exist (listed for the user\'s decision; using one needs the user\'s approval):');
      for (const name of related) lines.push(`  ${name}  (needs approval)`);
    }
    lines.push('', 'The user decides how to proceed:');
    lines.push('  1. The token is requested. Token names match Airtable exactly, so a missing token is added there.');
    const forWhat = [target.selector ?? 'this rule', target.property].filter(Boolean).join(' ');
    lines.push(`     Request: ${needed} (${tuple || 'kind and state as above'}) for ${forWhat} in ${target.file ?? 'this file'}.`);
    lines.push('  2. Or the user may approve an interim token.');
    lines.push(...answerLines(result.answer));
  } else if (status === 'question') {
    // Facts only: where, what it paints, the options and one pointer; how to ask is the standing rule (ask-rule.mjs).
    const {question} = result;
    const part = question.key?.part ?? result.tuple?.part ?? null;
    lines.push(askLine({...target, id: question.id, part, state: result.tuple?.state ?? null, needs: question.needs, rule: result.rule}));
    const options = optionsLine(question);
    if (options) lines.push(options);
    lines.push(rulePointer(invoke));
    lines.push(...answerLines(result.answer));
  } else if (status === 'not-color') {
    lines.push(targetLine(target), `NOT A COLOR  ${result.why || result.reason}`, `No token is chosen. Role mode chooses color tokens only; a value is looked up with \`${invoke} token <property> <value>\`.`);
  } else if (status === 'bad-target') {
    lines.push(`BAD TARGET  ${result.why || result.reason}`);
    lines.push('Nothing was chosen. A declaration is named with `token --for <file>:<line>`, or `token --file <css> --selector <s> --property <p>`.');
  } else {
    const what = result.reason === 'cannot choose by role' ? 'cannot choose by role' : `not run: ${result.reason}`;
    lines.push(`${what}: ${result.why}`, 'No token was chosen, and none is guessed from a value in its place.');
  }
  if (note) lines.push(`note: ${note}`);
  if (storeNote) lines.push(`note: ${storeNote}`);
  return `${lines.join('\n')}\n`;
}

/**
 * The receipt of `token answer`: one fact line (design/reply.mjs receiptLines), and, for an answer that stays the
 * agent's although words were given, why they did not count.
 */
async function renderAnswered(root, change, fromKey, why = null) {
  const {FROM, receiptLines} = await import('./design/reply.mjs');
  const from = FROM[fromKey];
  const [line = `✓ ${change.questionId} recorded, ${from}.`] = receiptLines({root}, [change], from);
  return `${why ? line.replace(/\.$/, ` (${why}).`) : line}\n`;
}

const usageOutcome = (message) => ({code: 1, text: '', error: message});

/** Why an id is refused: no such open question, and where the ids come from. */
const noQuestion = (id, invoke) => `no question ${id} is open here; the ids come from \`${invoke} token --for <file>:<line>\``;

/**
 * `token answer <id> --kind|--use|--family|--part <value> ["<the user's words>"]`: record an answer.
 *
 * With the user's reply, word for word, as the last argument, the answer is the user's (`via: relayed`) when the prompt
 * hook saw those words as a message the user typed in the last 30 minutes (design/heard.mjs) and they give this answer
 * (answers.mjs wordsGive). Otherwise it is the agent's: honoured but flagged, and the receipt says why words did not
 * count. Exit 0 recorded; 5 an unknown id or an answer that is refused; 4 the store cannot be written.
 */
async function runAnswer({root, rest, flags, invoke}) {
  const id = rest[1];
  const words = rest[2];
  const fields = Object.fromEntries(ANSWER_FIELDS.filter((f) => flags[f] !== undefined).map((f) => [f, String(flags[f])]));
  const answers = await import('./design/answers.mjs');
  const {FOUNDRY_VERSION} = await import('./design/foundry.mjs');
  const refuse = (reason) => ({
    code: 5,
    text: flags.json ? `${JSON.stringify({recorded: false, exit: 5, questionId: id, reason, answer: null}, null, 2)}\n` : `Not recorded: ${reason}\n`,
  });
  const storeFailed = (message) => {
    const reason = `the answers store could not be written: ${message}`;
    return {code: 4, text: flags.json ? `${JSON.stringify({recorded: false, exit: 4, questionId: id, reason, answer: null}, null, 2)}\n` : `Not recorded: ${reason}\n`};
  };
  if (!/^q-[0-9a-f]{8}$/.test(id)) return refuse(`${id} is not a question id (q- and 8 hex characters, as the question printed it)`);
  const invalid = answers.checkFields(fields);
  if (invalid) return refuse(invalid);
  // The answer is the one field its question asks for: another would be recorded too, under a question no finding asks.
  const asked = answers.questionFor(answers.readWithNote({root}).store, id);
  const extra = asked ? Object.keys(fields).filter((f) => f !== asked.needs) : [];
  if (extra.length) return refuse(`${id} needs a ${asked.needs}, not ${extra.join(', ')}`);
  const done = (record, change, from, why) => (flags.json
    ? {code: 0, text: `${JSON.stringify({recorded: true, exit: 0, questionId: id, reason: why ?? '', answer: record}, null, 2)}\n`}
    : renderAnswered(root, change, from, why).then((text) => ({code: 0, text})));

  // The user's own words: recorded as theirs only when the hook saw them and they give this answer.
  let why = null;
  if (words !== undefined && asked) {
    const {heardAs, heardText} = await import('./design/heard.mjs');
    const heard = heardAs(root, words);
    if (!heard) why = 'the words given are not a message the user typed in the last 30 minutes';
    else if (!answers.wordsGive(words, id, asked, fields)) why = `the words given do not say ${Object.values(fields)[0]}`;
    else {
      const field = asked.needs;
      const pair = field === 'kind' ? {id, kind: fields.kind, via: 'relayed'} : {id, field, value: fields[field], via: 'relayed'};
      const result = answers.recordUserPairs({root, foundry: FOUNDRY_VERSION, session: heard.session ?? undefined}, [pair], heardText(words));
      const change = result.changes.find((c) => c.questionId === id);
      if (!change) return result.note ? storeFailed(result.note) : refuse(noQuestion(id, invoke));
      const record = answers.questionFor(answers.readWithNote({root}).store, id)?.answered ?? null;
      return done(record, change, 'relayed');
    }
  }

  let record;
  try {
    record = answers.answer({root, foundry: FOUNDRY_VERSION}, id, fields, 'agent');
  } catch (err) {
    // ANSWERS_IO is the store's own failure (a held lock, a write that failed). answers.mjs makes `.ld/` outside that
    // wrapper, so a raw filesystem error (EEXIST: `.ld` is a file; EACCES; EROFS) is the same failure: exit 4, never a crash.
    if (err?.code !== 'ANSWERS_IO' && !/^E[A-Z]+$/.test(String(err?.code))) throw err;
    return storeFailed(err.message);
  }
  if (!record) {
    const {store} = answers.readWithNote({root});
    const q = answers.questionFor(store, id);
    if (!q) return refuse(noQuestion(id, invoke));
    if (!(q.needs in fields)) return refuse(`${id} needs a ${q.needs}, not ${Object.keys(fields).join(', ')}`);
    return refuse(`the user has already answered ${id}; an agent answer cannot change it`);
  }
  const field = Object.keys(fields)[0];
  const change = field === 'kind' ? {questionId: id, kind: fields.kind, outcome: 'recorded'} : {questionId: id, kind: null, field, value: fields[field], outcome: 'recorded'};
  // An agent restating what the user already gave changes nothing: the receipt says whose it is.
  return done(record, change, record.by?.[field] === 'user' ? 'already' : 'agent', why);
}

/**
 * `token ask <id…>`: the open questions as AskUserQuestion input (design/ask.mjs). `--json` prints the input alone;
 * the text form adds a `note:` line per id it could not ask. Exit 0 when at least one question is asked, else 5; 4 when
 * the picker flow is off for the project.
 */
async function runAsk({root, rest, flags, invoke}) {
  // The picker is part of the picker flow, off unless the project turns it on (design/switch.mjs pickerMode): not run, 4.
  const picker = (await import('./design/switch.mjs')).pickerMode({root});
  if (!picker.on) return {code: 4, text: flags.json ? `${JSON.stringify({questions: [], exit: 4, reason: picker.reason}, null, 2)}\n` : `not run: ${picker.reason}\n`};
  const {MAX_QUESTIONS, pickerInput} = await import('./design/ask.mjs');
  const {input, unknown, over} = pickerInput({root}, rest.slice(1));
  const notes = [
    ...unknown.map((id) => `note: ${noQuestion(id, invoke)}.`),
    ...(over.length ? [`note: the picker takes ${MAX_QUESTIONS} questions at a time; ${over.join(' ')} wait for the next call.`] : []),
  ];
  const json = `${JSON.stringify(input, null, 2)}\n`;
  return {code: input.questions.length ? 0 : 5, text: flags.json || !notes.length ? json : `${json}${notes.join('\n')}\n`};
}

/**
 * Role mode: choose the token for one declaration, or record an answer.
 *
 * `--for <file>:<line>` or `--file <css> --selector <s> --property <p>` run `choose`, record a question as pending, and
 * print the ChooseResult (`--json`: exactly as `choose()` returned it) or its text. The process exit code is `result.exit`.
 *
 * @param {{root: string, rest?: string[], flags?: object, cwd?: string, invoke: string}} opts
 *   root: the project root: where `src/themes` is and where `.ld/answers.json` lives.
 * @returns {Promise<{code: number, text: string, error?: string}>} `error` is a usage error for the caller's stderr
 */
export async function runRole({root, rest = [], flags = {}, cwd = process.cwd(), invoke}) {
  const bad = roleUsageError(flags, rest);
  if (bad) return usageOutcome(bad);
  (await import('./design/switch.mjs')).useProject(root);
  if (rest[0] === 'answer') return runAnswer({root, rest, flags, invoke});
  if (rest[0] === 'ask') return runAsk({root, rest, flags, invoke});
  // The standing rule for color questions, for a host where no hook adds it (ask-rule.mjs).
  if (rest[0] === 'rule') return {code: 0, text: `${renderRule(invoke)}\n`};

  const {choose} = await import('./design/choose.mjs');
  const {loadDesignData} = await import('./design/data.mjs');
  const answers = await import('./design/answers.mjs');
  const {pendingFor} = await import('./design/ask-context.mjs');
  const {componentFor} = await import('./design/component.mjs');
  const contract = await import('./design/contract.mjs');
  const {themeReader} = await import('./design/project.mjs');
  // The version-skew line (FOUNDRY_NOTE) is not repeated here: this command runs after every answer, and the JSON
  // carries `foundry.pinned`. The end-of-turn check says it once per session.
  const {foundryInfo} = await import('./design/foundry.mjs');

  const named = flags.for !== undefined ? parseForTarget(flags.for) : {file: String(flags.file), line: null};
  const echo = {
    file: named.file,
    selector: flags.selector !== undefined ? String(flags.selector) : null,
    property: flags.property !== undefined ? String(flags.property) : null,
    line: named.line,
    component: null,
  };
  // A target that cannot be a stylesheet in this project is a bad target, said before anything is read.
  const refuse = (why) => {
    const result = contract.makeResult('bad-target', {target: echo, reason: 'bad target', why, foundry: foundryInfo()});
    return {code: result.exit, text: flags.json ? `${JSON.stringify(result, null, 2)}\n` : renderChoose(result, {invoke})};
  };
  if (!STYLESHEET.test(named.file)) return refuse(`${named.file} is not a stylesheet (.css or .scss).`);
  const {file, text, outside} = readTarget(root, cwd, named.file);
  if (outside) return refuse(`${named.file} is outside the project (${root}): name a stylesheet under it.`);
  const target = {
    ...(named.line !== null && {line: named.line}),
    ...(flags.selector !== undefined && {selector: String(flags.selector)}),
    ...(flags.property !== undefined && {property: String(flags.property)}),
    component: file ? componentFor(root, file) : null,
  };
  const {store, note: storeNote} = answers.readWithNote({root});
  const data = loadDesignData(themeReader(root));
  const result = choose({file, text, target, data, answers: store});

  const pending = pendingFor(result, data);
  if (pending) answers.recordPending({root}, pending);
  // The user saw the color change when they answered: the token is written, not asked about again.
  const {informedBy} = await import('./design/prescribe.mjs');
  const informed = result.status === 'token' && informedBy(store, result.answer);
  return {code: result.exit, text: flags.json ? `${JSON.stringify(result, null, 2)}\n` : renderChoose(result, {invoke, storeNote, informed})};
}
