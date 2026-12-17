# 00 — Repository export import: detailed implementation overview

[Superpowers plan](../../superpowers/plans/repository-export-import/plan.md) · [Ontology](../../ontology.md) ·
[Behaviours](../../features/repository-export-import/feature.md#analyst-behaviours) ·
[Architecture](../../features/repository-export-import/feature.md#architect-structure)

This is the detailed expansion of the superpowers plan for lite feature
[#44](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/44). It is
written for a small local model (opencode + superpowers + qwen3.6 27b q6) to execute task by task,
without re-deriving any design decision. Read this file in full before starting any increment.
Then read the increment file you are executing in full. Do not read ahead.

## How to execute

- Work on the branch `feature/repository-export-import/build`. Create it from `main` the first
  time: `git switch -c feature/repository-export-import/build origin/main`. Every increment goes
  on this one branch: in lite mode the build and the user phase share it, and the user phase opens
  its pull request.
- Run `npm ci` once, after creating the branch.
- Execute **one increment per session**. Run its tasks in order, one at a time. Each task is
  test-first: write the failing test, run it and see it fail, write the code, run it and see it
  pass.
- Every task ends with its own commit and push, using the literal commands in its last step.
- Before each commit, run `npm test` and `node scripts/check-ontology-terms.mjs` (each task's
  second-last step shows them). Both must pass. No test in this feature touches the network.
- When an increment's last task is pushed, run `npm run acceptance`. In an environment that cannot
  reach GitHub or run the pencils-down contract check with `npx`, the contract-snapshot tests
  B6–B9, B11, B13, B15 and Q2 and the template-copy tests B25 and B13/B33 fail on `main` as well.
  Compare with a clean `origin/main` checkout before treating one of those as yours. Every other
  acceptance test must pass.
- When an increment is done, post the handoff its file names, then **stop** (pencils down). The
  next session starts at the next increment.
- If a step cannot be done as written, stop and raise it. Do not invent a different design.
- Where a task says **Edit**, replace exactly the text shown under "Replace" with the text under
  "With", in the order given. Each text to replace occurs once in the file when its edit is
  applied. Where a task says **File:**, write the whole file with exactly that content, replacing
  it if it exists. Write every fixture byte for byte: the reader refuses a page that differs.

## Increments

| File | Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- | --- |
| [01](01-walking-skeleton.md) | Walking skeleton: a fact from code to a published citation | B1, B2, B5, B6, B9, B10, B11, B12, B13, B22 | Q1, Q2, Q3, Q4 | 1–5 |
| [02](02-drafting-from-facts.md) | Drafting from facts without setting strength | B3, B4, B7, B8, B15, B16, B17 | Q1, Q4 | 6–7 |
| [03](03-re-import.md) | Re-import follows the code | B18, B19, B20, B21 | Q1, Q4 | 8–9 |
| [04](04-evidence-and-sample.md) | Evidence block and sample | B14, B23 | Q4 | 10–11 |

Every behaviour id appears in exactly one row. The superpowers plan explains the order. Some tests
in increment 01 name B3 or B4, because they test the reader's record of superseded facts and gaps
that those behaviours use; B3 and B4 are delivered in increment 02, where the skill acts on that
record. Increment 04's evidence block test names B22 again, because it checks that entries without
fact citations keep their generated text.

No increment needs the repository owner to do anything by hand. No workflow, secret or required
check changes.

## Shared contract

Every increment builds on these names and shapes. Later increments add to them and never rename
them. Code is JavaScript (ES modules, Node.js 24) with JSDoc, the format AGENTS.md sets for this
language.

### Files added by this feature

```
scripts/catalog/extract.mjs                        Task 1: the extract reader
scripts/catalog/fixtures/extract/v1/content/_repository/   Task 1: first export (4 files)
scripts/catalog/fixtures/extract/v2/content/_repository/   Task 1: later export (4 files)
scripts/catalog/commands/import-cite.mjs           Task 3: subcommand "import-cite"
scripts/catalog/extract.test.mjs                   Task 1
scripts/catalog/import-fetch-extract.test.mjs      Task 2
scripts/catalog/import-cite.test.mjs               Task 3
scripts/catalog/rules/citations-extract.test.mjs   Task 4
scripts/catalog/index-sources-facts.test.mjs       Task 5
scripts/catalog/pr-description-evidence.test.mjs   Task 6
scripts/catalog/skills-extract.test.mjs            Tasks 7, 9
scripts/catalog/import-compare-facts.test.mjs      Task 8
scripts/catalog/evidence-block.test.mjs            Task 10
scripts/sample-extract.test.mjs                    Task 11
```

### The extract fixtures

Both exports are of the `SourceRepository` `https://github.com/example-org/fare-engine`. They were
rendered by confluence-ontology-import's renderer at commit
`4cca23c94f1bb23c2aa2f2e1dc8bdd71745fa2ff`. Tests load them with `extractFiles("v1")` or
`extractFiles("v2")` from `scripts/catalog/test-support.mjs`.

| Export | Commit | Page | Facts |
| --- | --- | --- | --- |
| v1 | `07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` | `storage-01.md` | F1 in force; F2 superseded (corrected, replaced by F3); F3 in force, confirmed, `src/FareRules/Cache.cs` lines 3-40 and `CacheOptions.cs` lines 1-12; F4 superseded (path-left, nothing replaces it) |
| v1 | same | `messaging-01.md` | F5 in force, `docs/adr/0003-publish-fare-changes.md` lines 1-30 |
| v1 | same | `identity-01.md` | a knowledge gap, no facts |
| v2 | `1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` | `storage-01.md` | as v1, except F3 superseded (lines-changed, replaced by F6); F6 in force, "ten minutes", `src/FareRules/Cache.cs` lines 3-44 |
| v2 | same | `messaging-01.md`, `identity-01.md` | as v1, at the new commit |

### A fact citation (Task 3 prints it; Task 4 validates it)

import-cite prints one item, JSON-quoted, ready to paste under an entry's `sources`:

```yaml
- repository: "example-org/fare-engine-knowledge"
  path: "content/_repository/messaging-01.md"
  revision: "<the GroupRepository revision import-fetch pinned>"
  fact: "F5"
  sourceRepository: "https://github.com/example-org/fare-engine"
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"
  sourceLocations:
    - path: "docs/adr/0003-publish-fare-changes.md"
      lines: [1, 30]
```

The four fact fields are required on a citation whose `path` starts with `content/_repository/`
and forbidden on every other citation ([ADR 0014](../../adr/0014-extract-citations-as-optional-fields-compared-by-fact.md)).

### Subcommands and options added or changed

| Command | Change | Task |
| --- | --- | --- |
| `import-fetch` | Reports the code extract; records `extract` in the fetched folder's manifest only when it read one | 2 |
| `import-cite --dir <folder> --fact <id>` | New | 3 |
| `validate` | The citations rule checks the fact fields | 4 |
| `index`, `snapshot` | Index format 1.2.0, carrying the fact fields | 5 |
| `propose --fetched <folder>` | New option: the description shows each cited fact's confirmation | 6 |
| `import-compare` | Compares fact citations by fact id | 8 |
| `build` | Adds the "Evidence of practice" block to entries that cite facts | 10 |
