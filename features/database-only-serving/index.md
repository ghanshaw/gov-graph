# Database-only serving

## Status
Phases 1–3 done 2026-11-29. Found while debugging a live "Bill not found" report (H.R. 4346, 117th
Congress): the row was in the database all along; the `bill` resolver was silently calling
Congress.gov live and returning null when that call failed (missing/invalid `CONGRESS_API_KEY` on
Railway). An audit of every document-serving code path followed, then the fix: executive
orders/memoranda and bills/laws now read only from the database; PDFs are stored on first view
instead of re-fetched on every view. Phase 4 (verification sweep) and the deferred full PDF-storage
rethink (see Later) remain.

## Goal
Third-party publisher sites (Congress.gov, the Federal Register, govinfo, CourtListener, …) are for
**downloading** data, never for **serving** it. Every page a visitor loads should be answered entirely
from our own database (and, for PDFs, our own disk storage); a publisher's site should appear only as
an outbound link ("Congress.gov ↗", "Federal Register ↗"), never as a dependency of the response. If a
publisher's API is down, slow, rate-limited, or missing a key, govgraph should still serve whatever it
has already downloaded — correctly and completely, not with a false "not found".

This is not a performance optimization (caching). It is a correctness and ownership rule: every fact
the app shows is backed by a database row we loaded on purpose, same as U.S. Code, Reports and Supreme
Court decisions already are.

## Audit: what already follows the rule, and what doesn't

### Already database-only (no changes needed)
- U.S. Code (`server/usc.js`)
- Reports (`server/reports.js`)
- Supreme Court decisions (`courtDecision`, `courtDecisionByCourtListenerId`, `decisionOpinion`,
  `caseGraph` in `server/resolvers.js`); CourtListener is touched only by `seed/cases.js`, a downloader
- Timeline, People, Search, Sources, Population, Economic Data resolvers — checked, no live calls

### Executive orders & memoranda — live calls to the Federal Register API on every request
All in `server/resolvers.js`, all hitting `https://www.federalregister.gov/api/v1/documents`:
- `executiveOrders` — the EO/memoranda list pages
- `executiveOrderYearCounts` — one live request per year shown in the list rail
- `executiveOrder(number)` — **the EO detail page's header facts** (title, signed/published date,
  president, citation); `structure`/`body` are already read from `executive_documents`, but the base
  object those fields hang off is not
- `presidentialDocument(documentNumber)` — same problem, for the memorandum detail page
- `executiveOrderText(number)` — fallback full text when nothing is stored yet
- `server/pdf.js`: `executiveOrderPdfUrl`/`documentPdfUrl` ask Federal Register live to resolve a PDF's
  URL before streaming it

`executive_documents` already stores `doc_type, number, title, signed_date, source_id, source_url,
structure, source_html, body, president_id` — but not `citation`, `abstract`, `published_date`,
`full_text_xml_url`, `raw_text_url`, `body_html_url`, `pdf_url`, or `topics`, which is exactly what
those resolvers go fetch live instead of reading from a row.

### Bills & laws — live calls to Congress.gov on every request
All in `server/resolvers.js` + `server/lib/enacted-laws.js`, hitting `https://api.congress.gov/v3`:
- `bill(congress, billType, billNumber)` — **the bill detail page; the actual bug.** Always live;
  `legislation`/`bill_actions` only overlay `actions`, never the base title/sponsor/policy
  area/dates. A dead or missing `CONGRESS_API_KEY` makes a bill that is fully loaded in the database
  read as "not found."
- `bills(congress, billType, ...)` — the Congress session list; only the `order=introduced` path
  reads the database (`storedBills`); every other sort order falls back to Congress.gov live
- `laws` — **dead code.** Confirmed unused: `GET_LAWS` (`client/src/queries.js`) is defined but never
  imported by any page. Delete the resolver and the query.
- `enactedLaws` → `server/lib/enacted-laws.js` — used by the Congress session page's "Enacted laws
  only" view. Makes three live calls per request: Congress.gov's law list, govinfo's package list, and
  a live HTML scrape of govinfo per law just to read the Statutes-at-Large citation off the page text.

### PDFs — live passthrough on every view, no storage at all
`server/pdf.js`'s `sendPdf` streams bytes live from govinfo/congress.gov/Federal Register on every
single request. Nothing is written to `gov-graph-data`, nothing is recorded in `fetch-log.jsonl` —
unlike every other file the app touches. Compare to Supreme Court opinions
(`server/lib/decision-storage.js`'s `readPdf`): downloaded once via `mirrorFile`/`recordFetch`, read
from disk forever after.

- (user, 2026-11-29) Full PDF storage (one program per document type, fetched once like every other
  file in `gov-graph-data`, covering EOs, memoranda, every bill text version, reports) is a bigger
  rethink of PDF management generally and is deliberately **deferred** (see Later). For now: a light
  touch fix only, scoped to stopping the live re-fetch on every view.

## Todo

### Phase 1: executive orders & memoranda — store what's missing, stop asking live — done
- [x] Schema: added to `executive_documents` — `citation`, `published_date`, `abstract`,
      `full_text_xml_url`, `raw_text_url`, `body_html_url`, `pdf_url`, `topics TEXT[]`,
      `president_slug` (our own already-disambiguated slug, e.g. `donald-trump-47`)
- [x] Extended `fetch-federal-register-executive-orders.js`'s field list (`abstract`,
      `full_text_xml_url`, `raw_text_url`, `topics` were never collected before) and re-ran it for all
      8 files (4 presidents × 2 doc types) — reused the already-downloaded HTML bodies, only added
      the new metadata
- [x] `backfill-executive-document-fields.js`: fills those columns from the Federal Register JSON on
      disk, matched by `source_id`. 1,554 rows updated, no new network calls beyond the one-time
      re-fetch above
- [x] Rewrote `executiveOrder(number)`, `presidentialDocument(documentNumber)`, `executiveOrders(...)`
      (paginated/filtered `SELECT`, `president_slug` matched exactly — no more signing-date
      arithmetic to tell the Trump terms apart), `executiveOrderYearCounts(...)` (one `GROUP BY` query
      replacing N live requests) as pure `SELECT`s on `executive_documents`
- [x] Rewrote `executiveOrderText` to read `source_html` only; deleted the live-HTML branch
- [x] Verified directly (no Apollo): `executiveOrder`, `executiveOrders`, `executiveOrderYearCounts`
      all return correct data with zero network calls
- [ ] Update `gov-graph/CLAUDE.md`'s Executive Orders feature notes (the "still asks Federal Register
      live" caveats no longer apply)

### Phase 2: bills & laws — store what's missing, stop asking live — done
- [x] Rewrote `bill(congress, billType, billNumber)` entirely from `legislation` +
      `legislation.details` (sponsors, policy area, text versions built from stored `packageId`s as
      govinfo PDF links, laws) + `bill_actions`. Not loaded → returns `null` honestly
- [x] Extended `storedBills` with `byLatestAction` (sorts by `details.latestAction.date`, the closest
      match to Congress.gov's old live "updateDate" sort); `bills` now always reads the database,
      returning an empty page rather than falling back live when a Congress isn't loaded
- [x] Deleted the `laws` resolver, its schema field, and `GET_LAWS` (`client/src/queries.js`) —
      confirmed dead code, not used by any page
- [x] Added `legislation.statute_citation`, `legislation.slip_law_url`, `legislation.law_details_url`
- [x] New loader `seed/load-enacted-laws.js`: reads bills/law numbers from `legislation.details.laws`
      (no more live Congress.gov law list), only asks govinfo (publication list + each law's own
      printed page for its citation, mirrored to disk, never re-fetched). Run for Congresses 115–119
      (pub and priv)
- [x] Rewrote `server/lib/enacted-laws.js`'s `enactedLaws()` to read `legislation`/`bill_actions` plus
      the three new columns; makes no live calls
- [x] Verified directly: `bill(117, hr, 4346)` (the original bug report) and `bill(119, hr, 10794)`
      both resolve correctly; `bills`, `enactedLaws` also checked
- [ ] Update `gov-graph/CLAUDE.md`'s Congress feature notes to match

### Phase 3: PDFs — light touch (store the bytes, not just resolve the URL live) — done
- [x] `server/pdf.js`'s `sendPdf`: checks `mirrorFile(url)` for a file already on disk first
- [x] Present → streams straight from disk, no network call
- [x] Missing → fetches once, verifies `%PDF-` magic bytes (same check as `decision-storage.js`'s
      `readPdf`), writes to the mirrored path, calls `recordFetch(file, url)`, then streams it
- [x] Every request after the first is disk-only
- [ ] Leave `executiveOrderPdfUrl`/`documentPdfUrl` (the live Federal Register *metadata* lookup for
      "what is this document's PDF URL") as is for now — could now read the stored `pdf_url` column
      instead (Phase 1 added it) but not yet done; cheap and short-cached meanwhile

### Phase 4: sweep and verify
- [x] `node --test` across `server/lib/*.test.js`: 138 pass, 0 fail
- [x] Hit `bill`, `executiveOrders`, `executiveOrderYearCounts`, `enactedLaws` directly against the
      resolvers (no Apollo) and via a live local server + `curl` to `/graphql`; confirmed correct data
      with the process otherwise network-isolated from Congress.gov/Federal Register for these paths
- [ ] Re-check the full server tree once more for any remaining live call on a page-serving path (the
      original audit found none outside `resolvers.js`, `lib/enacted-laws.js` and `pdf.js`; worth a
      second pass now that those three are rewritten, in case something was missed)
- [ ] `executiveOrderPdfUrl`/`documentPdfUrl` in `pdf.js` could now use the stored `pdf_url` column
      instead of a live Federal Register lookup (not done; see Phase 3 note)

## Decisions / Notes
- (user, 2026-11-29) Principle: one table per document type; resolvers only `SELECT`; links (to the
  publisher's own page) are stored data, never computed by calling an API on the fly.
- (user, 2026-11-29) PDF storage is being treated as two separate problems. Today: stop re-fetching
  the same bytes on every view (Phase 3, light touch, see below). Later: a full rethink of PDF
  management generally — one program per document type (EOs, memoranda, every bill text version,
  reports), fetched once like every other file in `gov-graph-data`, recorded in `fetch-log.jsonl`,
  registered in `sources.json`. Deferred on purpose; not part of this feature's Todo.
- `laws` (resolver) and `GET_LAWS` (client query) were found to be unused dead code during the audit,
  not a second live path that needed merging with `enactedLaws`.
- The live calls audited and left alone: `seed/cases.js` (CourtListener), `seed/fetch-*.js` (every
  downloader), `server/lib/decision-storage.js`'s `readPdf` (already download-once-and-store). These
  are downloaders, not servers — exactly what third-party sites should be used for.

## Later
- Full PDF storage program (see Decisions above): eager fetch scripts per document type, no live
  lookup of any kind at request time, not even for resolving a PDF's URL
- U.S. Code: no per-section PDF stored today (served as structured text); decide whether the
  release-point PDF itself should be stored
- Re-run `enacted-laws`'s govinfo lookups on a schedule as new laws publish, rather than only once
