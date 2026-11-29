/**
 * Reading a search box: first the identifier it might be, then (for the words) a normalized query.
 *
 * `parseSearchQuery(input)` → every plausible reading of the whole input as an identifier, best
 * first, or [] for a search by words. A reading names a scheme and the parts of the identifier; it
 * does not say that anything exists. Each branch of the search (server/search.js) takes the readings
 * it understands and looks them up in an indexed column, so a reading that matches nothing costs one
 * index probe and adds no rows.
 *
 * The registry, SCHEMES, has one entry per scheme: add a document type's identifier by adding an
 * entry. `parse(q)` gets the normalized, trimmed input and returns a reading or null; `rank` orders
 * readings when one input has several (lower first).
 *
 *   bill    "H.R. 1", "119-hr-1"                 → { scheme: 'bill', kind: 'bill', type: 'hr', number: '1' }
 *   law     "P.L. 119-21"                        → { scheme: 'law', kind: 'law', lawType: 'public', congress: 119, number: '21' }
 *   eo      "EO 14160", "Executive Order 14160", "14160"
 *   docket  "25-332", "No. 24A884", "145-orig"   → { scheme: 'docket', slug: '25-332' }  (slug as in court_decisions)
 *   usc     "42 U.S.C. § 1983", "10 USC 1074c"   → { scheme: 'usc', title: '42', section: '1983' } (slug as in usc_nodes)
 *   fr      "2025-01234", "FR Doc. 2025-01234"   → { scheme: 'fr', number: '2025-01234' } (executive_documents.source_id)
 *
 * Ambiguity is real: "25-332" is a Supreme Court docket and is also shaped like a Federal Register
 * document number, so both readings are returned and the docket comes first.
 */

import { parseBillQuery } from './bill-search.js';

/**
 * The search as typed → one string: runs of space collapsed, en and em dashes as hyphens (people
 * paste them from the Code and from opinions), curly quotes straight.
 */
export function normalizeQuery(input) {
  return (input ?? '')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const lower = q => q.toLowerCase();

// "42 U.S.C." / "42 USC" / "42 U.S. Code" / "Title 42" before the section.
const USC_CITE = /^(?:title\s+)?(\d{1,2}[a-z]?)\s*(?:u\.?\s?s\.?\s?c(?:\.|ode)?|u\.?\s?s\.?\s+code)\.?\s*(?:sections?|secs?\.?|§§?)?\s*([0-9]+[a-z]*(?:-[0-9a-z]+)*)(?:\s*\(.*)?$/;
const USC_TITLE_SECTION = /^title\s+(\d{1,2}[a-z]?)\s+(?:sections?|secs?\.?|§§?)\s*([0-9]+[a-z]*(?:-[0-9a-z]+)*)(?:\s*\(.*)?$/;

export const SCHEMES = [
  {
    scheme: 'bill',
    rank: 10,
    parse(q) {
      const r = parseBillQuery(q);
      return r?.kind === 'bill' ? { scheme: 'bill', ...r } : null;
    },
  },
  {
    scheme: 'law',
    rank: 10,
    parse(q) {
      const r = parseBillQuery(q);
      return r?.kind === 'law' ? { scheme: 'law', ...r } : null;
    },
  },
  {
    // "EO 14160", "E.O. 14160", "Executive Order No. 14160"; a bare run of digits is read as one too,
    // but marked `bare` so the search can rank it below a labelled order.
    scheme: 'eo',
    rank: 20,
    parse(q) {
      const s = lower(q);
      const labelled = /^(?:executive\s+order|e\.?\s?o\.?)\s*(?:no\.?|number|#)?\s*(\d{1,5})$/.exec(s);
      if (labelled) return { scheme: 'eo', number: String(Number(labelled[1])) };
      const bare = /^(\d{3,5})$/.exec(s);
      // One and two digits are not a search; EO 1 to 99 are 19th-century and wartime orders.
      if (bare) return { scheme: 'eo', number: String(Number(bare[1])), bare: true };
      return null;
    },
  },
  {
    // The Court's docket number is the address: 25-332, 24a884 (applications), 145-orig (original).
    scheme: 'docket',
    rank: 15,
    parse(q) {
      const s = lower(q).replace(/^no\.?\s*/, '');
      const orig = /^(\d{1,3})\s*,?\s*-?\s*orig(?:\.|inal)?$/.exec(s);
      if (orig) return { scheme: 'docket', slug: `${Number(orig[1])}-orig` };
      const app = /^(\d{2})a(\d{1,4})$/.exec(s);
      if (app) return { scheme: 'docket', slug: `${app[1]}a${app[2]}` };
      const reg = /^(\d{2})-(\d{1,5})$/.exec(s);
      if (reg) return { scheme: 'docket', slug: `${reg[1]}-${reg[2]}` };
      return null;
    },
  },
  {
    scheme: 'usc',
    rank: 5,
    parse(q) {
      const s = lower(q);
      const m = USC_CITE.exec(s) ?? USC_TITLE_SECTION.exec(s);
      return m ? { scheme: 'usc', title: m[1], section: m[2] } : null;
    },
  },
  {
    // Federal Register document numbers as stored in executive_documents.source_id:
    //   2025-01234, 2025-0123   year and serial
    //   98-12345, 98-123        two-digit year (older)
    //   E9-12345, Z9-12345      a letter and a one-digit year (2009: the Federal Register's own prefix)
    //   C1-2025-01234, R1-...   a correction or republication notice of a document
    scheme: 'fr',
    rank: 30,
    parse(q) {
      const s = q.replace(/^fr\s+doc\.?\s*(?:no\.?)?\s*/i, '').trim();
      const m = /^(?:([a-z]\d)-(\d{4})|([a-z]\d)|(\d{4})|(\d{2}))-(\d{3,5})$/i.exec(s);
      if (!m) return null;
      // "25-332" is also a docket, which ranks first; four digits of year is only a Federal Register
      // number. The three shapes are told apart by which group matched.
      const [, prefixCorrection, correctionYear, prefix, year4, year2, serial] = m;
      const head = prefixCorrection ? `${prefixCorrection}-${correctionYear}` : prefix ?? year4 ?? year2;
      return { scheme: 'fr', number: `${head}-${serial}`.replace(/^[a-z]/, c => c.toUpperCase()) };
    },
  },
];

/**
 * Every plausible reading of the whole input as an identifier, best first. [] for words.
 */
export function parseSearchQuery(input) {
  const q = normalizeQuery(input);
  if (!q) return [];
  const readings = [];
  for (const s of SCHEMES) {
    const r = s.parse(q);
    if (r) readings.push({ reading: r, rank: s.rank });
  }
  readings.sort((a, b) => a.rank - b.rank);
  return readings.map(r => r.reading);
}

/** True when the whole search reads as an identifier: the word search is skipped for it. */
export const isIdentifierLike = input => parseSearchQuery(input).length > 0;
