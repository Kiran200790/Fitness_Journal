#!/usr/bin/env node
/**
 * cli/ld/cli.mjs — the engine's own entry point.
 *
 * Ships into generated projects as scripts/ld/cli.mjs, where it is THE thing
 * rule files tell an agent to run. Two invariants matter more than any feature
 * here:
 *
 *   1. A bare invocation prints usage and exits 0. It NEVER opens the menu.
 *      Dropping an agent into an interactive prompt hangs its turn with no
 *      diagnostic, which is the worst failure this file could have.
 *   2. Nothing here reaches the network, spawns a process, or touches a browser.
 *      `context` sits on the interactive path (the advisory hook runs it every
 *      turn), so it must stay in the tens of milliseconds.
 *
 * Dependency-free on purpose: a scaffolded project has react, react-dom and a
 * couple of chart libs, and adding @walmart/ld-kit as a dependency just to read
 * its own rules would be absurd. It is also what makes the documented
 * `npm run ld:search -- <keywords>` is the supported scaffold-local discovery
 * command and does not require a globally installed binary.
 */

import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

import {parseArgs, usage, validateFlags} from './args.mjs';
import {
  loadComponents,
  loadHookTelemetry,
  loadIconManifest,
  loadIllustrationManifest,
  loadMediaManifest,
  loadProductManifest,
  loadRules,
  loadSpine,
  loadThemeIconMap,
  loadTokenIndex,
  loadTokenNames,
  makeDocReader,
  readSourceFiles,
  resolveCorpusRoot,
} from './corpus.mjs';
import {filterByCategory, rankChunks, rankComponents, toRulesJson, toSearchJson} from './rank.mjs';
import {buildOrientation, buildPack} from './pack.mjs';
import {INVOKE, renderPackJson, renderPackText, renderSearchText} from './render.mjs';
import {
  listIconFonts,
  listIcons,
  listIllustrationTypes,
  listIllustrations,
  listMedia,
  listMediaTenants,
  listProductCategories,
  listProducts,
  resolveIconFontForTheme,
  searchIcons,
  searchIconsAllFonts,
  searchIllustrations,
  searchIllustrationsAllTypes,
  searchMedia,
  searchMediaAllTenants,
  searchProducts,
  searchProductsAllCategories,
} from './assets.mjs';
import {checkTokenUsages} from './tokens.mjs';
import {lookupTokens, runRole, tokenQueryFrom, wantsRole} from './token-render.mjs';
import {runFoundry} from './foundry-command.mjs';

const out = (s) => process.stdout.write(s.endsWith('\n') ? s : `${s}\n`);
const err = (s) => process.stderr.write(s.endsWith('\n') ? s : `${s}\n`);

/** Resolve the corpus or explain why not. Never throws. */
function openCorpus(flags) {
  const {root, tried, warnings, ambiguous} = resolveCorpusRoot({
    selfUrl: import.meta.url,
    flagRoot: flags.root,
  });

  if (!root) {
    err('Could not find a Living Design project (a directory with rules/*.md).');
    for (const w of warnings) err(`  ${w}`);
    if (ambiguous) for (const a of ambiguous) err(`    ${a}`);
    err('  Looked at:');
    for (const t of tried) err(`    ${t}`);
    err('  Pass --root <dir> to say which project you mean.');
    return null;
  }

  for (const w of warnings) err(`note: ${w}`);

  const rules = loadRules(root);
  const comps = loadComponents(root);
  for (const w of [...rules.warnings, ...comps.warnings]) err(`note: ${w}`);

  return {
    root,
    chunks: rules.chunks,
    manifest: rules.manifest,
    components: comps.components,
    spine: loadSpine(root),
    readDoc: makeDocReader(root),
  };
}

function cmdContext(c, rest, flags) {
  const query = rest.join(' ');
  const pack = buildPack({
    query,
    chunks: c.chunks,
    components: c.components,
    manifest: c.manifest,
    spine: c.spine,
    root: c.root,
    budgetTokens: flags.budget,
    readDoc: c.readDoc,
  });
  // No ask means "orient me" — a real request, answered with what exists.
  if (!query) pack.orientation = buildOrientation(c);
  out(flags.json ? renderPackJson(pack) : renderPackText(pack));
  return 0;
}

/**
 * Narrow a component pool by `--category`, reporting an empty result rather
 * than letting it read as "your query matched nothing".
 *
 * @returns {{pool: object[], error?: undefined}|{pool?: undefined, error: string}}
 */
function applyCategory(components, category) {
  if (!category) return {pool: components};
  const pool = filterByCategory(components, category);
  if (pool.length === 0) {
    return {error: `Nothing in category "${category}". Run \`${INVOKE} list\` to see what exists.`};
  }
  return {pool};
}

function cmdSearch(c, rest, flags) {
  const query = rest.join(' ');
  if (!query) {
    err('Give me something to search for, e.g. `search bottom drawer`.');
    return 1;
  }
  const limit = flags.limit ?? 6;
  const wantRules = flags.only !== 'components';
  const wantCatalog = flags.only !== 'rules';

  // `--category` filters the component pool only. Returning rule sections
  // beside it would present two result sets of which the filter reached one,
  // so naming a category implies `--only components`.
  const scoped = applyCategory(c.components, flags.category);
  if (scoped.error) {
    err(scoped.error);
    return 1;
  }

  const rules =
    wantRules && !flags.category
      ? rankChunks(c.chunks, query, {limit, manifest: c.manifest})
      : {hits: [], top: []};
  const catalog = wantCatalog
    ? rankComponents(scoped.pool, query, {limit, readDoc: c.readDoc})
    : {hits: [], top: []};

  if (flags.json) {
    out(
      JSON.stringify(
        {
          query,
          root: {path: c.root.path, source: c.root.source},
          rules: {total: rules.hits.length, results: toRulesJson(rules.top)},
          components: {total: catalog.hits.length, results: toSearchJson(catalog.top)},
        },
        null,
        2,
      ) + '\n',
    );
    return 0;
  }

  out(
    renderSearchText({
      query,
      root: c.root,
      rules: {total: rules.hits.length, top: rules.top},
      catalog: {total: catalog.hits.length, top: catalog.top},
    }),
  );
  return 0;
}

/** Wrap a bare-string item (icons) as {name, snippet} so JSON output always has a home for the snippet. */
function withSnippet(item, snippet) {
  return typeof item === 'string' ? {name: item, snippet} : {...item, snippet};
}

/**
 * Shared shape for `icons`/`illustrations`/`media`/`products`: each is "search
 * or list within a named bucket (font / type / tenant / category), or across
 * all of them when no bucket is given." One implementation, four thin configs
 * below, rather than the same branching written four times with four item
 * shapes. `cfg.snippet(bucketKey, item)` turns a hit into the actual code that
 * uses it — the reason this exists is that a bare name still leaves the
 * caller guessing the right component/function call.
 */
function assetCommand(name, cfg) {
  function run(c, rest, flags) {
    const manifest = cfg.loadManifest(c.root);
    if (!manifest) {
      err(`No ${name} manifest in this project — not shipped, or an older kit version.`);
      err(`Try \`${INVOKE} doctor\` to see what this project's corpus actually has.`);
      return 1;
    }

    if (rest.length === 0) {
      const buckets = cfg.listBuckets(manifest);
      if (flags.json) {
        out(JSON.stringify(buckets, null, 2) + '\n');
        return 0;
      }
      out(`\n${name} — by ${cfg.bucketNoun}:\n`);
      const w = Math.max(...buckets.map((b) => b.key.length), cfg.bucketNoun.length);
      for (const b of buckets) out(`  ${b.key.padEnd(w)}  ${String(b.count).padStart(4)}  ${b.label}`);
      out(`\n${INVOKE} ${name} <${cfg.bucketNoun}>            list everything in one ${cfg.bucketNoun}`);
      out(`${INVOKE} ${name} <${cfg.bucketNoun}> <query>    search within one ${cfg.bucketNoun}`);
      out(`${INVOKE} ${name} <query>              search every ${cfg.bucketNoun}\n`);
      return 0;
    }

    const first = rest[0];
    const bucketKey = cfg.resolveBucket ? cfg.resolveBucket(c, manifest, first) : (manifest[first] ? first : null);

    if (bucketKey) {
      const query = rest.slice(1).join(' ');
      const items = query
        ? cfg.searchInBucket(manifest, bucketKey, query)
        : cfg.listInBucket(manifest, bucketKey);
      if (flags.json) {
        const results = items.map((item) => withSnippet(item, cfg.snippet(bucketKey, item)));
        out(JSON.stringify({[cfg.bucketNoun]: bucketKey, query: query || null, results}, null, 2) + '\n');
        return 0;
      }
      out(`\n${cfg.bucketNoun}: ${bucketKey}${query ? `  matching "${query}"` : ''}  —  ${items.length} result(s)\n`);
      for (const item of items) {
        out(`  ${typeof item === 'string' ? item : item.name}`);
        out(`    ${cfg.snippet(bucketKey, item)}`);
      }
      out('');
      return 0;
    }

    const query = rest.join(' ');
    const hits = cfg.searchAllBuckets(manifest, query);
    if (flags.json) {
      const results = hits.map((h) => withSnippet(h, cfg.snippet(h[cfg.tagKey], h)));
      out(JSON.stringify({query, results}, null, 2) + '\n');
      return 0;
    }
    out(`\n"${query}" across every ${cfg.bucketNoun} — ${hits.length} result(s)\n`);
    if (hits.length === 0) {
      out(`  (no match — run \`${INVOKE} ${name}\` to see the ${cfg.bucketNoun}s)`);
    }
    const tagWidth = Math.max(...hits.map((h) => String(h[cfg.tagKey]).length), 4);
    for (const h of hits) {
      out(`  ${String(h[cfg.tagKey]).padEnd(tagWidth)}  ${h.name}`);
      out(`  ${' '.repeat(tagWidth)}  ${cfg.snippet(h[cfg.tagKey], h)}`);
    }
    out('');
    return 0;
  }

  // Exposed so the menu can prompt "<bucketNoun>: " without hardcoding
  // "font"/"type"/"tenant"/"category" per command.
  run.bucketNoun = cfg.bucketNoun;
  return run;
}

const cmdIcons = assetCommand('icons', {
  loadManifest: (root) => loadIconManifest(root),
  listBuckets: listIconFonts,
  listInBucket: listIcons,
  searchInBucket: searchIcons,
  searchAllBuckets: searchIconsAllFonts,
  // A theme name (e.g. "Walmart") resolves to its primary font via
  // theme-icon-map.json, so `ld icons Walmart cart` works without the caller
  // needing to know the font key underneath.
  resolveBucket: (c, manifest, first) => {
    if (manifest[first]) return first;
    return resolveIconFontForTheme(loadThemeIconMap(c.root), first);
  },
  bucketNoun: 'font',
  tagKey: 'font',
  snippet: (font, item) => {
    // Bucket-scoped list/search hands back a bare icon name; the
    // cross-font search branch hands back {font, name} instead.
    const name = typeof item === 'string' ? item : item.name;
    return `<Icon name="${name}" a11yLabel="${name}" />`;
  },
});

const cmdIllustrations = assetCommand('illustrations', {
  loadManifest: loadIllustrationManifest,
  listBuckets: listIllustrationTypes,
  listInBucket: listIllustrations,
  searchInBucket: searchIllustrations,
  searchAllBuckets: searchIllustrationsAllTypes,
  bucketNoun: 'type',
  tagKey: 'type',
  snippet: (type, item) => {
    const name = typeof item === 'string' ? item : item.name;
    return `<Illustration type="${type}" name="${name}" title="${name}" />`;
  },
});

const cmdMedia = assetCommand('media', {
  loadManifest: loadMediaManifest,
  listBuckets: listMediaTenants,
  listInBucket: listMedia,
  searchInBucket: searchMedia,
  searchAllBuckets: searchMediaAllTenants,
  bucketNoun: 'tenant',
  tagKey: 'tenant',
  snippet: (tenant, item) => `getMedia("${tenant}", "${item.name}")`,
});

const cmdProducts = assetCommand('products', {
  loadManifest: loadProductManifest,
  listBuckets: listProductCategories,
  listInBucket: listProducts,
  searchInBucket: searchProducts,
  searchAllBuckets: searchProductsAllCategories,
  bucketNoun: 'category',
  tagKey: 'category',
  snippet: (_category, item) => `getProductBySku("${item.sku}")`,
});

/**
 * The project role mode reads: where `src/themes` is and where `.ld/answers.json` lives. It is not the rule
 * corpus (`resolveCorpusRoot`): choosing a token reads a stylesheet and the themes, never `rules/`, so it needs no corpus
 * and prints no corpus notes. `--root` or LD_PROJECT_DIR as given; else the project this file sits in (`<app>/scripts/ld`
 * and `<ld-kit>/cli/ld` are both two directories down: the kit repo has the themes, an app has a package.json); else, and
 * always when this file sits under node_modules (`npx ld-kit token`: its own package is not the project), the project the
 * cwd is in: the nearest directory above it with a package.json, or failing that the themes.
 */
export function projectRoot(flags, {cwd = process.cwd(), selfDir = path.dirname(fileURLToPath(import.meta.url)), env = process.env} = {}) {
  const given = flags.root ?? env.LD_PROJECT_DIR;
  if (given) return path.resolve(given);
  const has = (file) => (dir) => existsSync(path.join(dir, file));
  const hasThemes = has(path.join('src', 'themes', 'ld4.css'));
  const hasPackage = has('package.json');
  const nearest = (test) => {
    let dir = path.resolve(cwd);
    for (let i = 0; i < 12; i += 1, dir = path.dirname(dir)) {
      if (test(dir)) return dir;
      if (dir === path.dirname(dir)) break;
    }
    return null;
  };
  const self = path.resolve(selfDir, '..', '..');
  if (self.split(path.sep).includes('node_modules')) return nearest(hasPackage) ?? nearest(hasThemes) ?? path.resolve(cwd);
  if (hasThemes(self) || hasPackage(self)) return self;
  return nearest(hasThemes) ?? nearest(hasPackage) ?? self;
}

/** `token --for`, `token --file`, `token answer`: choose a token by role. Needs no corpus. */
async function cmdTokenRole(rest, flags) {
  const r = await runRole({root: projectRoot(flags), rest, flags, cwd: process.cwd(), invoke: INVOKE});
  if (r.error) {
    err(r.error);
    return r.code;
  }
  process.stdout.write(r.text);
  return r.code;
}

/**
 * `answers [--since <ref>] [--md]`: the color decisions in .ld/answers.json as a table. Needs no corpus;
 * design/ is imported only when asked, as role mode imports it.
 */
async function cmdAnswers(rest, flags) {
  const root = projectRoot(flags);
  // Named before design/ is imported, so foundry.mjs reads this project's switch, not the cwd's.
  (await import('./design/switch.mjs')).useProject(root);
  const {runAnswers} = await import('./design/decisions.mjs');
  const r = runAnswers({root, rest, flags});
  if (r.error) {
    err(r.error);
    return r.code;
  }
  process.stdout.write(r.text);
  return r.code;
}

/** `foundry on|off|status` (foundry-command.mjs). Needs no corpus. */
async function cmdFoundry(rest, flags) {
  const r = await runFoundry({root: projectRoot(flags), rest, flags});
  if (r.error) {
    err(r.error);
    return r.code;
  }
  process.stdout.write(r.text);
  return r.code;
}

/** Query assembly, name verification and the report live in token-render.mjs. */
async function cmdToken(c, rest, flags) {
  if (flags.check) return cmdTokenCheck(c, rest, flags);
  const query = tokenQueryFrom(rest, () => readFileSync(0, 'utf-8')).trim();
  if (!query) {
    err('Give me values to look up — one or several, in any of these shapes:');
    err(`  ${INVOKE} token padding 16px`);
    err(`  ${INVOKE} token "padding: 16px 24px; border-radius: 8px; color: #2e2f32"`);
    err(`  ${INVOKE} token "{ padding: 16, borderRadius: 7, color: '#333' }"     (React/JSON style)`);
    err(`  ${INVOKE} token "padding: 16px" "color: #333"                         (one per argument)`);
    err(`  ${INVOKE} token -  < styles.css                                     (stdin, for a pasted block)`);
    err(`  ${INVOKE} token border-radius      (list a property's tokens)`);
    err(`  ${INVOKE} token surface subtle     (search names)`);
    err(`  ${INVOKE} token --ld-primitive-scale-space-50    (does this exact name exist?)`);
    err(`  ${INVOKE} token --check src/components/MyCard     (verify every var(--ld-*) in files you wrote)`);
    return 1;
  }
  const index = loadTokenIndex(c.root);
  if (!index) {
    err('No token index in this project (reference/themes/tokens.json) — an older kit version.');
    err(`Fall back to \`${INVOKE} rule tokens-reference\`.`);
    return 1;
  }

  // `token --ld-foo var(--ld-bar)` verifies names; anything else is looked up.
  // Either way, exit 1 when a named token does not exist.
  const known = loadTokenNames(c.root);
  // A color's token comes from its role, not its value: with the foundry usable, a color is not ranked by value
  // and its role is a question. `--by-value`, and a foundry that is not usable, keep the value lookup, marked as by value.
  const r = await lookupTokens({query, index, known, limit: flags.limit, byValue: flags.byValue, root: projectRoot(flags), invoke: INVOKE, dim});
  out(flags.json ? JSON.stringify(r.payload, null, 2) + '\n' : r.text);
  return r.code;
}

/** `token --check [paths…]`: every system-token reference in those files must exist. */
function cmdTokenCheck(c, rest, flags) {
  const known = loadTokenNames(c.root);
  if (!known) {
    err('No token index in this project (reference/themes/tokens.json) — an older kit version.');
    return 1;
  }
  // A package root is the bundled corpus, not the caller's project — scan the caller's src instead.
  const defaultSrc = c.root.source === 'package' ? path.resolve(process.cwd(), 'src') : path.join(c.root.path, 'src');
  const paths = rest.length ? rest : [defaultSrc];
  const {files, missing} = readSourceFiles(paths);
  for (const m of missing) err(`note: cannot read ${m}`);
  if (files.length === 0) {
    err(`No files to check under: ${paths.join(', ')}`);
    return 1;
  }
  const {checked, unknown} = checkTokenUsages(known, files);
  if (flags.json) {
    out(JSON.stringify({files: files.length, checked, unknown}, null, 2) + '\n');
    return unknown.length ? 1 : 0;
  }
  const byName = new Map((loadTokenIndex(c.root) ?? []).map((t) => [t.name, t]));
  for (const u of unknown) {
    // Similar names only: the token for a color is chosen by role (`token --for`), not by how close a name is.
    // Every suggestion reads the same way: its name, then its value.
    const shown = (s) => `${s}  ${dim(byName.get(s)?.value ?? '')}`.trimEnd();
    const hint = u.suggestions.length ? `  → similar name, not a recommendation: ${shown(u.suggestions[0])}` : '';
    out(`${u.file}:${u.line}:${u.column}  ${u.name} is not a token${hint}`);
    for (const s of u.suggestions.slice(1)) out(`      or ${shown(s)}`);
  }
  const summary = `${checked} token reference(s) in ${files.length} file(s)`;
  out(unknown.length ? `\n${unknown.length} unknown — ${summary}. Fix before building.` : `ok — ${summary}, all real tokens.`);
  return unknown.length ? 1 : 0;
}

/** First clause of a rule description, capped so the listing stays one line per rule. */
function shortDescription(text, max = 80) {
  const clause = String(text).split(/ — |\. /)[0].trim();
  return clause.length > max ? `${clause.slice(0, max - 1).trimEnd()}…` : clause;
}

/** The H1 of a rule file — the fallback for generated rules absent from rules-manifest.json. */
function ruleTitle(abs) {
  try {
    return readFileSync(abs, 'utf-8').match(/^# (.+)$/m)?.[1].trim() ?? null;
  } catch {
    return null;
  }
}

function cmdRule(c, rest) {
  const target = rest[0];
  if (!target) {
    const rules = new Map();
    for (const k of c.chunks) {
      if (!rules.has(k.ruleId)) rules.set(k.ruleId, k);
    }
    const ids = [...rules.keys()].sort();
    const w = Math.max(...ids.map((i) => i.length));
    out(`\nRules in this project (${path.join(c.root.path, 'rules')}):\n`);
    for (const id of ids) {
      const first = rules.get(id);
      const abs = path.join(c.root.path, first.file);
      const about = c.manifest.get(id)?.description ?? ruleTitle(abs) ?? first.headingPath?.[0] ?? '';
      out(`  ${id.padEnd(w)}  ${shortDescription(about)}`);
      out(`  ${' '.repeat(w)}  ${dim(abs)}`);
    }
    out(`\nFetch one:  ${INVOKE} rule <id>          (whole rule)`);
    out(`            ${INVOKE} rule <id>#<anchor> (one section)\n`);
    return 0;
  }

  const [ruleId, anchor] = target.split('#');
  const inRule = c.chunks.filter((k) => k.ruleId === ruleId);
  if (inRule.length === 0) {
    err(`No rule "${ruleId}". Run \`${INVOKE} rule\` to list them.`);
    return 1;
  }

  const picked = anchor ? inRule.filter((k) => k.anchor === anchor) : inRule;
  if (picked.length === 0) {
    err(`Rule "${ruleId}" has no section "#${anchor}". Sections:`);
    for (const k of inRule) err(`  ${k.id}`);
    return 1;
  }

  for (const k of picked) {
    out(`\n${k.file}#${k.anchor}  (L${k.startLine})\n`);
    out(k.text);
  }
  out('');
  return 0;
}

function cmdShow(c, rest, flags) {
  const name = rest[0];
  if (!name) {
    err(`Which one? e.g. \`${INVOKE} show ProductService\``);
    return 1;
  }
  const lower = name.toLowerCase();
  const target =
    c.components.find((e) => e.name === name) ??
    c.components.find((e) => e.name.toLowerCase() === lower);

  if (!target) {
    const near = c.components.filter((e) => e.name.toLowerCase().includes(lower)).slice(0, 5);
    err(`Nothing named "${name}".`);
    if (near.length > 0) err(`Did you mean: ${near.map((e) => e.name).join(', ')}?`);
    else err(`Try \`${INVOKE} search ${name}\`.`);
    return 1;
  }

  if (flags.json) {
    out(JSON.stringify(target, null, 2) + '\n');
    return 0;
  }

  const doc = c.readDoc(target);
  if (doc) {
    out(doc);
    return 0;
  }

  // Manifest-only fallback, for a tree whose docs were not written.
  const isUtil = target.kind === 'utility';
  out(`\n# ${target.name}`);
  out(
    isUtil
      ? `import { ... } from "${target.importPath}"`
      : `import { ${target.name} } from "${target.importPath}"`,
  );
  if (target.intent) out(target.intent);
  if (target.signature) out(target.signature);
  out(isUtil ? '\nexports:' : '\nprops:');
  for (const p of target.props ?? []) {
    out(`  ${p.name}${p.required ? ' (required)' : ''}: ${p.type}`);
  }
  out('');
  return 0;
}

function cmdUtils(c, _rest, flags) {
  const utils = c.components.filter((e) => e.kind === 'utility');
  if (flags.json) {
    out(JSON.stringify(utils, null, 2) + '\n');
    return 0;
  }
  if (utils.length === 0) {
    err('No utilities in this project’s manifest.');
    return 1;
  }
  const w = Math.max(...utils.map((u) => u.name.length));
  out('\nRuntime utilities — import and call these; do not reimplement them.\n');
  for (const u of utils) {
    out(`  ${u.name.padEnd(w)}  ${u.importPath}`);
    if (u.intent) out(`  ${' '.repeat(w)}  ${u.intent}`);
  }
  out(`\nFull API:  ${INVOKE} show <Name>\n`);
  return 0;
}

function cmdList(c, _rest, flags) {
  const scoped = applyCategory(c.components, flags.category);
  if (scoped.error) {
    err(scoped.error);
    return 1;
  }

  let entries = scoped.pool;
  if (flags.grep) {
    const needle = String(flags.grep).toLowerCase();
    entries = entries.filter(
      (e) =>
        e.name.toLowerCase().includes(needle) ||
        (e.intent ?? '').toLowerCase().includes(needle),
    );
    if (entries.length === 0) {
      err(`Nothing matches "${flags.grep}". \`${INVOKE} search ${flags.grep}\` ranks by intent instead of matching literally.`);
      return 1;
    }
  }

  if (flags.json) {
    out(JSON.stringify(entries, null, 2) + '\n');
    return 0;
  }
  const groups = new Map();
  for (const e of entries) {
    const key = e.category ?? 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  for (const [cat, entries] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    out(`\n${cat} (${entries.length})`);
    const w = Math.max(...entries.map((e) => e.name.length));
    for (const e of entries) {
      const tag = e.kind && e.kind !== 'component' ? ` (${e.kind})` : '';
      out(`  ${e.name.padEnd(w)}  ${e.importPath}${tag}`);
    }
  }
  out('');
  return 0;
}

function cmdExplain(c, rest, flags) {
  const query = rest.join(' ');
  if (!query) {
    err(`Give me an ask to dry-run, e.g. \`${INVOKE} explain "build a cart page"\``);
    return 1;
  }
  const pack = buildPack({
    query,
    chunks: c.chunks,
    components: c.components,
    manifest: c.manifest,
    spine: c.spine,
    root: c.root,
    budgetTokens: flags.budget,
    readDoc: c.readDoc,
  });

  if (flags.json) {
    out(JSON.stringify({query, relevance: pack.relevance, budget: pack.budget, sections: pack.sections.map((s) => ({id: s.id, score: s.score, chars: s.chars})), catalog: pack.catalog.map((e) => ({name: e.name, score: e.score})), omitted: pack.omitted}, null, 2) + '\n');
    return 0;
  }

  out(`\nDry run: "${query}"`);
  out(`project:   ${c.root.path}  (resolved by: ${c.root.source})`);
  out(
    `top score: ${pack.relevance.best}  (a weak match sits near ` +
      `${pack.relevance.noiseReference}; this is informational, nothing is gated on it)`,
  );
  out(
    `budget:    ~${pack.budget.usedTokensEst} / ${pack.budget.tokens} tokens ` +
      `(${pack.budget.usedChars} / ${pack.budget.chars} chars)`,
  );
  out(`matched:   ${pack.counts.rulesMatched} rule sections, ${pack.counts.catalogMatched} components/patterns/utilities`);

  out('\nIncluded rule sections:');
  for (const s of pack.sections) {
    out(`  ${String(s.score).padStart(7)}  ${String(s.chars).padStart(5)}c  ${s.id}  [${s.matchedFields.join(',')}]`);
  }
  out(`\nIncluded constraints: ${pack.directives.length}`);
  out('\nIncluded components, patterns & utilities:');
  for (const e of pack.catalog) {
    out(`  ${String(e.score).padStart(7)}  ${e.name}  (${e.kind})`);
  }
  if (pack.omitted.sections.length > 0) {
    out('\nDropped for budget:');
    for (const s of pack.omitted.sections) out(`  ${s.id}  (${s.chars}c)`);
  }
  out('');
  return 0;
}

async function cmdDoctor(c, _rest, flags = {}) {
  const checks = [];
  const packOnce = () =>
    buildPack({
      query: 'build a product page with a header and a cart',
      chunks: c.chunks,
      components: c.components,
      manifest: c.manifest,
      spine: c.spine,
      root: c.root,
      readDoc: c.readDoc,
    });
  // Best of three: one cold sample on a busy machine (e.g. right after npm install) is noise, not a regression.
  let pack;
  let ms = Infinity;
  for (let i = 0; i < 3; i += 1) {
    const t0 = process.hrtime.bigint();
    pack = packOnce();
    ms = Math.min(ms, Number(process.hrtime.bigint() - t0) / 1e6);
    if (ms < 500) break;
  }

  checks.push(['project root', true, `${c.root.path} (via ${c.root.source})`]);
  checks.push(['rule corpus', c.chunks.length > 0, `${c.chunks.length} sections from ${c.manifest.size || '?'} rules`]);
  checks.push(['rules manifest', c.manifest.size > 0, c.manifest.size > 0 ? 'present' : 'MISSING — ranking loses rule descriptions']);
  checks.push(['components manifest', c.components.length > 0, `${c.components.length} entries`]);
  checks.push([
    'utilities',
    c.components.some((e) => e.kind === 'utility'),
    `${c.components.filter((e) => e.kind === 'utility').length} documented`,
  ]);
  checks.push(['hard-rules spine', Boolean(c.spine), c.spine ? `${c.spine.chars} chars` : 'MISSING from AGENTS.md']);
  checks.push(['pack within budget', pack.budget.usedChars <= pack.budget.chars, `${pack.budget.usedChars}/${pack.budget.chars} chars`]);
  checks.push(['pack latency', ms < 500, `${ms.toFixed(1)}ms`]);

  // Informational only — an older or trimmed project may legitimately lack
  // one of these, and that is not an engine failure the way a missing rule
  // corpus or catalog is.
  const icons = loadIconManifest(c.root);
  const illustrations = loadIllustrationManifest(c.root);
  const media = loadMediaManifest(c.root);
  const products = loadProductManifest(c.root);
  checks.push(['icons manifest', icons ? true : 'warn', icons ? `${listIconFonts(icons).length} fonts` : 'not shipped']);
  checks.push(['illustrations manifest', illustrations ? true : 'warn', illustrations ? `${listIllustrationTypes(illustrations).length} types` : 'not shipped']);
  checks.push(['media manifest', media ? true : 'warn', media ? `${listMediaTenants(media).length} tenants` : 'not shipped']);
  checks.push(['product catalog', products ? true : 'warn', products ? `${listProductCategories(products).length} categories` : 'not shipped']);
  const tokens = loadTokenIndex(c.root);
  checks.push(['token index', tokens ? true : 'warn', tokens ? `${tokens.length} tokens` : 'not shipped']);

  // Rows only when the project has opted in to ld-foundry (the package is not imported otherwise): whether the kit still
  // has the names the foundry's rules depend on.
  const {foundryChecks} = await import('./doctor-foundry.mjs');
  checks.push(...(await foundryChecks(projectRoot(flags))));

  // The advisory hook writes .ld/metrics.jsonl every turn. Reading it back here
  // answers the first question anyone asks when the kit "doesn't work": is the
  // hook firing at all? Unknowable otherwise — it is silent on every path.
  checks.push(...hookChecks(c.root));

  out('');
  let failed = 0;
  const w = Math.max(...checks.map((c2) => c2[0].length));
  for (const [name, ok, detail] of checks) {
    // `ok` is a boolean for a hard pass/fail, or the string 'warn' for an
    // informational gap that should not read as "ok" nor fail the run.
    if (ok === false) failed += 1;
    const label = ok === 'warn' ? 'warn' : ok ? 'ok  ' : 'FAIL';
    out(`  ${label}  ${name.padEnd(w)}  ${detail}`);
  }
  out('');
  return failed === 0 ? 0 : 1;
}

/**
 * Hook health, read back from its own local telemetry.
 *
 * Mostly informational — a project whose agent has not taken a turn yet has no
 * metrics, and that is normal, not broken. The one hard failure is dedupe not
 * engaging, because that silently makes every turn re-pay full cost.
 */
function hookChecks(root) {
  const {records: rec, errors: errs} = loadHookTelemetry(root);
  if (!rec) return [['hook telemetry', true, 'no turns recorded yet (.ld/metrics.jsonl absent)']];
  if (!rec.length) return [['hook telemetry', true, 'no turns recorded yet']];

  const rows = [];
  const injected = rec.filter((r) => r.chars > 0).length;
  const avgMs = Math.round(rec.reduce((a, r) => a + (r.ms || 0), 0) / rec.length);
  const chars = rec.reduce((a, r) => a + (r.chars || 0), 0);
  rows.push(['hook activity', true, `${rec.length} turn(s) · ${injected} injected · avg ${avgMs}ms · ${chars} chars`]);

  const skipped = rec.filter((r) => r.skipped);
  if (skipped.length) {
    rows.push(['hook skips', true, `${skipped.length} produced nothing — ${[...new Set(skipped.map((r) => r.skipped))].join(', ')}`]);
  }

  const deduped = rec.reduce(
    (a, r) => a + (r.deduped ? Object.values(r.deduped).reduce((x, y) => x + y, 0) : 0),
    0,
  );
  if (rec.length >= 3) {
    rows.push([
      'hook dedupe',
      deduped > 0,
      deduped > 0
        ? `${deduped} unit(s) suppressed as already-served`
        : 'NOT engaging — every turn is re-paying full cost',
    ]);
  }
  if (rec.some((r) => r.auto_session)) {
    rows.push(['hook session id', true, 'runtime sends no session_id — using the sticky auto-session']);
  }

  rows.push([
    'hook errors',
    errs.length === 0,
    errs.length ? `${errs.length} — last: ${errs[errs.length - 1].slice(0, 90)}` : 'none',
  ]);
  return rows;
}

// Minimal ANSI — no chalk/etc, this file stays dependency-free. NO_COLOR
// (https://no-color.org) and non-TTY output both fall back to plain text.
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint('1');
const dim = paint('2');
const cyan = paint('36');

/**
 * The menu's items, each run against the project `flags.root` names (the corpus `c` is already that project's), so
 * Doctor and Tokens read the same foundry switch as every other command. `promptLine(label)` asks for one line of input.
 * With the foundry on, Tokens says that a color gets a role question, and its example is a length. Async: design/ is
 * imported only when asked (the switch alone, which loads no package).
 */
export async function menuItems(c, flags, promptLine) {
  const scoped = {root: flags.root};
  // Browsing an asset command does NOT require a search term: it always
  // shows the bucket list first (so you can see what exists), then an empty
  // answer at each following prompt means "everything" rather than a dead
  // end — bucket blank -> search across all of them, query blank -> list the
  // whole bucket instead of filtering it. A search term is optional, not a
  // precondition, at every step.
  async function browseAsset(cmd) {
    cmd(c, [], scoped); // bare invocation: prints the bucket list
    const bucket = (await promptLine(`  ${cmd.bucketNoun} (blank = every ${cmd.bucketNoun}): `)).trim();
    const query = (await promptLine('  query (blank = list all): ')).trim();
    return cmd(c, [bucket, query].filter(Boolean), scoped);
  }
  const {foundryMode} = await import('./design/switch.mjs');
  const roles = foundryMode({root: projectRoot(flags)}).on;
  const tokens = roles
    ? {label: 'Tokens (value → token; a color gets a role question)', ask: '  value, e.g. "padding 16px": '}
    : {label: 'Tokens (value → token)', ask: '  value, e.g. "padding 16px" or "#0053e2": '};
  return [
    {label: 'List rules', run: () => cmdRule(c, [])},
    {label: 'Search', run: async () => cmdSearch(c, (await promptLine('  search: ')).split(/\s+/), scoped)},
    {label: 'Dry-run an ask', run: async () => cmdExplain(c, [await promptLine('  ask: ')], scoped)},
    {label: 'Icons', run: () => browseAsset(cmdIcons)},
    {label: 'Illustrations', run: () => browseAsset(cmdIllustrations)},
    {label: 'Media', run: () => browseAsset(cmdMedia)},
    {label: 'Products', run: () => browseAsset(cmdProducts)},
    {label: tokens.label, run: async () => cmdToken(c, [await promptLine(tokens.ask)], scoped)},
    {label: 'Doctor', run: () => cmdDoctor(c, [], scoped)},
    {label: 'Quit', quit: true},
  ];
}

/**
 * Interactive browser — humans only.
 *
 * The TTY check is the real gate. Env markers for agent runtimes are
 * version-dependent and unreliable, so they are an extra denial layer, never
 * the primary one: no TTY means no prompt, full stop.
 */
async function cmdMenu(c, _rest, flags = {}) {
  const interactive =
    process.stdin.isTTY &&
    process.stdout.isTTY &&
    !process.env.CI &&
    !process.env.LD_NON_INTERACTIVE;

  if (!interactive) {
    out('\nmenu needs a terminal. Non-interactive summary:\n');
    await cmdDoctor(c, [], {root: flags.root});
    out(`  ${INVOKE} explain "<ask>"     see what a given ask would retrieve`);
    out(`  ${INVOKE} rule                list rules`);
    out(`  ${INVOKE} icons|illustrations|media|products <query>   search assets, with a usage snippet`);
    out(`  ${INVOKE} token <prop> <value>   the token for a raw CSS value, e.g. token padding 16px`);
    out(`  ${INVOKE} token --check [paths]  verify every var(--ld-*) you wrote is a real token\n`);
    return 0;
  }

  const readline = await import('node:readline');
  const {createInterface} = await import('node:readline/promises');

  // A one-line prompt for the two actions that need free-text input. Raw
  // mode has to drop while this runs — readline's line editing (backspace,
  // history-free but still needs the terminal in cooked mode) conflicts with
  // it — then come back up for the arrow-key loop.
  async function promptLine(label) {
    process.stdin.setRawMode(false);
    const rl = createInterface({input: process.stdin, output: process.stdout});
    try {
      return (await rl.question(label)).trim();
    } finally {
      rl.close();
      process.stdin.setRawMode(true);
    }
  }

  const items = await menuItems(c, flags, promptLine);
  // 1-9 jump straight to an item; Quit keeps `q`.
  const hotkeyOf = (item, i) => (item.quit ? 'q' : i < 9 ? String(i + 1) : ' ');

  readline.emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdout.write('\x1b[?25l'); // hide cursor

  let selected = 0;
  let menuLines = 0;

  function draw() {
    if (menuLines > 0) process.stdout.write(`\x1b[${menuLines}A\x1b[0J`);
    const lines = [
      '',
      `${bold('Living Design — context engine')}`,
      dim('  1-9 jump    ↑/↓ move    enter select    q quit'),
      '',
      ...items.map((item, i) => {
        const on = i === selected;
        const marker = on ? cyan('❯') : ' ';
        const label = `${hotkeyOf(item, i)}  ${item.label}`;
        return `  ${marker} ${on ? bold(label) : label}`;
      }),
      '',
    ];
    process.stdout.write(lines.join('\n') + '\n');
    menuLines = lines.length;
  }

  function nextKey() {
    return new Promise((resolve) => process.stdin.once('keypress', (str, key) => resolve({str, key})));
  }

  try {
    draw();
    for (;;) {
      const {str, key} = await nextKey();
      if (key?.ctrl && key.name === 'c') break;
      if (str === 'q') break;
      if (key?.name === 'up') {
        selected = (selected - 1 + items.length) % items.length;
        draw();
      } else if (key?.name === 'down') {
        selected = (selected + 1) % items.length;
        draw();
      } else if (key?.name === 'return' || /^[1-9]$/.test(str ?? '')) {
        if (str && /^[1-9]$/.test(str)) {
          if (Number(str) > items.length - 1) continue; // past the last real item (Quit is `q`)
          selected = Number(str) - 1;
        }
        const item = items[selected];
        if (item.quit) break;
        menuLines = 0; // the action prints its own output; redraw fresh after it
        await item.run();
        draw();
      }
    }
  } finally {
    process.stdout.write('\x1b[?25h'); // restore cursor
    if (process.stdin.setRawMode) process.stdin.setRawMode(false);
    process.stdin.pause();
  }
  return 0;
}

export const HANDLERS = {
  context: cmdContext,
  search: cmdSearch,
  show: cmdShow,
  rule: cmdRule,
  utils: cmdUtils,
  icons: cmdIcons,
  illustrations: cmdIllustrations,
  media: cmdMedia,
  products: cmdProducts,
  token: cmdToken,
  answers: (_corpus, rest, flags) => cmdAnswers(rest, flags),
  foundry: (_corpus, rest, flags) => cmdFoundry(rest, flags),
  list: cmdList,
  explain: cmdExplain,
  doctor: cmdDoctor,
  menu: cmdMenu,
};

/**
 * Run one already-parsed invocation.
 *
 * Split out from main() so the published bin can reach the SAME handlers
 * through commander instead of reimplementing a subset of them, which is how
 * the two surfaces drifted in the first place. Takes parsed input rather than
 * argv because commander has already done that job by the time it calls here.
 *
 * @param {{command: string|null, rest?: string[], flags?: object}} invocation
 * @returns {Promise<number>} process exit code
 */
export async function dispatch({command, rest = [], flags = {}}) {
  const invalid = validateFlags(flags);
  if (invalid.length > 0) {
    for (const e of invalid) err(e);
    return 1;
  }

  const handler = HANDLERS[command];
  if (!handler) {
    err(`Unknown command: ${command}`);
    err(await usageFor(flags));
    return 1;
  }

  // Role mode (--for, --file, answer) reads a stylesheet and the themes, not the corpus: no corpus is opened for it.
  if (command === 'token' && !flags.check && wantsRole(flags, rest)) return cmdTokenRole(rest, flags);
  if (command === 'answers') return cmdAnswers(rest, flags);
  if (command === 'foundry') return cmdFoundry(rest, flags);

  const corpus = openCorpus(flags);
  if (!corpus) return 1;

  return (await handler(corpus, rest, flags)) ?? 0;
}

/**
 * The usage for the project `flags` names. With the foundry off, ld4-main's usage with one line before `Commands:` saying
 * which commands need it and the `foundry` row; on, the full usage. The switch alone, which loads no package.
 */
async function usageFor(flags) {
  const {foundryNote} = await import('./design/switch.mjs');
  return usage(undefined, {foundry: foundryNote(projectRoot(flags))});
}

async function main() {
  const {command, rest, flags, errors} = parseArgs(process.argv.slice(2));

  for (const e of errors) err(e);
  if (errors.length > 0) {
    err(await usageFor(flags));
    return 1;
  }

  // Bare invocation and `help` both print usage and exit 0. Never a prompt.
  if (!command || command === 'help' || flags.help) {
    out(await usageFor(flags));
    return 0;
  }

  return dispatch({command, rest, flags});
}

// Only when run as the program. Importing this module — which cli/ld-kit/program.ts
// does to reach `dispatch` — must not consume argv or exit.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main()
    .then((code) => {
      // exitCode, not exit(): process.exit() does not wait for a pending stdout
      // write to a PIPE to flush, and it truncated real output deterministically
      // once a response exceeded the pipe buffer (~8KB) — `search --json` with
      // enough results, a full `list --json`, `icons`/`illustrations`/`media`
      // with no filter. Setting exitCode and letting the event loop drain
      // naturally waits for the write to complete before the process exits.
      process.exitCode = code;
    })
    .catch((e) => {
      // A retrieval tool must not take down the caller's turn with a stack trace.
      err(`context engine error: ${e?.message ?? e}`);
      process.exitCode = 1;
    });
}
