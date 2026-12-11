/**
 * A selector-aware reader of flat component stylesheets: each style rule with
 * its selector, its enclosing @media/@supports/@container chain, and its
 * declarations with positions. ld-foundry needs the selector (state, part and
 * role come from it) and the sibling rules; the line scanners in vibe.mjs
 * drop both.
 *
 * Scope: ld-kit's hand-written CSS. Grouping at-rules nest (@media, @supports,
 * @container, @layer, @starting-style); @keyframes, @property, @font-face and
 * the other descriptor blocks hold no style rules and are skipped. CSS nesting
 * (`&`), SCSS, `@scope` (it changes what a selector means) and any other
 * at-rule block that holds style rules are not read, and `unsupportedConstructs`
 * / `unsupportedSelector` say so rather than let a caller trust rules read
 * wrongly (the kit uses none of them). Comments are ignored (they are not part
 * of a selector or a value) and every position stays true to the original text.
 */

const GROUPING = /^@(?:media|supports|container|layer|document|starting-style)\b/i;
// At-rule blocks that hold descriptors or keyframes, never style rules.
const DESCRIPTOR_BLOCK = /^@(?:-\w+-)?(?:font-face|keyframes|property|page|counter-style|font-feature-values|font-palette-values|view-transition|position-try|color-profile)\b/i;

/**
 * Text with comments blanked, and the structural characters inside strings (braces, `;`, parentheses)
 * unable to confuse the scanner; same length. `keepStrings` leaves string contents as written (comments
 * are still blanked): the text a selector or a value is read from.
 */
function mask(text, keepStrings = false) {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop - 1;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      // Keep quotes and length; neutralise structural characters inside the string.
      const body = text.slice(i + 1, j);
      out += c + (keepStrings ? body : body.replace(/[{};()]/g, '_')) + (text[j] === c ? c : '');
      i = text[j] === c ? j : j - 1;
    } else out += c;
  }
  return out;
}

/** `index → {line, col}` (1-based) for `text`. */
export function locator(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') starts.push(i + 1);
  return (index) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid; else hi = mid - 1;
    }
    return {line: lo + 1, col: index - starts[lo] + 1};
  };
}

/** Index of the `}` closing the block opened at `open`, or the text end. */
function blockEnd(masked, open) {
  let depth = 0;
  for (let i = open; i < masked.length; i += 1) {
    if (masked[i] === '{') depth += 1;
    else if (masked[i] === '}' && --depth === 0) return i;
  }
  return masked.length;
}

const IMPORTANT = /\s*!\s*important\s*$/i;

/** Declarations of a rule body: `prop: value` split on top-level `;`. `text` has comments blanked; `masked` has strings neutralised too. */
function declarations(text, masked, from, to, at) {
  const out = [];
  let start = from;
  let depth = 0;
  for (let i = from; i <= to; i += 1) {
    const c = masked[i];
    if (c === '(') depth += 1;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (i < to && !(c === ';' && depth === 0)) continue;
    const raw = masked.slice(start, i);
    const colon = raw.indexOf(':');
    if (colon > 0) {
      const lead = raw.length - raw.trimStart().length;
      // Custom property names are case-sensitive (`--Brand` and `--brand` differ); every other property is not.
      const name = raw.slice(0, colon).trim();
      const property = name.startsWith('--') ? name : name.toLowerCase();
      const valueRaw = raw.slice(colon + 1);
      const valueLead = valueRaw.length - valueRaw.trimStart().length;
      const valueIndex = start + colon + 1 + valueLead;
      const written = text.slice(valueIndex, valueIndex + valueRaw.trim().length);
      const important = IMPORTANT.test(written);
      const value = written.replace(IMPORTANT, '').trim();
      if (property && value && /^[-a-z]/i.test(property)) {
        out.push({property, value, important, index: start + lead, valueIndex, ...at(start + lead)});
      }
    }
    start = i + 1;
  }
  return out;
}

// SCSS-only syntax that CSS does not have: line comments, variables, directives, interpolation, placeholders.
// Each entry is [pattern, what it is]; group 1 is the text before the construct.
const SCSS_SYNTAX = [
  [/(^|[;{}\s])\/\/[^\n]*/m, 'a // line comment'],
  [/(^|[;{}\s])\$[\w-]+\s*:/m, 'a $variable'],
  [/(^|[;{}\s])@(?:mixin|include|use|forward|extend|function|return|if|else|each|for|while|debug|warn|error|content)\b/m, 'an SCSS directive'],
  [/()#\{/, '#{} interpolation'],
  [/(^|[;{}\s])%[\w-]+\s*[{,]/m, 'a %placeholder selector'],
];

/** `masked` with the text inside quotes blanked, so a string can never read as syntax. */
const withoutStrings = (masked) => masked.replace(/"[^"\n]*"|'[^'\n]*'/g, (s) => s[0] + ' '.repeat(Math.max(0, s.length - 2)) + s[s.length - 1]);

/** `code` with the inside of an unquoted `url(...)` blanked: `url( //cdn.test/a.png)` is not a line comment. */
const blankUrls = (code) => code.replace(/\burl\(([^)]*)\)/gi, (m, body) => `url(${body.replace(/[^\n]/g, ' ')})`);

/**
 * What the reader above does not understand, so a caller can say "unsupported
 * construct" instead of reading wrong rules: CSS nesting (a block inside a style
 * rule, or `&`), SCSS syntax, and an at-rule block that holds style rules but is
 * neither a group the reader walks nor a descriptor block (`@scope`). At most one
 * entry per kind, with the first line it occurs on. Selector lists inside `:is()`
 * and friends are per rule: see `unsupportedSelector`.
 * @param {string} text
 * @returns {{kind: 'nesting'|'scss'|'at-rule', line: number, detail: string}[]}
 */
export function unsupportedConstructs(text) {
  const code = blankUrls(withoutStrings(mask(text)));
  const at = locator(text);
  const found = [];
  const note = (kind, index, detail) => { if (!found.some((f) => f.kind === kind)) found.push({kind, line: at(index).line, detail}); };
  for (const [re, detail] of SCSS_SYNTAX) {
    const m = re.exec(code);
    if (m) note('scss', m.index + m[1].length, `${detail} is SCSS, not CSS`);
  }
  const scan = (from, to) => {
    let start = from;
    for (let i = from; i < to; i += 1) {
      const c = code[i];
      if (c === ';' || c === '}') { start = i + 1; continue; }
      if (c !== '{') continue;
      const prelude = code.slice(start, i).trim();
      const end = blockEnd(code, i);
      if (prelude.startsWith('@')) {
        if (GROUPING.test(prelude)) scan(i + 1, end);
        else if (!DESCRIPTOR_BLOCK.test(prelude)) {
          // Neither read as a group nor a descriptor block: if it holds style rules they would be dropped silently.
          const inner = code.indexOf('{', i + 1);
          const lead = code.slice(start, i).length - code.slice(start, i).trimStart().length;
          if (inner !== -1 && inner < end) note('at-rule', start + lead, `${/^@[\w-]+/.exec(prelude)[0]} holds style rules, which ld token does not read`);
        }
      } else if (prelude) {
        const inner = code.indexOf('{', i + 1);
        if (inner !== -1 && inner < end) note('nesting', inner, 'a rule nested inside a rule is CSS nesting');
        else if (prelude.includes('&')) note('nesting', start, 'the nesting selector & is CSS nesting');
      }
      i = end;
      start = end + 1;
    }
  };
  scan(0, code.length);
  return found;
}

// Functional pseudo-classes whose argument is a selector list.
const LIST_PSEUDO = /:(?:is|where|not|has|matches|-webkit-any|-moz-any)\(/gi;

/**
 * Why a selector cannot be read, or null: a selector list inside `:is()`, `:where()`,
 * `:not()` or `:has()` (`:is(.a, .b):hover`) stands for several selectors, and the
 * foundry reads one.
 * @param {string} selector
 * @returns {string|null}
 */
export function unsupportedSelector(selector) {
  for (const m of String(selector).matchAll(LIST_PSEUDO)) {
    let depth = 1;
    for (let i = m.index + m[0].length; i < selector.length && depth > 0; i += 1) {
      const c = selector[i];
      if (c === '(') depth += 1;
      else if (c === ')') depth -= 1;
      else if (c === ',' && depth === 1) return `${m[0]}…) holds a selector list, which stands for several selectors`;
    }
  }
  return null;
}

/**
 * @typedef {{property: string, value: string, important: boolean, index: number, valueIndex: number, line: number, col: number}} Decl
 * @typedef {{selector: string, media: string|null, index: number, line: number, col: number, declarations: Decl[]}} Rule
 * @param {string} source
 * @returns {Rule[]} style rules in source order
 */
export function cssRules(source) {
  const masked = mask(source);
  // The text selectors and values are read from: comments blanked, strings as written. Same length as `source`.
  const text = mask(source, true);
  const at = locator(source);
  const rules = [];
  const walk = (from, to, chain) => {
    let start = from;
    for (let i = from; i < to; i += 1) {
      const c = masked[i];
      if (c === ';' || c === '}') { start = i + 1; continue; }
      if (c !== '{') continue;
      const prelude = masked.slice(start, i).trim();
      const preludeIndex = start + (masked.slice(start, i).length - masked.slice(start, i).trimStart().length);
      const end = blockEnd(masked, i);
      if (prelude.startsWith('@')) {
        if (GROUPING.test(prelude)) walk(i + 1, end, [...chain, text.slice(preludeIndex, preludeIndex + prelude.length).replace(/\s+/g, ' ')]);
      } else if (prelude) {
        rules.push({
          selector: text.slice(preludeIndex, preludeIndex + prelude.length).replace(/\s+/g, ' '),
          media: chain.length ? chain.join(' ') : null,
          index: preludeIndex,
          ...at(preludeIndex),
          declarations: declarations(text, masked, i + 1, end, at),
        });
      }
      i = end;
      start = end + 1;
    }
  };
  walk(0, masked.length, []);
  return rules;
}
