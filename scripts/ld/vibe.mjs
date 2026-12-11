#!/usr/bin/env node
/**
 * Read-only preflight for Living Design source.
 *
 * This file is shared by the ld-kit repository and scaffolded projects. Keep it
 * dependency-free: it is copied into user projects as scripts/ld/vibe.mjs.
 *
 * Usage:
 *   node scripts/ld/vibe.mjs --all-source
 *   node scripts/ld/vibe.mjs --json <paths...>
 *   node scripts/ld/vibe.mjs --design <paths...>   (opt-in ld-foundry suggestions; advisory, see design/report.mjs)
 */

import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {extname, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const PROJECT_ROOT = resolve(process.cwd());
const SOURCE_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.tsx', '.ts', '.jsx', '.js']);
const DEFAULT_APP_SOURCE_PATHS = ['src/App.tsx', 'src/main.tsx', 'src/styles'];
const GENERATED_SOURCE_FILES = new Set(['src/living-design.css']);
export const MOTION_DECLARATION = /(?:^|[;{\s])(transition|animation)\s*:|@keyframes\b/i;

const RULES = {
  hex: 'hardcoded color; map it to an existing --ld-* token',
  px: 'raw pixel value in a tokenized visual property; use an existing --ld-* token',
  italic: 'italic type is not part of the sanctioned type system',
  externalIcon: 'external icon library; use the Living Design icon source',
  placeholderImage: 'placeholder image service; use an approved local asset or neutral placeholder',
  emoji: 'emoji in source; use an approved icon or text alternative',
  motion: 'motion without a prefers-reduced-motion branch',
  zIndex: 'raw positive z-index; use the appropriate stacking token',
};

function relativePath(filePath) {
  return (relative(PROJECT_ROOT, filePath) || filePath).replaceAll('\\', '/');
}

function lineAndColumn(source, index) {
  const before = source.slice(0, index);
  const line = before.split('\n').length;
  const lastNewline = before.lastIndexOf('\n');
  return {line, column: index - lastNewline};
}

function lineContaining(source, index) {
  const lineStart = source.lastIndexOf('\n', index) + 1;
  const lineEnd = source.indexOf('\n', index);
  return source.slice(lineStart, lineEnd < 0 ? source.length : lineEnd);
}

function violation(file, source, index, rule, detail = RULES[rule]) {
  const {line, column} = lineAndColumn(source, index);
  return {file: relativePath(file), line, column, rule, detail};
}

/** Index of the `)` that closes the `(` at `open`, or -1 when it never closes. */
function closingParen(source, open) {
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '(') depth += 1;
    else if (source[index] === ')' && --depth === 0) return index;
  }
  return -1;
}

/**
 * True when the value at `index` sits in the fallback of a `var(--ld-*, …)` or
 * `var(--wcp-*, …)` that encloses it. A `var()` that closes before the value, for
 * example one in an earlier declaration, does not count.
 */
function isVarFallback(source, index) {
  for (let start = source.lastIndexOf('var(', index); start >= 0; start = source.lastIndexOf('var(', start - 1)) {
    const open = start + 'var'.length;
    if (closingParen(source, open) < index) continue;

    const comma = source.slice(open, index).search(/,/);
    if (comma >= 0 && /^var\(\s*--(?:ld|wcp)-[^,)]*,/i.test(source.slice(start, open + comma + 1))) return true;
    if (start === 0) break;
  }
  return false;
}

function isUrlFragment(source, index) {
  const start = source.lastIndexOf('url(', index);
  const end = source.indexOf(')', index);
  return start >= 0 && end >= index && !source.slice(start, index).includes(';');
}

function scanHex(source, file) {
  const violations = [];
  const pattern = /#[0-9a-f]{3,8}\b/gi;
  for (const match of source.matchAll(pattern)) {
    if (isUrlFragment(source, match.index) || isVarFallback(source, match.index)) continue;
    violations.push(violation(file, source, match.index, 'hex', `${RULES.hex}: ${match[0]}`));
  }
  return violations;
}

function scanRawPixels(source, file) {
  const violations = [];
  const declaration = /\b(?:padding|padding-(?:block|inline|top|right|bottom|left)|margin|margin-(?:block|inline|top|right|bottom|left)|gap|font-size|line-height|letter-spacing|border-radius|width|height|min-width|min-height|max-width|max-height)\s*:[^;{}\n]*/gi;
  const pixels = /\b\d+(?:\.\d+)?px\b/gi;

  for (const declarationMatch of source.matchAll(declaration)) {
    const value = declarationMatch[0];
    if (/@(?:media|container)\b/i.test(lineContaining(source, declarationMatch.index))) continue;

    for (const pixelMatch of value.matchAll(pixels)) {
      const index = declarationMatch.index + pixelMatch.index;
      if (/^0(?:\.0+)?px$/i.test(pixelMatch[0])) continue;
      if (isVarFallback(source, index)) continue;
      if (/ld-exception:\s*EX-\d+/i.test(lineContaining(source, index))) continue;

      violations.push(violation(file, source, index, 'px', `${RULES.px}: ${pixelMatch[0]}`));
    }
  }
  return violations;
}

function scanPattern(source, file, pattern, rule, detail = RULES[rule]) {
  return [...source.matchAll(pattern)].map((match) => violation(file, source, match.index, rule, detail));
}

function scanMotion(source, file) {
  const index = source.search(MOTION_DECLARATION);
  if (index < 0 || /prefers-reduced-motion\s*:\s*reduce/i.test(source)) return [];
  return [violation(file, source, index, 'motion')];
}

function collectFiles(pathValue, output = [], options = {}) {
  const absolute = resolve(PROJECT_ROOT, pathValue);
  if (!existsSync(absolute)) return output;

  const stat = statSync(absolute);
  if (stat.isFile()) {
    if (options.ignoreGenerated && GENERATED_SOURCE_FILES.has(relativePath(absolute))) return output;
    if (SOURCE_EXTENSIONS.has(extname(absolute))) output.push(absolute);
    return output;
  }

  for (const entry of readdirSync(absolute, {withFileTypes: true})) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    collectFiles(resolve(absolute, entry.name), output, options);
  }
  return output;
}

function parseArgs(argv) {
  const paths = [];
  let allSource = false;
  let json = false;
  let design = false;

  for (const argument of argv) {
    if (argument === '--all-source') {
      allSource = true;
    } else if (argument === '--json') {
      json = true;
    } else if (argument === '--design') {
      design = true;
    } else if (!argument.startsWith('--')) {
      paths.push(argument);
    }
  }

  return {allSource, json, design, paths};
}

function readProjectFile(path) {
  const absolute = resolve(PROJECT_ROOT, path);
  return existsSync(absolute) && statSync(absolute).isFile() ? readFileSync(absolute, 'utf8') : null;
}

function resolveCandidatePaths(paths, allSource) {
  if (paths.length > 0) return paths;
  if (allSource) return DEFAULT_APP_SOURCE_PATHS;
  return [];
}

function collectUniqueFiles(candidatePaths, options) {
  const files = candidatePaths.flatMap((pathValue) => collectFiles(pathValue, [], options));
  return [...new Set(files)];
}

export function checkSource(file, source) {
  return [
    ...scanHex(source, file),
    ...scanRawPixels(source, file),
    ...scanPattern(source, file, /font-style\s*:\s*italic\b|fontStyle\s*:\s*['"]italic['"]/gi, 'italic'),
    ...scanPattern(
      source,
      file,
      /(?:from\s+|require\s*\(\s*)['"](?:react-icons|lucide-react|heroicons|@heroicons|@fortawesome|@mui\/icons)[^'"]*['"]/gi,
      'externalIcon',
    ),
    ...scanPattern(source, file, /(?:via\.placeholder\.com|picsum\.photos|source\.unsplash\.com|unsplash\.com)/gi, 'placeholderImage'),
    ...scanPattern(source, file, /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, 'emoji'),
    ...scanPattern(source, file, /\bz-index\s*:\s*(?!var\()[1-9]\d*(?:\.\d+)?\s*;?/gi, 'zIndex'),
    ...scanMotion(source, file),
  ];
}

export function scanFiles(files) {
  return files.flatMap((file) => checkSource(file, readFileSync(file, 'utf8')));
}

function pluralize(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * @param {string[]} argv
 * @param {{filterViolations?: (violations: object[]) => object[], design?: {designReport: Function, renderDesignReport: Function}}} [options]
 *   filterViolations: optional post-scan filter, e.g. to report only violations on lines a PR added.
 *   design: the loaded design/report.mjs module; `--design` reports only when it is given.
 *   root: the project root the design report reads themes from (default: the cwd).
 */
export function main(argv, {filterViolations = (items) => items, design = null, root = PROJECT_ROOT} = {}) {
  const {allSource, json, design: wantsDesign, paths} = parseArgs(argv);
  const candidatePaths = resolveCandidatePaths(paths, allSource);
  const files = collectUniqueFiles(candidatePaths, {ignoreGenerated: allSource});
  const violations = filterViolations(scanFiles(files));
  const result = {filesScanned: files.map(relativePath), violations};
  // Advisory: the design report is printed (and put in the JSON) but never changes the exit code.
  const designResult = wantsDesign && design ? design.designReport(result.filesScanned, readProjectFile, {root}) : null;
  if (designResult) result.design = designResult;

  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (files.length === 0) {
    console.log('No source files to scan. Pass paths or use --all-source.');
  } else if (violations.length === 0) {
    console.log(`✓ vibe contract clean (${pluralize(files.length, 'source file')})`);
  } else {
    console.error(`\n✗ ${pluralize(violations.length, 'vibe contract violation')}:\n`);
    for (const item of violations) {
      console.error(`  ${item.file}:${item.line}:${item.column} [${item.rule}] ${item.detail}`);
    }
    console.error(
      '\nFix the source, or for a raw px value add an approved `ld-exception: EX-<id>` marker on the same line ' +
        '(see .wibey/skills/ld-kit-vibe-coding/references/exception-record.md).',
    );
  }
  if (designResult && !json) console.log(['', ...design.renderDesignReport(designResult)].join('\n'));

  return violations.length === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  // Loaded only on request: the default run never imports the @walmart/ld-foundry package. The project whose switch and
  // themes `--design` reads is the one every entry point resolves (LD_PROJECT_DIR, else the nearest package.json above
  // the cwd), so a run from a subdirectory reads the project's `.ld/config.json`; the paths scanned stay relative to the cwd.
  const designRoot = argv.includes('--design') ? (await import('./design/switch.mjs')).projectRoot() : null;
  if (designRoot) (await import('./design/switch.mjs')).useProject(designRoot);
  const design = designRoot ? await import('./design/report.mjs') : null;
  process.exit(main(argv, {design, root: designRoot ?? PROJECT_ROOT}));
}
