---
feature: 60
slug: division-evidence-review
---

# Division evidence review and rollup

Part of issue #39 (division ontology instances as evidence of practice), whose Decisions section settles the design questions this feature builds on. The producer side is division-ontology#441 (usage projection) and confluence-ontology-import#112 (division evidence export).

## [PO] Vision

### Problem

Division evidence is about to reach the catalog. confluence-ontology-import#112 will turn a division's published usage projection into `ExtractedFact` blocks in a `GroupRepository`, and the catalog already reads and cites those facts as evidence of practice (#44). But arriving is not the same as being reviewed. The converter puts every fact on one topic page, nothing in the catalog says which imported facts no entry cites yet, a cited fact can be superseded when the code moves without anyone noticing, and because the converter runs only when an owner team member remembers to run it, evidence quietly ages. Jamie's worry is that maintainers will not actually do the review. At the same time, readers of an entry cannot see at a glance how widely the practice behind it spreads: an entry citing facts from twelve source repositories looks the same as one citing a single fact.

### Users

- **Catalog maintainers**, who import division evidence and decide which entries it supports. They need to be told, without being stopped, when evidence is waiting for them, has been superseded or has gone old.
- **Reviewers of a catalog pull request**, who need a one-line view of the evidence awaiting review when they judge the change.
- **Domain authorities** named under "Who to ask", who later receive a weekly digest; in this feature they only gain from maintainers seeing the nudge.
- **Readers of an entry page and consumers of the `SemanticIndex`**, such as search tools and later semantic matching, who want to see how many source repositories an entry's evidence comes from.

### Outcomes and measures

1. **Maintainers are nudged to review division evidence.** Measure: on a catalog pull request, `catalog-check` reports a warning finding for division evidence that no entry cites, for each cited fact that has been superseded, and for each group whose last division export is older than a set age; the reviewer notice carries one line with those counts.
2. **The nudge never blocks.** Measure: every nudge finding is a warning, never an error; a pull request whose only findings are nudges passes every required check, which a test proves.
3. **Readers see how widely an entry's evidence spreads.** Measure: the `SemanticIndex`, at format 1.3.0, carries for each entry the number of distinct source repositories among its cited facts in force, and the entry page shows "cited by N source repositories"; an entry with no fact citations shows nothing.
4. **Breadth never becomes strength.** Measure: no command, skill or rule sets, suggests or orders by `GuidanceStrength` from the count or from the nudge, which a test proves; the count is labelled "source repositories", never "systems".
5. **Existing catalogs and readers keep working.** Measure: the `CatalogSnapshot` is byte-identical and passes the contract check, the index change is additive, existing tests keep their expectations apart from the format version, and the same catalog gives the same bytes.

### Scope

- The first stage of the review nudge (issue #39 decision 11): warning findings in `catalog-check` and a line in the reviewer notice for uncited, superseded and old division evidence, using no credential beyond what the catalog has today.
- The "cited by N source repositories" rollup in the `SemanticIndex` (format 1.3.0) and on the entry page (issue #39 decision 10).
- One counting logic shared by the rollup and the nudge, so the two never disagree.
- The ontology terms, documentation and sample content the above needs.

### Out of scope

- The weekly digest issue to domain authorities. It is the nudge's second stage and waits until a CI read credential for group repositories is agreed; it follows as its own feature.
- Any change to the `CatalogSnapshot` or the `CatalogContract`, and so any work in the Pencils Down repositories.
- Any hard block, required check or merge rule driven by evidence.
- Semantic matching between facts and entries. Node IRIs and kinds are kept on the producer side so it can come later, and any match will stay a suggestion a maintainer confirms.
- The shared division-derived extract fixture and the catalog-import guidance paragraph (issue #39 tasks ACT-2 and ACT-3), which wait for confluence-ontology-import#112's build.
- Producing division evidence: division-ontology#441 and confluence-ontology-import#112 own that, and the catalog still reads only the `GroupRepository`, never a division or a `SourceRepository`.

### Research

- **The decisions this builds on.** Topics: every division-derived fact goes on the `system` topic, with gaps elsewhere (decision 4). Nudge: warnings and a reviewer-notice line first, a weekly digest once a credential is agreed, never a block (decision 11). Converter: run locally by an owner team member, so the nudge should show the age of the last export (decision 8). Rollup: index and entry page, labelled "source repositories", snapshot unchanged (decision 10). Division hop: recorded in the group's `confluence-import.json` and Export pull request, not in the manifest or `SourceCitation` (decision 6). Source: [issue #39, Decisions](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/39).
- **What the catalog already reads.** The extract reader, the `SourceCitation` fact fields and the "Evidence of practice" block from #44 handle a division-derived extract once there is one group per source, so the catalog needs no new input format. Source: ADRs 0013 and 0014, `scripts/catalog/extract.mjs`.
- **"Shown, not blocked" already exists.** `stale-authority` warns when a domain authority was last confirmed more than 180 days ago, and findings carry a warning severity that reports without failing. The reviewer notice is a single comment that each run updates, and it already shows a missing owner-team confirmation without blocking. Source: `scripts/catalog/rules/stale-authority.mjs`, `scripts/catalog/findings.mjs`, `scripts/catalog/notice.mjs`.
- **What CI can see.** `catalog-check` runs on the catalog repository alone with no access to group repositories, and a citation does not say whether its extract was division-derived (decision 6). Anything the pull-request nudge reports has to come from what the catalog holds or what a maintainer's import records. Source: `.github/workflows/catalog-check.yml`, `scripts/catalog/import-fetch.mjs`.
- **The index today.** The `SemanticIndex` is at format 1.2.0 and carries every citation field from #44, so a count of distinct `sourceRepository` values is derivable from content already published. Source: `scripts/catalog/index-builder.mjs`, `docs/semantic-index-format.md`.

### In the PO's own words

This records what was said, not what was decided; the sections above are the vision. No separate open capture was held: these are Jamie's own words from the issue #39 decision session on 20 Dec 2026, in the order given, where they bear on this feature.

> A, but I am worried about maintainers actually doing the review though. there needs to be a way to nudge (not a hard block)

> C, also I expect I will want to add semantic support later

## [Analyst] Behaviours

The catalog's checks run with no access to any `GroupRepository`, and a `SourceCitation` does not say whether its extract came through a division (issue #39 decision 6). So the nudge reads an `ExtractRecord`: the catalog's own record of what a group's extract held when a maintainer last fetched it, written by the toolkit and reviewed like any other catalog change. The rollup is counted from `SourceCitation` items the catalog already holds, using the same records to leave out superseded facts, so the two share one counting logic.

Amended on 20 Dec 2026 after Jamie's review of the decisions: the catalog's maintainers are highly skilled, technical and trusted, so the feature enables them with support and does not impose narrow restrictions. A record can no longer fail a check, the thresholds are settings with defaults, a review needs no reason, a refresh never removes a review, repository names are compared without regard to case, and records may be written by hand. B3, B5, B7, B8, B11 and B14 changed; B2 gained an opt-out; B22 and B23 are new.

### Outcome 1: maintainers are nudged to review division evidence

- **B1 (P1)** Given a fetched `GroupRepository` that holds an extract, when the maintainer asks to record it, then a draft adds that group's `ExtractRecord`, or replaces it, holding the revision fetched, the `SourceRepository` and commit the extract names, the date the extract last changed at that revision, and every `ExtractedFact` id with its topic and whether it is in force or superseded, with any replacements.
- **B2 (P1)** Given a maintainer proposing drafts that cite facts of a fetched group, when propose runs, then the pull request also adds or refreshes that group's `ExtractRecord` from the same fetch, so a record is never older than the citations proposed with it; a maintainer who asks propose not to record gets no record change, and a failed refresh never stops the proposal.
- **B3 (P1)** Given an `ExtractRecord` with facts in force that no `CatalogEntry` cites and no `FactReview` covers, when `catalog-check` runs on any pull request, then it reports one warning for that group, naming the group, how many facts await review, the first of their ids in id order up to the catalog's listed-ids setting (B22), and that catalog-import against the group is how to review them.
- **B4 (P1)** Given a `CatalogEntry` citing fact F12 of a group whose `ExtractRecord` shows F12 superseded, when `catalog-check` runs, then it reports one warning on that entry naming the fact, the cause, any replacements, and that import-compare offers the change.
- **B5 (P1)** Given an `ExtractRecord` whose extract last changed more days before the check runs than the catalog's old-extract setting (B22, 90 by default), when `catalog-check` runs, then it reports one warning for that group, naming the date and the age in days, and saying that the owner team can re-run the export and the maintainer can fetch and record the group again.
- **B6 (P1)** Given a pull request where any of B3, B4 or B5 applies, when the reviewer notice is built, then it carries one line with the number of facts awaiting review, the number of citations of superseded facts and the number of groups whose extract is old; the line is left out when all three are zero, and the rest of the notice is unchanged.
- **B7 (P1)** Given a maintainer who has reviewed one or more facts of a group and decided they support no entry, when they record a `FactReview`, naming the facts or asking for every fact now awaiting review, with or without a reason, then a draft adds one review per fact to the group's `ExtractRecord`, naming them as reviewer (their Git user name unless they give another), and those facts stop counting as awaiting review; only a fact id the record does not hold is refused, so a mistyped id is caught.
- **B8 (P1)** Given an `ExtractRecord` holding a `FactReview` of F7, when the record is refreshed from any fetch, then the review is kept; when F7 is now superseded, its review no longer affects any count, and each replacement of F7 counts as awaiting review until it is cited or reviewed (B7 can review them all at once).
- **B9 (P2)** Given a group whose own configuration names the division its extract came through, when its `ExtractRecord` is written, then it records the division's repository and commit, and every nudge warning for that group names them; a group that names no division gets no division in its record. A group whose configuration cannot be read, or whose `divisionEvidence` section is not an object, names no repository or has no full commit hash, gets no division in its record and a warning from import-record saying what is wrong; the record is still written.
- **B10 (P2)** Given entries citing facts of a group for which the catalog holds no `ExtractRecord`, when the reviewer notice is built, then its evidence line also says how many such groups there are and that recording them lets the catalog nudge about them; no warning is reported for those citations.
- **B11 (P1)** Given an `ExtractRecord` with an unknown field, a fact id that is not of the form F followed by a number, a topic the extract format does not know, a `FactReview` without a fact, a date that is not a real date, or a file name that does not match its repository, when validation runs, then it reports a warning naming the file and the field, skips only the item at fault, and uses the rest of the record. A record that cannot be read at all, has another `schemaVersion`, names no repository, or names the same repository as another record is left out of every count, as if the group were unrecorded, and a warning says so. No record ever fails a check.
- **B22 (P1)** Given a catalog whose `catalog/catalog.yml` sets `evidence.oldAfterDays` or `evidence.listedFactIds`, when `catalog-check` runs, then B5 uses that number of days, with 0 turning the old-extract warning off, and B3 lists that many ids, with 0 listing them all; without the settings it uses 90 days and ten ids, and a value that is not a whole number of 0 or more gives a warning and the default.
- **B23 (P2)** Given a maintainer who writes or corrects an `ExtractRecord` by hand, when validation runs, then the record is read like one import-record wrote, B11's warnings point at anything it cannot use, and the next import-record keeps its reviews (B8).

### Outcome 2: the nudge never blocks

- **B12 (P1)** Given a pull request whose only findings are nudge warnings (B3, B4, B5), when `catalog-check` runs, then every required check passes and each warning is shown as an annotation.
- **B13 (P1)** Given a maintainer who runs validation locally, when nudge warnings apply, then they are printed with the other findings and validation still succeeds.

### Outcome 3: readers see how widely an entry's evidence spreads

- **B14 (P1)** Given an entry citing facts from N distinct `SourceRepository` values, compared without regard to case, as GitHub compares repository names, none of whose facts an `ExtractRecord` shows superseded, when the `SemanticIndex` is built, then its record carries the count N, and the index's format version is 1.3.0.
- **B15 (P1)** Given an entry citing a fact that its group's `ExtractRecord` shows superseded, when the index is built, then that citation does not count; an entry with fact citations of which none count carries the count 0.
- **B16 (P1)** Given an entry that cites no `ExtractedFact`, when the index is built and the generated text is brought into step, then its record carries no count and its page shows nothing new.
- **B17 (P1)** Given an entry with fact citations, when the generated text is brought into step, then its "Evidence of practice" block opens with "Cited by N source repositories" ("1 source repository" for one, and "no source repository with a fact in force" for 0), and N is the count its index record carries.

### Outcome 4: breadth never becomes strength

- **B18 (P1)** Given two catalogs that differ only in their `ExtractRecord` files and fact citations, when search runs with the same query, then the results, their order and their strengths are the same; no rule, command or skill sets, suggests or orders by `GuidanceStrength` from a count or a nudge.
- **B19 (P1)** Given catalog-import drafting from a group that has an `ExtractRecord`, when it needs the draft's strength, then it shows no count of repositories and no nudge state, as #44's repository-export-import#B15 already requires.

### Outcome 5: existing catalogs and readers keep working

- **B20 (P1)** Given a catalog with no `ExtractRecord`, when validation, the build and the contract check run, then their output is as before apart from the index's format version and the counts of entries with fact citations, and the `CatalogSnapshot` is byte-identical and passes the contract check.
- **B21 (P2)** Given the `SampleCatalog`, when it is seeded, then it holds an `ExtractRecord` for its invented group with at least one fact awaiting review and one `FactReview`, so the template's own pull requests show the nudge, and init-catalog removes the record with the rest of the sample.

### Quality attributes

- **Q1 (all)** No nudge or rollup step uses the network or a credential. Only recording (B1, B2, B7) reads a fetched clone, which import-fetch already makes with the maintainer's own access.
- **Q2 (outcomes 1, 3)** Deterministic: the same fetch and the same earlier record give a byte-identical `ExtractRecord`; the same catalog and the same day give the same findings; the same catalog gives the same index bytes apart from `generatedAt`.
- **Q3 (outcomes 1, 2)** Bounded noise: at most one awaiting-review warning and one old-extract warning per group, at most one superseded warning per entry and fact, and one line in the reviewer notice, whatever the number of facts.
- **Q4 (outcome 5)** No existing test changes its expectation other than for the index format version.
- **Q5 (outcome 1)** With 100 `ExtractRecord` files of 1,000 facts each, validation takes at most two seconds longer than without them on the CI runner.

### Uncertainties

| Question | Decision |
| --- | --- |
| Where do the nudge's facts come from, given that CI cannot read group repositories? (PO handoff) | Analyst's call: an `ExtractRecord` committed to the catalog by the toolkit from the maintainer's fetch (B1, B2). The pull-request description alone was rejected: it is gone once merged, so "uncited" could never be computed across the catalog. |
| Only division-derived extracts, or every extract? (PO handoff) | Analyst's call: every extract. A direct repository export has the same review problem, and the catalog cannot tell the two apart without the group's division section, whose format confluence-ontology-import#112 has not fixed yet. B9 names the division where the group records one. |
| What age makes an extract old, and from what date? (PO handoff) | Analyst's call, amended 20 Dec: 90 days by default, a catalog setting that 0 turns off (B22), measured from the last commit at the fetched revision that changed the extract (B5). An old record therefore nudges both a re-export and a re-fetch. A fixed constant was rejected on review: catalogs whose groups export on another cadence would learn to ignore the warning. |
| Does the rollup count superseded fact citations? (PO handoff) | Analyst's call: no, where an `ExtractRecord` shows them superseded (B15). Without a record a citation counts, as it was in force when cited. |
| How does a maintainer stop a fact they reviewed and rejected from nagging forever? | Analyst's call, amended 20 Dec: a `FactReview` (B7), with an optional reason, for one fact, several or every fact awaiting review. A refresh keeps it (B8); a replacement fact is new content and awaits its own review. Without it the warning could never clear, and a warning that never clears is ignored. Requiring a reason and dropping reviews on supersession were rejected on review as demands that trusted maintainers do not need. |
| Are nudge warnings shown on every pull request, or only on those that touch evidence? | Analyst's call: every pull request, as `stale-authority` is, because evidence awaiting review is catalog-wide state; Q3 bounds the noise. |
| May a malformed `ExtractRecord` fail a check, given that the nudge never blocks? | Analyst's call, amended 20 Dec: no (B11). A problem is a warning, the item at fault is skipped, and a record that cannot be used is counted as unrecorded, so every output stays deterministic and nothing about evidence can block a pull request. Records may be written by hand (B23). |
| May propose skip the record refresh? | Analyst's call, added 20 Dec: yes, on request (B2). Refreshing stays the default so records keep up with citations. |
| Should the record hold fact statements, so a warning can quote them? | Analyst's call: no. Ids and topics only, so the catalog holds no copy of group content beyond what entries cite; the maintainer reads statements by fetching. |
| Is the count compared case-insensitively? | Analyst's call, amended 20 Dec: yes (B14), and a citation finds its group's record without regard to case too, because GitHub treats repository names that way and a hand-written citation should not split one repository in two. Lowercasing is just as deterministic. |
| Should search results or the snapshot show the count? | Deferred: out of scope. The snapshot stays unchanged (issue #39 decision 10); search output may show it later. |
| The weekly digest | Deferred: #61, once a CI read credential is agreed. It should reuse this feature's counting logic. |
| Matching facts to entries by meaning | Deferred: out of scope (issue #39); any match will stay a suggestion a maintainer confirms. |

### Terms

Added to the ontology: `ExtractRecord` (entity), `FactReview` (value object), the relationships holdsReview and reviewsFact, and an invariant on the `SemanticIndex` for the count. No existing term changes meaning.

## [Architect] Structure

No new runtime, service, secret or workflow; two optional catalog settings (B22). Everything runs where the toolkit already runs: Node 24 on a laptop or in the Compose service, and GitHub Actions for checks and publication, as the shared-architecture-catalog architecture sets out. The existing `catalog-check` workflow already runs every validation rule and posts the reviewer notice, so the nudge needs no workflow change, and the `GroupRepository` is still read only from import-fetch's clone with the maintainer's own access (Q1). The feature adds one module, one rule file, one subcommand and one catalog folder, and changes the catalog model, `classifyPath`, the citations-to-index path (C7), the evidence block (C4), the reviewer notice, propose, the catalog-import skill, init-catalog and the `SampleCatalog` fixture.

### Components

| Component | Responsibility | Serves |
| --- | --- | --- |
| **Extract records** `catalog/evidence/<key>.yml` (new catalog folder) | One YAML file per `GroupRepository` the catalog has recorded, in the shape [ADR 0015](../../adr/0015-extract-records-in-the-catalog-feed-the-review-nudge.md) fixes: `schemaVersion: 1`, `repository` (as citations name it), `revision`, `source` (`repository`, `commit`), `exportedOn`, optional `division` (`repository`, `commit`), `facts` (each `id`, `topic`, and for a superseded fact `superseded` with `cause` and `replacedBy`), and `reviews` (each `fact`, `reviewer`, `date`, and an optional `reason`). Facts and reviews are sorted by fact number, so the file is byte-stable (Q2). import-record writes them, and a maintainer may write or correct one by hand (B23). `<key>` is the repository written in lowercase with every run of characters other than letters, digits, dots and hyphens replaced by one hyphen. | B1, B7–B9, B11, B23, Q2 |
| **Catalog model and paths** `model.mjs`, `paths.mjs` (changed) | `classifyPath` gives `catalog/evidence/<key>.yml` the type `record`, so such a file is no longer an unknown location. `loadCatalog` parses each one into `catalog.records`; a record that is not valid YAML becomes a warning from the record shape rule, not a file error, and is left out of every count. | B1, B11, B20 |
| **Evidence logic** `scripts/catalog/evidence.mjs` (new) | The one counting logic every other part calls, so the nudge, the notice, the index and the evidence block never disagree. `usableRecords(catalog)` (the records every count reads: readable, `schemaVersion` 1, naming a repository no other record names); `recordFor(records, repository)`, matching without regard to case; `citationState(citation, records) -> "in-force"|"superseded"|"unrecorded"`, with the cause and replacements for superseded; `rollup(entry, records) -> number|null` (distinct `sourceRepository` values, compared in lowercase, among fact citations that are not superseded; null for an entry with no fact citations); `awaitingReview(record, entries) -> string[]` (fact ids in force, cited by no entry and covered by no review); `evidenceSettings(settings) -> { oldAfterDays, listedFactIds, problems }` reading `evidence.oldAfterDays` (default 90, 0 off) and `evidence.listedFactIds` (default 10, 0 all) from `catalog/catalog.yml`; `oldAge(record, now, oldAfterDays)`, using `daysSince` from `stale-authority`; `evidenceSummary(catalog, now) -> { awaiting, superseded, old, unrecorded }`. Pure functions, no I/O. | B3–B5, B8, B10, B14–B17, B22, Q2, Q5 |
| **Record shape rule** `rules/extract-records.mjs` (new, warnings only) | Checks every record against the shape of ADR 0015: no unknown field, `schemaVersion` 1, full commits, fact ids of the form F followed by a number with no repeats, topics from the extract reader's `TOPICS`, causes from `SUPERSEDING_CAUSES`, real dates, every review naming a fact the record holds, a file name matching `<key>` of its `repository`, and no two records for one repository. Every finding is a warning; one that leaves a record out of every count says so. It also reports a settings value B22 cannot use. A test asserts that it returns no error (B11). | B11, B22, B23 |
| **Evidence review rule** `rules/evidence-review.mjs` (new, warnings only) | Rule id `evidence-review`. From `evidenceSummary`: one warning per group with facts awaiting review, naming the count, the first `listedFactIds` ids (all when 0) and catalog-import as the way to review them (B3); one warning per entry and superseded fact, naming the cause, replacements and import-compare (B4); one warning per old group, unless `oldAfterDays` is 0, naming `exportedOn`, the age, a re-export and a re-record (B5). Every finding is made with severity `warning`, which reports without failing ([ADR 0015](../../adr/0015-extract-records-in-the-catalog-feed-the-review-nudge.md)); a test asserts that no finding this rule returns is an error. A record's `division`, when present, is named in each message (B9). | B3–B5, B9, B12, B13, B22, Q3 |
| **import-record** (new subcommand, C12) | `node scripts/catalog.mjs import-record --fetched <folder>` reads the extract with the existing reader and writes or replaces the group's record in the working tree: revision from the fetch manifest, `exportedOn` from `git log -1 --format=%cs <revision> -- content/_repository` in the clone, facts from every page, and every review of the existing record kept (B1, B8). `--review <ids>` takes one fact id, several separated by commas, or `awaiting` for every fact now awaiting review, and adds one `FactReview` per fact dated today in UTC; `--reason "<text>"` is optional, and `--reviewer <name>` defaults to `git config user.name`. It refuses only an id the record does not hold, and says when a reviewed fact is already superseded (B7). It reads the group's division from the `divisionEvidence` section of the clone's `confluence-import.json` (`repository`, `commit`; confluence-ontology-import ADR 0018) through one isolated function. It records none when the file or the section is absent, and none with a warning when either is present but cannot be used (B9). It refuses a fetch with no extract and never uses the network. | B1, B7–B9, Q1, Q2 |
| **propose** (C10, changed) | With `--fetched`, runs import-record's writer for that fetch before bringing the generated text into step, so the record is committed with the drafts that cite it, unless `--no-record` is given; a failed refresh is reported and the proposal goes on (B2). | B2 |
| **Evidence block** (C4, changed) | `renderEvidence(entry, records)` opens the block with "Cited by N source repositories" from `rollup`, with "1 source repository" and "no source repository with a fact in force" for one and none (B17). Because the block now depends on records, refreshing a record can change entry text; `build` brings it into step and the existing generated-text check catches a record committed without it. Entries with no fact citations are unchanged (B16). | B16, B17, B20 |
| **Index builder and schema** (C7, changed) | Each entry record gains the optional integer `citedBySourceRepositories` from `rollup`, absent when `rollup` is null (B14–B16). `FORMAT_VERSION` moves to 1.3.0; the schema and `docs/semantic-index-format.md` gain the field. The snapshot maps entry fields one by one and never copies it, so the `CatalogSnapshot` is unchanged ([ADR 0016](../../adr/0016-cited-by-rollup-in-the-index-not-the-snapshot.md)). Search reads neither the field nor the records (B18). | B14–B16, B18, B20, Q4 |
| **Reviewer notice** `notice.mjs` (changed) | `buildNotice` takes the head catalog's records and the time, and adds one line from `evidenceSummary` when any count is not zero: facts awaiting review, citations of superseded facts, old groups, and groups cited but unrecorded (B6, B10). The notice applies whenever that line does, so a pull request with nothing else to notice still gets it. | B6, B10, Q3 |
| **catalog-import skill** (C12, changed) | After import-fetch, runs import-record so every import leaves an up-to-date record; offers `--review` for facts the maintainer rejects, including all awaiting facts at once, with a reason if they want to give one, and records a review only when the maintainer asks for it; says records may be edited by hand; still shows no count or nudge state when asking for a strength (B19). | B1, B7, B19, B23 |
| **init-catalog and sample** (changed) | `test/fixtures/sample-catalog/` gains `catalog/evidence/` with one record for the sample's invented group, holding a fact awaiting review and one `FactReview`; init-catalog removes every file under `catalog/evidence/` with the rest of the sample. | B21 |

### Structure

```mermaid
flowchart LR
  G[GroupRepository clone] --> F[import-fetch] --> R[import-record]
  R --> X[catalog/evidence records]
  P[propose --fetched] --> R
  X --> M[catalog model]
  E[entry sources] --> M
  M --> L[Evidence logic]
  L --> W[evidence-review rule: warnings]
  L --> N[Reviewer notice line]
  L --> B[Evidence block: Cited by N]
  L --> I[Index 1.3.0: citedBySourceRepositories]
  I -. field not mapped .-> S[CatalogSnapshot unchanged]
  M --> V[extract-records rule: shape errors]
```

### Deployment and runtime

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | Unchanged: Node 24 from a clone, or the Compose service. import-fetch, import-record and propose run here with the maintainer's own Git access to the `GroupRepository`. Local validation prints the same warnings. | The maintainer. |
| CI | Unchanged workflows: `catalog-check` runs the two new rules and posts the notice with its evidence line; `publish-index` builds the 1.3.0 index and the unchanged snapshot. Neither reads a `GroupRepository`. | Maintainers and reviewers, through check results and the notice. |
| Published | Unchanged: index releases. The count is public to the index's readers; the records stay in the catalog's repository. | Anyone with read access to the catalog's repository. |

| Concern | Local | CI | Published |
| --- | --- | --- | --- |
| `GroupRepository` read | Existing import-fetch clone, maintainer's own credentials | Not used | Not applicable |
| Evidence state | Written by import-record into `catalog/evidence/` | Read from the catalog at the pull request's head | Count only, in the index |
| Clock for "old" | The machine's clock, injected for tests | The runner's clock | Not applicable |
| Division section of a group | Read from `divisionEvidence` in the clone's `confluence-import.json` | Read from the record | Not published |
| Evidence settings | `catalog/catalog.yml`, defaults when absent | Same file at the pull request's head | Not applicable |

### Architect's calls

- **No questions were needed on deployment.** Nothing new is hosted, scheduled or credentialed; the change is in commands maintainers already run and checks that already run.
- **The evidence lives in the catalog as reviewed records** rather than in pull-request descriptions or a CI credential (ADR 0015). A record is as fresh as the last fetch, which is exactly what the old-extract warning nudges.
- **Records are YAML in their own catalog folder**, like the catalog's other settings files, rather than frontmatter on entries, because one record serves many entries and many records can serve one entry.
- **The rollup is an index field and an evidence-block line only**; the snapshot transform's field-by-field mapping keeps it out without new code (ADR 0016).
- **The division section is read through one isolated function.** confluence-ontology-import#112's architecture has since fixed it as `divisionEvidence` in the group's `confluence-import.json` (its ADR 0018), and the function reads `repository` and `commit` from there. The plan puts B9 in its own last increment.
- **The thresholds are settings with defaults** (amended 20 Dec). `evidence.oldAfterDays` (90) and `evidence.listedFactIds` (10) sit in `catalog/catalog.yml` beside `import.unreadableMarkers`; 0 turns the old-extract warning off or lists every id. A bad value warns and falls back to the default, so a setting can never block either.
- **Nothing about evidence can fail a check** (amended 20 Dec). The record shape rule reports warnings; a record it cannot use is counted as unrecorded, which keeps the index and evidence block deterministic without blocking a pull request.
- **Catalog content pull requests keep carrying no Narrative sections**; only this feature's own pull requests do.

### Traceability

| Id | Served by |
| --- | --- |
| B1 | import-record, Extract records, catalog-import skill |
| B2 | propose `--fetched` |
| B3 | Evidence logic `awaitingReview`, Evidence review rule |
| B4 | Evidence logic `citationState`, Evidence review rule |
| B5 | Evidence logic `oldAge`, Evidence review rule |
| B6 | Reviewer notice, Evidence logic `evidenceSummary` |
| B7 | import-record `--review`, catalog-import skill, Extract records |
| B8 | import-record (keeps every review), Evidence logic |
| B9 | import-record division reader, Extract records `division`, Evidence review rule messages |
| B10 | Evidence logic `unrecorded`, Reviewer notice |
| B11 | Record shape rule (warnings only), Evidence logic `usableRecords`, Catalog model |
| B12 | Evidence review rule (warnings only), existing `catalog-check` |
| B13 | Evidence review rule, existing local validate output |
| B14 | Evidence logic `rollup`, Index builder |
| B15 | Evidence logic `citationState`, Index builder |
| B16 | Index builder (field absent), Evidence block (no block) |
| B17 | Evidence block, Evidence logic `rollup` |
| B18 | Search unchanged (reads neither), test over two catalogs |
| B19 | catalog-import skill |
| B20 | Index builder, snapshot mapping, existing tests |
| B21 | Sample fixture, init-catalog |
| B22 | Evidence logic `evidenceSettings`, Evidence review rule, Record shape rule |
| B23 | Extract records (hand-written allowed), Record shape rule, catalog-import skill |
| Q1 | import-record (reads only the clone), no network code in Evidence logic or rules |
| Q2 | Extract records sorted shape, Evidence logic (pure, clock injected) |
| Q3 | Evidence review rule (one finding per group or per entry and fact), Reviewer notice (one line) |
| Q4 | Existing test suite, unchanged except the index format version |
| Q5 | Evidence logic (indexes citations once per run), timing test |

### Decisions

- [ADR 0015 — Extract records in the catalog feed the review nudge](../../adr/0015-extract-records-in-the-catalog-feed-the-review-nudge.md)
- [ADR 0016 — Cited-by rollup in the index, not the snapshot](../../adr/0016-cited-by-rollup-in-the-index-not-the-snapshot.md)

## [User] Runbook, user guide and acceptance

Behaviour ids (B) and quality attribute ids (Q) are those in the Analyst section above. Terms follow [the ontology](../../ontology.md).

### Runbook

This feature adds no server, secret, workflow or credential. It adds the `import-record` subcommand, `propose --no-record`, the `catalog/evidence/` folder of `ExtractRecord` files, the optional `evidence` settings in `catalog/catalog.yml`, the `evidence-review` and `extract-records` rules (warnings only), an evidence line in the reviewer notice, and the `citedBySourceRepositories` field at index format 1.3.0. Everything in the [shared architecture catalog runbook](../shared-architecture-catalog/05-runbook.md) and the [contract snapshot runbook](../catalog-contract-snapshot/05-runbook.md) still applies, and #44's runbook in [repository-export-import](../repository-export-import/feature.md#runbook) covers fetching and citing.

#### Environments

| Environment | What it is | Used for |
| --- | --- | --- |
| Local build | A clone of `jamiemitchellconsultants/architecture-catalog-template` at `main` after the last build pull request (#80), with Node.js 24 and `npm ci` run. | The local layer of acceptance, with a local `GroupRepository` built from the extract fixtures. |
| CI | `catalog-check` and `catalog-reviewer-notice` on a pull request. | The nudge's warnings and the reviewer notice's evidence line, as on #78 and #80. |
| **Deployed (Published)** | The template repository's `main` and its latest `index-<short commit>` release, which publishes the `SampleCatalog`. | **This is the deployed environment that acceptance uses.** Its sample entry `managed-postgresql` cites fact F2 of `sample-org/booking-knowledge`, whose `ExtractRecord` is on `main`. |

#### Deploy

Merging each build pull request into `main` was the deployment; the publication that follows releases an index at format 1.3.0 with the sample's count. Catalogs made from the template take the change by syncing the toolkit, as architecture-catalog will. Nothing changes in a `GroupRepository` or a division. A catalog that wants a different old-extract age or number of listed ids adds, in `catalog/catalog.yml`:

```yaml
evidence:
  oldAfterDays: 90    # 0 turns the old-extract warning off
  listedFactIds: 10   # 0 lists every id
```

#### Operate

| Task | Command | Notes |
| --- | --- | --- |
| Record a fetched group | `node scripts/catalog.mjs import-record --fetched <fetched folder>` | Writes or replaces `catalog/evidence/<key>.yml`, keeping every review (B1, B8). Names the division when the group's `divisionEvidence` pins one, and warns when a pin is present but unusable (B9). |
| Review facts that support no entry | `node scripts/catalog.mjs import-record --repository <group> --review <F1,F2 or awaiting> [--reason "<text>"] [--reviewer <name>]` | The reviewer defaults to `git config user.name`; only an id the record lacks is refused (B7). |
| Propose drafts and refresh the record | `node scripts/catalog.mjs propose ... --fetched <fetched folder>` | Add `--no-record` to leave the record as it is (B2). |
| See the nudge | `node scripts/catalog.mjs validate --only rules --base origin/main` | Warnings only; validation still succeeds (B13). |
| See the reviewer notice | `node scripts/catalog.mjs notice --base origin/main --print` | Prints the notice with its evidence line; posts nothing. |

Health checks: `npm test` passes; the latest release's `semantic-index.json` has `"formatVersion": "1.3.0"` and `entry:managed-postgresql` has `"citedBySourceRepositories": 1`; `catalog/technologies/managed-postgresql.md` on `main` opens its "Evidence of practice" block with "Cited by 1 source repository."

#### Recover

| Symptom | Cause | Recovery |
| --- | --- | --- |
| A warning names a field of a file under `catalog/evidence/` | The record was edited by hand, or written by another toolkit version. | Correct the field by hand, or fetch the group and run import-record again; only the item at fault is skipped meanwhile (B11, B23). |
| A warning says a record is left out of every count | It cannot be read, has another `schemaVersion`, names no repository, or names a repository another record names. | Fix or delete the file, or re-record the group. Nothing fails meanwhile. |
| import-record warns that a group's `divisionEvidence` cannot be used | The group's `confluence-import.json` is not JSON, or its pin lacks a repository or a full commit hash. | Ask the group's owners to correct the pin (confluence-ontology-import writes it), fetch again and re-record. |
| The old-extract warning is noise for a catalog | Groups are exported rarely by design. | Raise `evidence.oldAfterDays`, or set it to 0. |
| A count on an entry page looks wrong | A citation names a fact its record shows superseded, or the record is out of date. | Fetch the group, run import-record, then `node scripts/catalog.mjs build`; the generated-text check catches a record committed without its build. |
| A publication fails after this change | As in the shared runbook. | As in the shared runbook; the last good release stays latest. |

### User guide

#### For a catalog maintainer, with the catalog-import skill

1. **Record what you fetched.** After fetching a group repository, ask the agent to record it, or run `import-record --fetched`. The catalog then holds an `ExtractRecord`: the revision, the `SourceRepository` and commit, when the extract last changed, and every fact with whether it is in force (B1). When you propose drafts from that fetch, the record is refreshed with them unless you say `--no-record` (B2). If the group came through a division, the record and every warning name the division and its commit (B9).
2. **Read the nudge on your pull request.** `catalog-check` warns, never fails, about facts in force that no entry cites and nobody has reviewed (B3), entries citing a fact that is now superseded, naming the replacement and import-compare (B4), and extracts older than the catalog's age setting (B5). The reviewer notice carries one line with the counts, and counts cited groups the catalog has no record of (B6, B10). The same warnings print locally (B13).
3. **Clear what you have reviewed.** Cite the facts an entry rests on. For facts that support no entry, record a `FactReview`, for several ids at once or for every fact awaiting review, with a reason if you want one (B7). A refresh keeps every review; when a reviewed fact is superseded, its replacements await review (B8).
4. **Edit by hand when it is quicker.** A record is plain YAML. Anything the toolkit cannot use becomes a warning naming the file and field, only that item is skipped, and the next import-record keeps your reviews (B11, B23).
5. **Tune the nudge.** Set `evidence.oldAfterDays` and `evidence.listedFactIds` in `catalog/catalog.yml`; 0 turns the age warning off or lists every id, and a bad value warns and uses the default (B22).
6. **Strength stays yours.** The agent shows no count of repositories or nudge state when you choose a strength (B19), and search ignores both (B18).

#### For a reviewer, reader or index consumer

An entry that cites facts opens its "Evidence of practice" block with "Cited by N source repositories" ("1 source repository", or "no source repository with a fact in force"), counting distinct `SourceRepository` names without regard to case and leaving out citations of superseded facts (B14, B15, B17). The `SemanticIndex` carries the same number as `citedBySourceRepositories`; an entry citing no fact has neither (B16). The `CatalogSnapshot` is unchanged (B20). The `SampleCatalog`'s record of its invented group shows one fact awaiting review and one review, so the template's own pull requests show the nudge (B21).

### Acceptance

Each behaviour has a walkthrough here and an executable test: the local layer in `scripts/acceptance/division-evidence-review.acceptance.mjs` and the deployed layer at the end of `scripts/acceptance/deployed.acceptance.mjs`, which is template-only. What each test checks is summarised in plain language in [the acceptance tests' summary](../../../scripts/acceptance/README.md#feature-60-division-evidence-review-and-rollup).

#### Setup

- **Local:** a clone of the template at `main`, `npm ci`. Make a group repository from the fixtures and a scratch branch:
  ```bash
  G=$(mktemp -d) && cp -R scripts/catalog/fixtures/extract/v1/content "$G/" && mkdir "$G/pages" && printf '# Fares\n' > "$G/pages/fares.md"
  git -C "$G" init -q -b main && git -C "$G" add -A && git -C "$G" commit -qm Export
  git switch -c scratch/evidence-walkthrough
  node scripts/catalog.mjs import-fetch --repository "$G"   # keep the fetched folder as D
  ```
  `V` below means `node scripts/catalog.mjs validate --only rules --base origin/main`. The `SampleCatalog`'s own record adds one warning throughout (F1 of sample-org/booking-knowledge awaiting review).
- **Deployed:** `gh auth login`; the latest release of `jamiemitchellconsultants/architecture-catalog-template` and its `main`.

#### Walkthroughs

- **B1.** `node scripts/catalog.mjs import-record --fetched "$D"`. Expected: `catalog/evidence/<key>.yml: 5 facts, 3 in force, 0 reviews kept, extract last changed <date>`, and the file lists F1 to F5, F2 superseded (corrected, by F3) and F4 superseded (path-left).
- **B3, B13.** `V`. Expected: 0 errors; a warning that 3 facts of the group in force (F1, F3, F5) are cited by no entry and have no `FactReview`, naming catalog-import.
- **B6.** `node scripts/catalog.mjs notice --base origin/main --print`. Expected: one "Evidence awaiting review" line: 4 facts awaiting review (3 here and the sample's F1), 0 superseded, 0 old, 0 unrecorded, "None of this blocks the merge."
- **B7.** `import-record --repository "$G" --review F1,F99 --reviewer Me`: refused, naming F99, nothing written. `--review F1 --reason "Cached by the platform team."` with no reviewer: names your Git user. `--review awaiting`: F3 and F5 reviewed. `V`: only the sample's warning remains.
- **B14, B17, B20.** `node scripts/catalog.mjs new --kind technology --id fare-cache --title "Fare cache"`, fill it in (Permitted, domain `integration`) and paste `import-cite --dir "$D" --fact F3` and `--fact F1` under `sources`. Run `node scripts/catalog.mjs build`. Expected: its "Evidence of practice" block opens with "Cited by 1 source repository." Commit, then `node scripts/catalog.mjs snapshot --revision HEAD --repository jamiemitchellconsultants/architecture-catalog-template --out /tmp/catalog-snapshot.json`: no `citedBySourceRepositories` in it. The index's count is checked by the executable test locally and by the deployed layer.
- **B4, B8.** Copy `scripts/catalog/fixtures/extract/v2/content` over `$G/content`, commit, fetch again as `D2` and `import-record --fetched "$D2"`. Expected: `6 facts, 3 in force, 3 reviews kept`. `V`: the entry is warned that F3 is superseded (lines-changed), replaced by F6, with import-compare; F6 awaits review. The block still says 1 source repository, because F1 is in force.
- **B5, B22.** Set `exportedOn: "2026-01-01"` in the record by hand. `V`: a warning that the extract last changed on 2026-01-01, N days ago, more than 90, naming `evidence.oldAfterDays`. Add `evidence: {oldAfterDays: 0}` to `catalog/catalog.yml`: the warning goes. Set `oldAfterDays: soon`: a warning on `catalog/catalog.yml` that the default of 90 is used. Restore both files.
- **B11, B23.** Add `note: "added by hand"` to the record: `V` warns that an `ExtractRecord` has no field "note" and still succeeds. Write `schemaVersion: 2` alone in `catalog/evidence/broken.yml`: warnings that it is left out of every count. Remove it and restore the record.
- **B9.** Commit a `confluence-import.json` in `$G` whose `divisionEvidence` pins `example-org/travel-division-ontology` at a full commit, fetch and record. Expected: `, through example-org/travel-division-ontology at a1b2c3d`, and `V` names the group "(via example-org/travel-division-ontology at a1b2c3d)". Change the pin's commit to `main`, fetch and record: the record is written without a division and a `warning:` line says the section has no full commit hash.
- **B2.** `node scripts/catalog.mjs propose --branch scratch/evidence-walkthrough --route RepositoryImport --fetched "$D2" --no-record --dry-run`. Expected: "The extract record was left as it is, as --no-record asks." Without `--no-record` the record is refreshed (executable test).
- **B10, B12, B15, B16, B18.** Covered by the executable tests; B12 is also shown by #78 and #80, whose only findings were nudge warnings and whose required checks all passed.
- **B19.** Optional, with the agent: run the catalog-import skill on `$G` and choose a strength. Expected: it shows no count of repositories and no nudge state, and records a review only when you ask. Acceptance records B19 through the executable skill-text test (Jamie, 2026-12-21).
- **B21.** Open `catalog/evidence/sample-org-booking-knowledge.yml`. Expected: F1 awaiting review, F2 cited by managed-postgresql, F3 reviewed. Deployed: the same on `main`.
- **Finish.** Discard every fetched folder with `import-fetch --discard`, then `git switch - && git branch -D scratch/evidence-walkthrough`.

#### Quality attribute checks

| Id | Kind of check | Expected |
| --- | --- | --- |
| Q1 | Executable (static) and inspection | The evidence logic, both rules and the record reader import no network, process, Git or GitHub module; import-record imports no network or GitHub module and reads only the fetched clone. |
| Q2 | Executable | The same fetch records byte-identical files; the same catalog on the same day gives the same findings; the snapshot is unchanged by records. |
| Q3 | Executable | One awaiting-review warning per group whatever its facts, and one evidence line in the notice. |
| Q4 | Inspection | `git diff 9245886 origin/main` over tests that existed before the build changes only the index format version (1.2.0 to 1.3.0) in eight files, plus the agreed B17 count line in #44's evidence-block test and one added init-catalog test. |
| Q5 | Executable | `scripts/catalog/rules/evidence-review.timing.test.mjs`: 100 records of 1,000 facts add at most two seconds to validation, in `npm test` on the CI runner. |

#### Results

| Id | Local walkthrough | Local executable | Deployed | Date | Who |
| --- | --- | --- | --- | --- | --- |
| B1, B3, B6, B13 | Pass (5 facts, 3 in force; F1, F3, F5 awaiting; notice counts 4) | Pass | Not applicable | 2026-12-21 | Claude (walkthrough with the CLI and executable); results confirmed by Jamie 2026-12-21 |
| B7, B8, B4 | Pass (F99 refused, nothing written; Git user named; F3 superseded by F6 warned; 3 reviews kept) | Pass | Not applicable | 2026-12-21 | Claude; results confirmed by Jamie 2026-12-21 |
| B5, B22, B11, B23 | Pass (354 days warned; 0 turns it off; "soon" warns and uses 90; unknown field and schemaVersion 2 warned, nothing failed) | Pass | Not applicable | 2026-12-21 | Claude; results confirmed by Jamie 2026-12-21 |
| B9 | Pass (division recorded and named; "main" pin warned, record written) | Pass | Not applicable | 2026-12-21 | Claude; results confirmed by Jamie 2026-12-21 |
| B2 | Pass (--no-record left the record) | Pass | Not applicable | 2026-12-21 | Claude; results confirmed by Jamie 2026-12-21 |
| B14, B16, B17, B20 | Pass (block says 1 source repository; snapshot has no count) | Pass | Pass: release index-d084bdf is at 1.3.0, managed-postgresql has count 1, entries without facts have none, the snapshot has none, and main's block opens with the count | 2026-12-21 | Claude; results confirmed by Jamie 2026-12-21 |
| B10, B12, B15, B18 | Executable only, as the walkthrough says | Pass | B12: #78 and #80 passed every required check with nudge warnings | 2026-12-21 | Claude |
| B19 | Covered by the executable skill-text test, as Jamie decided on 2026-12-21; #44's agent walkthrough of the same skill passed | Pass (skill text) | Not applicable | 2026-12-21 | Jamie (decision), Claude (executable) |
| B21 | Pass (F1 awaiting, F2 cited, F3 reviewed) | Pass | Pass: the record is on main | 2026-12-21 | Claude; results confirmed by Jamie 2026-12-21 |
| Q1, Q2, Q3 | — | Pass | Not applicable | 2026-12-21 | Claude |
| Q4 | — | Inspection pass, as described | Not applicable | 2026-12-21 | Claude |
| Q5 | — | Pass in `npm test` (CI runner on #80) | Not applicable | 2026-12-21 | Claude |

The local layer (`npm run acceptance`) passes the 14 new tests; the 11 failures it reports also fail on a clean `main` in the cloud container (network). The deployed layer (`npm run acceptance:deployed`) passes 37 of 39, including both new tests, against release `index-d084bdf` published from #80's merge; the 2 failures need `npx` to download the contract check, which the cloud container cannot do, and the publication run for that merge passed its own contract check. Jamie confirmed the walkthrough results and approved the executable tests, through their plain-language summary, on 2026-12-21, and decided that the skill-text test covers B19.
