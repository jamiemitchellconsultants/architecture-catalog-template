# Synthetic sample catalog and init-catalog — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

[Feature](../../../features/sample-catalog/feature.md) · [Detailed plan](../../../detailed-implementations/sample-catalog/00-overview.md) · [Ontology](../../../ontology.md)

Code-free, as AGENTS.md requires; the detailed implementation plan carries the code.

**Goal:** The template publishes a synthetic `SampleCatalog`, kept synthetic by a guard test, and a
copy made from it can be cleared to an empty catalog owned by its stewards with one
`npm run init-catalog`.

**Architecture:** The Architect section of `feature.md` and ADRs 0011 and 0012. A fixture holds the
`SampleCatalog`; `scripts/template-state.mjs` answers "is this the template?", "is this copy
initialised?" and "which ids are sample ids?"; `seed` and `init-catalog` plan in memory and write
only when every check passes. Unit tests read the `SampleCatalog`; local acceptance reads a frozen
baseline of the inherited catalog.

**Tech stack:** Node 24 ES modules, `node:test`, the existing catalog toolkit, `yaml`.

**Spec:** `docs/features/sample-catalog/feature.md` (vision, behaviours B1–B33, architecture).

## Global constraints

- No network in `seed` or `init-catalog` (Q2); no GitHub calls.
- `seed` and `init-catalog` write nothing when they refuse (Q1): every check runs before any write.
- `templateHistory = ['docs/superpowers', 'docs/detailed-implementations']`.
- `templateOnlyTests = ['scripts/template.test.mjs', 'scripts/init-catalog.test.mjs',
  'scripts/acceptance/deployed.acceptance.mjs',
  'scripts/acceptance/contract-snapshot.deployed.acceptance.mjs']` (B12).
- "Initialised" means `scripts/template.test.mjs` is absent (ADR 0011).
- The template repository is `jamiemitchellconsultants/architecture-catalog-template`.
- Every name, team and route in the `SampleCatalog` says "(invented)" or "Sample"; the fixture README
  states it is invented and is not guidance about any real organisation.
- `test/fixtures/real-organisations.txt` is public: never add a confidential client's name to it.
- Accepted acceptance tests change only in where they read the catalog.

## Review focus

1. **`init-catalog` run twice, or after a team added entries in a sample domain.** Expected: the
   second run refuses as already initialised; a dependent entry makes it refuse and name the
   dependency, with no file changed. Tests in Task 8.
2. **Someone edits or adds a file under the template's `catalog/`.** Expected: the guard fails and
   names `npm run seed`, and an added entry fails as surely as an edited one. Task 5.
3. **CODEOWNERS with comments, blank lines and several rules.** Expected: only owner columns on
   rule lines change. Task 9.
4. **An initialised copy's own `npm test`.** Expected: passes; the `seed` tests build their own
   uninitialised scratch tree (feature-analyze finding 2). Tasks 3 and 11.
5. **A publication with no reference queries.** Expected: the quality step reports none and
   publication continues. Task 7.

## Increments

| Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 1. The template publishes the `SampleCatalog` (walking skeleton) | B1, B2, B3, B4, B5, B6, B7, B8, B25, B28, B29, B30, B31, B33 | Q1, Q2, Q3, Q4 | 1–6 |
| 2. One command clears a copy | B9, B10, B11, B12, B13, B15, B16, B17, B23, B24, B26, B27, B32 | Q1, Q2 | 7–11 |
| 3. The README | B18, B22 | — | 12 |

Every active behaviour id is in exactly one row. The CI pipeline and publication already exist, so
the walking skeleton is the first increment that changes what the template publishes. B17, B26 and
B27 are P2 but sit in increment 2 because they are lines of the same commands and runner that
increment builds; splitting them out would reopen those files in a later increment for one line.

## Tasks

### Increment 1

1. **Template state** (`scripts/template-state.mjs`, test). `TEMPLATE_REPOSITORY`,
   `HISTORY_PATHS`, `SAMPLE_FIXTURE`, `sampleIds()`, `isInitialised(root)`,
   `originRepository(root)`, `isTemplateRepository(root, env)`. Tests: each answer on scratch trees
   and fake remotes. Commit.
2. **The `SampleCatalog` fixture and the names list** (`test/fixtures/sample-catalog/**`,
   `test/fixtures/real-organisations.txt`). Six entries (one Required, two Preferred, one
   Permitted, one Discouraged, one Prohibited; three patterns, three technologies), three domains
   with invented authorities, vocabulary `workload-type`, `stack`, `hosting`, twelve reference
   queries. Tests in `scripts/sample-catalog.test.mjs`: validates, covers every strength, a
   reference query expects the Required entry, every query names a sample record without its title
   or id, the README states it is invented. Commit.
3. **`seed`** (`scripts/seed.mjs`, `scripts/seed.test.mjs`, `package.json`). `seedCatalog({ root })`
   writes the fixture over `catalog/`, keeps non-sample entries, runs the build; refuses when
   initialised. Tests build their own scratch tree. Commit.
4. **Frozen acceptance baseline and unit tests on the fixture** (`scripts/acceptance/fixtures/approved-catalog/**`,
   `support.mjs`, `contract-snapshot.acceptance.mjs`, `catalog-content.test.mjs`,
   `quality.test.mjs`, `baseline.test.mjs`). Copy the inherited catalog into the baseline before
   Task 5 changes `catalog/`. Commit.
5. **Seed the template, and the guard** (`scripts/template.test.mjs`, `catalog/**`). Write the
   guard (both-ways comparison against seeding an empty catalog; names list; fixture README; each
   skips outside the template), see B6 fail, run `npm run seed`, see it pass. The guard file is
   also the template marker, so it must exist before `seed` will run. Commit.
6. **Publication note** (`scripts/catalog/publish.mjs`, `commands/publish.mjs`, tests).
   `releaseBody(revision, contractCommit, sampleEntries = 0)`. Commit. End of increment: CI green,
   handoff, stop.

### Increment 2

7. **Empty reference query set** (`scripts/catalog/quality.mjs`, `commands/quality.mjs`, tests).
   `readQueries` accepts an empty list; the command and report say there are none. Commit.
8. **`init-catalog` arguments and refusals** (`scripts/init-catalog.mjs`,
   `scripts/init-catalog.test.mjs`, `package.json`). B15, B16, B24, with no write. Commit.
9. **`init-catalog` writes** (same files). B9, B10, B11, B12, B23, B26, B32. Commit.
10. **Deployed layer in a copy** (`scripts/acceptance/run.mjs`, `support.mjs`,
    `fixtures.test.mjs`). B17, B27; the runner test no longer pins the two deployed file names, so
    it passes once a copy has removed them. Commit.
11. **The copy passes its own tests** (`scripts/init-catalog.test.mjs`). B13: initialise a scratch
    copy of the tree and run its unit tests there, and its local acceptance when
    `CATALOG_COPY_ACCEPTANCE=1`. Commit. End of increment: CI green, handoff, stop.

### Increment 3

12. **README** (`README.md`). "Start a catalog from this template" (B18) and "See it with sample
    data" (B22), with a test that both headings and their key commands are present. Commit. End:
    handoff to the user phase.
