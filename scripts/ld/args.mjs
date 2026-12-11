/**
 * cli/ld/args.mjs — dependency-free argv parsing.
 *
 * The engine ships into user projects, so it cannot depend on commander (or
 * anything else). COMMANDS and FLAGS are the single spec: this parser reads
 * them, and the published bin's commander adapter (cli/ld-kit/program.ts) registers
 * from them, so the two invocation paths cannot drift apart.
 * cli/ld-kit/program.test.ts asserts that correspondence.
 *
 * That claim used to be aspirational. It was written here while the bin was in
 * fact a hand-written Commander program exposing four commands — `init`, plus
 * reimplementations of `list`/`search`/`show` — against an engine that had
 * thirteen. An agent following the rule files hit `products` and `doctor` on a
 * surface that did not have them. Hence the drift guard: a comment cannot keep
 * two command tables in step, only a test can.
 *
 * Ships verbatim into generated projects as scripts/ld/args.mjs.
 */

/** value: 'string' | 'number' | 'boolean' */
export const FLAGS = {
  budget: {value: 'number', help: 'Token budget for `context` (default 6000)'},
  limit: {value: 'number', help: 'Max results per list for `search` and `token`'},
  only: {value: 'string', help: 'Restrict `search` to: rules | components (components includes patterns, hooks, utilities)'},
  category: {value: 'string', help: 'Restrict to one category: components | patterns | utils'},
  grep: {value: 'string', help: 'Filter `list` by substring on name or intent'},
  root: {value: 'string', help: 'Project root override (else auto-detected)'},
  json: {value: 'boolean', help: 'Machine-readable output'},
  scores: {value: 'boolean', help: 'Show ranking scores (`explain`)'},
  check: {value: 'boolean', help: '`token --check [paths…]`: flag var(--ld-*) names that are not real tokens (default: src)'},
  for: {value: 'string', help: '`token --for <file>:<line>`: the token the foundry chooses, by role, for the declaration on that line (`<file>:<line>:<col>`, as `--check` prints it, works too)'},
  file: {value: 'string', help: '`token --file <css> --selector <s> --property <p>`: the same for a rule that may not exist yet'},
  selector: {value: 'string', whole: true, help: 'With `token --file`: the rule\'s selector, e.g. ".ld-badge-outline:hover"'},
  property: {value: 'string', whole: true, customProperty: true, help: 'With `token --file` (or `--for`): the CSS property, e.g. color'},
  byValue: {value: 'boolean', help: '`token "<color>"`: rank tokens by value, as before (a color is otherwise chosen by role)'},
  kind: {value: 'string', help: '`token answer <id> --kind <k>`: the answer to a kind question (brand, action, info, positive, negative, warning, spark, neutral, structural)'},
  use: {value: 'string', help: '`token answer <id> --use <u>`: the answer to a text-use question'},
  family: {value: 'string', help: '`token answer <id> --family <f>`: the answer to a token-family question'},
  part: {value: 'string', help: '`token answer <id> --part <p>`: the answer to a part question (text, fill, border, icon, …)'},
  since: {value: 'string', help: '`answers --since <ref>`: only the color decisions made or changed since that commit (e.g. origin/main)'},
  md: {value: 'boolean', help: '`answers --md`: a Markdown table, ready for a pull request'},
  help: {value: 'boolean', help: 'Show usage'},
};

/**
 * Worded once for both CLIs: `ld help` here, and the contributor CLI's help (scripts/ldcontributor/commands.mjs, which
 * reaches them through scripts/ldcontributor/engine.mjs). Neither names its own invocation, so the two say the same.
 */
export const TOKEN_SUMMARY = 'Find the Living Design token for a raw value instead of hardcoding it (`token padding 16px`), choose a color token by role (`token --for <file>:<line>`), or check a --ld-* name';
export const ANSWERS_SUMMARY = 'The color decisions in .ld/answers.json: who answered (user / agent), how sure, and what changed — `answers --since origin/main --md` for a pull request';
/** The exit codes of role mode and its subcommands, one aligned block. */
export const ROLE_EXIT_CODES = Object.freeze([
  '  role mode              0 token, 1 usage error (stderr), 2 gap, 3 question, 4 not run, 5 bad target, 6 not a color',
  '                         (--for, --file; 4 also when the run itself failed; --json prints the bare ChooseResult,',
  '                         whose `status` and `exit` are the answer)',
  '  token answer <id> ["<the user\'s words>"]',
  '                         0 recorded, 1 usage error, 4 store not written, 5 refused',
  '  token ask <id…>        0 picker input printed (AskUserQuestion JSON), 1 usage error, 4 picker off, 5 no question open here',
  '  token rule             0 how color questions (ASK q-…) are asked, for a host where no hook says it',
]);
/** What the by-value lookup prints with the foundry on and off. */
export const BY_VALUE_NOTE = Object.freeze([
  'Color tokens listed by value with the foundry on (--by-value, a name search or a property\'s family, or an ld-foundry that',
  'is not usable) are marked "by value, not a role choice" on stdout. With the foundry off the lookup is unmarked, as before.',
]);

/** The `foundry` row with the foundry off: its picker and messages subcommands need it on. */
const FOUNDRY_SUMMARY_OFF = 'Turn ld-foundry (role-based color choice and the design check) on or off for this project, or show which: `foundry on|off|status`';

/**
 * With the foundry off, the help is ld4-main's plus the foundry note and the `foundry` row: these rows and flags are left
 * out (`answers` still runs off; ld4-main's help did not list it), and the `token` row is ld4-main's wording.
 */
const OFF_HELP = Object.freeze({
  token: 'Find the token for a raw value instead of hardcoding it — `token padding 16px`, `token #0053e2`',
  foundry: FOUNDRY_SUMMARY_OFF,
  commands: Object.freeze(['answers']),
  flags: Object.freeze(['for', 'file', 'selector', 'property', 'byValue', 'kind', 'use', 'family', 'part', 'since', 'md']),
});

/** Categories `--category` accepts, in the order `list` prints them. */
export const CATEGORIES = ['components', 'patterns', 'utils', 'other'];

export const COMMANDS = {
  context: 'Assemble the rules + APIs that bear on one ask (the main entry point)',
  search: 'Ranked search over rule sections and components, patterns, hooks, utilities (not icons/media/products)',
  show: 'Full API for one component, hook or utility',
  rule: 'Print one rule section, or a whole rule',
  utils: 'List the runtime utilities available in this project',
  icons: 'List or search icon names by font (or theme name) — with a usage snippet',
  illustrations: 'List or search illustration names by type — with a usage snippet',
  media: 'List or search brand media asset names by tenant — with a usage snippet',
  products: 'List or search catalog products by category — with a usage snippet',
  token: TOKEN_SUMMARY,
  answers: ANSWERS_SUMMARY,
  foundry: `${FOUNDRY_SUMMARY_OFF}; with it on, \`foundry picker on|off\` and \`foundry messages declarative|verbose\``,
  list: 'List every component, pattern, hook and utility',
  explain: 'Dry-run: what would `context` retrieve, and at what score',
  doctor: 'Self-check — corpus, latency, config',
  menu: 'Interactive browser (humans; requires a TTY)',
  help: 'Show usage',
};

/** Aliases callers reach for. `ctx` is the one worth typing. */
const ALIASES = {
  ctx: 'context',
  find: 'search',
  doc: 'show',
  rules: 'rule',
  tokens: 'token',
  'find-token': 'token',
  '--help': 'help',
  '-h': 'help',
};

/**
 * @param {string[]} argv process.argv.slice(2)
 * @returns {{command: string|null, rest: string[], flags: object, errors: string[]}}
 */
export function parseArgs(argv) {
  const flags = {};
  const rest = [];
  const errors = [];
  let command = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--') {
      rest.push(...argv.slice(i + 1));
      break;
    }

    // `token --ld-primitive-…` is a token name to look up, not an option.
    if (arg.startsWith('--') && !arg.startsWith('--ld-')) {
      const [rawName, firstValue] = arg.slice(2).split('=');
      const name = rawName.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const spec = FLAGS[name];
      if (!spec) {
        errors.push(`Unknown option: --${rawName}`);
        continue;
      }
      // A selector or property keeps every `=` after the first (`--selector=.btn[type=submit]`); the older flags read as they always have.
      const inlineValue = spec.whole && firstValue !== undefined ? arg.slice(arg.indexOf('=') + 1) : firstValue;
      if (spec.value === 'boolean') {
        flags[name] = inlineValue === undefined ? true : inlineValue !== 'false';
        continue;
      }
      const value = inlineValue ?? argv[++i];
      // `--property --card-bg` names a custom property; a value spelled like an option of this CLI is still refused.
      const customProperty = spec.customProperty && /^--[\w-]+$/.test(value ?? '') && !FLAGS[value.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
      if (value === undefined || (value.startsWith('--') && !customProperty)) {
        errors.push(`--${rawName} needs a value`);
        continue;
      }
      if (spec.value === 'number') {
        const n = Number.parseInt(value, 10);
        if (!Number.isFinite(n) || n < 1) {
          errors.push(`--${rawName} must be a positive integer`);
          continue;
        }
        flags[name] = n;
      } else {
        flags[name] = value;
      }
      continue;
    }

    if (arg.startsWith('-') && arg.length > 1 && !command) {
      const mapped = ALIASES[arg];
      if (mapped) {
        command = mapped;
        continue;
      }
      errors.push(`Unknown option: ${arg}`);
      continue;
    }

    if (command === null) {
      command = ALIASES[arg] ?? arg;
    } else {
      rest.push(arg);
    }
  }

  errors.push(...validateFlags(flags));

  return {command, rest, flags, errors};
}

/**
 * Checks that belong to the FLAGS spec rather than to one parser.
 *
 * Shared so the commander adapter, which never runs parseArgs, rejects the
 * same values with the same wording instead of passing a bad `--only` through
 * to a silently empty result.
 *
 * @param {Record<string, unknown>} flags
 * @returns {string[]}
 */
export function validateFlags(flags) {
  const errors = [];
  if (flags.only && !['rules', 'components'].includes(flags.only)) {
    errors.push('--only must be "rules" or "components"');
  }
  if (flags.category && !CATEGORIES.includes(String(flags.category).toLowerCase())) {
    errors.push(`--category must be one of: ${CATEGORIES.join(' | ')}`);
  }
  return errors;
}

/**
 * @param {string} [invoke] how the CLI is run, for the examples
 * @param {{foundry?: string|null}} [opts] `foundry`: the line saying the foundry is off and what needs it
 *   (design/switch.mjs foundryNote), printed on its own line before `Commands:`. Given, the foundry is off and the rest is
 *   ld4-main's help plus the `foundry` row (OFF_HELP); null or absent (on), the full help and no note.
 */
export function usage(invoke = 'node scripts/ld/cli.mjs', {foundry = null} = {}) {
  const on = !foundry;
  const lines = [
    '',
    'Living Design context engine',
    '',
    `  ${invoke} context "<your ask>"      the one command worth running first`,
    '',
    ...(on ? [] : [foundry, '']),
    'Commands:',
  ];
  const commands = Object.entries(on ? COMMANDS : {...COMMANDS, token: OFF_HELP.token, foundry: OFF_HELP.foundry})
    .filter(([name]) => on || !OFF_HELP.commands.includes(name));
  const w = Math.max(...commands.map(([c]) => c.length));
  for (const [name, help] of commands) {
    lines.push(`  ${name.padEnd(w)}  ${help}`);
  }
  lines.push('', 'Options:');
  const spelled = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const flags = Object.entries(FLAGS).filter(([name]) => on || !OFF_HELP.flags.includes(name));
  const fw = Math.max(...flags.map(([f]) => spelled(f).length));
  for (const [name, spec] of flags) {
    lines.push(`  --${spelled(name).padEnd(fw)}  ${spec.help}`);
  }
  lines.push(
    '',
    'Examples:',
    `  ${invoke} context "build a PDP with product cards"`,
    `  ${invoke} search bottom drawer`,
    `  ${invoke} show ProductService`,
    `  ${invoke} rule a11y#forms`,
    on ? `  ${invoke} token "padding: 16px; border-radius: 8px"` : `  ${invoke} token "padding: 16px; border-radius: 8px; color: #2e2f32"`,
    ...(on ? [`  ${invoke} token --for src/App.css:12        (the token for a color, chosen by role)`] : []),
    `  ${invoke} token --check src/components/MyCard        (verify every var(--ld-*) you wrote)`,
    ...(on ? [
      `  ${invoke} answers --since origin/main --md        (the color decisions in this branch, for its pull request)`,
      '',
      'Exit codes of `token`:',
      '  value or name lookup   0 answered (a TOKEN GAP is an answer), 1 a --ld-* name is not a token or a usage error,',
      '                         3 a color value left as a question for the user (which role?)',
      ...ROLE_EXIT_CODES,
      '',
      ...BY_VALUE_NOTE,
    ] : []),
    '',
    'The path above works from ANY working directory — the engine resolves its',
    'own project from its own location, so an absolute path is always safe:',
    `  node /abs/path/to/project/scripts/ld/cli.mjs context "<ask>"`,
    '',
  );
  return lines.join('\n');
}
