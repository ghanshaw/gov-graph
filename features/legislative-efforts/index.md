# Legislative efforts

## Status
Idea, discussed 2026-11-28; not designed or started. Search (`features/search`) does not depend on it.

## Goal
One place for the ACA, the Voting Rights Act, Dodd-Frank: a single thing that gathers every bill that
was part of the same push, however many Congresses, chambers, versions and drafts it took. A search
for "ACA" or "Voting Rights Act" should return one result, not one per bill, and that result should
lead to a page that lists its members and what is related to it.

## Why it is needed
The data has two layers, and neither is the ACA:

| Layer | What it is | Example |
|---|---|---|
| `legislation` | one bill in one Congress | H.R. 3590 (111th) |
| `proposals` | the same attempt across chambers, within one Congress | a House bill and its identical Senate bill |
| (missing) | one legislative effort across Congresses | the ACA; the Voting Rights Act and its reintroductions |

`proposals` is rebuilt per Congress from `bill_relationships` and its id is the lead bill
(`119-hr-2`), so it cannot cross a Congress boundary by design.

Real efforts are untidy. H.R. 3590 began as a House bill on military home-ownership tax and was
emptied and replaced by the ACA text in the Senate. H.R. 4872, the reconciliation fixes, belongs to
the same push but is another bill and another law. Repeal attempts across Congresses relate to the
ACA without being versions of it.

## Decisions
- Its own feature, separate from search (user, 2026-11-28). Search treats every bill alike (see
  `features/search`); an effort layer, when it exists, adds a level above whatever grouping search
  uses, with no change to the result row.
- Duplicates in search results are accepted until this exists (user, 2026-11-28).

## Open questions
- **Name.** `effort`, `measure` and `legislative_effort` are candidates. Avoid "bill" (ambiguous) and
  "law" (most never become one). Whatever is chosen is added to `GLOSSARY.md`.
- **Two kinds of membership**, decided separately:
  1. *Versions of the same thing*: reintroductions in later Congresses, House and Senate companions,
     a bill amended into another. These would collapse into one search result.
  2. *Related things*: amendments to the law, repeals, the reconciliation companion. These are
     listed on the effort's page and do not collapse into the search result.
- **Where groupings come from.** Nothing in our data says which bills across Congresses are one
  effort. Options:
  - Hand-curated, like `server/seed/data/bill-names.json`: one small entry per effort, each with a
    note and a source. Accurate; covers the famous ones people search for; nothing invented.
  - Derived from `bill_relationships` ("Cross-Congress related bill") and text similarity
    (`match-bill-texts.js`, `lib/text-similarity.js`), extending `buildProposals` across Congresses.
    Broad, but can merge wrongly, and covers only the 115th–119th Congresses loaded.
  - The Office of the Law Revision Counsel's Popular Name Table, which maps names to Public Laws of
    every era (also in `features/search` Todo). Names enacted laws; says nothing of failed attempts.
  - Leaning: curated first, with derived suggestions later that a person confirms.
- **Members and their roles**: original, companion, reintroduction, the vehicle that became law.
- **Page and ref.** A page listing the effort's members, its law, and related bills. A new ref scheme
  (for example `effort:<slug>`) so it can be tagged and favorited like other items.
- **Search seam.** Search would return one row for an effort where one matches, with the bills
  inside it reached from its page.

## Todo
- [ ] Decide the name, and add it to `GLOSSARY.md`
- [ ] Decide curated vs derived (curated leaning)
- [ ] Pick the first handful of efforts, with sources: ACA, Voting Rights Act, Civil Rights Act,
  Dodd-Frank
- [ ] Decide membership kinds (versions vs related) and how each appears on the page
- [ ] Table, loader and page, once the above are decided
