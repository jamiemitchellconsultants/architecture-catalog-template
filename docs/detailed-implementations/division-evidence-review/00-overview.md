# 00 — Division evidence review and rollup: detailed implementation overview

[Superpowers plan](../../superpowers/plans/division-evidence-review/plan.md) · [Ontology](../../ontology.md) ·
[Behaviours](../../features/division-evidence-review/feature.md#analyst-behaviours) ·
[Architecture](../../features/division-evidence-review/feature.md#architect-structure)

This is the detailed expansion of the superpowers plan for lite feature
[#60](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/60). It is
written for a small local model (opencode + superpowers + qwen3.6 27b q6) to execute task by task,
without re-deriving any design decision. Read this file in full before starting any increment.
Then read the increment file you are executing in full. Do not read ahead.

Every task was proven in a scratch build on `main` at the commit the design pull request merged,
and applying this plan's steps mechanically, in order, reproduces that build byte for byte.

## How to execute

- Work on the branch `feature/division-evidence-review/build`. Create it from `main` the first
  time: `git switch -c feature/division-evidence-review/build origin/main`. Every increment goes
  on this one branch: in lite mode the build and the user phase share it, and the user phase opens
  its pull request. An agent whose session names another branch uses that branch instead; the
  feature gate reads the pull request's Closes line, not the branch name.
- Run `npm ci` once, after creating the branch.
- Execute **one increment per session**. Run its tasks in order, one at a time. Each task is
  test-first: write the failing test, run it and see it fail, write the code, run it and see it
  pass. Task 9 is the one exception: it adds a test of behaviour the earlier tasks already have,
  so it passes as soon as it is written.
- Every task ends with its own commit and push, using the literal commands in its last step.
- Before each commit, run `npm test` and `node scripts/check-ontology-terms.mjs` (each task's
  second-last step shows them). Both must pass. No test in this feature touches the network.
  Two existing tests depend on the machine rather than on this feature: the Q1 timing test
  "validate --only rules --base checks a pull request against a catalog of 1,000 entries within 60
  seconds" and init-catalog's B13, which runs a copy's whole suite nested. On a slow or
  constrained machine they fail on `main` as well. Compare with a clean `origin/main` checkout
  before treating either as yours.
- When an increment's last task is pushed, run `npm run acceptance`. In an environment that cannot
  reach GitHub or run the pencils-down contract check with `npx`, the contract-snapshot and
  template-copy acceptance tests fail on `main` as well. Compare with a clean `origin/main`
  checkout before treating one of those as yours. Every other acceptance test must pass.
- When an increment is done, post the handoff its file names, then **stop** (pencils down). The
  next session starts at the next increment.
- If a step cannot be done as written, stop and raise it. Do not invent a different design.
- Where a task says **Edit**, replace exactly the text shown under "Replace" with the text under
  "With", in the order given. Each text to replace occurs once in the file when its edit is
  applied. Where a task says **File:**, write the whole file with exactly that content, replacing
  it if it exists. Where a task says a file is written by a command, run the command and never
  edit that file by hand.

## Increments

| File | Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- | --- |
| [01](01-walking-skeleton.md) | Walking skeleton: an extract record from fetch to pull request | B1, B2, B7, B8, B11 | Q1, Q2, Q4 | 1–4 |
| [02](02-nudge.md) | The review nudge | B3, B4, B5, B6, B10, B12, B13 | Q2, Q3, Q4, Q5 | 5–6 |
| [03](03-rollup.md) | The source repository rollup | B14, B15, B16, B17, B18, B20 | Q2, Q4 | 7–9 |
| [04](04-skill-and-sample.md) | The skill and the sample | B19, B21 | Q1, Q4 | 10–11 |
| [05](05-division.md) | Evidence through a division | B9 | Q1, Q2 | 12–13 |

Every behaviour id appears in exactly one row. The superpowers plan explains the order. Some tests
name a behaviour that a later or earlier increment delivers, because they test a part that
behaviour uses: increment 01's loader test names B20 (a catalog with no record loads as before),
which increment 03 delivers end to end, and increment 04's skill test names B1, B2 and B7, which
increment 01 delivers in code and increment 04 brings into the skill.

**Before increment 05**, check confluence-ontology-import#112. Its behaviours say that a group's
`confluence-import.json` records the division in a division section, and Task 12 reads that
section provisionally as `division: {repository, commit}`. If #112's architecture phase fixes
another key or shape, stop and ask for Tasks 12 and 13 to be amended before executing them.
Increments 01 to 04 do not depend on it.

No increment needs the repository owner to do anything by hand. No workflow, secret or required
check changes.

## Shared contract

Every increment builds on these names and shapes. Later increments add to them and never rename
them. Code is JavaScript (ES modules, Node.js 24) with JSDoc, the format AGENTS.md sets for this
language.

### Files added by this feature

```
scripts/catalog/evidence.mjs                         Tasks 2, 3, 5, 7, 13: record format and counting logic
scripts/catalog/rules/extract-records.mjs            Task 2: rule "extract-records" (errors)
scripts/catalog/commands/import-record.mjs           Tasks 3, 12: subcommand "import-record"
scripts/catalog/record-text.mjs                      Task 5: fast reader of a record's text (Q5)
scripts/catalog/rules/evidence-review.mjs            Tasks 5, 13: rule "evidence-review" (warnings)
test/fixtures/sample-catalog/evidence/sample-org-booking-knowledge.yml   Task 11
catalog/evidence/sample-org-booking-knowledge.yml    Task 11, written by npm run seed
scripts/catalog/extract-record-files.test.mjs        Task 1
scripts/catalog/rules/extract-records.test.mjs       Task 2
scripts/catalog/import-record.test.mjs               Task 3
scripts/catalog/propose-record.test.mjs              Task 4
scripts/catalog/rules/evidence-review.test.mjs       Task 5
scripts/catalog/record-text.test.mjs                 Task 5
scripts/catalog/rules/evidence-review.timing.test.mjs   Task 5
scripts/catalog/notice-evidence.test.mjs             Task 6
scripts/catalog/index-cited-by.test.mjs              Task 7
scripts/catalog/evidence-cited-by.test.mjs           Task 8
scripts/catalog/search-evidence-blind.test.mjs       Task 9
scripts/catalog/skills-evidence.test.mjs             Task 10
scripts/sample-evidence.test.mjs                     Task 11
scripts/catalog/import-record-division.test.mjs      Task 12
scripts/catalog/rules/evidence-review-division.test.mjs   Task 13
```

### An extract record (Task 3 writes it; Task 2 checks it)

One file per group repository, at `catalog/evidence/<key>.yml`, where the key is the repository as
import-fetch printed it, lowercased, with each run of characters other than `a-z`, `0-9`, `.` and
`-` made one `-`, and hyphens trimmed from both ends (`recordKey`). import-record writes it in this
exact layout, every value JSON-quoted, one line per fact and per review; this is the `SampleCatalog`
record of Task 11:

```yaml
# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record; run it again rather than editing this file.
schemaVersion: 1
repository: "sample-org/booking-knowledge"
revision: "5e1a9c3d7b2f4e6a8c0d1b3f5a7e9c2d4b6f8a01"
source:
  repository: "https://github.com/sample-org/booking-service"
  commit: "9b7d5f3a1c8e6b4d2f0a9c7e5b3d1f8a6c4e2b09"
exportedOn: "2026-12-01"
facts:
  - {id: "F1", topic: "storage"}
  - {id: "F2", topic: "storage"}
  - {id: "F3", topic: "backup"}
reviews:
  - {fact: "F3", reason: "Backups are run by the invented sample platform team, so no application team chooses them.", reviewer: "sample-maintainer", date: "2026-12-15"}
```

A superseded fact is written `{id: "F2", topic: "storage", superseded: {cause: "corrected", replacedBy: ["F3"]}}`.
A record whose group names its division (Task 12) has a `division:` section with `repository` and
`commit` between `exportedOn` and `facts`. Empty lists are written `facts: []` and `reviews: []`.
`exportedOn` is the committer date of the last commit at the fetched revision that changed
`content/_repository/`.

### The counting logic (Tasks 5 and 7)

| Function | Gives | Used by |
| --- | --- | --- |
| `readableRecords(catalog)` | The records that parsed and name a repository | everything below |
| `citationState(citation, records)` | `in-force`, `superseded` (with cause and replacements) or `unrecorded` | nudge, notice, rollup |
| `awaitingReview(record, entries)` | Fact ids in force, cited by no entry, with no `FactReview` | nudge, notice |
| `oldAge(record, now)` | Days since `exportedOn` when more than 90, else null | nudge, notice |
| `evidenceSummary(catalog, now)` | `{awaiting, superseded, old, unrecorded}` | nudge rule, notice |
| `rollup(entry, records)` | Distinct `sourceRepository` values among fact citations not superseded; null with no fact citation | index, evidence block |

### Subcommands, rules and outputs added or changed

| Command or output | Change | Task |
| --- | --- | --- |
| `validate` | Reads `catalog/evidence/`; rule `extract-records` refuses a malformed record | 1, 2 |
| `import-record --fetched <folder>` | New: writes the group's record from a fetch | 3, 12 |
| `import-record --repository <group> --review F<n> --reason <text> --reviewer <login> [--date <YYYY-MM-DD>]` | New: adds a `FactReview` | 3 |
| `propose --fetched <folder>` | Also refreshes the group's record on the new branch | 4 |
| `validate` | Rule `evidence-review` warns about facts awaiting review, superseded citations and old extracts | 5, 13 |
| `notice` | One evidence line, last, when any evidence awaits review | 6 |
| `index` | Format 1.3.0; `citedBySourceRepositories` on entries with fact citations | 7 |
| `build` | The evidence block opens with the cited-by count | 8 |
| `init-catalog` | Removes `catalog/evidence/` with the sample | 11 |
