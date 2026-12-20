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

### Outcome 1: maintainers are nudged to review division evidence

- **B1 (P1)** Given a fetched `GroupRepository` that holds an extract, when the maintainer asks to record it, then a draft adds that group's `ExtractRecord`, or replaces it, holding the revision fetched, the `SourceRepository` and commit the extract names, the date the extract last changed at that revision, and every `ExtractedFact` id with its topic and whether it is in force or superseded, with any replacements.
- **B2 (P1)** Given a maintainer proposing drafts that cite facts of a fetched group, when propose runs, then the pull request also adds or refreshes that group's `ExtractRecord` from the same fetch, so a record is never older than the citations proposed with it.
- **B3 (P1)** Given an `ExtractRecord` with facts in force that no `CatalogEntry` cites and no `FactReview` covers, when `catalog-check` runs on any pull request, then it reports one warning for that group, naming the group, how many facts await review, the first ten of their ids in id order, and that catalog-import against the group is how to review them.
- **B4 (P1)** Given a `CatalogEntry` citing fact F12 of a group whose `ExtractRecord` shows F12 superseded, when `catalog-check` runs, then it reports one warning on that entry naming the fact, the cause, any replacements, and that import-compare offers the change.
- **B5 (P1)** Given an `ExtractRecord` whose extract last changed more than 90 days before the check runs, when `catalog-check` runs, then it reports one warning for that group, naming the date and the age in days, and saying that the owner team can re-run the export and the maintainer can fetch and record the group again.
- **B6 (P1)** Given a pull request where any of B3, B4 or B5 applies, when the reviewer notice is built, then it carries one line with the number of facts awaiting review, the number of citations of superseded facts and the number of groups whose extract is old; the line is left out when all three are zero, and the rest of the notice is unchanged.
- **B7 (P1)** Given a maintainer who has reviewed fact F7 of a group and decided it supports no entry, when they record a `FactReview` with their reason, then a draft adds it to the group's `ExtractRecord` and F7 stops counting as awaiting review; a `FactReview` without a reason, or of a fact the record does not show in force, is refused.
- **B8 (P1)** Given an `ExtractRecord` holding a `FactReview` of F7, when the record is refreshed from a fetch where F7 is superseded, then the review is dropped and each replacement of F7 counts as awaiting review; a review of a fact still in force is kept.
- **B9 (P2)** Given a group whose own configuration names the division its extract came through, when its `ExtractRecord` is written, then it records the division's repository and commit, and every nudge warning for that group names them; a group that names no division gets no division in its record.
- **B10 (P2)** Given entries citing facts of a group for which the catalog holds no `ExtractRecord`, when the reviewer notice is built, then its evidence line also says how many such groups there are and that recording them lets the catalog nudge about them; no warning is reported for those citations.
- **B11 (P1)** Given an `ExtractRecord` with an unknown field, a fact id that is not of the form F followed by a number, a topic the extract format does not know, a `FactReview` without a reason or reviewer, or a date that is not a real date, when validation runs, then it reports an error naming the file and the field. This is the only way a record can fail a check.

### Outcome 2: the nudge never blocks

- **B12 (P1)** Given a pull request whose only findings are nudge warnings (B3, B4, B5), when `catalog-check` runs, then every required check passes and each warning is shown as an annotation.
- **B13 (P1)** Given a maintainer who runs validation locally, when nudge warnings apply, then they are printed with the other findings and validation still succeeds.

### Outcome 3: readers see how widely an entry's evidence spreads

- **B14 (P1)** Given an entry citing facts from N distinct `SourceRepository` values, compared exactly as the citations write them, none of whose facts an `ExtractRecord` shows superseded, when the `SemanticIndex` is built, then its record carries the count N, and the index's format version is 1.3.0.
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
- **Q2 (outcomes 1, 3)** Deterministic: the same fetch gives a byte-identical `ExtractRecord`; the same catalog and the same day give the same findings; the same catalog gives the same index bytes apart from `generatedAt`.
- **Q3 (outcomes 1, 2)** Bounded noise: at most one awaiting-review warning and one old-extract warning per group, at most one superseded warning per entry and fact, and one line in the reviewer notice, whatever the number of facts.
- **Q4 (outcome 5)** No existing test changes its expectation other than for the index format version.
- **Q5 (outcome 1)** With 100 `ExtractRecord` files of 1,000 facts each, validation takes at most two seconds longer than without them on the CI runner.

### Uncertainties

| Question | Decision |
| --- | --- |
| Where do the nudge's facts come from, given that CI cannot read group repositories? (PO handoff) | Analyst's call: an `ExtractRecord` committed to the catalog by the toolkit from the maintainer's fetch (B1, B2). The pull-request description alone was rejected: it is gone once merged, so "uncited" could never be computed across the catalog. |
| Only division-derived extracts, or every extract? (PO handoff) | Analyst's call: every extract. A direct repository export has the same review problem, and the catalog cannot tell the two apart without the group's division section, whose format confluence-ontology-import#112 has not fixed yet. B9 names the division where the group records one. |
| What age makes an extract old, and from what date? (PO handoff) | Analyst's call: 90 days, fixed like `stale-authority`'s 180, measured from the last commit at the fetched revision that changed the extract (B5). An old record therefore nudges both a re-export and a re-fetch. |
| Does the rollup count superseded fact citations? (PO handoff) | Analyst's call: no, where an `ExtractRecord` shows them superseded (B15). Without a record a citation counts, as it was in force when cited. |
| How does a maintainer stop a fact they reviewed and rejected from nagging forever? | Analyst's call: a `FactReview` with a reason (B7), which lapses when the fact is superseded (B8). Without it the warning could never clear, and a warning that never clears is ignored. |
| Are nudge warnings shown on every pull request, or only on those that touch evidence? | Analyst's call: every pull request, as `stale-authority` is, because evidence awaiting review is catalog-wide state; Q3 bounds the noise. |
| May a malformed `ExtractRecord` fail a check, given that the nudge never blocks? | Analyst's call: yes (B11). The record is catalog content written by a command, and a broken hand edit should be caught; the evidence it records still never fails a check. |
| Should the record hold fact statements, so a warning can quote them? | Analyst's call: no. Ids and topics only, so the catalog holds no copy of group content beyond what entries cite; the maintainer reads statements by fetching. |
| Is the count compared case-insensitively? | Analyst's call: no, exactly as the citations write the `SourceRepository` (B14), because the converter writes one spelling and exact comparison is deterministic. |
| Should search results or the snapshot show the count? | Deferred: out of scope. The snapshot stays unchanged (issue #39 decision 10); search output may show it later. |
| The weekly digest | Deferred: #61, once a CI read credential is agreed. It should reuse this feature's counting logic. |
| Matching facts to entries by meaning | Deferred: out of scope (issue #39); any match will stay a suggestion a maintainer confirms. |

### Terms

Added to the ontology: `ExtractRecord` (entity), `FactReview` (value object), the relationships holdsReview and reviewsFact, and an invariant on the `SemanticIndex` for the count. No existing term changes meaning.
