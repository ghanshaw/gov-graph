# Data Sources

Renamed 2026-10-13 to follow `GLOSSARY.md`: the middle level of the sources is a **program** (statistics) or
**collection** (documents), stored in `source_programs`; "dataset" in older entries below means the same. A *series* is
one date-and-value line (`economic_series`).

## Status
In use (2026-10-14; downloads shown in the app 2026-10-21). The sources are recorded and loaded: 45 organizations, 8 lineage entries, 44 programs, about 24,300
files, and all 51,406 economic and demographic series linked to a program. `/sources` and `/sources/:program` read
them. Economic data no longer uses API keys (2026-10-13). Next: Congress.gov off its key (including the app's live call),
then govinfo and CourtListener; the contact address only where required. The Statistical Abstract's Phase 3 adds
the programs its source notes name: for all 30 sections (2026-10-14), most not yet
collected (`collected: false`, `access.best`): 250 organizations, 10 lineage entries and 409 programs.

## Goal
Keep track of every source GovGraph uses: who publishes it, what it is, which files were downloaded and when,
its licence, how it is fetched, and where it sits in the Statistical Abstract (`features/statistical-abstract`).
Publishers are increasingly not U.S. federal agencies (international bodies, foreign governments, industry,
universities), and agencies are renamed, merged, moved and abolished, so the publisher is a record of its own
with a history.

## Decisions
- Four levels: organization → dataset → file → series (user and Claude, 2026-10-13).
- Bulk downloads from the publisher are preferred over APIs, and APIs with keys least of all (user, 2026-10-13).
- Every dataset records its licence or terms where they can be found (user, 2026-10-13).
- A dataset the Statistical Abstract never cites is flagged, with the reason it was added (user, 2026-10-13).
- A contact address goes in a fetch's User-Agent only for publishers that require one (BLS:
  `BLS_CONTACT_EMAIL`) (user, 2026-10-13). The dataset records whether it is required.
- Recording the sources comes before collecting anything from the Statistical Abstract (2026-10-13).

## The model

**Organization**: the agency or body. Name, short name, kind (`federal`, `state`, `international`,
`foreign-government`, `industry`, `academic`, `nonprofit`, `private`), parent (BLS → Department of Labor),
country, website.

**Organization lineage**: predecessor → successor, date, kind (`renamed`, `merged`, `transferred`, `split`,
`abolished`), and the document that did it as a reference (`fr:`, `usc:`, `bill:`, like `periods.json`), so it
becomes a link once that document is loaded. E.g. ERDA → Department of Energy (1977); Bureau of Mines' minerals
work → USGS (1996); Office of Technology Assessment abolished (1995).

**Dataset**: a program or publication (the Current Population Survey; the national accounts; Debt to the Penny;
OMB's Historical Tables; the Statistical Abstract itself).
- Organizations with a role: `publisher`, `producer` (Census runs the CPS for BLS), `distributor`.
- Kind: `statistics` or `documents` (Federal Register, bills, opinions, the U.S. Code).
- Licence (below), terms URL, date the terms were checked.
- Access: `bulk`, `file`, `api`, `api-key`, `page` (scraped HTML), `archive` (Internet Archive); the best one
  available is recorded and the one used, if different, with why.
- Status: `active`, `discontinued`, `moved` (with the successor dataset).
- Homepage, description (GovGraph's own words).
- In the Abstract: derived from the Abstract tables that cite it. A dataset cited by none is shown as **Not in the
  Statistical Abstract** with `outside_abstract` saying why (started after 2011; the Abstract used another source
  for the measure; a document source). A test refuses a dataset with neither.

**File**: what was downloaded. URL, path in the data folder, fetched at, size, sha-256, and the Internet Archive
capture when it came from there. Written by the fetch scripts through one shared helper, never by hand. Files
already in the data folder are backfilled by scanning it (date from the file, URL from the mirrored path).

**Series**: `economic_series` gains `dataset` (replacing the free-text `source` key: `bea`, `treasury-mts`, …),
the file it was read from, and its subsection and `placement` (`features/statistical-abstract`).

Organizations, lineage and datasets are written by hand in `server/seed/data/sources.json` and loaded by
`server/seed/load-sources.js`; schema in `server/lib/sources.js`.

## Licences
| Value | Meaning | Examples |
|---|---|---|
| `public-domain` | U.S. federal works (17 U.S.C. § 105), or dedicated (CC0) | BLS, BEA, Census, @unitedstates |
| `open-licence` | Named licence and the attribution it asks for | World Bank (CC BY 4.0), UK (Open Government Licence) |
| `free-with-terms` | Free to read; the terms limit reuse (what they limit is recorded) | Michigan consumer sentiment |
| `licensed` | Paid or licensed | NAR existing-home sales, Conference Board |
| `unchecked` | Terms not yet read | |

The licence is on the dataset, not the organization: a federal publication can reprint private data that stays
the private publisher's (the Statistical Abstract warns of this for its private-source tables), and foreign
governments' data is not public domain under U.S. law.

`licensed` datasets are listed with a link and not collected, for now (user, 2026-10-13).

## Moving off API keys
The three still to do come after the Statistical Abstract's Phase 5b download (user, 2026-10-19).
| Used before | Bulk instead | Status |
|---|---|---|
| EIA API (`EIA_API_KEY`) | EIA petroleum bulk file `PET.zip` (www.eia.gov/opendata/bulk/), no key | **Done** 2026-10-13: 12 series, same values |
| BLS API (three headline unemployment series) | `download.bls.gov` survey file `ln.data.1.AllData` | **Done** 2026-10-13: same values |
| Census API (new-home prices, `CENSUS_API_KEY`) | New Residential Sales history spreadsheet `price_cust.xlsx` | **Done** 2026-10-13: 764 months, same values |
| Congress.gov API (`CONGRESS_API_KEY`) | govinfo BILLSTATUS bulk (already used for whole Congresses) | To do; the app also calls it live (`resolvers.js`) |
| govinfo API (`GOV_INFO_KEY`) | govinfo bulk data | To do (enacted laws' citations, CPD texts) |
| CourtListener API (`COURTLISTENER_TOKEN`) | CourtListener bulk exports; the API may stay for finding new slip opinions, as the exports are periodic | To do |

EIA's bulk file is updated weekly, a few days behind the API (the October 8 file ends with October 6 prices). The
files fetched from the APIs before are kept in the data folder (`api.eia.gov/`, `api.bls.gov/`, `api.census.gov/`)
and still belong to their programs; nothing reads them.

Each change is checked by comparing the series before and after: same values, same dates.

## The page
`/sources`, read from the database: datasets grouped by organization, filters for kind, licence, access, status
and in / not in the Abstract; each dataset opens to its files and the series made from them, with the Abstract
tables that cite it. The Demographics "Source Files" tab and the file viewer (`/population/file?path=`) move
here. The Abstract's coverage report (`features/statistical-abstract`, Phase 3) is a view of the same tables.

## Open questions
- Granularity: is OMB's Historical Tables one dataset or one per table? Leaning: one per publication as the
  publisher names it; tables are files.

## How it is built
- `server/seed/data/sources.json`: organizations, lineage, datasets, entered by hand. A dataset's `paths` are
  prefixes of its files' paths in the data folder (longest wins); `series_sources` names the `source` keys of
  series read from many files (demographic series). Every other series goes by its file (`seriesFile`).
- `server/lib/sources.js`: vocabularies, `checkSources`, `pathMatcher`, `seriesMatcher`, `urlFromPath`, schema
  (`source_organizations`, `source_lineage`, `source_programs`, `source_program_organizations`, `source_files`,
  `economic_series.dataset`). Test `sources.test.js`: the file is sound, every series has a dataset.
- `server/seed/load-sources.js [--dry-run] [--no-files]`: stores the sources, scans the data folder (sha-256,
  kept until a file's size or time changes; first run about 50 s, then about 40 s), links series. Reports files
  that match no dataset.
- Fetch log: `recordFetch(file, url, { archive })` (`lib/data-dir.js`) appends to `<data dir>/fetch-log.jsonl`;
  every fetch script and loader that downloads into the data folder calls it. Files fetched before it have
  their URL guessed from the path (`url_inferred`).
- `lib/series-storage.js` sets `economic_series.dataset` on every store.
- `server/sources.js`: `sourceDatasets`, `sourceDataset(slug)` (folders, national series, lineage),
  `sourceFiles(dataset, folder)` (its own query, so opening a folder does not replace the page's dataset in
  Apollo's cache), `sourceVocabulary`. Pages `DataSources.jsx` (filters: publisher kind, terms, fetched by,
  Statistical Abstract), `SourceProgram.jsx`.

## Findings (2026-10-13)
- **University of Michigan consumer sentiment**: the usage agreement forbids reproducing, distributing or
  publishing the data without written consent. It is shown on the Economy page and the timeline. Not changed;
  needs a decision.
- **Freddie Mac mortgage rates**: the PMMS page allows use with attribution, but the site's Terms of Use forbid
  publishing data and automated collection without an agreement. Recorded as free-with-terms; needs a decision.
- **Supreme Court Database** moved from scdb.wustl.edu (refuses connections) to scdb.la.psu.edu; `seed/scdb.js`
  still names the old address. Its licence was not found.
- Several fetchers send `BLS_CONTACT_EMAIL` to publishers that do not require it (BEA, Census and other single
  files in `fetch-economic-series.js`, `fetch-reports.js`), against the decision above. Not changed yet: removing it
  could make a publisher refuse; to be tried source by source.
- The data folder has both `census.gov/` and `www.census.gov/`, `usitc.gov/` and `www.usitc.gov/` (some fetchers
  bypass `mirrorFile`, which drops "www.").
- `courtlistener.com/scotus-slip-opinions.json` is GovGraph's own match list, not a download.

## Done
- [x] Not-fetched notes (2026-10-22): every program on the download list with something missing has `not_fetched`, a
  sentence saying what and why, shown under its row on `/sources` ("Not fetched (the site refuses scripts): …") and in
  its Download list; `needs` gains `app` (only a web application) and `refused` (the site refuses scripts). OPM's
  Federal Workforce Data through its open API (`index` entries: a JSON list of records filling each file's address and
  name): employment, accessions and separations, every month from 2005, as Parquet (728 files, 13.9 GB measured)
- [x] Still-to-get pass over 16 programs (2026-10-21). Downloader: `--retry` tries files that failed when measured and
  records what they answer now; entries may carry `key` (an API key from `server/.env`, never written down) and
  `signed` (a URL that hands out a short-lived address, logged under the URL asked). Got: the Census International
  Database (API with `CENSUS_API_KEY`, which the API now requires: 227 countries, 1950–2100, 3 files), the FBI's Crime
  Data Explorer downloads (117 files, 183 MB; the NIBRS indicator tables, 50 GB, left out), NCVS 2016, Nonemployer
  2017 (its folder listing is refused by Census's firewall; files by name), AHS table specifications (named differently
  each year), CMS-64 fiscal 2016 from data.medicaid.gov, 21 NCES table pages in place of spreadsheets NCES links but no
  longer serves, two Census files that had failed. Left: OPM (record-level monthly files through the browser only;
  which months is a decision), CDC HIV and OPTN (refuse scripts), SEER, NCSC and juvenile court (web applications),
  medicaid.gov's yearly CMS-64 zips (Akamai), one Census school-finance file (firewall)
- [x] Downloads in the app (2026-10-21): every file 5b fetched belongs to the program whose download list fetched it
  (`plannedFiles` in `lib/downloads.js`, shared with `fetch-downloads.js`; paths compared without case), so all 45,561
  files (37 GB) now sit under a program, none unmatched. Each program page has a "Download list" section (what
  `downloads.json` asks for, files on disk of those listed, what is not on disk and why, folders that listed nothing,
  anything left to settle: API key, web pages only, a decision); `/sources` has a Downloads filter (Files on disk, Still
  to get, No file to get, Nothing downloaded) and marks "Downloaded, not loaded" and "Still to get". GraphQL
  `SourceProgram.downloadPlan` / `downloadState`, read from the files. As of today: 177 programs done, 85 still to get,
  18 with no file to get; 142 listed files not on disk (119 answered with a web page, 23 refused)
- [x] Coverage of the Statistical Abstract: `/sources/abstract-coverage`, each program's Abstract tables, table counts in the list (2026-10-14)
- [x] Agreed the model (2026-10-13)
- [x] `sources.json`: 44 organizations, 8 lineage entries, 43 datasets; non-federal terms read and dated (2026-10-13)
- [x] Schema, loader, test (2026-10-13)
- [x] Fetch log in every downloader; 22,797 files backfilled from the data folder (2026-10-13)
- [x] Every economic and demographic series linked to its dataset, and set on each store (2026-10-13)
- [x] `/sources` and `/sources/:slug` from the database, checked in Chrome (2026-10-13)

- [x] Renamed dataset → program (2026-10-13): `source_programs`, `source_program_organizations`, `source_files.program`,
  `economic_series.program` (tables and columns renamed in place, nothing reloaded), `sources.json` `programs`,
  GraphQL `SourceProgram`, `/sources/<program>` (`SourceProgram.jsx`); list headings Programs / Collections

## Todo
- [ ] Revisit Michigan sentiment and Freddie Mac: both kept for now although their terms forbid republishing (user, 2026-10-13)
- [ ] Contact address only where required: drop `BLS_CONTACT_EMAIL` from the other fetchers, checking each still works
- [x] Economic data off API keys: EIA, BLS and Census from bulk or published files, checked identical in the database (2026-10-13)
- [ ] Replace the remaining API-key fetches (Congress.gov, govinfo, CourtListener) with bulk files, one source at a time
- [ ] Fold the Demographics Source Files tab in; make the file viewer (`/population/file`) read any dataset's files
- [ ] Point `seed/scdb.js` at scdb.la.psu.edu; check its licence
- [ ] Put the stray `www.` folders under one path
- [ ] More lineage (agencies whose history matters for a series as it is collected)
