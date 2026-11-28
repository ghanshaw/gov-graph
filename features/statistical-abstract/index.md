# Statistical Abstract

## Status
2026-10-14: Phases 0, 1, 2 and 4 done (4 except showing wanted tables as not yet here). **Phase 3 is done**
(2026-10-14): every table has its programs, coverage, shape and, where held, its series; the report is at
`/sources/abstract-coverage` and on each program's page. Phase 4 is done too (2026-10-14). **Phase 5** (collect) is under way: the national accounts' 20 tables (2026-10-15), the CPI's 5 and the CPS's 20 (2026-10-17) are loaded; every file is now downloaded (5a list 2026-10-18, 5b download 2026-10-19: 21,245 files, 33 GB); next 5c, loading section by section from disk. Every table's subsection, printed page, title and source note is in
`server/seed/data/statistical-abstract-tables.json` (not the database); every measure is placed from them in
`placements.json`. The sources (publishers and programs) are `features/data-sources`; the Abstract as a taxonomy is
`features/taxonomies`.

## Goal
Use the **Statistical Abstract of the United States, 2012** (131st edition, the last the Census Bureau published;
it ended the program on October 1, 2011) as the foundation for all the data GovGraph collects:

1. **A shopping list.** Every table (about 1,400 in 30 sections) has a source note naming the agency or body and
   publication behind it. Collect that publisher's current, full data, not the Abstract's 2011 snapshot.
2. **The organisation of the data.** The timeline's catalogue follows the Abstract's order, section →
   subsection (Construction and Housing → Home sales, Homeownership, …).

## Decisions
- The 2012 edition, not the 2010 one first linked (user, 2026-10-13).
- Every section is in scope, including Puerto Rico and the Island Areas and International Statistics, and
  tables broken down by state or country, not only national time series (user, 2026-10-13).
- "Download all the data referenced in the abstract" (user, 2026-10-13): each table's source is traced to its
  publisher today and collected from there. The Abstract's own numbers are kept as files, not loaded as series.
- A series belongs to exactly one subsection, for now (user, 2026-10-13). The Abstract's ordering is used as is.
- Where the Abstract does not place a series, GovGraph chooses its subsection, and **says so**: every series
  records how its place was decided (`placement`, below), and the catalogue marks the ones placed by judgement.
  A dataset the Abstract never cites is flagged on the sources page (`features/data-sources`).
- Tables whose source is licensed are listed with a link to the publisher and not collected, for now
  (user, 2026-10-13).
- The sources (`features/data-sources`) are recorded first (2026-10-13).
- Every Census "Current Population Reports" series (P20, P25, P60, …) is one program (user, 2026-10-13).
- The Economic Data rules stand: series as their publishers print them, nothing computed, separate files never
  joined.
- **Phase 5c (user, 2026-10-19):** sections in book order, 1 to 30. A snapshot table (one year broken down by
  something) loads its publisher's latest edition only, one value per printed row dated at its year; the yearly
  editions stay separate files, to be combined into series systematically later. By-place tables load the nation and
  the states now; metro areas, cities and counties wait for a place level of their own.

## Where a series sits (`placement`)
> Superseded 2026-10-13: placement is now the **measure's**, per structure, with `table` or `judgement`; see
> `features/taxonomies` (Measures and placements). The table below is kept for the reasoning.

| Value | Meaning | Recorded with it |
|---|---|---|
| `table` | The series appears in an Abstract table | the table number(s) |
| `subsection` | Its dataset is cited in the Abstract, but this series is in no table; it goes in the subsection where that dataset's tables are | the tables citing the dataset |
| `judgement` | Neither: GovGraph chose the subsection | a sentence saying why |

Examples: the unemployment rate is `table` (Labor Force, Employment, and Earnings). A series from a dataset that
started after 2011, or that the Abstract never used, is `judgement`. A test checks every series has a placement
and that a `judgement` has its reason, the way `series-names.test.js` checks names.

## Plan

### Phase 0 — the book
- [x] `2012-statab.pdf` (32 MB) in the data folder under
  `www2.census.gov/library/publications/2011/compendia/statab/131ed/` (2026-10-13)

### Phase 1 — sources (`features/data-sources`) — done 2026-10-13
Organizations, datasets, files and licences for everything already used, before anything new is collected.
Phase 2's downloads go through `recordFetch` and become files of the `statistical-abstract` dataset.

### Phase 2 — the Abstract's skeleton
- Fetch the index page, the 30 section pages and the six other pages (`census.gov/library/publications/2011/compendia/statab/131ed/<slug>.html`),
  and every file they link under `131ed/`: each table as `…/131ed/tables/12sNNNN.xls` (binary Excel), the section
  PDFs, front matter and appendices (`server/seed/fetch-statistical-abstract.js`). One request at a time, 500 ms
  apart; www2.census.gov answers 429 when pushed and the script waits. The other pages (rankings, brief, maps) link
  files of earlier editions (129ed, 130ed) only; not fetched.
- Read each table (`server/lib/statab.js`, test `statab.test.js` against copies in `server/references/statab-*`):
  number, title, headnote, column heads, row labels with depth, symbols, footnotes, notes, source note, "For more
  information" links, release date, years named (range and count), whether the rows are the states.
- Write `server/seed/data/statistical-abstract-tables.json` (`server/seed/build-abstract-tables.js [--dry-run]`): one
  line per table with its section, printed page, category in the book's taxonomy, title, whether the website links it,
  and its source note. Tables are evidence, so not in the database (user, 2026-10-13).
- Each section's PDF gives every table's printed page; the book's subsections start at the pages the contents give,
  so a table belongs to the last subsection starting on or before its page, or to the section itself before the
  first. The PDFs also hold the 10 tables the website does not link: 298, 697, 867, 966, 967, 1025, 1029, 1033, 1254,
  1400 (1,406 in all, as the contents say).

What the pages and files showed (2026-10-13):
- Each table file has the same layout: a description for screen readers naming the column-head rows ("column headers
  in rows 4 through 6"), "Table N. Title", the headnote in brackets, heads, body (".." per level in the row labels),
  symbols, "FOOTNOTES:", "Source: …", "For more information:" with links, "Internet release date: …".
- The web pages group tables into 206 subsections, listed alphabetically; the book's contents group them differently
  (147 subsections in `structures/statistical-abstract.json`). Web subsections interleave (Housing Sales is 973–980,
  inside Authorizations, Starts And Completions 968–981).
- 1,396 tables online. Not on any page, though inside the book's ranges: 298, 697, 867, 966, 967, 1025, 1029, 1033,
  1254, 1400. Listed twice: 587 (Labor Force Status; Employment Projections), 868 (Farms And Farmland; Crops).
- Some files carry another table's number: 12s0164.xls is "Table 160", 12s0208.xls "Table 204" (reported by the
  loader; the page's number is kept).

### Phase 3 — from source notes to datasets
- Read each source note into publisher(s) and publication. Group into programs in the sources (`sources.json`), reviewed by
  hand (expect a few hundred distinct publications).
- For each dataset: kind of publisher, licence, status today (active, renamed, moved to another agency,
  discontinued) with its successor, and how to get it (bulk file first).
- **Coverage report**: every table marked have / partly / wanted / licensed (not collected) / discontinued, and
  whether it is a time series, by place, or a single-year snapshot. Shown on the sources page and per section.

**Progress.** Coverage is kept by hand in `server/seed/data/statistical-abstract-coverage.json` (per table: `programs`,
`coverage`, `shape`, `in_hand` when the publisher's file is already downloaded, `note`), checked by
`server/lib/abstract-coverage.js` (test `abstract-coverage.test.js`: every table of a section listed in `sections`
is covered, programs exist, `licensed` only for licensed programs). Programs not collected yet are in `sources.json`
with `collected: false`, `paths: []` and `access.best`.

- **Section 14, Prices (2026-10-14), 20 tables:** 5 partly (CPI groups and items, FHFA by state, EIA gasoline by
  city, BEA PCE by type), 10 wanted, 2 discontinued (PPI stage of processing: ended with January 2016 data, successor
  FD-ID), 3 licensed (C2ER Cost of Living Index; CRB futures and spot indexes). 8 of the 20 are already in the data
  folder. New programs: BLS Producer Price Index (`wp`, `pc`), BLS Import/Export Price Indexes (`ei`), EIA Monthly
  Energy Review (`TOTAL.zip`), USDA Food Plans (monthly PDFs, CNPP), and licensed C2ER and CRB. CPI average prices
  (table 733) are BLS survey `ap`, kept under the CPI program. Not confirmed: who owns CRB today, and when CNPP came
  under FNS's site. Found (2026-10-14, user asked): CRB was bought by Barchart in 2001 without its futures index, and
  renamed cmdty in 2019; the futures index is the FTSE/CoreCommodity CRB Index (LSEG and CoreCommodity Indexes), so
  735 and 736 are two programs. CNPP has been part of FNS since 2017; FNS is becoming the Food and Nutrition
  Administration (announced 2026-04-30). CPI average prices stay in the CPI program (user).
- **Section 9, Federal Government Finances and Employment (2026-10-14), 34 tables:** 2 partly (OMB receipts and
  outlays, receipts by source), 29 wanted, 1 discontinued (Consolidated Federal Funds Report, ended with the FY 2012
  budget; successor USAspending, not comparable), 2 unpublished (Treasury Office of Tax Analysis data, 494–495; a new
  coverage value with no program). OMB Historical Tables still to download: 3.2, 4.1, 6.1, 7.1, 11.3. New programs:
  OMB Analytical Perspectives, Treasury savings bonds (Fiscal Data), USAspending (not in the Abstract; successor),
  Census CFFR (discontinued), IRS Data Book, SOI individual income tax statistics, OPM Federal Workforce Data
  (data.opm.gov, replacing FedScope and the printed series the Abstract cites), GSA Federal Real Property Profile.
  The Bureau of the Public Debt and FMS merged into the Fiscal Service on 2012-10-07 (lineage). To check when
  collecting: whether OPM's data covers the legislative and judicial branches (496), and whether Fiscal Data's savings
  bonds give dollars as Table 478 does.
- **Section 12, Labor Force, Employment, and Earnings (2026-10-14), 81 tables:** 4 partly (CPS employment status,
  by sex and race, unemployed summary, by education: what the unemployment series already loaded cover), 72 wanted,
  2 discontinued (Mass Layoff Statistics, ended by the 2013 sequestration; the one-off 2005 Survey of Workplace
  Violence Prevention), 3 unpublished (BLS's unpublished CPS data, 604, 605, 619: tabulating the microdata would be
  our own series). 21 tables are in the `ln` file already. CPS supplements and BLS reports from the CPS (foreign-born,
  veterans, disability, tenure, displaced workers, contingent work, minimum wage workers, union members, women's
  earnings) are all the CPS program; usual weekly earnings (`le`) and union members (`lu`) are CPS files still to
  download. New programs: BLS CES, LAUS (with the Geographic Profile), Employment Projections, JOLTS, Business
  Employment Dynamics, Mass Layoff Statistics (discontinued), ATUS, Productivity and Costs, National Compensation
  Survey (ECI, ECEC, benefits), QCEW, NLS, Injuries, Illnesses, and Fatalities, Work Stoppages; DOL's ETA
  (unemployment insurance) and Wage and Hour Division (state minimum wages); Census Current Population Reports (one
  program for every series, as decided; Historical Income Tables stay a program of their own for now); and three
  private ones with licences not yet checked: NSC Injury Facts (its terms page refused the request), the Union
  Membership and Coverage Database (unionstats.com; no terms stated), the Families and Work Institute's National
  Study of Employers.
- **The other 27 sections (2026-10-14, user: "do all the sections"), 1,271 tables:** drafted by matching each source
  note against patterns, one per publication (the script stayed in the session's scratch folder; the coverage file is
  the record), then reviewed program by program and about 20 tables corrected by hand. 16 tables with no source note in
  the tables file were read from the files or the section PDFs; 7 not online and not legible in the PDFs were assigned
  by judgement and say so (867, 966, 967, 1025, 1029, 1033, 1400). 331 new programs (3 of them there only as
  successors or official alternatives) and 188 organizations.
- **Totals, all 1,406 tables:** 1 have (House apportionment), 37 partly, 1,191 wanted (81 of them already in the data
  folder: NIPA flat files, `cu`, `ln`, PET.zip, population estimates, ACS), 84 licensed, 63 discontinued, 25 unpublished,
  5 compiled (a new coverage value: the Abstract compiled them from sources named in footnotes, not yet traced). Shapes:
  707 time series, 364 by place, 335 snapshots. `sources.json`: 250 organizations, 409 programs (366 not yet
  collected; 56 licensed, 65 licence unchecked, 24 discontinued).
- **Licences:** non-federal programs not read on the publisher's site are `unchecked`; ones known to be sold are
  `licensed` from GovGraph's knowledge (noted as not read), not from each publisher's terms. OECD and World Bank data
  are believed to be CC BY 4.0 but recorded as unchecked until read.
- **Confirmed on the web (2026-10-14):** Current Industrial Reports ended in fiscal 2011; EIA's Annual Energy Review was
  not produced for 2012 (folded into the Monthly Energy Review); BLS International Labor Comparisons was cut in the
  2013 sequestration; NOAA retired its billion-dollar disasters database after 2024 data (Climate Central continues
  it); OHSS replaced DHS's Office of Immigration Statistics in 2023. Other discontinuations (Financial Crimes Report,
  NJRP, Homicide Trends, CNPP's expenditures on children, ITA aircraft shipments, FCC telephone trends, Fed new security
  issues, FHFA MIRS) are marked "not confirmed" in their notes.
- **Coverage report (2026-10-14):** `/sources/abstract-coverage` (`pages/AbstractCoverage.jsx`) lists every table under
  its section and subsection (a heading row per subsection, in book order; user, 2026-10-14): shape, page, note, programs (linked) and a coverage chip, with a bar of the
  coverage split, rail totals and filters for coverage, shape and section (kept in the URL) and a search. Each program's
  page has "In the Statistical Abstract" with its tables (`components/AbstractTables.jsx`); the sources list shows each
  program's table count. Served by the `abstractCoverage` query and `SourceProgram.abstractTables` /
  `abstractTableCount`, read from the files (`coverageReport` in `lib/abstract-coverage.js`, cached until a file
  changes); nothing in the database. A program a table cites now reports `inAbstract: true`. On a program's page the
  heading rows read "Section › Subsection". Checked in Chrome at 606px and wide.
- **Checks closing Phase 3 (2026-10-14):**
  - *Homepages:* every program's homepage requested (409). 358 answered at once; 25 refused scripts and were opened in
    Chrome; 33 were wrong or moved and are fixed (CDC, BEA, NCSES, USPTO, uscourts.gov and others). ARIS's Trinity College
    site no longer answers (homepage is now the Abstract table). The U.S. Code download page (`us-code-release-points`,
    an older program) returns "Page Not Found"; not changed.
  - *Status:* the "not confirmed" discontinuations checked. FHFA's Monthly Interest Rate Survey ended May 2019, FCC's
    Trends in Telephone Service ended 2010, the Coast Guard's pollution series ended 2001 (MISLE since): their tables
    1193, 1145, 1147, 386 are now discontinued. The Fed's corporate New Security Issues is still published. Last editions
    recorded for the FBI Financial Crimes Report (FY 2010–11), BJS firearm checks (2015), NJRP (2006), CNPP expenditures
    on children (2015 data), S&P's Global Stock Markets Factbook (2013), the ALA/UMD library study (2011–12); the
    Educational Research Service closed in 2011. Nothing found about Pforzheimer's or FIBER's publications.
  - *Licences:* the 65 unchecked programs' terms searched. 3 are public domain after all (USGS geographic facts, OJJDP's
    juvenile court statistics, HRSA's OPTN data); 4 open licences (OECD and World Bank CC BY 4.0, ITU DataHub CC BY-NC-SA
    3.0 IGO); 18 free with terms (Pew, IMF, UNAIDS, NBER, ANES, unionstats, CAWP, Philadelphia Fed, Guttmacher, ACS,
    College Board, U.S. Religion Census, RIAA, APTA, SIFMA, MLA, NEA, ACLI); 5 restricted or sold, so licensed (UN
    Tourism, ICI, AAUP, NYSE, AF&PA; their tables now licensed). 36 stay unchecked: 25 searched with no terms found
    (noted), 11 not searched (FWI, AAAS, Puerto Rico, DC, Michigan, ARIS, AOA, Aesthetic Society, ALA/UMD, TechAmerica,
    NALEO).
  - *Series named (user, 2026-10-14):* every have / partly table lists what is loaded in a `series` field (series slugs,
    measures, or `prefix--*` for the published groups), checked by the test and resolved from the database on the page:
    "Loaded: Resident Population (yearly, 1900–2025; nation, 50 states, DC and Puerto Rico)". Series sharing frequency,
    years and places are named together. This showed three notes wrong: tables 35 and 191 said the ACS disability table
    (B18101) was loaded, but it is only downloaded (now wanted, file in hand); 53's English-only series covers 43 states
    and DC, not every state. A page per measure (`/series/<measure>`, places as a parameter) is the planned link target;
    not built yet (user chose names first).
  - *Review (2026-10-14; user: "finish 3"):* Claude reviewed the 27 rule-drafted sections in two passes instead of the
    user. (1) Each table's source note against its programs' publishers: 69 flags, all spelling or renamed bodies
    (Medicare "&", Air Transport Association, Foundation Center) or the 16 notes read from PDFs, except table 144
    (Trustees Report, moved to `medicare-trustees-report`), SUSB (SBA added as distributor) and Economic Indicators
    (the Council of Economic Advisers, new organization, as publisher). (2) Titles read program by program for the
    publishers with many programs (Census, BEA, NCHS, EIA, NCES, the Fed, USDA, BJS): no misplaced table found. The
    slug `ers-national-survey-of-salaries` (Educational Research Service, easily read as USDA's ERS) is now
    `educational-research-service-salaries`. The 7 tables assigned by judgement (867, 966, 967, 1025, 1029, 1033, 1400)
    stand, each saying so; the user may still spot-check any section.
  - Totals now: 1 have, 35 partly, 1,178 wanted, 95 licensed, 67 discontinued, 25 unpublished, 5 compiled. Licences:
    287 public domain, 4 open, 21 free with terms, 61 licensed, 36 unchecked.

### Phase 4 — the catalogue in the Abstract's order
- Give every current series its subsection and `placement`. Done 2026-10-13: 17 of 29 measures by table, 12 by
  judgement (the reason names the nearest table). Where the Abstract prints a measure's series in two subsections they
  became two measures of the same name (user: a measure is a unique path): Consumer prices (CPI, Table 725) and
  Consumer prices (PCE, Table 739, Price Indexes); Home prices (Census, Housing Sales) and Home prices (FHFA, Table
  729, with the price indexes by state). A measure's key is its place and name (`prices/price-indexes/consumer-prices`).
- `table` evidence means the table prints the series' own data from the same publisher. Where the Abstract prints the
  measure from someone else, the placement is a judgement that says so: Table 1197's 30-year mortgage rate is
  Bankrate's (copyright), not Freddie Mac's; Table 470's federal debt is OMB's, not Treasury's daily figure.
- The catalogue's Build tab is the Abstract's sections and subsections (done before Phase 4).
- Wanted tables shown as not here yet (2026-10-14): in the timeline catalogue's Build tab, with the Statistical Abstract
  chosen, each subsection ends with a folded "Not here yet · N tables" line listing its tables with nothing loaded (not
  have or partly; partly tables' data is a measure in the tree), each with its coverage chip and a link to the coverage
  report (new tab, so the timeline keeps its state). The filter matches their titles. Fetched with `abstractCoverage`
  only when the Abstract is chosen (`SeriesBuilder.jsx`, `TaxonomyTree.jsx`). Below 860px the tree gives way to the
  measure select, which does not list them.

**Subsections changed (user, 2026-10-13).** The book's contents list only selected topics per section, with the page
each starts on; they do not divide the tables (Forestry, Fishing, and Mining lists Timber, Fishery, and Petroleum, so the
mining tables 901–911 fell under Fishery). The subsections are now the groups the Census website lists each section's
tables under: 206, every online table in exactly one, ordered by first table. The contents are kept as each section's
`contents` for the page's book view. Old subsection ids were dropped (`build-abstract-taxonomy.js --new-subsections
--allow-removing`, once).

### Phase 5 — collecting, section by section
- One section at a time, in an order to be chosen. Per table: find the publisher's current file, fetch it,
  label it (`series-dimensions.js`), name it (`series-names.js`), place it, load it.
- New places: territories (`pr`, `gu`, `vi`, `as`, `mp`) and countries, for sections 29 and 30.
- Tables that are not time series (one year by state, by age, by type) need a way to be shown; see open questions.
- First the 81 tables whose files are in hand, by file: the NIPA flat files (20 tables), then `cu`, `ln`, PET.zip,
  H.15, FHFA, NRS, OMB, Census trade, then the population and ACS files.

**Decisions (user, 2026-10-15).** The publisher's whole table is collected, not only the rows the Abstract prints.
BEA's tables are loaded both yearly and quarterly where BEA prints both. Names are generated from the publisher's
line labels with hand overrides, and the publisher's own label is kept beside each (`publisher_title`). The name
limit is 80 characters (was 60); hand-written names already in use are not changed.

**The national accounts (2026-10-15): 20 tables done.** `server/lib/nipa-series.js` declares 15 measures, each
answering Abstract tables and drawing every line of one or more NIPA tables; `server/seed/build-nipa-tables.js`
writes the tables' lines from BEA's registers to `server/seed/data/nipa-tables.json`; hand names are in
`server/seed/data/nipa-names.json` (by code stem). 2,439 new series (31 NIPA tables), 14 of them a yearly or
quarterly twin of a series loaded before. Each line is a value of its measure's breakdown (GDP's `gdp_component`,
consumer spending's `spending_on`, `industry`, …); chained-dollar, price and percent-change tables are lined up
with their current-dollar table by code stem, else by label. Tables 430, 667–669, 673, 674, 676–679, 739, 740, 782,
791–793, 840, 1017 and 1233 are now `have`; 643 is `partly` (BEA prints no compensation per employee). Coverage
names them as `nipa:T20100` (every series loaded from that table's lines). Placements: 12 new measures, 11 by table and 1 by
judgement (full-time equivalent employees); 3 existed (GDP, consumer spending, PCE prices) and gain a breakdown.
Load: `load-economic-series.js --source bea`.

**The CPI (2026-10-17): 5 tables done.** `server/lib/cpi-series.js`, from `server/seed/data/cpi-series.json`
(`server/seed/build-cpi-series.js`, from BLS's `cu` files; hand names in `cpi-names.json`): every CPI-U item for the
U.S. city average, monthly, seasonally adjusted and not (722, slugs `cpi--<item>[-sa]`), all items for each of BLS's
57 areas (`cpi--area-<code>`) and the purchasing power of the dollar (1982–84 and 1967), 781 series. Semiannual
averages are left out (BLS prints the monthly indexes they average). Consumer prices gains `cpi_item` (BLS's list,
with its levels; special aggregates stand alone) and `cpi_area`; the purchasing power of the dollar is a new measure
(form "Value of a dollar"), placed by Table 724. Tables 142, 724, 725 and 727 are `have`; 726 is `partly`: it prints
yearly percent changes, which BLS publishes in `cu.aspect` (not loaded). Coverage's `prefix--*` families now report
their count of series.

**The CPS (2026-10-17): 20 tables done.** The `ln` file is a cube (68,626 series: what is counted × any mix of sex,
race, age, education, …), so "the publisher's whole table" would mean about 10,000 series for these tables. The user
chose the rows each table prints (2026-10-17): `server/seed/data/cps-tables.json` (hand-kept) gives each table's rows
and columns as BLS dimension codes; `server/seed/build-cps-series.js` finds their series (monthly, adjusted and not;
else yearly; never BLS's quarterly averages or constructed `cnstr` copies) in `cps-series.json`, 1,712 series of which
1,652 are new (the rest were loaded before). 80 rows have no series in the file (named by `--misses`): seven part-time
combinations, occupation totals and occupation by sex. `server/lib/cps-series.js` labels each series from its codes
(what is counted, then sex, race and origin, age, education, nativity, veteran status, disability, marital status,
class of worker, industry, occupation and the survey's reasons as breakdowns) and names it from the same vocabulary
("Unemployment Rate for Foreign-Born Women"), saying "(Unadjusted)" only where BLS also prints the adjusted series;
short industry and occupation names and 17 whole names are in `cps-names.json`. Measures: unemployment (existing),
labor force status, employment, and employment in services (Table 1275). 14 tables are `have`, 6 `partly` (587:
projections; 592: percent distribution; 602: hours by class; 610: percent of employed; 623: search methods; 628:
duration within reasons). Coverage names them as `cps:586`. BLS codes some series inconsistently (part-time series
with and without "1 to 34 hours"; median weeks coded as average), handled in the builder and the module.

**EIA petroleum (2026-10-17): 4 tables.** `server/seed/data/eia-tables.json` lists by hand the PET.zip series printing
each table's rows, with EIA's names and units; `server/lib/eia-series.js` names them in EIA's words ("Regular Gas Price
in Boston", "Crude Oil Imports from Algeria", "Ending Stocks of Propane") and labels them: the pump price gains
`fuel_area` (ten cities, weekly); new measures crude oil imports (`country`, monthly, Table 937) and petroleum supply
and disposition (`oil_product`, `oil_flow`, monthly in thousand barrels a day, stocks in thousand barrels; Tables 911,
916). 132 series. 731 and 937 `have`; 911 and 916 `partly` (Lower 48 production and SPR imports are not in barrels a
day; gas processed and the liquids' value are in EIA's natural gas data). Coverage names them as `eia:731`. The client
formats the new units (`kbbl`, `weeks`, `hours`).

**Interest rates (2026-10-17): 2 tables, both `partly`.** Sixteen series written by hand in `economic-series.js`
(H.15: the discount rate, both the primary credit rate since 2003 and the old rate to 2003, not joined; 3-month
Eurodollar; 3- and 6-month CDs and the 3-month bill auction, history only; 3- and 6-month bills; 1-, 3-, 5-, 7- and
20-year Treasuries; Moody's Aaa and Baa as H.15 printed them to 2016; and Freddie Mac's 15-year mortgage rate). Not
collected: money market fund yields, bank CD rates and municipal yields (sold), new-home mortgage yields (ended).

**Home prices (2026-10-17): 2 tables `have`.** Table 729: FHFA's all-transactions index (the one the table prints),
quarterly from 1975, for the U.S. and every state and DC, the states kept by place (`measure` + `place`, as the
demographic series are) so the timeline's national list does not grow; home prices gain `hpi_sales` (sales only, or with
refinance appraisals). Table 975: Census's median new-home price for each region, quarterly from 1963
(`pricereg_cust.xlsx`, newly downloaded); home prices gain `region`. Place series are left out of the dimension checks:
they are labelled as their national series.

**OMB (2026-10-17): 2 tables `have`.** Table 469: Table 1.3's constant fiscal-2017-dollar receipts, outlays and
balance (newly downloaded). Table 475: every line of Table 2.4 but its two totals (Table 2.1 prints them), and Table
2.1's on- and off-budget columns, 37 series; federal revenue gains `budget_fund` and a revenue source for each excise
tax. Table 1300 stays `partly`: Census's FT-900 history has services in total only; services by type are BEA's
international accounts (not in hand).

**Household income by race (2026-10-17): Table 691 `have`.** Table H-5's race and Hispanic-origin blocks, current and
2025 dollars, 18 series. Census changed its race question in 2002, so each race is two series ("Since 2002", and the
old definition with its own years), not joined; household income gains `race` and `race_definition`.

### Phase 5a — the download list (done 2026-10-18)
`server/seed/data/downloads.json` (hand-kept, checked by `server/lib/downloads.js` against `sources.json`) names the files
of all 279 programs still to collect; `server/seed/size-downloads.js` measured them (HEAD or a one-byte range; nothing
downloaded) into `download-sizes.json`. Entries: one `url`, a `url` with `{year}`/`{yy}` and `years`, a `list` of a folder
or page (`match`, `recursive`, `follow` one level of linked pages) or a DCAT `catalog` filtered by `title` (data.cms.gov,
data.cdc.gov, whose file paths change on each release). A web page saved on purpose has `name: '….html'`.

- **22.75 GB in 21,601 files, 192 programs.** The largest: Census Business Dynamics 3.5 GB, NASS Quick Stats 2.2 GB,
  Census government statistics 1.4 GB, BLS injuries 1.2 GB, QCEW 1.1 GB. The SEC was cut from 63 GB (every SEC data set)
  to its summary metrics by exchange (table 1209). Summaries only, no microdata or event rows (FEC itemized files left out).
- **87 programs have nothing to fetch as a file** (`none`): 64 `needs: scrape` (figures only in PDFs or web pages,
  mostly non-federal), 5 `decision` (ANES, Current Population Reports, MLA, TechAmerica, the farmers market directory,
  which is one row per market), 4 `api-key` (BEA international accounts, Census International Database, FAS GATS,
  the Congressional Directory).
- **User-Agent:** a browser string ending `govgraph-research` (BLS keeps the contact address). ed.gov's Azure firewall,
  acf.gov and the USDA local food portal refuse anything else. www.cdc.gov, medicaid.gov, dol.gov, uscg.mil and OPTN are
  behind Akamai and foreignassistance.gov behind a Cloudflare challenge; these are not bypassed. CDC data comes from
  data.cdc.gov and ftp.cdc.gov instead; the CMS-64 reports, the NAMCS/NHAMCS summary tables (168, 170), DOL's state
  minimum wage history, the Coast Guard's interdictions and OPTN's reports are left without a source for now.
- **Still failing (142 files):** dead links on FHWA and NCES table pages (100), OECD (22; its API rate-limits data
  queries per hour, so 5b must fetch them minutes apart), medicaid.gov (11, Akamai), Census serving a page for a file (6,
  its rate limit), three dead links. About 450 files (APIs and CSV endpoints) give no size.

### Phase 5b — the download (done 2026-10-19)
`server/seed/fetch-downloads.js` saved every file that measured (status under 400) into the data folder at the
publisher's path, each logged with `recordFetch`. Requests go through `server/lib/polite-fetch.js` (shared with
`size-downloads.js`): 2 at a time per host, 500 ms apart, OECD one every 200 s, backing off on 429 and 503; at most 6
downloads at once; a stop before the disk would fall under 8 GB free. HTML where a file was expected is refused. An
Internet Archive capture is kept at the original path with `archive` in the log; a URL with a query (Fed `Output.aspx`,
Fiscal Data) needs a `name`.

- **21,245 files, 33 GB on disk** (the 22.75 GB measured plus the files that gave no size: CDC's YRBSS high school
  table 6 GB, the IMF's balance of payments 1.9 GB and CPI 0.4 GB, NASS Quick Stats). One run, 1 h 30 min, 2026-10-19;
  the data folder is now 37 GB, 154 GB free.
- 4 files failed on timeouts or a reset (VA, data.transportation.gov, history.house.gov) and came on a re-run. A re-run
  skips files on disk (`--refresh` takes them again). The 142 files that failed to measure in 5a were not attempted.

- **More files (2026-10-22, user: "low hanging fruit").** From the Internet Archive, where the publisher refuses
  scripts or the link is dead (saved at the original path, the capture in the fetch log, as for the marriage tables):
  CMS-64 reports for fiscal 2014–2024 (all eleven), NAMCS 2019 and NHAMCS 2022 summary tables (PDF), DOL's state
  minimum wage history page, NSFG's Key Statistics index and 17 of its 18 letter pages, and 6 FHWA spreadsheets (the
  other 53 are FHWA's dead links, never captured as files). OECD: the 22 dataflows that failed to measure, fetched
  90 s apart with no 429 (4.7 GB; the largest DF_TABLE6 1.0 GB and DF_RSOECD 1.1 GB); DF_SHA (health expenditure) is
  over 1.7 GB and needs a narrower query. The data folder's disk has 26 GB free. Note: `needs: refused` says such sites
  are "never worked around"; the Internet Archive is a separate public copy, not a way past the block, but this is a
  change of practice for the user to confirm.

### Phase 5c — loading, section by section (from 2026-10-19)
Book order. **Section 1, Population:**
- **Projections (tables 3, 9, 12; 2026-10-19).** Census's own summary tables of the 2023 projections, main series
  (`np2023-t1` to `t4`, added to the download list: the datasets give single years of age only, and adding them into
  the Abstract's groups would be computing). `server/lib/census-tables.js` reads Census's printed-table layout (a row
  of years, dotted row labels under sex blocks) and says what each row is; `server/seed/build-census-tables.js` writes
  the series list to `census-tables.json`; load with `load-economic-series.js --source census-tables`. 133 series in
  thousands as printed, dated July 1: the total and its percent change yearly 2022–2100, sex by five-year and wider
  age groups and median age every five years to 2100, race and Hispanic origin by sex to 2060. Measures: projected
  population (national; and by age, sex, race) and projected median age. Table 3 `have`; 9 and 12 `partly` (Census
  prints the percent distributions and race by age only as percentages).
- **Estimates by age, sex, race and Hispanic origin (tables 6, 7, 8, 10; 2026-10-19).** Census's printed national
  tables for each decade: 2000–2010 intercensal (`us-est00int-01`, `-02`, `-03-*`), 2010–2020 intercensal (released
  2024) and Vintage 2025 (`agesex`, `sr11h`, `asr6h`), added to the download list. Joined year by year as the resident
  population already is (newest table wins; the description lists which table gives which years), July 1, 2000–2025.
  850 series: sex by age group and median age; sex by race (alone; alone or in combination from 2010) and Hispanic
  origin; race alone by Hispanic origin and age, both sexes. New breakdowns `race_scope` and `hispanic_origin` (the
  projections' Hispanic and non-Hispanic white rows moved to them). Names say Male and Female ("Female Population Aged
  85 and Over"): Census counts every age. Tables 6, 8, 10 `have`; 7 `partly` (ages before 2000 on disk, not loaded).
- **Components of change by race (table 5, `partly`; 2026-10-19).** Census's `compn` table, the year to July 1, 2025
  only (each vintage prints one year and the change since the census; the cumulative change is not loaded): 70 series,
  one value each. Breakdown `population_component`. Tables 2, 4, 13, 14, 15 stay `partly`: the totals, state
  populations and state components 2011–2025 are loaded; regions, ranks, density, monthly totals and the 2000s
  components are not.
- **Families and living arrangements (tables 56, 59–62, 67–69, 72; 2026-10-19).** Census's historical CPS tables
  (`demo/tables/families/time-series/`: MS-1, MS-3, HH-1–4, HH-6, FM-1, FM-2, SHP-1, CH-1–6, AD-3), read by
  `server/lib/census-history.js` (years down the side, in race blocks; each table's columns named by number and
  checked against their headings) through the same build and load as above. 339 series in thousands as printed, dated
  March 1 (April 1 for census years), from 1940 where printed. Rules: a year printed twice after a change of weights
  or method ("2021r" over "2021", the parent-pointer methods x/y/z) is taken from its first row, as for H-5; where
  Census marks rows a and b for race alone and alone or in combination (MS-1, FM-2, CH-2, CH-3) those are separate
  series, with the years before 2003 in the race-alone series. 12 measures (marital status; households; median age of
  householders; people per household; families with own children; family groups with children; subfamilies; married
  couples by race of spouses; stay-at-home parents, families and children; children by living arrangement; adults
  living alone) and breakdowns for marital status, type and size of household, type of family, subfamily, race of
  spouses, stay-at-home parent, living arrangement and parent's marital status; new unit `average-people`. Program
  `census-current-population-reports` is now collected (path `demo/tables/`). Table 68 `have`; the others `partly`
  (Census prints no percent distributions, no both-sexes totals and fewer race blocks than the Abstract; MS-3 stops in
  2002, CH-5/6 and the subfamily blocks in 2014 and 2006). HH-5, HH-7, MS-2, FM-3, AD-1, AD-2, UC-1 and CH-7 are on
  disk but printed by no Abstract table of Section 1; MC-1 waits for table 601. Still to do for families: 64 (no
  Census history table by number of children), and the snapshots 57, 58, 65, 66, 71 (yearly detailed tables, not
  yet downloaded).
- **Census paused here (user, 2026-10-19): "revisit the census later".** Section 1's Census tables still to do, in
  the order planned: the families leftovers above (64; snapshots 57, 58, 65, 66, 71, after adding the latest yearly
  detailed tables to `downloads.json`); the ACS tables 33, 35, 36, 38, 39, 42, 52–55, 63, 70, 73 (fetch the missing
  ones first); migration and other CPS reports 30–32, 34, 37, 40, 41; tables 1, 2, 4, 13–15 (regions, ranks, density,
  monthly totals, 2000s components) and 74; metros and cities 16–29 wait for a place level below states (coverage notes
  to say so). Religion 75–77 has no federal file. The tools are in place: `census-tables.js` for printed tables,
  `census-history.js` for years-down tables, scratchpad helpers aside. Moved on to other publishers from here.
- **Immigration (tables 43, 44, 46–51; 2026-10-19).** DHS's Yearbook of Immigration Statistics, latest Excel edition
  of each part: lawful permanent residents, refugees and asylees fiscal 2023 (OHSS, 2024), naturalizations fiscal 2022.
  `server/lib/dhs-yearbook.js` reads the Yearbook layout (capitals title, one or two heading rows, blocks such as
  REGION / COUNTRY / ADJUSTMENTS OF STATUS, rows indented under their parent: the depth is the cell's indent, read by
  the new `readXlsxIndents` in `lib/xlsx.js`); `server/seed/build-dhs-yearbook.js` writes `dhs-yearbook.json`; load
  with `--source dhs-yearbook`. 2,211 series, frequency `fiscal-year` (July 1 through 1976, October 1 after; the 1976
  year runs 15 months as DHS prints it; the early years' note is quoted from the 2010 Yearbook), as printed (rounded to
  tens except naturalizations). DHS Tables 1 (green cards 1820–2023), 3 (by country of birth), 6 (by class of
  admission, adjustments and new arrivals), 8 (sex, age, marital status, occupation, 2023), 10 (broad class by country
  of birth, 2023), 12 (orphans adopted, 2023), 13, 14 (refugees, by nationality), 16, 17, 19 (asylum, affirmative and
  defensive, by nationality), 20 (naturalizations 1907–2022). The whole printed tables, every country DHS prints (212
  regions and countries, as breakdowns `birth_country` and `nationality`, not places). 7 measures (lawful permanent
  residents; refugee arrivals; grants of asylum; naturalization petitions filed and denied; people naturalized;
  immigrant orphans adopted), placed under the Abstract's native- and foreign-born populations and CAP 900
  Immigration; new unit `petitions`, publisher `dhs`. Names say "Green Cards" (the reader's words; the descriptions
  give DHS's terms). Coverage may name a DHS table as `dhs:6`. Tables 43, 46, 47 `have`; 44, 48, 49, 50, 51 `partly`
  (years before 2014 only in older editions; NACARA and HRIFA no longer printed; characteristics no longer by
  country). Program `dhs-immigration-statistics` collected (path `ohss.dhs.gov/sites/default/files/`). Table 45
  (unauthorized population) is a separate report, not downloaded. DHS's enforcement workbook (its Tables 33–42, fiscal 2022) is on disk
  for Abstract tables 530–533.

**Section 2, Births, Deaths, Marriages, and Divorces:**
- **NCHS vital statistics on data.cdc.gov (tables 78–80, 84, 85, 89, 104, 110, 111, 113–115, 117, 123; 2026-10-19).**
  `server/lib/nchs-series.js` reads 15 of NCHS's tidy CSV tables (a year, breakdowns, value columns; `TABLES` says
  which is which); `server/seed/build-nchs-series.js` writes `nchs-series.json`; load with `--source nchs`. 1,484
  series (209 national, 1,275 state places of them): births, crude birth rate and general fertility rate (1909–2018),
  by race and Hispanic origin (bridged race to 2015, single race alone from 2016, `race_scope: alone`) and Hispanic
  group; birth rates by age (1940–2018), teen birth rates by race (1960–2019) and by state (1990–2019); births to
  unmarried women and their birth rates (1940/1970–2015); life expectancy and age-adjusted death rates by race and sex
  (1900–2018); age-adjusted death rates for five causes (1900–2018) and deaths and rates for the ten leading causes by
  state (1999–2017); childhood death rates (1900–2018); infant and neonatal mortality (1915–2013). A series printed by
  two tables takes each year from the first listed (teen birth rates gain 2019 from the state table). 7 measures
  (births; birth rates; fertility rates; age-adjusted death rates; death rates; infant mortality rates; life
  expectancy) plus the existing deaths measure; new form `per-population`, units `births`, `per-1000`,
  `per-1000-births`, `per-100k`, `life-years`; breakdowns `hispanic_subgroup`, `cause_of_death`, `infant_period`.
  Program `nchs-national-vital-statistics-system` collected (paths: the NVSR folder and each NCHS table on
  data.cdc.gov). All `partly`: NCHS stopped updating these tables between 2013 and 2019; the later final years are in
  NCHS's reports (PDF) and CDC WONDER. Two percent-distribution tables print damaged values and are left out.
- **Health, United States, 2020–2021 (tables 104, 115, 117, 124–126, 128, 129; 2026-10-19).** The edition's trend
  tables as Excel (data through 2019; later editions only in a Data Finder that refuses scripts), read in
  `nchs-series.js` beside the data.cdc.gov tables, so a series both print is joined year by year (life expectancy and
  infant mortality gain 2014–2019). Two layouts: `hus-across` (years across, groups as blocks of rows, causes indented
  under their parent; SlctMort, SuicMort) and `hus-down` (years down, groups as column headings; LExpMort, IMMort).
  605 more series: age-adjusted death rates for 21 causes by sex, race and Hispanic origin (1950–2019); suicide rates
  by sex, race, Hispanic origin and age; life expectancy at birth, 65 and 75; infant, neonatal, early neonatal and
  postneonatal mortality by race of child or mother. Where a table prints 2018 twice (bridged race, then single race),
  the single-race printing is a race's `race_scope: alone` series, as for births. Names leave "age-adjusted" to the
  description (NCHS's headline rate: "Lung Cancer Death Rate of Non-Hispanic Black People"); crude rates say "Crude".
  Program `nchs-health-united-states` collected. (The 2019 edition on disk was thought to hold age-specific rates for
  heart disease, stroke, cancer and HIV (124–126, 129); read 2026-10-22, it does not: its Tables 5, 6, 7 and 9 are the
  same tables as SlctMort, LCODRace, LCODAge and SuicMort a year earlier.)
- **Life tables (tables 104–106, 108; 2026-10-19).** NCHS's U.S. life tables 2018–2024 (NVSR 69-12 to 75-05, one
  workbook per group, single race; read in `nchs-series.js` as layout `life-table`, the folders listed in
  `US_LIFE_TABLES`) give life expectancy and survivors (l(x), new measure, unit `per-100k-born`) at the Abstract's
  ages 0, 1, 5, … 100 for 18 groups; the state life tables 2018–2022 give life expectancy at birth by state and sex.
  Values rounded as the reports print them (one decimal; survivors whole): the workbooks carry float noise
  (78.971031…). Life expectancy at birth, 65 and 75 now runs to 2024. Editions before 2018 (bridged race) are on disk,
  not read.
- **Provisional quarterly estimates (tables 80, 84, 86, 87, 113–115, 117, 120, 122, 123; 2026-10-22).** NCHS's Vital
  Statistics Rapid Release on data.cdc.gov, read in `nchs-series.js` as layout `vsrr`: births (`76vv-a7x8`, 2024 Q1 to
  2026 Q2), mortality (`489q-934x`, 2023 Q1 to 2025 Q3) and infant mortality (`jqwm-z2g9`, 2023 Q1 to 2025 Q4). 5,032
  series (748 national, the rest states), frequency `quarterly`, dated at the quarter's first day. Separate series from
  the final yearly figures, never joined (user's rule): labelled `estimate: provisional` and `rate_window`
  (`twelve-months`, the 12 months ending with the quarter, or `quarter`, the quarter alone at an annual rate; the
  births and infant tables print only the first), named "Provisional …" and "Provisional Quarterly …". Mortality: 20
  causes plus all causes, age-adjusted and crude, overall, by sex, ten age groups (crude) and every state; falls are
  counted for people 65 and over ("Fall Death Rate (65 and Over)"). Births: birth rates by age, general fertility rate
  and a new measure, share of births (`birth_characteristic`: cesarean, low-risk cesarean, VBAC, preterm and term
  groups, low birthweight, Medicaid, NICU; unit `%`), each by race and Hispanic origin as NCHS labels them. Infant:
  infant, neonatal, postneonatal, and death rates for five causes per 100,000 births (new unit `per-100k-births`).
  New causes: COVID-19, drug overdoses, falls, firearm injuries, hypertension, Parkinson's, pneumonitis, and the infant
  causes. A name past 80 characters with "District of Columbia" says "DC".
- **Leading causes of death (tables 118–122, `partly`; 2026-10-22).** Health, United States, 2020–2021, Tables LCODRace
  and LCODAge (layout `hus-lcod`): deaths from all causes and the ten leading causes in 1980 and 2019, by sex, race and
  Hispanic origin (36 groups) and by age (7 groups). 511 series of the deaths measure (which gains race, Hispanic origin,
  sex and age), "Deaths of Black Males from Diabetes"; a series has values only in the years its cause ranks. Causes
  NCHS renamed at ICD-10 are one cause (its footnote: COPD became CLRD; "Pneumonia and influenza" → "Influenza and
  pneumonia"; congenital anomalies → malformations). Where a cause's national deaths were already loaded (1999–2017,
  `bi63-dtpu`) the two tables are joined year by year. Ranks are not loaded.
- **Marriages and divorces (tables 78, 133, `partly`; 2026-10-22).** www.cdc.gov refuses scripts, so NCHS's 2023
  workbooks are the Internet Archive's captures (`downloads.json`, fetched to `cdc.gov/nchs/data/dvs/marriage-divorce/`
  with `archive` in the log): the national table (marriages, divorces and annulments, and their rates, 2000–2023) and
  the state rate tables (1990, 1995, 2000–2023). Layouts `md-national` and `md-state`; measures marriages and divorces
  (Marriages and divorces subsection), units `marriages` and `divorces`; rates rounded to one decimal as printed. 105
  series (4 national, 101 states). The 2024 national edition is a PDF only (on disk, not read).
- **Not loaded from Section 2:** NSFG (95–98): only conference papers are on the ftp server; the Key Statistics pages
  are on www.cdc.gov. ART (100): the 2022 success rates file has 828 national values (questions × age or egg type ×
  reason), one year, not the Abstract's cycles and outcomes by procedure; left for a decision. Women who had a child
  (90–94) and abortions (101–103) are Census and Guttmacher; 127 is NSC (licence unchecked).
- **Load:** the database is reachable only from the user's computer (the cloud and Cowork shells cannot open a
  Postgres connection): `node --env-file=server/.env server/seed/load-economic-series.js --source nchs`.
- **Loaded 2026-11-28 (user approved the write): all 8,610 NCHS series.** The first three batches (2,962 series) were in the
  database since 2026-10-19; the 2026-10-22 batches (5,648 series: the 5,032 provisional quarterly, and 616 annual: life
  tables, leading causes of death, marriages and divorces) had never been loaded. Database 73,654 → 79,302 series; NCHS
  observations 55,278 → 112,248 (53,664 of them quarterly); `nchs-health-united-states` 1,116 series and
  `nchs-national-vital-statistics-system` 7,494 after `load-sources.js`. Two things came out of it. (1) The first
  attempt failed on the unique key `(source, source_id, frequency)`: a column that gives two series (marriages and
  divorces and their rates share the national workbook's columns; the age-adjusted and the crude provisional death rate
  share one column of `489q-934x`) had the same `source_id` for both, 4,540 series in 2,270 pairs. `buildNchsSeries` now
  adds ` => <slug>` to the `source_id` of such series only (the rest are as before), and the JSON was rebuilt (it also
  dropped table 88 from the provisional births series' `abstract` list, which the code had already done). (2) One
  transaction over 8,610 series with five million observations outlasts a terminal call and was killed and rolled back
  with nothing written; loaded instead in 17 transactions of up to 350 series by `--series`, only the series not yet in
  the database (the 2,962 loaded ones were left as they were).

**Section 3, Health and Nutrition** (begun 2026-10-22; Section 2's remaining items were read the same day, above):
- **National health expenditures (tables 134–141; 2026-10-22).** CMS's National Health Expenditure Accounts, historical
  release of January 2026 (data 1960–2024), read straight from the downloaded zips by `server/lib/nhe-series.js`;
  `server/seed/build-nhe-series.js` writes `nhe-series.json`; load with `--source nhe`. 426 series, yearly (dated
  January 1), as printed: NHE2024.csv's every type of spending (20 blocks: total, health consumption, personal health
  care and its ten services, administration and net cost of insurance, public health, investment, research,
  structures and equipment) by every source of funds (out of pocket; health insurance and its programs, with
  Medicaid's and CHIP's federal and state and local shares; other third parties; CMS programs), in millions; Table 1's
  per capita amounts, annual percent change, percent distribution and share of GDP; Table 5's sponsors (businesses,
  households, other private, federal, state and local), 1987–2024 in billions. One measure (national health
  expenditures) with breakdowns `health_spending`, `health_payer`, `health_sponsor`; publisher `cms`. Names are
  "Hospital Spending Paid by Medicare"; five long types have a short form used only where a name would pass 80
  characters (the federal and state and local shares of maternal and child health and vocational rehabilitation).
  Table 5's percent rows are not read (CMS prints the first of each as a fraction, the rest as percents), nor Tables
  5-1 to 5-6, Table 2's per capita by service (137 `partly`), or the projections (on disk). Placed in the Abstract's
  Health Expenditures and CAP 300. Program `cms-national-health-expenditures` collected. Table 142 (medical CPI) was
  already `have`.
- **Medicare and Medicaid (144–153): skipped for now** (user, 2026-10-22). On disk: the 2022–2026 Trustees Reports'
  expanded tables, Medicare enrollment by state (data.cms.gov) and Medicaid and CHIP enrollment (data.medicaid.gov); the
  CMS-64 spending reports by state were not fetched (medicaid.gov refuses scripts).
- **Consumer Expenditure Survey (tables 143, 684, 686–688, 1148, 1232; 2026-10-22).** BLS's `cx` survey file, as the CPS:
  the rows each table prints, hand-kept as cx codes in `server/seed/data/cx-tables.json` (table 684's rows matched to cx
  items by text; ten renamed since 2009 set by hand: total spending, maintenance and repairs of owned homes, small
  appliances, children under 2, gasoline, vehicle rentals, public transportation, pets and toys, other entertainment,
  pensions), crossed with each table's household groups (demographics and characteristics codes).
  `server/seed/build-cx-series.js` finds them in cx.series (2,879, none missing) and writes `cx-series.json`;
  `server/lib/cx-series.js` labels and names them; slugs `cx--<series id>`; coverage names a table's rows as `cx:684`.
  Yearly from 1984 (Hispanic origin from 1994, Asian from 2003; education groups end 2012, the old income ranges 2015),
  averages per consumer unit in dollars, consumer units in thousands. Three measures in the Abstract's Consumer
  Expenditures: household spending (breakdown `ce_item`, 99 items with BLS's nesting), consumer unit income (`taxes`:
  before, after) and consumer units; CAP 100 (spending, income) and 2013 (units). Groups join the breakdowns in use
  (`age`, `race` with new values for BLS's "all but Black" groupings, `hispanic_origin`, `region`, `household_size`,
  `income_group` for income fifths, `education` with associate and graduate degrees) plus `income_range` (every range BLS
  has printed: before 2003, 2003–2015 as the Abstract printed them, and from 2015). Names: "Household Spending on Food at
  Home, Householder 25 to 34"; long items have short names in `SHORT`. Not loaded: the tables' averages per unit
  (people, earners, vehicles, age), percent distributions, sources of income, taxes, assets, gifts, shares of spending,
  and the metropolitan-area tables (685, on disk). 688 `have`; 143, 684, 686, 687, 1148, 1232 `partly`. Loaded in nine
  transactions of up to 350 series (the remote session's three-minute limit). Program `bls-consumer-expenditure-survey`
  collected.
- **National Compensation Survey (tables 158, 463, 551, 651, 654–656; 2026-10-22).** BLS's three NCS files, as the CPS
  and CE: the rows each table prints, hand-kept as BLS codes in `server/seed/data/ncs-tables.json` (a row's codes say what
  is counted; a cell is an owner, 1 civilian, 2 private industry, 3 state and local government, and a worker group);
  `server/seed/build-ncs-series.js` finds them (`ncs-series.json`, none missing) and `server/lib/ncs-series.js` labels and
  names them; slugs `ncs--<series id>`; coverage names a table's rows as `ncs:654`. 1,324 series: Employer Costs for
  Employee Compensation (`cm`, quarterly from 2004, dollars per hour worked, every component of 654 for civilian, private
  and state and local workers and the table's private groups; 463's state and local occupations and industries), the
  Employment Cost Index (`ci`, quarterly from 2001, index December 2005 = 100 and 12-month change, seasonally adjusted
  where BLS prints both, "(Unadjusted)" on the twin as the CPS does), and benefits (`nb`, yearly as of March from 2010,
  private industry: access to retirement, health, leave and other benefits; participation; the shares who pay for single
  and family medical coverage and their monthly premiums). 656's last columns, unlabelled in the file, are subsidized
  commuting, nonproduction bonuses and cash profit-sharing and end-of-year bonuses (checked against BLS's 2010 values).
  The 2010 tables' wage ranges in dollars are now BLS's wage percentile groups. Three measures: employer costs per hour
  (Employment Benefits; breakdown `compensation_component` with BLS's nesting), the Employment Cost Index (Compensation,
  Wages and Earnings) and employee benefits (Employment Benefits; `benefit`, `benefit_statistic`, `coverage`); CAP 503
  and 500. Worker groups: `employer`, `ncs_occupation`, `ncs_industry`, `bargaining`, `work_status`,
  `establishment_size`, `wage_level`, and `region` with the census divisions under the regions. Names: "Paid Sick Leave
  Access, Private Union Workers", "Hourly Health Insurance Cost, State/Local Teachers". State and local governments'
  federal unemployment tax is printed only as "-" and left out. 463, 654, 655, 656 `have`; 158, 551, 651 `partly`
  (158's and 655's dollar wage ranges, 551's years before 2010 and older occupation groups, 651's few older groups).
  553 (pension formulas: BLS's categories since 2014 do not match) and 645 (NCS wages: not in these files; OEWS since)
  stay `wanted`, with notes. Program `bls-national-compensation-survey` collected.
- **Current Employment Statistics (tables 162, 630–633, 644, 901, 1013, 1014, 1016, 1050, 1064; 2026-10-22).** BLS's
  payroll survey, national (`ce`) and state (`sm`, statewide), monthly, seasonally adjusted and not: the industries and
  data types each table prints, hand-kept in `server/seed/data/ces-tables.json` (CES's current industry codes, matched
  to the printed rows by NAICS code or name; where CES now combines two printed industries, both map to the combined
  series). `server/seed/build-ces-series.js` writes `ces-series.json` (with each state table's national twins);
  `server/lib/ces-series.js` labels and names them; slugs `ces--ce{s|u}<industry><datatype>`, states as places
  (`…--tx`); coverage names a table's rows as `ces:632`. 2,768 series (1,482 national, 1,286 state), 1,375,060 values.
  Hours and earnings are production and nonsupervisory employees', as the 2010 tables print them. Three measures:
  payroll employment (Employment and Earnings, Establishment Basis; `employees`: all, women, production), weekly hours
  (with overtime) and average earnings (Compensation, Wages and Earnings; hourly and weekly, current and 1982–84
  dollars); breakdown `ces_industry` with CES's nesting; CAP 500. Names: "Jobs in Hospitals", "Real Weekly Earnings in
  Manufacturing", "Total Nonfarm Payroll Jobs", "(Unadjusted)" on a twin as the CPS does; ~50 long CES industry names
  have short forms in `server/seed/data/ces-names.json`. State series carry no publisher's title (sm.series has none).
  Not loaded, as the coverage notes say: retail industries BLS regrouped under NAICS 2022 (most of 1050 and part of
  632), some textile, apparel and leather industries BLS no longer publishes alone, and hours or earnings BLS does not
  publish for many detailed industries. 162, 630, 631, 644, 1016, 1064 `have`; the rest `partly`. Program
  `bls-current-employment-statistics` collected.
  Two loader changes came with it: `load-economic-series.js` reads a BLS file too big for one string (sm's 546 MB) in
  chunks, keeping only the wanted series' lines; `load-sources.js` writes each table in one multi-row statement and
  relinks only series whose program changed (a run went from over three minutes to under one).
- **Local Area Unemployment Statistics (tables 594, 629; 2026-10-22).** BLS's `la` file, statewide (area type A):
  every state's, DC's and Puerto Rico's unemployment rate, unemployed, employed, labor force, employment-population
  ratio, participation rate and civilian population, monthly from 1976, seasonally adjusted and not (population
  unadjusted only): 671 series (`build-laus-series.js` → `laus-series.json`, `server/lib/laus-series.js`). LAUS has no
  national row, so each state series is a place of the national CPS series already loaded (`unemployment-rate--ca`,
  `cps--lnu02000000--tx`) and carries its labels; counts are persons as LAUS prints them (the national CPS counts
  thousands). Both tables `partly`: 594's female and male figures are BLS's Geographic Profile (yearly CPS tables, not in
  the file); 629's insured unemployment is ETA's. Metro areas (595), counties and cities are on disk, not loaded.
  `load-economic-series.js --no-schema` skips the schema step, whose ALTERs otherwise wait (and hold readers) behind
  another session's open load.
- **Job Openings and Labor Turnover Survey (tables 637, 638; 2026-11-28).** BLS's `jt` file, all size classes: hires,
  total separations, quits, layoffs and discharges and other separations, levels and rates, monthly from December 2000,
  seasonally adjusted and not, for the nation by the tables' industries and for the four census regions: 600 series
  (`build-jolts-series.js` → `jolts-series.json`, `server/lib/jolts-series.js`; coverage `jolts:637`). Both `have`; the
  tables' yearly figures are BLS's annual totals of these. Job openings, printed by neither table, and the state and
  size-class series are on disk, not loaded.
- **Business Employment Dynamics (tables 635, 636; 2026-11-28).** BLS's `bd` file: private-sector gross job gains
  (expanding, opening establishments) and losses (contracting, closing), levels and rates, quarterly from 1992 —
  national by supersector, seasonally adjusted and not, and each state's and Puerto Rico's all-industry series,
  seasonally adjusted, as places of the national ones (state levels in jobs, national in thousands): 1,008 series
  (`build-bed-series.js` → `bed-series.json`, `server/lib/bed-series.js`; `bed:635`). Both `partly`: the tables print
  BLS's annual (year to March) figures, on disk and not loaded.
- **Productivity and Costs (tables 641, 642, 1015; 2026-11-28).** BLS's `pr` file, every index (2017 = 100) for
  business, nonfarm business, nonfinancial corporations and manufacturing, quarterly (seasonally adjusted) and yearly
  (BLS's annual averages, period Q05, which `readBlsBulk` now reads for yearly series); and the `ip` file's yearly
  indexes for the industries 641 and 1015 print, matched by NAICS code from the tables themselves — productivity, real
  output, hours and unit labor costs (641), employment and hours (1015): 928 series (`build-productivity-series.js` →
  `productivity-series.json`, `server/lib/productivity-series.js`; `lpc:642`). 642 `have`; 641 and 1015 `partly`: BLS
  no longer publishes 8 and 71 of their rows (listed in the JSON's `unpublished`), and the tables' percent changes and
  2002/2005 bases follow from the current indexes.

**Section 4, Education** (from 2026-10-22; Section 3 in another session at the same time):
- **NCES's Digest of Education Statistics, first 16 tables (219, 227, 243, 244, 246, 254, 270, 276–278, 280, 293, 297, 299,
  302, 303; 2026-10-22).** Most of the section's NCES surveys (CCD, IPEDS, NAEP, the teacher and school surveys) publish
  their tables in the Digest, so the Digest is read first: the newest edition of each table on disk (764 workbooks
  downloaded in 5b). `server/lib/digest-series.js` reads the Digest's one layout (`readDigest`: heading rows, a row of
  column numbers marking each value's column; a number may sit over the flag column beside it, so the column with the
  numbers is taken; unnumbered columns hold flags and standard errors, not read; a valueless body row heads the rows
  under it; the symbols, footnotes, note and source end the body). `server/seed/data/digest-tables.json` (hand-kept)
  says per table: the Abstract tables it answers, its measure, unit, whether years are rows, columns or in the title,
  and either a `colMap` (each column's labels and name) or a breakdown per heading level with a name template.
  `server/seed/build-digest-series.js` writes `digest-series.json`; load with `--source nces-digest`. 532 series (156 by
  state), slugs `nces--<table>--<labels>`, publisher `nces`. Values at the decimals each cell's format prints (new
  `readXlsxDecimals` in `lib/xlsx.js`: the workbooks carry 27.4331712597 for a printed 27.4). Years labelled with
  NCES's "Projected" footnote are separate series ("Projected …", `estimate: projected`). Dates: school and academic
  years at their first July 1, fall counts at October 1, a plain year at January 1 (or as the table says). States are
  places of a national series; where one table prints the nation and another the states (203.10 and 203.20; 219.10 and
  219.20; 303.10 and 304.10) the state table's US row is not read. 12 measures: school enrollment; public school
  enrollment (`grade`); teachers and the pupil/teacher ratio; high school graduates and graduation rates (AFGR, ACGR);
  recent high school graduates (and the share in college); college enrollment; colleges and universities; college
  faculty; college charges (`college_charge`, constant and current dollars); degrees conferred (`degree_level`,
  `field_of_study`). Breakdowns `school_level`, `control`, `attendance`, `institution_level`, `campuses`. New units
  `degrees`, `institutions`, `pupils-per-teacher`. Placed by table, graduation rates by judgement; CAP 600–602.
  Program `nces-digest-of-education-statistics` collected.
- **Digest, second batch (220, 222, 267, 269, 300, 304; 2026-10-22).** Spending by schools and colleges (106.20, millions
  of dollars, current and constant); federal support for education by category and tax expenditures (401.10, thousands
  of dollars, by federal fiscal year: frequency `fiscal-year`, dated October 1 of the year before); degrees by
  race/ethnicity and sex (321.20–324.20; the percentage distributions and the totals 318.10 prints are not read); SAT
  means by section and sex to 2015–16 (226.20, an old .xls); NAEP average scores by state, reading and math, grades 4 and
  8 (221.40, 221.60, 222.50, 222.60; Puerto Rico where printed); dentistry, medicine and law degrees and the institutions
  conferring them (324.40). The reader now takes a heading row printed in a later column ("Current dollars"), year labels
  with leader dots ("1966-67 ....."), `rowMap`, `require` (skip a cell another table prints) and `dates: "fiscal"`.
  918 series in all (362 by state); four more measures (education spending, federal education funds, SAT scores, NAEP
  scores), placed by table; CAP 600 and 602.
- **Digest, third batch (265, 268, 287, 296; 2026-10-22).** Private schools, enrollment and tuition by orientation, level
  and tuition range (205.50: the years are headings over their rows; the parent rows are named in `parentLabels`, as the
  workbook marks only "Total" in bold); ACT test takers and composite scores by sex and race (226.50, `rowMap`);
  residence and migration of first-time undergraduates by state, fall 2022 (309.10, a one-year table: `years: "title"`);
  employees in higher education by occupation and group (314.20: parents in bold, `boldParents`; `labelMap` reads "Public
  4-year" as control and level). A column's number printed twice (205.50's two "3"s) takes the first; the column left of a
  number is read only when the numbered one holds fewer than half its numbers (a flag column, 208.20). 1,581 series in
  all (778 by state); four more measures (college employees, private schools, college student migration, ACT scores).
- **Still to do for Section 4:** the other Digest tables (241, 263
  schools by type and racial concentration 216.x; 245 largest districts 215.10; 247–251 crime and safety 228–233;
  234, 238, 240, 252 NHES 206–207; 255, 257, 258, 266 teachers 209–210; 275 equivalency tests 219.60 (test-and-year
  headings); 279 (306.10: three-level rows with no marks); 285, 288, 289, 301, 305 (701.40, 60 rows)), mostly snapshots by
  characteristic; the Census tables (223–226, 229, 230, 237, 271–273, 281) wait with the rest of Census; 274 is BLS's.

## Open questions
- **Economy tabs.** They cross-list (tariff revenue is under Trade and under Tax revenue; see
  `features/series-dimensions`). Keep them as they are and use the Abstract's order only in the catalogue, or
  rebuild them as sections? Leaning: keep the tabs for now.
- **Combining snapshot editions** (later; user, 2026-10-19). Each printed row would become one series with a value per
  edition (Table A1 of *America's Families and Living Arrangements* has editions 1989–2024). A series would run only
  while the row is printed alike (race "alone" from 2003, regrouped ages start new series), with gaps where an edition
  is missing and one reader per file layout. Where the publisher prints a history table, that is used instead.
- **Download first, then load** (user, 2026-10-17): every file before any more loading. Measured at 22.75 GB (5a, 2026-10-18);
  downloaded 33 GB (5b, 2026-10-19), 154 GB still free.
- **Documents in the Abstract.** Elections and Courts tables count things GovGraph holds as documents (bills
  vetoed, measures enacted, Supreme Court cases). Collect the publishers' counts and link them to the documents?
- **Storage.** Unknown until Phase 3; the database is about 2.1 GB.

## Done
- [x] Discussed and agreed the approach (2026-10-13)
- [x] Downloaded the 2012 edition's PDF (2026-10-13)
- [x] Section pages and all 1,396 table files fetched and read (2026-10-13)
- [x] `server/lib/xls.js`: RK numbers with the top bit set (negative doubles) no longer throw (2026-10-13)
- [x] Page for the book's structure (first `/abstract`, nav "Abstract"; now the Structure page, `/taxonomies`): the book's structure as its contents print it, 30 sections, 147 subsections,
  table ranges, printed page numbers and the appendices, with a find field. Data now in `server/seed/data/taxonomies/statistical-abstract.json`,
  read from the PDF's contents pages (vii–x); not tied to GovGraph's data and no database tables (user, 2026-10-13).
  The downloaded PDF prints Education's pages twice and ends at page 876 (no appendices), so the page gives printed
  page numbers and does not link into it (2026-10-13)
- [x] A second view on `/abstract`, "Categories" (`?view=categories`): the same subjects as nested, folding categories
  with no section numbers, tables, pages or appendices. Category breakdowns are their own concept
  (see `features/taxonomies`, which now tracks the Structure page) (user, 2026-10-13)

## Todo
- [x] Phase 1: sources recorded and loaded (`features/data-sources`, 2026-10-13)
- [x] Phase 2: fetch and read the section pages and table files (2026-10-13)
- [x] Tables are evidence, never shown as data (user, 2026-10-13): no page of their own
- [x] The website's headings are not the book's subsections; not kept (2026-10-13)
- [x] Every table mapped to the book's subsection by its printed page, from the section PDFs; written with its source
  note to `statistical-abstract-tables.json`; the `statab_*` tables dropped from the database (user, 2026-10-13)
- [x] Phase 3 mapping: every table's programs, coverage and shape (2026-10-14)
- [x] Phase 3 review: the 27 rule-drafted sections checked against publishers and titles (Claude, 2026-10-14)
- [x] Phase 3 report: `/sources/abstract-coverage` and each program's tables (2026-10-14)
- [x] Phase 4 placements: every measure placed from the tables; measures split where the Abstract splits them (2026-10-13)
- [x] Subsections are the website's groups, not the contents' topics (user, 2026-10-13)
- [x] Phase 4 rest: wanted tables shown as not here yet in the catalogue's Build tab (2026-10-14)
- [x] Phase 5, national accounts: the 20 NIPA tables in hand (2026-10-15)
- [x] Phase 5, CPI: tables 142, 724–727 from the `cu` file (2026-10-17)
- [x] Phase 5, CPS: the 20 tables in the `ln` file (2026-10-17)
- [x] Phase 5, EIA petroleum: tables 731, 911, 916, 937 from PET.zip (2026-10-17)
- [x] Phase 5, interest rates: tables 1197, 1198 from H.15 and Freddie Mac (2026-10-17)
- [x] Phase 5, home prices: tables 729 (FHFA by state) and 975 (new homes by region) (2026-10-17)
- [x] Phase 5, OMB: tables 469 and 475 (2026-10-17); 1300's services by type are BEA's (not in hand)
- [x] Phase 5, household income by race: table 691 from Census Table H-5 (2026-10-17)
- [ ] Phase 5: population/ACS tables in hand (demographic loader)
- [x] Phase 5a: the download list for the 279 programs still to collect, measured: 22.75 GB in 21,601 files; 87 with no file (2026-10-18)
- [x] Phase 5b: download everything (throttled, logged): 21,245 files, 33 GB (2026-10-19)
- [ ] Phase 5c: load section by section from disk (book order; Section 1: projections, estimates by age, sex, race, families and living arrangements, immigration done; the rest of Census paused 2026-10-19, see Phase 5c; Section 2: NCHS's final, provisional, life table, leading-cause and marriage tables built 2026-10-22, loaded 2026-11-28; Section 3: national health expenditures 2026-10-22, Medicare and Medicaid skipped for now, Consumer Expenditure Survey, National Compensation Survey and Current Employment Statistics 2026-10-22, LAUS 2026-10-22, JOLTS, Business Employment Dynamics and Productivity and Costs 2026-11-28; Section 4: NCES Digest, first 38 tables 2026-10-22)
- [ ] Phase 5: collect, section by section
