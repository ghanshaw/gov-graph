/**
 * The words of a search: the guard on what is worth searching, and synonym expansion.
 * Pure (no database), so it is tested alone: search-text.test.js.
 */

import { normalizeQuery } from './search-query.js';

/** Shortest search, in letters and digits, that is run as words. "ac" matches too much to be a search. */
export const MIN_WORD_CHARS = 3;

/** Whether a search is run as words at all: long enough, with at least one letter. */
export function isSearchable(input) {
  const q = normalizeQuery(input);
  return q.replace(/[^\p{L}\p{N}]/gu, '').length >= MIN_WORD_CHARS && /\p{L}/u.test(q);
}

const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Synonyms file → rules. A rule applies when one of its `terms` occurs in the search as a whole word
 * (case-insensitive); the term is then replaced by an alternation of the term and each of `means`.
 */
export function compileSynonyms(file) {
  return (file?.synonyms ?? []).map(s => ({
    pattern: new RegExp(`(?<![\\p{L}\\p{N}])(?:${s.terms.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`, 'giu'),
    means: s.means,
  }));
}

/**
 * The search as the alternatives to match, expanded by synonyms. Each alternative is a full
 * websearch string for websearch_to_tsquery; they are ORed by the caller. The search as typed is
 * always the first one, so a synonym only ever adds matches.
 *
 *   "Obamacare"            → ["Obamacare", "Patient Protection and Affordable Care Act", "Affordable Care Act"]
 *   "repeal obamacare"     → ["repeal obamacare", "repeal Patient Protection …", "repeal Affordable Care Act"]
 *   "birthright citizenship" → ["birthright citizenship"]
 */
export function expandQuery(input, rules = []) {
  const q = normalizeQuery(input);
  const alternatives = [q];
  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    if (!rule.pattern.test(q)) continue;
    for (const means of rule.means) {
      rule.pattern.lastIndex = 0;
      const replaced = q.replace(rule.pattern, means);
      if (!alternatives.includes(replaced)) alternatives.push(replaced);
    }
  }
  return alternatives;
}
