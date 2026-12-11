/**
 * Reading a project's files for the design engine, the same way in the ld-kit repo and in a scaffolded app.
 *
 * The theme stylesheets (`src/themes/*.css`), the motion tokens (`src/motion/*`) and the component registry
 * (`components.json`) are in the ld-kit repo; an app has none of its own, because the kit package ships them under
 * `living-design/`. Such a path therefore falls back to the installed kit,
 * found the way Node finds a package: `node_modules/@walmart/ld-kit` in the project or any directory above it (a
 * workspace hoists it to the root). Every caller that builds theme data (`ld token` role mode, `vibe --design`, the
 * app Stop pass) reads through this, so they all see the same themes.
 *
 * No foundry code is imported here: a hook can build a reader before it decides whether to load the foundry.
 */

import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';

import {KIT_PACKAGE} from './component.mjs';

const THEMES = 'src/themes/';
const MOTION = 'src/motion/';
/** The one directory `list` reads: one folder per kit component. */
export const COMPONENTS_DIR = 'src/components';
/** The kit's component registry; an app has it at its root when it carries the corpus, else the installed kit has it. */
export const COMPONENTS_FILE = 'components.json';
const KIT_THEMES = `node_modules/${KIT_PACKAGE}/living-design/`;
const MAX_UP = 12;

/** A path the installed kit can stand in for: the theme and motion stylesheets, and the component registry. */
const kitHas = (p) => p.startsWith(THEMES) || p.startsWith(MOTION) || p === COMPONENTS_FILE;

const readAt = (abs) => {
  try {
    return readFileSync(abs, 'utf8');
  } catch {
    return null;
  }
};

/** The names of the folders in `abs`, or null when it cannot be read. */
const foldersAt = (abs) => {
  try {
    return readdirSync(abs, {withFileTypes: true}).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch {
    return null;
  }
};

/**
 * A project-relative reader: the text of `root/p`, or null. A theme path the project does not have is read from the
 * installed kit's copy instead. Its `list(dir)` names the kit's component folders (`src/components`: the project's own
 * where the project is the kit, else the installed kit's), or null: the only directory it lists.
 * @param {string} root project root
 * @returns {((p: string) => string|null) & {list: (dir: string) => string[]|null}}
 */
export function themeReader(root) {
  let kitDir;
  const kit = () => {
    if (kitDir !== undefined) return kitDir;
    kitDir = null;
    let dir = path.resolve(root);
    for (let i = 0; i < MAX_UP; i += 1) {
      const candidate = path.join(dir, KIT_THEMES);
      if (readAt(path.join(candidate, THEMES, 'ld4.css')) !== null) {
        kitDir = candidate;
        break;
      }
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
    return kitDir;
  };
  const read = (p) => {
    const own = readAt(path.join(root, p));
    if (own !== null || !kitHas(p)) return own;
    const dir = kit();
    return dir ? readAt(path.join(dir, p)) : null;
  };
  // The kit's components are the project's own `src/components` only where the project is the kit (it has its own LD4
  // theme file); in an app that folder is the app's, and the kit's are in the installed package.
  read.list = (dir) => {
    if (dir !== COMPONENTS_DIR) return null;
    if (readAt(path.join(root, THEMES, 'ld4.css')) !== null) return foldersAt(path.join(root, dir));
    const kitRoot = kit();
    return kitRoot ? foldersAt(path.join(kitRoot, dir)) : null;
  };
  return read;
}
