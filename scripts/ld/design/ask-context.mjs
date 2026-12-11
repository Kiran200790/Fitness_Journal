/**
 * What each answer to a color question would do, worked out when the question is asked: the token each kind
 * chooses, whether it keeps the color written, the color it shows, and the brands where it shows another color.
 *
 * It is kept with the question in `.ld/asked.json` (askContext → recordPending's `context`), so the prompt hook can
 * print a receipt, and "best guess" can pick the likeliest kind, without loading the foundry or the themes on the
 * interactive path. The order of `options` is the order the picker offers them (`token ask`).
 */

import {brandColours, keepsColour, valueOf} from './intent.mjs';

/**
 * @typedef {object} AskOption
 * @property {string}      kind
 * @property {string|null} token   what this kind chooses here, or null
 * @property {string|null} gap     the token this kind needs that the themes do not have, or null
 * @property {boolean}     keeps   the token shows the written color in the `:root` defaults and LD4
 * @property {string|null} shows   the color the token shows (intent.mjs valueOf), or null
 * @property {Record<string, string>} brands  brands where the token shows another color than its default
 *
 * @typedef {object} AskContext
 * @property {string|null} selector   the rule's selector, as written
 * @property {string|null} property
 * @property {string|null} component  the kit component, or null
 * @property {string|null} written    the color written, `#rrggbb`, or null
 * @property {AskOption[]} options    kind questions only: tokens that keep the color, then other tokens, then gaps,
 *                                    each group in KIND_VOCABULARY order; [] for any other question
 */

const rank = (o) => (o.keeps ? 0 : o.token ? 1 : 2);

/**
 * The context of a question result, or null when it is not one.
 * @param {import('./contract.mjs').ChooseResult} result
 * @param {object} data  the token data the result was chosen against (loadDesignData)
 * @returns {AskContext|null}
 */
export function askContext(result, data) {
  const q = result?.status === 'question' ? result.question : null;
  if (!q) return null;
  const written = q.written ?? null;
  const options = (q.suggestions ?? [])
    .map((s, i) => ({
      at: i,
      kind: s.kind, token: s.token ?? null, gap: s.gap ?? null,
      keeps: Boolean(s.token && written && keepsColour(data, s.token, written)),
      shows: s.token ? valueOf(data, s.token) : null,
      brands: s.token ? brandColours(data, s.token) : {},
    }))
    .sort((a, b) => rank(a) - rank(b) || a.at - b.at)
    .map(({at, ...o}) => o);
  return {selector: result.target?.selector ?? null, property: result.target?.property ?? null, component: result.target?.component ?? null, written, options};
}

/** What recordPending is given for a question result: the question, and its context when `data` is given. */
export function pendingFor(result, data) {
  const q = result?.status === 'question' ? result.question : null;
  if (!q?.key) return null;
  const context = data ? askContext(result, data) : null;
  return {questionId: q.id, key: q.key, needs: q.needs, ...(context && {context})};
}
