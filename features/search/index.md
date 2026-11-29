# Search

## Status
In Progress. Bill search is built (`/congress`). Unified search across every document type, Phase 1
(identifier + title, and the home page for it at `/`), was built 2026-11-28: every step below is done
and checked against the live database and in a browser, except one open point (ranking across kinds is
untuned; see Todo). Body and name search are later phases.
Grouping bills across versions and Congresses ("ACA" as one result) is its own feature,
`features/legislative-efforts`.

## Goal
Find a bill by any name people use for it, or by any way its number is written: "big beautiful bill
act", "Green New Deal", "H.R. 10767", "P.L. 119-21". Then the same box finds anything govgraph
holds: an executive order ("EO 14160"), a Supreme Court decision ("25-332"), a U.S. Code section
("42 U.S.C. 1983"), a report, by its number or its title. Later: text within documents, and people
(find a person, then their documents by role).

The aim is one consistent, robust search: every document type is searched the same way, by
identifier, title, name and body, with the same techniques, the same guards and the same row. No
type is special.

## Decisions
- Postgres, not a hosted search engine (Algolia, Typesense, Meilisearch), decided 2026-10-11. About
  86,000 bills and a few hundred thousand titles; full-text search answers in milliseconds, and the
  data stays in one place with nothing to sync. Bill search is one server function (`billSearch` in
  `server/resolvers.js`) and unified search is another (`search`), so either can be moved to an engine
  later if text search across every document type needs one.
- Titles come from the publisher first: the bill status files list every title a bill has had
  (display, official, short titles at each stage, short titles of portions, CRS's popular titles).
  H.R. 1 of the 119th has display title "An act to provide for reconciliation …" and popular title
  "One Big Beautiful Bill Act". Stored in `bill_titles` with source `congress.gov`.
- Our own names only where no publisher has one, in `server/seed/data/bill-names.json` with a note
  each, stored with source `govgraph`, kind `common`, title type "Name in common use". The results
  show which title matched and its type, so our names are labelled as ours.
- A search that is only a bill or law number is read as one (`parseBillQuery`); words are matched
  against titles. A number finds that bill in every Congress loaded unless one is named.
- Ranking: exact title 20, whole phrase 6, kind of title (popular and common 5, short 4, display 3,
  official 2, portion 1), full-text rank (shorter titles higher), enacted +4 (people search for laws by name). Ties: newest Congress.

### Unified search (user, 2026-11-28)
- **In house only.** Search reads our own Postgres tables. It never calls the Federal Register,
  Congress.gov, CourtListener or any other site at query time. The Federal Register search behind the
  executive order lists (flagged "currently broken" in `features/executive-orders`) is replaced by this,
  not built on. (user, 2026-11-28)
- **Union the existing tables; no `documents` / `search_index` megatable for now.** Each document type
  keeps its own table and gets its own search columns and index. One server function has one branch
  per type. Every branch returns the same row shape, so a shared index table can replace the branches
  later with no change to the query or the client: (user, 2026-11-28)

      ref            the tag ref of the item (fr:<source_id>, bill:<source_id>, scotus:<slug>,
                     usc:<identifier>, report:<slug>), as in server/tags.js and favorites
      kind           plain text: eo | memo | bill | law | decision | code | report | …
      jurisdiction   plain text: "federal" today
      title          what the row is called
      date           signing, decision, introduction or release date, where there is one
      matchedField   id | title | name | body
      matchedText    the text that matched (the matched title, the identifier, later a snippet)
      score          0–100 within the branch, normalized before merging

- **`kind` and `jurisdiction` are plain text, not a federal-only enum.** State governments and
  historical documents (a speech, a declaration) that fit no branch of government are expected later;
  each would get its own table and one more branch. (user, 2026-11-28)
- **Consistency: text is always a plain `text` column with a generated `tsvector` beside it, the same
  for every type.** `structure` (jsonb) remains what pages are drawn from and is never searched. XML
  (`legislative_documents.source_xml`) is an input for extracting text, never a search format. No
  jsonb blobs for some types and raw text for others. (user, 2026-11-28)
- Adding columns or reshaping tables is allowed. Storage is not a hard limit (paid Supabase plan), but
  still be sensible. (user, 2026-11-28)
- **Scores from different tables are not comparable.** Each branch normalizes its own score before
  merging, and takes its own top N (offset included) before the merge. (user, 2026-11-28)
- **Four ways to match, in priority order** (user, 2026-11-28):
  1. `id`: a parsed identifier, an exact indexed lookup; highest score.
  2. `title`: full-text first, then trigram for typos.
  3. `name`: find a person, then their documents by role (sponsor, signer, author).
  4. `body`: full-text with a `ts_headline` snippet; never outranks a title hit.
  Phase 1 is id + title. Name and body are later phases; the row shape (`matchedField`,
  `matchedText`) is ready for them.
- **Postgres techniques, in this order** (user, 2026-11-28): full-text (`websearch_to_tsquery`, GIN,
  `ts_rank_cd`); `pg_trgm` (typos, names, fuzzy identifiers); `unaccent`; synonyms ("Obamacare" =
  "Affordable Care Act") kept in a JSON file in `server/seed/data/` beside `bill-names.json` and
  expanded in the query, because hosted Supabase does not let us edit dictionary files. `pgvector` is
  a later optional step. No hosted search engine (decided 2026-10-11, stands).
- **A new home page** with a search box and the prompt "What would you like to explore?" is the front
  door for this search. (user, 2026-11-28)
- **The search page is the home page, at `/`; the presidents list moves to `/presidents`.**
  (user, 2026-11-28)
- **No special treatment for bills.** A bill is searched like any other type: its titles (all of them,
  from `bill_titles`) are matched the same way as an order's title or a decision's name, with no
  weights by kind of title (popular, short, display, official, portion), no enacted boost and no
  grouping by proposal inside `search`. A search will therefore return several rows for one
  legislative effort (a House bill, its Senate twin, reintroductions in later Congresses); that is
  accepted for now. Grouping them is `features/legislative-efforts`, which adds a level above search
  later. `billSearch` stays as it is for `/congress` until then. (user, 2026-11-28)

### Choices made while building (not decisions of the user; change any of them)
- **Synonyms**: no invented entries. The file has two: Obamacare/ObamaCare and ACA, both meaning the
  Patient Protection and Affordable Care Act. Obamacare is sourced from Congress.gov's own titles (115-HR-1072
  "Obamacare Replacement Act", 115-HR-1718 "ObamaCare Repeal Act"). ACA appears in no stored title; kept
  because it is widely known to mean the Act (user, 2026-11-28). Dodd-Frank needs no entry: its full name
  is already in titles, so the word matches as it is.
- Row `ref` reuses the tag refs so a result can be tagged or favorited, and `href` and `label` come from
  `resolveRefs` (`server/tags.js`), the same code the tag and favorite pages use, so there is one set of
  link rules.
- The bill branch matches `bill_titles.search` (every title a bill has had) and, for bills whose status
  is not loaded, `legislation.title_search`, the same way every other branch matches its title
  column. It does not call `billSearch`. A bill row is one `legislation` row (`ref` `bill:<source_id>`),
  `matchedText` the title that matched.
- Symmetry means the same contract, techniques and guards for every branch, not the same weights:
  each type has the ranking that is true of its own data (an exact identifier outranks a title, a
  title outranks a body), but no type gets rules the others lack.
- Typo fallback (`pg_trgm`) runs only when full-text finds fewer than 5 rows in all kinds together, so
  it costs most searches nothing. The similarity threshold depends on the length of the search (0.3 under
  12 characters, 0.4 under 30, 0.45 above): a fixed 0.3 took up to 3 s and returned noise on long titles,
  and 0.45 lost short single-word typos ("Obamcare").
- Common-word guard: a search needs 3 letters or digits and one letter to be run as words; each kind
  scores at most 2,000 candidates (taken in index order, not by rank), and keeps its best 200. Counts
  are of those candidates, so they show "2,000+" where capped.
- **The `kinds` filter only narrows what is returned.** Every decision (an identifier found, enough
  words, typos tried) and every count is made on all kinds. A filter once changed the answer: it
  triggered the typo fallback on one kind and added 38 fuzzy rows the unfiltered search did not show.
- One statement for all the word arms (a `UNION ALL` across tables), so a search costs one round trip
  to the database, not one per type. The queries were about 100 ms each; the number of trips was what
  made "act" take seconds.
- Paging is by a total order the same in SQL and JavaScript: score rounded to 2 places, newest first (no
  date last), then `ref` by code point. Without a unique last key, rows tied on score were cut in an
  order that changed with the page size and repeated across pages. Checked: 20-per-page and 50-per-page
  walks give the same rows in the same order, including the typo path.
- **Score within a band is coverage**: the search's terms over the title's distinct words (1.0 when the
  search is the whole title). "supreme court" is 1.0 of "Supreme Court", 0.67 of "Supreme Court
  Building", 0.5 of "Supreme Court Ethics Act". The bands keep the order of ways to match: the whole
  title 90, the phrase 70 to 89, the words anywhere 40 to 69. It replaced `ts_rank_cd`, which measures how
  often the words occur: whichever length normalisation, it gave almost every title the same score (5 to
  39 distinct values in 400 candidates), so the order inside a band was only the date, and it favoured
  either the shortest titles or the longest ones that repeat the word. A bill is scored by the title of it
  that matches best, and the row shows that title ("matched …") where it is not the bill's own, so a
  bill can be found by a short title it carries. Terms are those of the search as typed, not its synonyms.
- A one- or two-digit number is not read as an executive order; `14160` alone is, ranked 90 against 100
  for `EO 14160`.

## Unified search: Phase 1 plan
Each step is useful alone; run tests as you go.

0. [x] **Verify the live database before any migration** (2026-11-28; read-only, direct connection worked,
   no pooler needed):
   - [x] `pg_trgm` and `unaccent` were available, not installed, and both "trusted", so a role that is not
         a superuser can create them. Extensions live in the `extensions` schema, which is on the
         `search_path`, so `%` and `gin_trgm_ops` resolve. `vector` (pgvector) is available too
   - [x] Real columns confirmed. Differences from the brief: `reports` has `title` and `short_title`
         (id is an integer; date is `date_issued`); `usc_nodes` also has `label`; there is one release
         point (`119-36`), so all 70,402 nodes are current (60,242 of them sections)
   - [x] `bill_titles.search` = `to_tsvector('english', title)` and `legislation.title_search` =
         `to_tsvector('english', COALESCE(title, ''))`, both generated and GIN-indexed
   - [x] Rows: 1,265 orders (20 with no number) and 584 memoranda, 391 decisions, 70,402 `usc_nodes`,
         12,913 people, **1 report** (18 parts), 86,945 bills, 274,729 titles. Only `bill_titles`,
         `legislation` and `court_decisions.docket_numbers` had a GIN index
1. [x] **Identifier parser**: `server/lib/search-query.js` + `search-query.test.js`
   (`node --test server/lib/search-query.test.js`). A registry of patterns, one per scheme, so a
   future type adds one entry. Returns every plausible reading, ranked; branches that match produce rows.
   - bills and laws: delegates to `parseBillQuery` (not duplicated)
   - executive orders: `EO 14160`, `E.O. 14160`, `Executive Order 14160`, `14160`
   - Supreme Court dockets: `25-332`, `24a884`, `145-orig`, `No. 25-332`
   - U.S. Code: `42 U.S.C. 1983`, `10 USC 1074c`, `42 U.S.C. § 300h-6` (en dashes vs hyphens, as in `server/usc.js`)
   - Federal Register document numbers: `2025-01234`
   - Ambiguity is tested: `25-332` vs a P.L.-style number, a bare `14160`
2. [x] **Migration** (applied 2026-11-28): `server/search.js` (exports `SCHEMA` and the search code) +
   `server/seed/create-search-indexes.js`, following `server/users.js` + `server/seed/create-user.js`.
   Safe to re-run; header comment with usage; `--dry-run` prints the SQL and applies nothing. Creates
   the extensions, a stored `tsvector` (generated column) on each title/name column, GIN indexes, and
   trigram GIN indexes on titles, `people.name` and identifier columns. Branches:
   - executive orders and memoranda: `executive_documents.title`; id: `number`, `source_id`
   - Supreme Court decisions: `court_decisions.name`; id: `slug`, `docket_numbers`
   - U.S. Code sections: `usc_nodes.heading`; id: `identifier`, `number`; current units only
     (`last_seq` equals the title's release)
   - reports: `title` and `short_title` in one vector
   - bills: `bill_titles` (every title) + `legislation.title` for bills with no status loaded; one row
     per bill, no proposal grouping, no title-kind weights
   - **Cost warning**: adding a generated column to a large table rewrites it (`legislation`, about
     86,000 rows). Allowed, but the cost is stated before running it.
3. [x] **GraphQL `search(query, kinds, page, perPage)`** in `server/schema.js` and
   `server/resolvers.js`: the common row shape plus counts per `kind` for the filter rail. `billSearch`
   stays untouched (used by `/congress`). One-word searches like "act" (about 4 s today) must not get worse and
   ideally get fixed here: cap candidates per branch, or require a minimum length. Restart the server
   after schema or resolver changes.
4. [x] **Home page** at `/`: search box, "What would you like to explore?", example searches (`H.R. 1`,
   `EO 14160`, `birthright citizenship`, `42 U.S.C. 1983`), results grouped by kind with counts in the
   rail, each row linking to its existing page:
   `/congress/...`, `/:slug/executive-orders/eo/:number`, `/:slug/memoranda/doc/:documentNumber`,
   `/supreme-court/<natural court>/<slug>`, `/code/<title>/<section>`, `/reports/:slug`.
   Dark teal design (`features/redesign-dark-teal`; classes in `client/src/index.css`, `PageLayout`,
   rail conventions, Inter + JetBrains Mono, teal `#0f766e`; no inline styles). Query in
   `client/src/queries.js`; Apollo hooks from `@apollo/client/react`. `/` with no `?q=` shows the
   prompt and examples; `/?q=…` shows results. Move the presidents list to `/presidents` (route in
   `App.jsx`; keep the `Presidents` component) and update every link that meant "the presidents
   list": the header/nav home link, `Link to="/"` and `navigate('/')` calls, and breadcrumbs on
   `/:slug/...` pages.
5. [x] **Synonyms**: `server/seed/data/search-synonyms.json` (a note per entry, like `bill-names.json`),
   expanded in the query (`server/lib/search-text.js`). Two entries.
6. [x] **Typos**: `pg_trgm` fallback when full-text finds fewer than 5 rows.

**Checked** (2026-11-28, all run): 23 unit tests pass (`search-query`, `search-text`, `bill-search`). Timed
against the live database, five runs each, warm, `search()` itself (not over HTTP):

| Search | Before | Now | Statements |
|---|---|---|---|
| "act" (one word) | 1.2 to 3.9 s | about 250 ms | 13 to 2 |
| "birthright citizenship" | 237 ms | about 175 ms | 2 |
| "EO 14160" | 149 ms | about 160 ms | 2 |
| "Affordble Care Act" (typo) | 10.4 s | 0.4 to 1.0 s | 8 |

The first search after the server starts is slow whatever the query (8 s for "act"): the database's
cache is cold. Looked at in headless Chrome: the home page, results, a kind filter, the typo note and
`/presidents`; `/tags` still has its rail. Not checked by hand: typing in the box (the caret when the
address updates), the back button, and the page on a narrow window.

## Done
- [x] Unified search, Phase 1 (2026-11-28): `server/lib/search-query.js` (identifier registry: bill, law, eo,
  docket, usc, fr), `search-text.js` (minimum length, synonyms), `server/search.js` (`SCHEMA`, one branch per
  kind, the merge), `server/seed/create-search-indexes.js` (applied; `--dry-run`), GraphQL `search`
  (`SearchPage`, `SearchResult`, `SearchKindCount`), `client/src/pages/Explore.jsx`, `SEARCH` in `queries.js`
- [x] Applied to the live database: `pg_trgm`, `unaccent`; generated `title_search` / `name_search` /
  `heading_search` on `executive_documents`, `court_decisions`, `usc_nodes`, `reports`; GIN and trigram
  indexes; `executive_documents (number)`. No large table was rewritten (the rewrites took 0.1 to 4.9 s each);
  `legislation` was not touched. Largest index: 43 MB on `bill_titles.title`
- [x] The home page is search, at `/`; the presidents list is at `/presidents` (nav, three breadcrumbs)
- [x] Home page redesigned to the Atlas reference (`server/references/search-design/c-atlas.html`),
  2026-11-29: a centred title and a square search box with a square button; a square tile for each kind
  with its real count, how to search for it, and two real examples to click; and a strip of documents
  by year. Square corners everywhere and one colour (the accent): the reference's colour for each
  branch of government (top borders, hover borders, counts) is not used (user, 2026-11-29). The results
  page's box is square too (`.search.angular`, via `SearchBox className`), so the two match; the search
  boxes of other pages are unchanged. GraphQL `exploreOverview` (counts, examples by ref resolved by
  `resolveRefs`, documents per year), cached ten minutes and looked up as the server starts
  (`warmSearch`, called from `server/index.js`) so the first visitor does not wait for a cold database
- [x] `server/lib/bill-search.js`: `parseBillQuery` ("H.R. 1", "hr1", "H. J. Res. 12", "Senate Bill 5",
  with the Congress before or after: "119-hr-1", "H.R. 1 (119th Congress)"; "Public Law 119-21",
  "P.L. 119-21", "Pub. L. No. 119-21", "Private Law 115-1") and `titleKind`. Test: `bill-search.test.js`
- [x] `parse-bill-status.js` reads `<titles>`; `load-bill-status-bulk.js` stores them in `bill_titles`
  (replaced on each load; a bill without stored titles is re-stored even if unchanged). Full-text
  indexes on `bill_titles.title` and `legislation.title`; index on bill type and number, and on Congress
- [x] `server/seed/load-bill-names.js` loads our names (Green New Deal: H.Res. 109 and S.Res. 59, 116th)
- [x] GraphQL `billSearch(query, congress, billType, year, page, perPage)`: rows grouped by proposal,
  `matchedTitle` / `matchedTitleType`, `identifier`, `congressCounts`
- [x] `/congress`: search box across every Congress (`?q=` in the address), Congress facet with counts
  in the rail. `/congress/:n`: the search box uses the same search, scoped to that Congress, best match
  first, with a link to search all Congresses. Rows show the matched title where it differs
  (`BillRow.jsx`, shared by both pages)
- [x] Titles loaded for the 115th–119th Congresses (2026-10-11): 274,481 titles. The 115th, 116th and
  118th had title-only rows until then; loading their status added their history too (+275 MB, database 2,124 MB)
- [x] Speed: each title's words stored as a column (`bill_titles.search`, `legislation.title_search`,
  generated), the search parsed once per query, and the page and its counts in one query. Most
  searches 200–900 ms warm

## Todo

- [ ] Ranking across kinds: with coverage scoring, a U.S. Code heading that is the whole search ("Citizenship",
  "Supreme Court") leads the bills, and for "act" the short acts ("AIM Act") lead, as they are most
  of their titles. Judged reasonable for a bare word (the statute section is likelier what was meant), but
  it is a judgement and has not been tried on real use
- [ ] A synonym hit is scored by the typed word's coverage, so "Obamacare" ranks a title that has only the
  word the same as one that is the Act. Fine until the Act itself is loaded (the 111th Congress)
- [ ] The cap keeps 2,000 candidates in index order, not by rank, so a very common word can miss its best
  match. A second word fixes it
- [ ] Typo search compares the whole title, so a misspelled word inside a long title is missed ("Dodd Frnak"
  finds nothing). Matching each word of a title needs a word list (`pg_trgm` over `ts_stat` words)
- [ ] The Affordable Care Act, the Voting Rights Act and other laws before the 115th Congress are not in
  results: those Congresses are not loaded. A search for them finds only later bills that mention them
- [ ] The year strip counts orders (from 2001), memoranda (from 2009) and decisions (from 2020), not bills:
  bills are loaded from 2017 only and number up to 12,000 a year, so with them every earlier year was a
  sliver and the strip showed where loading began. It says so under the strip. Revisit when more
  Congresses are loaded
- [ ] The tile examples are chosen by hand in `OVERVIEW` (`server/search.js`); a ref with no row is
  dropped. The Reports tile has one report because there is one
- [ ] Searching while typing: `Box` is keyed by the address's search, so it remounts when the address
  updates 400 ms after the last key. Check the caret does not jump when editing the middle of a search
- [ ] A search typed with fewer than 3 characters says nothing (the page shows the prompt)
- [ ] Report titles are searched, but there is one report; `report_parts` titles are not

- [ ] Group bills across versions and Congresses so "ACA" returns one result: `features/legislative-efforts`
- [ ] Later, rebuild `billSearch` on the shared engine so `/congress` and `/` behave the same (today they
  rank bills differently: `billSearch` weights kinds of title and groups by proposal; `search` does not)
- [ ] Congresses before the 115th are not loaded (no bills at all)
- [ ] The Office of the Law Revision Counsel's Popular Name Table (uscode.house.gov) for enacted laws
  of every era ("Affordable Care Act" → Pub. L. 111-148); points to laws we may not have loaded
- [ ] Remove the dead Federal Register search from the executive order lists once `search` replaces
  it (`features/executive-orders` Todo "Fix search function")

- Out of scope for Phase 1 (noted, not built):
  - [ ] Body: full-text over document text. Needs `text` columns derived from `structure`, which is not
    plain text today (only 275 Obama orders have `executive_documents.body`), and a `ts_headline`
    snippet. Search within bill text (`legislative_document_sections`; a full-text index costs storage)
  - [ ] Name search: `people` joined to `bill_sponsors`, `executive_documents.president_id`,
    `court_votes`, `case_opinions.author_id`; find the person, then their documents by role
  - [ ] `pgvector` (optional, later)
  - [ ] A search index table replacing the branches (the row shape is the contract)
  - [ ] State governments and historical documents (a speech, a declaration): one table and one branch each
