// Unified search (features/search): the schema it needs, and the search itself.
//
// Every document type keeps its own table and gets its own search columns and indexes (no shared
// documents table: features/search, user, 2026-11-28). One branch per type reads its own table and
// returns the same row, so a shared index table could replace the branches with no change to the
// query or the client:
//
//   ref  kind  jurisdiction  title  date  matchedField  matchedText  score
//
// Text is always a plain `text` column with a generated `tsvector` beside it, the same for every
// type ('english' configuration, as bill_titles.search and legislation.title_search already are).
// `structure` (jsonb) is what pages are drawn from and is never searched.
//
// Created by seed/create-search-indexes.js (safe to re-run; --dry-run prints this and applies nothing).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import NodeCache from 'node-cache';
import { pool } from './db.js';
import { resolveRefs } from './tags.js';
import { parseSearchQuery, normalizeQuery } from './lib/search-query.js';
import { isSearchable, compileSynonyms, expandQuery } from './lib/search-text.js';

export const SCHEMA = `
  -- Trigram matching (typos, fuzzy identifiers) and accent folding for the query text.
  -- Both are "trusted" extensions on Supabase; they install in the "extensions" schema, which is on
  -- the search_path, so % and gin_trgm_ops resolve.
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE EXTENSION IF NOT EXISTS unaccent;

  -- Executive orders and memoranda: the title.
  ALTER TABLE executive_documents
    ADD COLUMN IF NOT EXISTS title_search tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, ''))) STORED;
  CREATE INDEX IF NOT EXISTS executive_documents_title_search_idx ON executive_documents USING gin (title_search);
  CREATE INDEX IF NOT EXISTS executive_documents_title_trgm_idx ON executive_documents USING gin (title gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS executive_documents_number_idx ON executive_documents (number);

  -- Supreme Court decisions: the case name. (slug and docket_numbers are already indexed.)
  ALTER TABLE court_decisions
    ADD COLUMN IF NOT EXISTS name_search tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(name, ''))) STORED;
  CREATE INDEX IF NOT EXISTS court_decisions_name_search_idx ON court_decisions USING gin (name_search);
  CREATE INDEX IF NOT EXISTS court_decisions_name_trgm_idx ON court_decisions USING gin (name gin_trgm_ops);

  -- U.S. Code: the heading of a section. (identifier is the primary key; slug is indexed with the title.)
  ALTER TABLE usc_nodes
    ADD COLUMN IF NOT EXISTS heading_search tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(heading, ''))) STORED;
  CREATE INDEX IF NOT EXISTS usc_nodes_heading_search_idx ON usc_nodes USING gin (heading_search);
  CREATE INDEX IF NOT EXISTS usc_nodes_heading_trgm_idx ON usc_nodes USING gin (heading gin_trgm_ops);

  -- Reports: the title and the short title.
  ALTER TABLE reports
    ADD COLUMN IF NOT EXISTS title_search tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(short_title, ''))) STORED;
  CREATE INDEX IF NOT EXISTS reports_title_search_idx ON reports USING gin (title_search);

  -- Bills reuse bill_titles.search and legislation.title_search (generated, full-text indexed). Trigram
  -- indexes on the titles are for the typo fallback.
  CREATE INDEX IF NOT EXISTS bill_titles_title_trgm_idx ON bill_titles USING gin (title gin_trgm_ops);

  -- People's names, for name search later (find a person, then their documents by role).
  CREATE INDEX IF NOT EXISTS people_name_trgm_idx ON people USING gin (name gin_trgm_ops);
`;

// ---------------------------------------------------------------------------------------------
// Tuning. Every branch uses the same numbers; none is special.

// Candidates a branch scores before it keeps its best. "act" matches 188,000 bill titles: scoring
// all of them took 0.35 to 1.1 s; capping the candidates takes about 0.1 s. The cap is applied in
// the index's order, not by rank, so a very common word can miss its best match; a search for
// such a word is a poor search, and the page says nothing is lost by adding a second word.
const CANDIDATE_CAP = 2000;

// Rows a branch returns at most, offset included (page x perPage), before the merge.
const BRANCH_MAX = 200;

// The typo (trigram) fallback runs only when the words found fewer rows than this, in all branches.
const TYPO_BELOW = 5;
// Trigram similarity under which a title is not a typo of the search. A short search has few
// trigrams, so one wrong letter costs a lot of similarity and a loose threshold is needed; a long one
// matches too many titles at a loose threshold (0.3 took up to 3 s and returned noise). Measured on
// misspellings of titles, 2026-11-28.
const typoThreshold = query => (query.length < 12 ? 0.3 : query.length < 30 ? 0.4 : 0.45);

// Scores are 0-100 within a branch, so branches can be merged. An identifier outranks a title, a
// title a body (later); a typo never outranks a real match.
const SCORE = {
  id: 100,
  exact: 90,        // the whole title is the search
  phraseBase: 70,   // the words, together and in order
  wordsBase: 40,    // the words, anywhere
  typoBase: 10,     // similar by trigrams; 10-35
};

// ---------------------------------------------------------------------------------------------
// Synonyms (seed/data/search-synonyms.json), read once.
const SYNONYMS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'seed', 'data', 'search-synonyms.json');
let synonymRules;
function synonyms() {
  if (!synonymRules) {
    try { synonymRules = compileSynonyms(JSON.parse(fs.readFileSync(SYNONYMS_FILE, 'utf8'))); }
    catch (err) { console.warn(`search: no synonyms (${err.message})`); synonymRules = []; }
  }
  return synonymRules;
}

// ---------------------------------------------------------------------------------------------
// The branches. One per document type, each reading its own table and returning the common row.
//
//   kind / jurisdiction   what the row is; plain text, so a state or a historical document is one more branch
//   ref                   SQL: the tag ref of a row (server/tags.js): fr:, bill:, scotus:, usc:, report:
//   from                  SQL: the table aliased t and a WHERE that makes a row searchable
//   title                 SQL: what the row is called
//   date                  SQL: its date, or NULL
//   words                 SQL: the generated tsvector column of the title
//   trgm                  SQL: the title column the trigram index is on
//   ids(reading)          the id lookup for a reading of the search, or null if it is not this branch's

const BRANCHES = [
  {
    kind: 'eo',
    jurisdiction: 'federal',
    ref: `'fr:' || t.source_id`,
    from: `executive_documents t WHERE t.doc_type = 'executive_order' AND t.source_id !~ '^[CR][0-9]-'`,
    title: `t.title`,
    date: `t.signed_date`,
    words: `t.title_search`,
    trgm: `t.title`,
    // An order is its number; one with no number is found by its Federal Register number.
    ids: r => r.scheme === 'eo' ? { where: `t.number = $1`, params: [r.number], text: `EO ${r.number}`, weight: r.bare ? 0.9 : 1 }
      : r.scheme === 'fr' ? { where: `t.source_id = $1`, params: [r.number], text: r.number } : null,
  },
  {
    kind: 'memo',
    jurisdiction: 'federal',
    ref: `'fr:' || t.source_id`,
    from: `executive_documents t WHERE t.doc_type = 'memorandum'`,
    title: `t.title`,
    date: `t.signed_date`,
    words: `t.title_search`,
    trgm: `t.title`,
    ids: r => r.scheme === 'fr' ? { where: `t.source_id = $1`, params: [r.number], text: r.number } : null,
  },
  {
    kind: 'decision',
    jurisdiction: 'federal',
    ref: `'scotus:' || t.slug`,
    from: `court_decisions t WHERE t.court = 'scotus'`,
    title: `t.name`,
    date: `t.date_decided`,
    words: `t.name_search`,
    trgm: `t.name`,
    ids: r => r.scheme === 'docket' ? { where: `(t.slug = $1 OR t.docket_numbers @> ARRAY[upper($1)])`, params: [r.slug], text: `No. ${r.slug.toUpperCase()}` } : null,
  },
  {
    kind: 'code',
    jurisdiction: 'federal',
    ref: `'usc:' || t.identifier`,
    // Current sections only: those in the release their title was last loaded from.
    from: `usc_nodes t WHERE t.kind = 'section' AND t.slug IS NOT NULL AND t.last_seq = (SELECT rp.seq FROM usc_titles ut JOIN usc_release_points rp ON rp.id = ut.release_id WHERE ut.number = t.title_number)`,
    title: `t.heading`,
    date: `NULL::date`,
    words: `t.heading_search`,
    trgm: `t.heading`,
    ids: r => r.scheme === 'usc' ? { where: `t.title_number = $1 AND t.slug = $2`, params: [r.title, r.section], text: `${r.title} U.S.C. § ${r.section}` } : null,
  },
  {
    kind: 'report',
    jurisdiction: 'federal',
    ref: `'report:' || t.slug`,
    from: `reports t WHERE true`,
    title: `t.title`,
    date: `t.date_issued`,
    words: `t.title_search`,
    trgm: `t.title`,
    ids: () => null,
  },
];

// Bills are the one type with several titles per row (every title a bill has had, in bill_titles),
// so the branch is written out, but it returns the same row and is scored the same way.
const BILL = { kind: 'bill', jurisdiction: 'federal' };

// How much of the title the search is: the search's terms over the title's distinct words, 1 when the
// search is the whole title. "supreme court" is 1.0 of "Supreme Court", 0.67 of "Supreme Court Building",
// 0.5 of "Supreme Court Ethics Act", 0.33 of "To authorize the Marshal of the Supreme Court and the Supreme
// Court Police". Every kind is scored by it alike. It replaced ts_rank_cd, which measures how often the
// words occur: with its length normalisations it gave almost every title the same score (0.05 at most,
// 5 to 39 distinct values in 400 candidates), so the order inside a band was the date, and it rewarded
// either the shortest titles or the longest ones that repeat the word, never the closest. The terms are
// those of the search as typed (q.terms), not of its synonym expansions, which only widen what matches.
const COVERAGE = words => `least(1.0, q.terms::float / greatest(1, length(${words})))`;

// A band for each way of matching, so one way never outranks a better one: the whole title 90, the
// phrase 70 to 89, the words anywhere 40 to 69; coverage places a title within its band.
const SCORE_SQL = (title, words) => `
  CASE WHEN lower(${title}) = q.raw THEN ${SCORE.exact}
       WHEN ${words} @@ q.phrase THEN ${SCORE.phraseBase} + ${COVERAGE(words)} * ${SCORE.exact - 1 - SCORE.phraseBase}
       ELSE ${SCORE.wordsBase} + ${COVERAGE(words)} * ${SCORE.phraseBase - 1 - SCORE.wordsBase} END`;

// The search as a tsquery: the alternatives (the search as typed, then each synonym's expansion) ORed.
function wordsQuerySql(n) {
  return Array.from({ length: n }, (_, i) => `websearch_to_tsquery('english', $${i + 1})`).join(' || ');
}

const isoDate = d => (d ? (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10)) : null);

const fromRow = (branch, r, matchedField, matchedText, score) => ({
  ref: r.ref, kind: branch.kind, jurisdiction: branch.jurisdiction, title: r.title,
  date: isoDate(r.date), matchedField, matchedText, score: Math.round(score * 100) / 100,
});

// --- id: an exact, indexed lookup of what the search reads as an identifier.
async function idRows(branch, readings, limit) {
  const rows = [];
  for (const reading of readings) {
    const id = branch.ids?.(reading);
    if (!id) continue;
    const { rows: found } = await pool.query(
      `SELECT ${branch.ref} AS ref, ${branch.title} AS title, ${branch.date} AS date
         FROM ${branch.from} AND ${id.where} LIMIT ${limit}`, id.params);
    for (const r of found) rows.push(fromRow(branch, r, 'id', id.text, SCORE.id * (id.weight ?? 1)));
  }
  return rows;
}

// --- title: full-text (the words, with synonyms). Every branch is one arm of ONE statement, so the
// search costs one round trip to the database instead of one per type (the queries are about 100 ms
// each; the trips were what made "act" take seconds). Each arm takes its own capped candidates, scores
// them, and keeps its own best `limit`; the count is of the same candidates, so it needs no second scan.
//
// A arm yields: kind, ref, title, matched, date, score, n (candidates in that kind, up to the cap).
// Every arm orders by the same total order as the merge in search() (score, newest, ref), on the score
// rounded the same way, so a page's rows are the true next best and none repeats on another page.
// Without a unique last key, rows tied on score were cut in an arbitrary order that changed with the
// limit (page 2 asks each arm for more rows than page 1), and repeated across pages. The last key is
// ref, not title: SQL and JavaScript order titles differently (collation), but a ref is the same bytes
// to both, compared with COLLATE "C" here and by code point there.
const ORDER = 'score DESC, date DESC NULLS LAST, ref COLLATE "C"';

const arm = (branch, limit) => `
  (SELECT '${branch.kind}'::text AS kind, ref, title, title AS matched, date, score, n FROM (
     SELECT ref, title, date, score, count(*) OVER () AS n FROM (
       SELECT ${branch.ref} AS ref, ${branch.title} AS title, ${branch.date} AS date, round((${SCORE_SQL(branch.title, branch.words)})::numeric, 2)::float AS score
         FROM q, (SELECT t.* FROM ${branch.from}) t
        WHERE ${branch.words} @@ q.words
        LIMIT ${CANDIDATE_CAP}
     ) c
   ) s ORDER BY ${ORDER} LIMIT ${limit})`;

// Bills: the candidates are titles (a bill has many), so the cap is on titles and the best title of
// each bill is kept. Bills whose status is not loaded have only the title on their row.
const billArm = limit => `
  (SELECT 'bill'::text AS kind, ref, title, matched, date, score, n FROM (
     SELECT DISTINCT ON (ref) ref, title, matched, date, score, count(*) OVER () AS n FROM (
       SELECT 'bill:' || l.source_id AS ref, l.title AS title, c.title AS matched, l.introduced_date AS date,
              round((${SCORE_SQL('c.title', 'c.search')})::numeric, 2)::float AS score
         FROM q, (SELECT t.legislation_id, t.title, t.search FROM q JOIN bill_titles t ON t.search @@ q.words LIMIT ${CANDIDATE_CAP}) c
         JOIN legislation l ON l.id = c.legislation_id
       UNION ALL
       SELECT 'bill:' || l.source_id, l.title, l.title, l.introduced_date, round((${SCORE_SQL('l.title', 'l.title_search')})::numeric, 2)::float
         FROM q JOIN legislation l ON l.title_search @@ q.words AND l.details IS NULL
     ) h ORDER BY ref, score DESC, matched
   ) s ORDER BY ${ORDER} LIMIT ${limit})`;

async function titleRows(branches, withBills, alternatives, limit) {
  const arms = [...branches.map(b => arm(b, limit)), ...(withBills ? [billArm(limit)] : [])];
  if (!arms.length) return { rows: [], counts: {} };
  const { rows } = await pool.query(
    `WITH q AS MATERIALIZED (
       SELECT ${wordsQuerySql(alternatives.length)} AS words,
              phraseto_tsquery('english', $1) AS phrase, lower($1) AS raw,
              (SELECT count(*) FROM regexp_matches(phraseto_tsquery('english', $1)::text, '''[^'']+''', 'g'))::int AS terms
     )
     ${arms.join('\n     UNION ALL\n')}`,
    alternatives);
  const byKind = new Map([...branches.map(b => [b.kind, b]), ['bill', BILL]]);
  const counts = {};
  for (const r of rows) counts[r.kind] = Math.max(counts[r.kind] ?? 0, Number(r.n));
  return { rows: rows.map(r => fromRow(byKind.get(r.kind), r, 'title', r.matched, r.score)), counts };
}

// --- title, for typos: trigram similarity, only when full-text found little. Also one statement: an
// arm per branch. `%` uses the trigram index at the similarity threshold set on the connection for
// this statement (set_config below); similarity() then scores what the index returned.
const typoArm = (branch, limit) => `
  (SELECT '${branch.kind}'::text AS kind, ref, title, title AS matched, date, sim FROM (
     SELECT ${branch.ref} AS ref, ${branch.title} AS title, ${branch.date} AS date, similarity(${branch.trgm}, $1) AS sim
       FROM (SELECT t.* FROM ${branch.from}) t
      WHERE ${branch.trgm} % $1
   ) c ORDER BY round(sim::numeric, 2) DESC, date DESC NULLS LAST, ref COLLATE "C" LIMIT ${limit})`;

const billTypoArm = limit => `
  (SELECT 'bill'::text AS kind, ref, title, matched, date, sim FROM (
     SELECT DISTINCT ON (ref) ref, title, matched, date, sim FROM (
       SELECT 'bill:' || l.source_id AS ref, l.title AS title, t.title AS matched, l.introduced_date AS date, similarity(t.title, $1) AS sim
         FROM bill_titles t JOIN legislation l ON l.id = t.legislation_id
        WHERE t.title % $1
     ) c ORDER BY ref, sim DESC, matched
   ) s ORDER BY round(sim::numeric, 2) DESC, date DESC NULLS LAST, ref COLLATE "C" LIMIT ${limit})`;

async function typoRows(branches, withBills, query, limit) {
  const arms = [...branches.map(b => typoArm(b, limit)), ...(withBills ? [billTypoArm(limit)] : [])];
  if (!arms.length) return [];
  // The threshold applies to this connection, so the statement and its setting share one client.
  const client = await pool.connect();
  try {
    await client.query(`SELECT set_config('pg_trgm.similarity_threshold', '${typoThreshold(query)}', false)`);
    const { rows } = await client.query(arms.join('\n UNION ALL\n'), [query]);
    const byKind = new Map([...branches.map(b => [b.kind, b]), ['bill', BILL]]);
    return rows.map(r => fromRow(byKind.get(r.kind), r, 'title', r.matched, SCORE.typoBase + Math.min(1, r.sim) * 25));
  } finally {
    // Leave the connection as it was found: the setting would otherwise outlive this search.
    await client.query('RESET pg_trgm.similarity_threshold').catch(() => {});
    client.release();
  }
}

// --- bills: every title (bill_titles), and the title on the row for the few bills with no status loaded.
async function billIdRows(readings, limit) {
  const rows = [];
  for (const r of readings) {
    let where, params, text;
    if (r.scheme === 'bill') {
      where = `lower(l.bill_type) = $1 AND l.bill_number = $2${r.congress ? ' AND l.congress_number = $3' : ''}`;
      params = [r.type, r.number, ...(r.congress ? [r.congress] : [])];
      text = `${r.type.toUpperCase()} ${r.number}${r.congress ? ` (${r.congress})` : ''}`;
    } else if (r.scheme === 'law') {
      where = `l.congress_number = $1 AND l.details->'laws' @> $2::jsonb`;
      params = [r.congress, JSON.stringify([{ type: r.lawType === 'private' ? 'Private Law' : 'Public Law', number: `${r.congress}-${r.number}` }])];
      text = `${r.lawType === 'private' ? 'Private' : 'Public'} Law ${r.congress}-${r.number}`;
    } else continue;
    const { rows: found } = await pool.query(
      `SELECT 'bill:' || l.source_id AS ref, l.title AS title, l.introduced_date AS date
         FROM legislation l WHERE ${where} ORDER BY l.congress_number DESC LIMIT ${limit}`, params);
    for (const f of found) rows.push(fromRow(BILL, f, 'id', text, SCORE.id));
  }
  return rows;
}




export const SEARCH_KINDS = [...BRANCHES.map(b => b.kind), 'bill'];

// Best first; then newest, rows with no date last; then ref by code point (SQL: ref COLLATE "C").
const byScore = (a, b) =>
  b.score - a.score
  || (a.date && b.date ? (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) : a.date ? -1 : b.date ? 1 : 0)
  || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);

// ---------------------------------------------------------------------------------------------
// The search. Each branch finds its own best `limit` rows; the merge takes the best of them all.

// Rows and counts of every wanted branch: one statement. counts: { kind: n }, n capped at the
// number of candidates a branch scores (CANDIDATE_CAP; capped: true when it is reached).
async function titleSearch(branches, withBills, q, limit) {
  return titleRows(branches, withBills, expandQuery(q, synonyms()), limit);
}

/**
 * @param {{ query: string, kinds?: string[], page?: number, perPage?: number }} args
 * @returns {{ rows, counts, totalCount, page, perPage, mode }}
 *   mode: 'id' | 'title' | 'typo' | 'none'  (how the rows were found; 'none' for a search too short to run)
 */
export async function search({ query, kinds, page = 1, perPage = 20 }) {
  const q = normalizeQuery(query);
  page = Math.max(1, Number(page) || 1);
  perPage = Math.min(50, Math.max(1, Number(perPage) || 20));
  // Each branch is asked for offset + one page, so a later page is still the true next best.
  const limit = Math.min(BRANCH_MAX, page * perPage);

  // Every decision below (an identifier found, enough words found, typos tried) is made on ALL kinds,
  // and `kinds` only narrows what is returned. A filter must never change what was found: it once
  // added fuzzy rows that the unfiltered search did not show. It also keeps the counts for the rail
  // the same whichever kind is chosen.
  const branches = BRANCHES;
  const withBills = true;
  const only = kinds?.length ? new Set(kinds.filter(k => SEARCH_KINDS.includes(k))) : null;

  const readings = parseSearchQuery(q);
  const searchable = isSearchable(q);
  if (!readings.length && !searchable) return { rows: [], counts: [], totalCount: 0, reachable: 0, page, perPage, mode: 'none' };

  let found = [];
  let mode = 'id';
  let counted = null; // { kind: n } from the word search; the id and typo paths count their rows

  if (readings.length) {
    const lists = await Promise.all([
      ...branches.map(b => idRows(b, readings, limit)),
      ...(withBills ? [billIdRows(readings, limit)] : []),
    ]);
    found = lists.flat();
  }

  // Words are searched when the search is not an identifier, or is one that found nothing.
  const words = searchable && !found.length;
  if (words) {
    mode = 'title';
    const titled = await titleSearch(branches, withBills, q, limit);
    found = titled.rows;
    counted = titled.counts;
    // The typo fallback runs only when the words found little, so it costs most searches nothing.
    if (found.length < TYPO_BELOW) {
      const typos = await typoRows(branches, withBills, q, limit);
      const have = new Set(found.map(r => r.ref));
      const extra = typos.filter(r => !have.has(r.ref));
      if (extra.length) { mode = found.length ? 'title' : 'typo'; found = found.concat(extra); counted = null; }
    }
  }

  // One row per ref (its best match); best first; ties by newest (no date last), then ref. The same
  // total order as ORDER in the arms, so the rows each arm kept are exactly the ones this order needs.
  const best = new Map();
  for (const r of found) {
    const seen = best.get(r.ref);
    if (!seen || r.score > seen.score) best.set(r.ref, r);
  }
  const everything = [...best.values()].sort(byScore);

  // The rail's counts, of every kind: the word search counts every match up to the cap; the others
  // count their rows.
  const counts = SEARCH_KINDS
    .map(kind => {
      const n = counted ? counted[kind] ?? 0 : everything.filter(r => r.kind === kind).length;
      return { kind, count: n, capped: counted ? n >= CANDIDATE_CAP : false };
    })
    .filter(c => c.count > 0);

  // What is returned: the chosen kinds only.
  const merged = only ? everything.filter(r => only.has(r.kind)) : everything;
  const totalCount = only
    ? counts.filter(c => only.has(c.kind)).reduce((sum, c) => sum + c.count, 0)
    : counted ? counts.reduce((sum, c) => sum + c.count, 0) : merged.length;

  const start = (page - 1) * perPage;
  const pageRows = merged.slice(start, start + perPage);

  // The link and the label come from the same code the tag and favorite pages use.
  const resolved = new Map((await resolveRefs(pageRows.map(r => r.ref))).map(i => [i.ref, i]));
  const rows = pageRows.map(r => ({ ...r, label: resolved.get(r.ref)?.label ?? null, href: resolved.get(r.ref)?.href ?? null }));

  // Each branch keeps its best BRANCH_MAX rows, so no kind can be paged past that, even when its count
  // (of every match, up to the cap) is larger. Not merged.length: that is only what this page fetched.
  const reachable = counts.filter(c => !only || only.has(c.kind)).reduce((sum, c) => sum + Math.min(c.count, BRANCH_MAX), 0);
  return { rows, counts, totalCount, reachable, page, perPage, mode };
}

// ---------------------------------------------------------------------------------------------
// The home page before a search (client/src/pages/Explore.jsx): what is here, so there is something to
// click without typing. For each kind, how many documents there are, how to search for one, and two
// examples that are real rows (by ref, resolved by resolveRefs like every other link); and how many
// documents there are in each year.

const cache = new NodeCache({ stdTTL: 600 });

// The examples are chosen by hand and are well-known documents; a ref with no row is dropped.
const OVERVIEW = [
  { kind: 'eo', how: 'By number, e.g. EO 14160', refs: ['fr:2025-02007', 'fr:2013-03915'],
    count: `SELECT count(*)::int AS n FROM executive_documents WHERE doc_type = 'executive_order' AND source_id !~ '^[CR][0-9]-'` },
  { kind: 'memo', how: 'By title or Federal Register number', refs: [],
    count: `SELECT count(*)::int AS n FROM executive_documents WHERE doc_type = 'memorandum'`,
    latest: `SELECT 'fr:' || source_id AS ref FROM executive_documents WHERE doc_type = 'memorandum' ORDER BY signed_date DESC, source_id LIMIT 2` },
  { kind: 'bill', how: 'H.R. 1, S. 1, P.L. 119-21', refs: ['bill:119-HR-1', 'bill:117-HR-4346'],
    count: `SELECT count(*)::int AS n FROM legislation` },
  { kind: 'decision', how: 'By docket, e.g. 25-332 or 24A884', refs: ['scotus:25-332', 'scotus:22-506'],
    count: `SELECT count(*)::int AS n FROM court_decisions WHERE court = 'scotus'` },
  { kind: 'code', how: 'Cite a section, e.g. 42 U.S.C. 1983', refs: ['usc:/us/usc/t42/s1983', 'usc:/us/usc/t8/s1401'],
    count: `SELECT count(*)::int AS n FROM usc_nodes WHERE kind = 'section' AND slug IS NOT NULL` },
  { kind: 'report', how: 'Commissions and investigations', refs: ['report:9-11-commission'],
    count: `SELECT count(*)::int AS n FROM reports` },
];

// Documents per year: orders and memoranda by signing date, Supreme Court decisions by decision date.
// Bills are left out on purpose: they are loaded only from the 115th Congress (2017) and number up to
// 12,000 a year, so with them every earlier year is a sliver and the strip shows where the loading
// began, not what there is. The kinds here run from 2001 (orders), 2009 (memoranda) and 2020 (decisions).
const PER_YEAR = `
  SELECT y::int AS year, sum(n)::int AS count FROM (
    SELECT extract(year FROM signed_date) AS y, count(*) AS n FROM executive_documents WHERE signed_date IS NOT NULL GROUP BY 1
    UNION ALL SELECT extract(year FROM date_decided), count(*) FROM court_decisions WHERE date_decided IS NOT NULL GROUP BY 1
  ) x GROUP BY y ORDER BY y`;

async function exploreOverview() {
  const cached = cache.get('overview');
  if (cached) return cached;

  const kinds = await Promise.all(OVERVIEW.map(async o => {
    const { rows: [{ n }] } = await pool.query(o.count);
    const refs = o.latest ? (await pool.query(o.latest)).rows.map(r => r.ref) : o.refs;
    return { kind: o.kind, how: o.how, count: n, refs };
  }));

  // One lookup for every example, in the same code the tag and favorite pages use.
  const resolved = new Map((await resolveRefs(kinds.flatMap(k => k.refs))).map(i => [i.ref, i]));
  const overview = {
    kinds: kinds.map(({ refs, ...k }) => ({
      ...k,
      // A ref with no row (or no link) is dropped rather than shown broken.
      examples: refs.map(ref => resolved.get(ref)).filter(i => i?.kind && i.href).map(i => ({ ref: i.ref, label: i.label, title: i.title, href: i.href })),
    })),
    years: (await pool.query(PER_YEAR)).rows,
  };
  cache.set('overview', overview);
  return overview;
}

// Called by the server as it starts (server/index.js), so the first visitor to the home page does not
// wait for a cold database (about 8 s) and the ten minutes of cache start early. A failure is only
// logged: the query runs again when the page asks. Not run on import, so scripts that import this file
// (create-search-indexes.js) do no work and leave nothing running.
export function warmSearch() {
  return exploreOverview().catch(err => console.warn(`search: home page overview not warmed (${err.message})`));
}

export const searchQueries = {
  search: (_, args) => search(args),
  exploreOverview: () => exploreOverview(),
};
