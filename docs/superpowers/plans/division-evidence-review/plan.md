# Division evidence review and rollup — implementation plan

Feature [#60](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/60) (lite) ·
[Vision](../../../features/division-evidence-review/feature.md#po-vision) ·
[Behaviours](../../../features/division-evidence-review/feature.md#analyst-behaviours) ·
[Architecture](../../../features/division-evidence-review/feature.md#architect-structure) ·
[Ontology](../../../ontology.md) ·
[Detailed implementation plan](../../../detailed-implementations/division-evidence-review/00-overview.md)

This plan is code-free on purpose. It is the input for spec-driven development. The detailed
implementation plan expands every task below into test files, code fragments and commit commands
that a small local model can carry out.

## Goal

Keep a committed `ExtractRecord` of each group repository's extract in the catalog, so that the
catalog's own checks can nudge maintainers, with warnings that never block, to review evidence of
practice that no entry cites, citations of facts that have since been superseded, and extracts
that have grown old; and show readers how many source repositories cite a fact still in force
behind each entry, in the `SemanticIndex` and in the entry's evidence block, without that count
ever touching `GuidanceStrength` or the `CatalogSnapshot`. Every one of the 21 behaviours (B1 to
B21) is delivered and tested in exactly one increment, and each increment respects the quality
attributes named against it.

## Architecture

The structure is decided in the feature's Architect section and ADRs
[0015](../../../adr/0015-extract-records-in-the-catalog-feed-the-review-nudge.md) and
[0016](../../../adr/0016-cited-by-rollup-in-the-index-not-the-snapshot.md). This plan re-decides
none of it. In short:

- **Catalog model and paths**: `catalog/evidence/<key>.yml` is a record, loaded with the catalog.
- **Evidence logic**, `scripts/catalog/evidence.mjs` (new): the record format and the one counting
  logic that the nudge, the notice, the index and the evidence block all call, as pure functions.
- **Rules**: `extract-records` (shape, errors) and `evidence-review` (the nudge, warnings only).
- **import-record** (new subcommand), and **propose `--fetched`**, write and refresh records from
  a fetch, which is the only step that reads a group repository (Q1).
- **Reviewer notice, index builder and schema, evidence block, catalog-import skill, init-catalog
  and the sample** each gain the part the traceability table gives them.

### What the plan adds below the architecture

- **Names.** The architecture's sketch named the loaded records `catalog.records`, a lookup
  `recordFor` and a predicate `isOld`. The plan names the catalog field `extractRecords`, so it is
  not confused with the index's records, folds the lookup into `citationState`, and makes the age
  check `oldAge(record, now)`, which gives the age in days the warning needs (or null). The
  behaviour is the one the architecture describes.
- **A fast record reader (Q5).** Measured in the scratch build, the YAML parser takes about two
  seconds to read a hundred records of a thousand facts, which alone breaks Q5's budget. So
  `scripts/catalog/record-text.mjs` reads a record in import-record's own layout line by line, in
  about fifty milliseconds, and falls back to the YAML parser for any other text, giving exactly
  what the parser gives. A timing test measures Q5 on the machine running the tests.
- **The cited-by line's wording** is a sentence: "Cited by 2 source repositories.", "Cited by 1
  source repository." or "Cited by no source repository with a fact in force.", right after the
  block's heading.
- **propose's refresh never stops a proposal.** A fetch with no extract, or a record that cannot be
  written, is reported in one line and the proposal goes on, because the drafts are what the
  maintainer asked for.
- **init-catalog removes the whole `catalog/evidence/` folder** and keeps counting only entries and
  domains as removed, so its printed summary, and the test that pins it, stay as they are (Q4).
- **The skill can propose a record alone** when a maintainer recorded reviews but drafted nothing,
  with propose's existing support for a pull request with no entry.
- **The division section is provisional.** B9 needs the shape confluence-ontology-import#112 gives
  the division section of a group's `confluence-import.json`. Its behaviours say it records the
  repository and commit; the plan reads `division: {repository, commit}` at the fetched revision
  and puts B9 in the last increment, so the build stops before it and the increment is amended if
  #112's architecture fixes another shape.

## Global constraints

- **Node.js 24**, ES modules, JSDoc on every public type and member (AGENTS.md, Code comments).
- **No new dependency, runtime, secret or workflow.** No nudge or rollup step uses the network or a
  credential (Q1).
- **Tests use `node:test` and `node:assert/strict`** and never the network.
- **Deterministic (Q2).** The same fetch gives a byte-identical record; the date is injected into
  every rule and the notice; the index bytes depend only on the catalog and `generatedAt`.
- **Bounded noise (Q3).** One awaiting-review and one old-extract warning per group, one superseded
  warning per entry and fact, one notice line.
- **Existing expectations do not change (Q4)**, other than the index format version, which moves
  from 1.2.0 to 1.3.0. One more expectation changes, and it is B17's own change: the evidence
  block's text now opens with the count, so #44's B14 test of that text, and the seeded sample
  entry's generated block, gain the count line (Task 8). The plan does not hide this behind a
  default; the review should confirm it.
- **Domain terms follow [the ontology](../../../ontology.md).** The design phase added
  `ExtractRecord`, `FactReview` and the 1.3.0 invariant of `SemanticIndex`, so this plan adds no
  term. Run `node scripts/check-ontology-terms.mjs` before every commit.
- **The three copies of the catalog-import skill stay identical.** `skills.test.mjs` checks it.
- **Every task ends with its own commit and push.** One increment per session.

## Increments

| Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 01 Walking skeleton: an extract record from fetch to pull request | B1, B2, B7, B8, B11 | Q1, Q2, Q4 | 1–4 |
| 02 The review nudge | B3, B4, B5, B6, B10, B12, B13 | Q2, Q3, Q4, Q5 | 5–6 |
| 03 The source repository rollup | B14, B15, B16, B17, B18, B20 | Q2, Q4 | 7–9 |
| 04 The skill and the sample | B19, B21 | Q1, Q4 | 10–11 |
| 05 Evidence through a division | B9 | Q1, Q2 | 12–13 |

The feature adds no infrastructure, authentication or pipeline, so the walking skeleton is the
thinnest path through what the nudge and the rollup both need: a record written from a fetch,
loaded and checked by the catalog, and carried in a pull request. It goes first because every
later increment reads records. The rest follows priority: increment 02 holds the remaining P1
nudge behaviours with their P2 companion B10, because the notice line counts what the rule warns
about. Increment 03 is P1 but depends on the counting logic increment 02 adds; B20 sits there
because the index format change that could affect existing catalogs and readers lands there.
Increment 04 holds the skill's P1 rule B19 and the P2 sample B21, which only show what is already
there. Increment 05 holds B9 (P2) last, because it depends on another feature's format that is not
yet fixed.

Some tests name a behaviour delivered in another increment because they test a part it uses: the
loader test in Task 1 names B20, and the skill test in Task 10 names B1, B2 and B7, which increment
01 delivers in code.

## Tasks

### Increment 01 — Walking skeleton

1. **Read extract records in catalog/evidence/.** Files: `scripts/catalog/paths.mjs`,
   `scripts/catalog/model.mjs`, `scripts/catalog/types.mjs`. Interfaces: `EVIDENCE_FOLDER`,
   `recordPath`, the `record` path type, `Catalog.extractRecords`. Tests:
   `scripts/catalog/extract-record-files.test.mjs` (B1, B11, B20). Commit:
   `feat(catalog): read extract records in catalog/evidence`.
2. **Check the shape of extract records.** Files: `scripts/catalog/evidence.mjs` (new),
   `scripts/catalog/rules/extract-records.mjs` (new), `scripts/catalog/rules/index.mjs`.
   Interfaces: the record constants, `recordKey`, `factNumber`, `isRealDate`,
   `extractRecordsRule`. Tests: `scripts/catalog/rules/extract-records.test.mjs` (B11). Commit:
   `feat(catalog): check the shape of extract records`.
3. **import-record.** Files: `scripts/catalog/commands/import-record.mjs` (new),
   `scripts/catalog/commands/registry.mjs`, `scripts/catalog/evidence.mjs`. Interfaces: the two
   command lines, `writeRecordFromFetch`, `addReview`, `recordFromExtract`, `renderRecord`,
   `RECORD_HEADER`. Tests: `scripts/catalog/import-record.test.mjs` (B1, B7, B8, Q2). Commit:
   `feat(catalog): import-record writes a group's extract record and fact reviews`.
4. **propose refreshes the record.** Files: `scripts/catalog/commands/propose.mjs`. Interfaces:
   `refreshRecord`. Tests: `scripts/catalog/propose-record.test.mjs` (B2). Commit:
   `feat(catalog): propose refreshes the extract record from the fetch`.

### Increment 02 — The review nudge

5. **Nudge about evidence awaiting review.** Files: `scripts/catalog/evidence.mjs`,
   `scripts/catalog/record-text.mjs` (new), `scripts/catalog/model.mjs`,
   `scripts/catalog/rules/evidence-review.mjs` (new), `scripts/catalog/rules/index.mjs`.
   Interfaces: `readableRecords`, `factCitations`, `citationState`, `awaitingReview`, `oldAge`,
   `evidenceSummary`, `OLD_AFTER_DAYS`, `AWAITING_LISTED`, `parseRecordText`, `nudgeFindings`,
   `evidenceReviewRule`. Tests: `scripts/catalog/rules/evidence-review.test.mjs` (B3, B4, B5, B12,
   B13, Q3), `scripts/catalog/record-text.test.mjs` and
   `scripts/catalog/rules/evidence-review.timing.test.mjs` (Q5). Commit:
   `feat(catalog): nudge about evidence awaiting review`.
6. **The evidence line in the reviewer notice.** Files: `scripts/catalog/notice.mjs`. Interfaces:
   `evidenceLine`, `buildNotice`'s `now`. Tests: `scripts/catalog/notice-evidence.test.mjs` (B6,
   B10). Commit: `feat(catalog): add the evidence line to the reviewer notice`.

### Increment 03 — The source repository rollup

7. **Index format 1.3.0.** Files: `scripts/catalog/evidence.mjs`,
   `scripts/catalog/index-builder.mjs`, `schemas/semantic-index.v1.schema.json`,
   `docs/semantic-index-format.md`, and the format version in eight existing test and acceptance
   files. Interfaces: `rollup`, `FORMAT_VERSION` "1.3.0", `citedBySourceRepositories`. Tests:
   `scripts/catalog/index-cited-by.test.mjs` (B14, B15, B16, B20). Commit:
   `feat(catalog): carry the cited-by count in the index at format 1.3.0`.
8. **The evidence block's count.** Files: `scripts/catalog/generate.mjs`, the existing evidence
   block test, and the seeded sample entry, regenerated by build. Interfaces: `renderEvidence`'s
   `records`, `citedByLine`. Tests: `scripts/catalog/evidence-cited-by.test.mjs` (B15, B16, B17,
   B20). Commit: `feat(catalog): open the evidence block with the cited-by count`.
9. **Search ignores records and counts.** Files: none but the test. Tests:
   `scripts/catalog/search-evidence-blind.test.mjs` (B18). Commit:
   `test(catalog): search ignores extract records and the cited-by count`.

### Increment 04 — The skill and the sample

10. **catalog-import records extracts and reviews.** Files: the three copies of
    `skills/catalog-import/SKILL.md`. Tests: `scripts/catalog/skills-evidence.test.mjs` (B1, B2,
    B7, B19). Commit: `feat(catalog-import): record extracts and fact reviews`.
11. **The sample's record.** Files: the `SampleCatalog` fixture's `evidence/` record and README,
    `scripts/init-catalog.mjs`, the init-catalog test, and the seeded `catalog/` copy that
    `npm run seed` writes. Tests: `scripts/sample-evidence.test.mjs` and a B21 test in
    `scripts/init-catalog.test.mjs` (B21). Commit:
    `feat(sample): add an extract record to the SampleCatalog`.

### Increment 05 — Evidence through a division

12. **Record the division.** Files: `scripts/catalog/commands/import-record.mjs`. Interfaces:
    `GROUP_CONFIG`, `groupDivision(dir, revision)`. Tests:
    `scripts/catalog/import-record-division.test.mjs` (B9). Commit:
    `feat(catalog): record the division a group's extract came through`.
13. **Name the division in warnings.** Files: `scripts/catalog/evidence.mjs`,
    `scripts/catalog/rules/evidence-review.mjs`. Interfaces: `groupName`. Tests:
    `scripts/catalog/rules/evidence-review-division.test.mjs` (B9). Commit:
    `feat(catalog): name the division in nudge warnings`.

## Review focus

- Every nudge finding is a warning. Nothing in this feature can fail a required check (B12), and
  the reviewer should check that `evidence-review` passes `"warning"` to every finding.
- Nothing turns a count or a nudge into a strength, a default or an ordering (B18, B19). The
  reviewer should check the skill wording in Task 10 and the search test in Task 9.
- The `CatalogSnapshot` is byte-identical (B20, ADR 0016). Task 7's test compares the snapshot of
  an index with and without the count.
- The record layout in Task 3 and the fast reader in Task 5 must agree. Task 5's test reads every
  layout import-record can write with both readers and compares the results.
- Increment 05 is provisional on confluence-ontology-import#112.
