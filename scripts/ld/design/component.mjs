/**
 * Which kit component a stylesheet may send to the foundry.
 *
 * `src/components/<Name>/` and `src/patterns/<Name>/` in an app are the app's own code, whatever the folder is called:
 * sending `Name` would make the foundry inherit the kit component's family (an app's own Button would get the kit
 * Button's action tokens). So `<Name>` is sent only when a script beside the stylesheet (its own folder, or the
 * component's top folder) imports `<Name>` by name from `@walmart/ld-kit` or one of its subpaths. A namespace import
 * (`LD.Button`), a re-export or an import from a relative path is not detected: those send nothing, which only costs
 * the inherited family.
 *
 * Used by every app-facing caller of `choose`/`prescribe` (`ld token` role mode and the app Stop pass), so the same
 * declaration gets the same question id and the same suggestions from both.
 */

import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';

/** The package a kit component is imported from; a subpath (`/store`) counts. */
export const KIT_PACKAGE = '@walmart/ld-kit';

const SCRIPT = /\.(?:tsx|jsx|ts|js|mjs)$/;
const DECLARATION_FILE = /\.d\.ts$/;
const COMPONENT_DIR = /^src\/(?:components|patterns)\/([^/]+)\//;

const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
const IMPORT_FROM = /\bimport\s+(type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;

/** True when `source` imports the value `name` from the kit package: `{Name}`, `{Name as X}`, `{x, Name}`; not `import type`, not `{type Name}`. */
export function importsKitComponent(source, name) {
  for (const m of stripComments(source).matchAll(IMPORT_FROM)) {
    const [, typeOnly, specifiers, from] = m;
    if (typeOnly || (from !== KIT_PACKAGE && !from.startsWith(`${KIT_PACKAGE}/`))) continue;
    for (const spec of specifiers.split(',')) {
      const words = spec.trim().split(/\s+/);
      if (words[0] === 'type') continue;
      if (words[0] === name) return true;
    }
  }
  return false;
}

/** True when `root` is the ld-kit repository itself, where `src/components/<Name>/` is the kit's own component. */
export function isKitRepo(root) {
  try {
    return JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))?.name === KIT_PACKAGE;
  } catch {
    return false;
  }
}

/**
 * The component `file` sends to the foundry: in the ld-kit repo, its folder name; in an app, `kitComponentFor`.
 * @param {string} root project root
 * @param {string} file project-relative, `/`
 * @returns {string|null}
 */
export function componentFor(root, file) {
  return isKitRepo(root) ? (COMPONENT_DIR.exec(file)?.[1] ?? null) : kitComponentFor(root, file);
}

/**
 * The kit component an app stylesheet may send to the foundry, else null.
 * @param {string} root project root
 * @param {string} file project-relative, `/`
 * @returns {string|null}
 */
export function kitComponentFor(root, file) {
  const name = COMPONENT_DIR.exec(file)?.[1];
  if (!name) return null;
  const dirs = new Set([path.posix.dirname(file), file.split('/').slice(0, 3).join('/')]);
  for (const dir of dirs) {
    let entries;
    try {
      entries = readdirSync(path.join(root, dir), {withFileTypes: true});
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isFile() || !SCRIPT.test(e.name) || DECLARATION_FILE.test(e.name)) continue;
      try {
        if (importsKitComponent(readFileSync(path.join(root, dir, e.name), 'utf8'), name)) return name;
      } catch {
        // unreadable: not an import
      }
    }
  }
  return null;
}
