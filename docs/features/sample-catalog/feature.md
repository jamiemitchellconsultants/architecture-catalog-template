---
feature: 13
slug: sample-catalog
---

# Synthetic sample catalog and init-catalog

## [PO] Vision

### Problem

This template has to be public, and it has to show a working catalog: its own releases are the
reference that pencils-down's documents point readers at. But the catalog content it inherited is
a thin start (one pattern and two domains), which cannot show every strength or a Required entry
in search. Anyone who makes a catalog from the template today also has to strip the sample by hand,
reset the narrative and code owners, and remove the template's own planning history. That is a lot
of manual typing, and a missed step leaves the template's content or owners in their catalog.

### Users

- **Jamie, as the template's maintainer**, who wants its public releases to be a working example
  and wants no real organisation's content ever to reach it.
- **A team starting its own catalog** from the template (Jamie for a future client, or anyone
  else). It first wants to get familiar with how the catalog works and what it can do, using the
  sample content, and then wants an empty, correctly owned catalog with the least typing: either by
  clearing the sample out of the copy it tried things in, or by making a fresh copy.
- **Readers of the public sample**: developers and tool authors, including pencils-down's catalog
  consult, who use the template's releases to see what a catalog provides.

### Outcomes and measures

1. **The template publishes a working synthetic catalog.** Measure: the latest release's index and
   contract snapshot hold the `SampleCatalog`'s entries, including at least one at each of the five strengths
   and at least one Required entry that search returns.
2. **The sample stays synthetic.** Measure: a test fails when `catalog/` differs from the bundled
   `SampleCatalog` or a kept file names a real organisation.
3. **Starting a catalog takes one command.** Measure: after "Use this template", one
   `npm run init-catalog` with a name, contact route and stewards leaves a copy whose tests and
   acceptance pass, with no sample content, no planning history and the stewards as code owners;
   shipped feature documents and ADRs stay.
4. **A team can learn the catalog from the sample before it commits to its own.** Measure: a fresh
   copy starts with the sample catalog, and `npm run seed` restores it in any copy not yet
   initialised; once a copy is initialised, `npm run seed` refuses, so sample content never reaches
   a live catalog's releases, and the sample stays visible in the template's own releases.

### Scope

- A synthetic `SampleCatalog` bundled as a test fixture, for an invented organisation, stating that it is
  invented: every strength, both pattern and technology entries, at least three guidance domains
  with invented authorities, and applicability by workload type, stack and hosting. It keeps
  circuit-breaker, identity-and-access and integration.
- A command, `npm run seed`, that seeds `catalog/` from the fixture.
- A template-only guard test: `catalog/` equals the `SampleCatalog`, and no kept file names a real
  organisation.
- A one-time `init-catalog` command for new copies, modelled on division-ontology's
  `init-division`: name, contact route and stewards as arguments; removes the sample entries,
  domains and technologies (keeping any entries the team added while trying it out), the planning
  history and the template-only tests; resets the narrative and code owners.
- README sections on starting a catalog from the template and on seeing it with sample data.
- The toolkit's tests and local acceptance read fixtures, not the live `catalog/`, so they pass in
  any copy whatever its content, including the tests that quoted the inherited contact route.

### Out of scope

- Any change to the catalog contract, the semantic index format or the snapshot format.
- Pushing later template changes into copies; copies are made once.
- The demo's airline scenario content; the `SampleCatalog` is its own invented organisation.
- Removing shipped feature documents or ADRs from copies; they stay as the toolkit's
  documentation.

### Research

- **division-ontology's template pattern** (its `test/fixtures/representative/`, `init-division`
  and `test/template.test.mjs`): a bundled synthetic fixture, a guard test that keeps the template
  empty of real content, and a one-time initialiser that writes config, rewrites code owners,
  empties the narrative to the exact output of compiling no fragments, and deletes exported lists
  of template-only history and tests. This feature follows it.
- **architecture-governance-demo's real-names check** (`scenario/real-airlines.txt` and
  `scripts/estate/real-names.mjs`): a list of real names matched against kept files. The guard
  test follows the same approach with real organisations.
- **The design** (`docs/superpowers/specs/2026-12-07-public-catalog-template-design.md`) and plan
  Task 5 fix the `SampleCatalog`'s coverage and the commands' interfaces.

### In the PO's own words

This records what was said, not what was decided; the sections above it are the vision.

- Least manual typing for me.
- Yes, publish live. See division-ontology on how it bundles a synthetic seed.
- The demo repo is explicitly synthetic data, there is a seeding set up, no actual data will be
  used; it won't even run in an environment that can access real data.
- (Added in the analyst review, 2026-12-08.) I am trying to put myself in place of a team creating
  their own architecture-catalog from this template. I can see they will want to get familiar with
  how the catalog works and what they can do with it. For that they probably want to seed it with
  data from the template. Then they would either make a new repo without seed data to take forward
  or want to clear the seed data out.

## [Analyst] Behaviours

The `SampleCatalog` is the synthetic catalog bundled in `test/fixtures/sample-catalog/`. A copy is a
repository made from this template with "Use this template". Its history paths are `narrative/`,
`Narrative.md`, `docs/adr/`, `docs/features/`, `docs/superpowers/` and
`docs/detailed-implementations/`.

### Outcome 1: the template publishes a working synthetic catalog

- **B1 (P1).** Given the template's `catalog/` holds the `SampleCatalog`, when a merge to `main`
  publishes, then the release's `SemanticIndex` and `CatalogSnapshot` hold every `CatalogEntry` of
  the `SampleCatalog`, among them at least one at each `GuidanceStrength` and both
  `ArchitecturePattern` and `TechnologyChoice` entries.
- **B2 (P1).** Given the published `SampleCatalog`, whose `reference-queries.yml` holds at least
  one query that expects its Required entry, when a reader searches with that query, then the
  Required entry is among the first five results and is shown as Required. The query is the one
  written and reviewed with the `SampleCatalog`, not one invented for a test, so the same query also
  checks the Required entry at every publication through the release's quality report (B5). (This
  is the walkthrough architecture-catalog's #106 asked for.)
- **B3 (P1).** Given the `SampleCatalog`, when a reader asks who to ask about any of its entries,
  then the answer names an invented authority and contact route from one of at least three
  `GuidanceDomain`s, which include identity-and-access and integration.
- **B4 (P1).** Given the `SampleCatalog`, when a reader filters search by `stack` or `hosting`, then
  only entries carrying that `ApplicabilityTag` are returned; its `ApplicabilityVocabulary` has the
  dimensions `workload-type`, `stack` and `hosting`.
- **B5 (P1).** Given the `SampleCatalog`, when its reference queries are measured at publication,
  then every query names a record of the `SampleCatalog` and the report is attached as today.

### Outcome 2: the sample stays synthetic

- **B6 (P1).** Given the template repository itself, when a file under `catalog/` differs from what `npm run seed`
  writes, then `npm test` fails, naming the differing files and `npm run seed` as the fix.
- **B7 (P1).** Given a tracked file outside the history paths and outside
  `test/fixtures/real-organisations.txt` itself, when it contains a name from that list (whole
  words, ignoring case), then `npm test` fails, naming the file, the line and the name.
- **B25 (P1).** Given a copy that has not been initialised, where a team is trying the catalog out
  with its own trial entries, when `npm test` runs locally or in CI, then the B6 to B8 checks are
  skipped, each saying it applies only in the template repository; every other test runs.
- **B8 (P1).** Given the fixture's `README.md`, when `npm test` runs, then it fails unless the README
  states that every entry, domain and authority is invented and is not guidance about any real
  organisation.

### Outcome 3: starting a catalog takes one command

- **B9 (P1).** Given a fresh copy, when the owner runs
  `npm run init-catalog -- --name <text> --contact-route <text> --steward <login> [--steward <login>]...`,
  then `catalog/catalog.yml` carries that name and contact route; every entry under
  `catalog/patterns/` and `catalog/technologies/` and every domain under `catalog/domains/` except
  its `README.md` is removed; `catalog/reference-queries.yml` holds no queries;
  `catalog/templates/`, `catalog/applicability-vocabulary.yml` and `catalog/search.yml` stay; and
  the catalog's generated text is rebuilt.
- **B10 (P1).** Given a fresh copy, when `init-catalog` runs, then every rule line in
  `.github/CODEOWNERS` has its owners replaced by the stewards (written as `@login`, whether or not
  the `@` was given), and comment lines and blank lines are kept as they were.
- **B11 (P1).** Given a fresh copy, when `init-catalog` runs, then `narrative/entries/` is empty and
  `Narrative.md` equals what compiling no fragments produces.
- **B12 (P1).** Given a fresh copy, when `init-catalog` runs, then every path in its exported
  `templateHistory` and `templateOnlyTests` lists is removed. `templateOnlyTests` holds the guard
  test, the `init-catalog` tests and the deployed acceptance files
  (`scripts/acceptance/deployed.acceptance.mjs` and every `*.deployed.acceptance.mjs`), because they
  check the template's own published sample. The `SampleCatalog` fixture, shipped feature documents
  and ADRs stay.
- **B13 (P1).** Given a copy just initialised, when the owner runs `npm test` and
  `npm run acceptance`, then both pass.
- **B23 (P1).** Given a copy where a team has tried the catalog out, adding its own entries or
  domains beside the `SampleCatalog`, when `init-catalog` runs, then it removes only the
  `SampleCatalog`'s ids (including sample entries edited in place), keeps the team's own entries
  and domains, and lists what it removed and what it kept.
- **B24 (P1).** Given a kept entry or domain that would not validate once the `SampleCatalog` is
  removed (for example, an entry in a sample domain), when `init-catalog` runs, then it refuses,
  naming each kept file and the sample id it depends on, and changes no file.
- **B15 (P1).** Given a copy where `scripts/template.test.mjs` is gone, when `init-catalog` runs,
  then it refuses, saying the copy is already initialised, and changes no file.
- **B16 (P1).** Given `--name`, `--contact-route` or every `--steward` is missing or empty, or an
  unknown option is given, when `init-catalog` runs, then it refuses, naming each problem and the
  full usage, and changes no file.
- **B17 (P2).** Given an initialised copy, when the owner runs `npm run acceptance:deployed`, then it
  says there are no deployed acceptance tests in this catalog and exits 0.
- **B32 (P1).** Given a fresh copy, when `init-catalog` runs, then the README's title and
  introduction, the AGENTS.md "What this repository is" line and the narrative title name the
  catalog by the given `--name` and say it was made from architecture-catalog-template, and no
  longer describe the copy as the template; the semantic index schema's `$id` and the ontology
  namespace are left as they are, because they name the toolkit.
- **B26 (P2).** Given a copy that published releases while the team tried the sample out, when
  `init-catalog` finishes, then it says those releases hold sample content, that the first
  publication after the change becomes the latest release, and gives the one `gh` command that
  deletes the sample releases.
- **B27 (P2).** Given a copy that has not been initialised, when the team runs
  `npm run acceptance:deployed` without `--repository`, then it checks the copy's own repository,
  read from its `origin` remote, not the template.
- **B30 (P1).** Given a catalog whose `catalog/` holds any `SampleCatalog` entry, when it publishes,
  then the release description says how many of its entries are sample content, invented for the
  template, so anyone looking at the copy's releases can see its state; a release with no sample
  entries says nothing about it. Nothing stops a team connecting tools to such a release.
- **B31 (P1).** Given the `SampleCatalog`, when any reader or tool shows the catalog's name or
  contact route, then both say the catalog is an invented sample.
- **B18 (P1).** Given the template's README, when a reader looks for how to start a catalog, then
  "Start a catalog from this template" gives the steps: use the template, run `init-catalog` once,
  try the sample out in the copy (the copy starts with it, so its first releases publish it), then
  either run `init-catalog` in that copy or make a fresh copy and run it there, protect `main`, and
  point a pencils-down repository's `.pencils-down/catalog.json` at the new
  catalog's releases.

### Outcome 4: the sample can always be seen again

- **B29 (P1).** Given a checkout that has not been initialised, when the owner runs
  `npm run seed`, then the `SampleCatalog`'s files are written into `catalog/` (restoring any the
  team edited), the team's own entries and domains are left as they are, the generated text is
  rebuilt, and a second run changes no file.
- **B28 (P1).** Given an initialised copy (`scripts/template.test.mjs` is gone), when the owner runs
  `npm run seed`, then it refuses, saying sample content would reach the catalog's next release,
  points at the template's releases or a fresh copy, and changes no file.
- **B33 (P1).** Given any copy, when `npm test` or `npm run acceptance` runs, then no test reads
  the copy's own `catalog/` for its content: unit tests read the `SampleCatalog` fixture, and the
  local acceptance suite reads a frozen baseline, `scripts/acceptance/fixtures/approved-catalog/`,
  holding the catalog as the template inherited it. The only test of the live `catalog/` is that it
  validates.
- **B22 (P2).** Given the template's README, when a reader looks for the sample, then "See it with
  sample data" points at the template's own releases and at `npm run seed` in a scratch checkout.

### Quality attributes

- **Q1 (outcome 3, 4).** `init-catalog` and `seed` check everything before writing anything: on any
  refusal, `git status --porcelain` is unchanged.
- **Q2 (outcome 3, 4).** `init-catalog` and `seed` need no network access and each finish in under
  60 seconds on a developer laptop, after `npm ci`.
- **Q3 (outcome 2).** The guard tests add under 5 seconds to `npm test`.
- **Q4 (outcome 2), informal.** A reminder, not a measure: whoever writes or changes the
  `SampleCatalog` keeps it free of real people, real organisations' customers and internal URLs,
  and links only to public documentation. Accepted as not measurable (Jamie, 2026-12-08); B7 and
  the clean-before-public check catch what they can.

### Uncertainties

| # | Question | Decision |
| --- | --- | --- |
| U1 | Which catalog do the toolkit's tests run against? | Not the live `catalog/`, so every copy can prove its toolkit (Jamie, 2026-12-08). Unit tests read the `SampleCatalog`; the acceptance suite reads a frozen baseline of the inherited catalog (Jamie, 2026-12-08, by pushback from the developer). B33. |
| U2 | What happens to the deployed acceptance tests in a copy? | They are template-only and `init-catalog` removes them (Jamie, 2026-12-08). B12, B17. |
| U3 | A copy has edited, or added to, the `SampleCatalog`'s files. | Sample ids are removed even when edited; the team's own entries are kept (Jamie's journey, 2026-12-08). B23, B24. |
| U4 | What counts as already initialised? | `scripts/template.test.mjs` is gone. It is the first template-only file and nothing else removes it. Analyst's call. B15. |
| U5 | What does the guard test treat as a kept file? | A tracked file outside the history paths and outside the names list itself. History records past decisions and may name the private repository. Analyst's call. B7. |
| U6 | Can `seed` run in an initialised copy? | No: it refuses, so sample content never reaches a live catalog's releases (Jamie, 2026-12-08, by pushback amending outcome 4). Before initialisation it restores the sample beside the team's own entries. B29, B28. |
| U7 | What do reference queries hold after `init-catalog`? | None. Queries name sample ids, which are removed; the publication reports an empty set as it does today. Analyst's call. B9. |
| U8 | Does `init-catalog` reset the `ApplicabilityVocabulary`? | No. Its dimensions are generic and the copy edits them by pull request. Analyst's call. B9. |
| U10 | Do the guard tests run in a copy being tried out? | No: they apply only in the template repository, so a team's trial entries do not fail CI. Analyst's call from Jamie's journey. B25. |
| U11 | Should a copy being tried out be kept away from real tools, such as a pencils-down repository? | No enforcement: a team may well use an isolated synthetic environment, but that is its judgement. The catalog makes its state visible instead (Jamie, 2026-12-08). B30, B31. |
| U12 | How is Q4 measured? | It is not: Q4 is an informal reminder, accepted as not measurable (Jamie, 2026-12-08, from feature-analyze finding 6). |
| U13 | Which query does B2's test use? | A reference query of the `SampleCatalog` that expects its Required entry, so the test uses reviewed wording and the same query guards every publication (Jamie, 2026-12-08, from feature-analyze finding 8). B2 keeps its id: its meaning is unchanged. |
| U9 | Who checks that a name list is complete? | Deferred, out of scope: the list starts from common real organisations and the clean-before-public check is the backstop. |

### Retired behaviours

- **B21** (every toolkit test and local acceptance read the `SampleCatalog`). Retired 2026-12-08:
  the accepted acceptance tests of features 1 and 54 are pinned to the inherited catalog's content,
  so the suite reads a frozen baseline of it instead (Jamie, by pushback from the developer).
  Replaced by B33.

- **B20** (`seed` refuses when `catalog/` holds non-sample ids). Retired 2026-12-08: before
  initialisation a team's trial entries sit beside the sample, and after it `seed` refuses
  outright. Replaced by B29 and B28.
- **B19** (`seed` writes the sample into a checkout holding only sample ids or none). Retired
  2026-12-08: its meaning changed to keep a team's trial entries. Replaced by B29.
- **B14** (refuse when a copy holds non-sample entries). Retired 2026-12-08: a team trying the
  catalog out adds its own entries before clearing the sample, so `init-catalog` keeps them.
  Replaced by B23 and B24.

### Terms

- `SampleCatalog` (new): the synthetic catalog bundled with the template as a fixture, for an
  invented organisation. `npm run seed` writes it into `catalog/`; the template's releases publish
  it; toolkit tests read it.

## [Architect] Structure

No new runtime, service or secret. Everything runs where the toolkit already runs: Node 24 on a
laptop and in GitHub Actions, with releases on GitHub, as ADR 0001 and ADR 0003 record. The
feature adds a fixture, three small modules, two commands and changes to five existing files.

### Components

| Component | Responsibility | Serves |
| --- | --- | --- |
| **Sample fixture** `test/fixtures/sample-catalog/` | The `SampleCatalog`: `catalog.yml`, `applicability-vocabulary.yml`, `reference-queries.yml`, `domains/`, `patterns/`, `technologies/`, and a `README.md` stating it is invented. Its name and contact route say it is a sample. | B1–B5, B8, B31, Q4 |
| **Names list** `test/fixtures/real-organisations.txt` | One real organisation per line, `#` comments allowed, modelled on the demo's `scenario/real-airlines.txt`. | B7 |
| **Template state** `scripts/template-state.mjs` | Shared facts: `TEMPLATE_REPOSITORY`, the history paths, `sampleIds()` (ids of every entry and domain in the fixture), `isInitialised(root)` (`scripts/template.test.mjs` is absent), `isTemplateRepository(root, env)` (`GITHUB_REPOSITORY` when set, else the `origin` remote), and `originRepository(root)`. | B6, B7, B15, B25, B27, B28, B29, B30 |
| **Seed command** `scripts/seed.mjs`, `npm run seed` | `seedCatalog({ root }) -> { written, kept }`. Refuses in an initialised copy. Otherwise writes every fixture file over `catalog/`, leaves files whose ids are not sample ids, then runs the catalog build so generated text is in step. | B29, B28, Q1, Q2 |
| **Initialiser** `scripts/init-catalog.mjs`, `npm run init-catalog` | `initCatalog(argv, { root }) -> { name, contactRoute, stewards, removed, kept }`; exports `templateHistory` and `templateOnlyTests`. Parses and checks arguments, plans every change in memory, validates the catalog as it would be, and only then writes: `catalog.yml`, an empty `reference-queries.yml`, removal of sample ids, `CODEOWNERS`, the empty narrative, removal of template-only paths, the copy's identity lines, then the catalog build. Prints the sample-release note. | B9–B13, B15, B16, B23, B24, B26, B32, Q1, Q2 |
| **Guard test** `scripts/template.test.mjs` | Template-only. Outside the template repository each test skips with its reason. In it: `catalog/` holds exactly what seeding an empty catalog produces, compared both ways, so an edited file, a missing file and an added entry each fail it (`seed` runs on a scratch tree whose `catalog/` holds only the non-sample defaults: `templates/`, `search.yml`, `domains/README.md`); no kept file names a listed organisation; the fixture README states it is invented. | B6, B7, B8, B25, Q3 |
| **Test source switch** `scripts/acceptance/support.mjs`, `scripts/acceptance/fixtures/approved-catalog/`, `scripts/catalog/catalog-content.test.mjs`, `scripts/catalog/quality.test.mjs` | `approvedCatalogFiles()` reads the frozen baseline `scripts/acceptance/fixtures/approved-catalog/` (the inherited catalog, copied once), not `catalog/`; acceptance tests that read `catalog/` files directly read the baseline. The content test keeps only "the repository's own catalog validates"; its `SampleCatalog` assertions move to `seed.test.mjs` against the `SampleCatalog` fixture, and `quality.test.mjs` reads the fixture's reference queries. | B13, B33 |
| **Deployed layer** `scripts/acceptance/run.mjs`, `support.mjs` | `DEPLOYED_REPOSITORY` defaults to `originRepository()`. With no deployed files, the deployed run says so and exits 0. | B17, B27 |
| **Publication note** `scripts/catalog/publish.mjs`, the publish command | `releaseBody` takes the number of sample entries in the released catalog and adds one line when it is above zero. | B30 |
| **Empty query set** `scripts/catalog/commands/quality.mjs` | With no reference queries, reports "no reference queries" instead of dividing by zero, and publication continues. | B9, U7 |
| **README** | "Start a catalog from this template" and "See it with sample data". | B18, B22 |

### Structure

```mermaid
flowchart LR
  F[Sample fixture] --> S[seed]
  F --> T[Guard test]
  F --> X[Unit tests]
  AB[Frozen acceptance baseline] --> AX[Local acceptance]
  ST[Template state] --> S
  ST --> I[init-catalog]
  ST --> T
  ST --> P[Publication note]
  ST --> D[Deployed layer]
  S --> C[catalog/]
  I --> C
  C --> B[catalog build] --> C
  C --> R[publish-index workflow] --> P --> GR[GitHub release]
```

`seed` and `init-catalog` share one view of the template's state, so they agree on what a sample
id is and whether a copy is initialised. Both reuse the existing catalog loader, validator and
build; neither talks to GitHub.

### Deployment and runtime

#### Environments

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | `npm run seed`, `npm run init-catalog`, `npm test`, `npm run acceptance` on a laptop, offline. | The person with the checkout. |
| CI | The existing `catalog-check` and `publish-index` workflows in the template and in every copy. | Repository readers see the results. |
| Releases | GitHub releases of the template (public once Task 7 signs off) and of each copy (as its owners set). | The repository's readers. |

#### Adapters

| Concern | Local | CI | Releases |
| --- | --- | --- | --- |
| Which repository am I in | `origin` remote | `GITHUB_REPOSITORY` | n/a |
| Narrative compile | constant empty output, as division-ontology's `init-division` writes | Narrative action checks it | n/a |
| Catalog build and validation | the existing toolkit | the existing toolkit | n/a |

#### Architect's calls

- **No deployment questions.** Nothing here signs in, stores data, sends messages, runs on a
  schedule or needs a new external system; the existing workflows carry it.
- **"Initialised" is the absence of `scripts/template.test.mjs`.** One marker, read by both
  commands, with nothing new to write or keep in step.
- **"In the template" is the repository's identity**, from `GITHUB_REPOSITORY` in CI and the
  `origin` remote locally, so a copy's CI skips the guard without any setting.
- **The guard compares both ways against seeding an empty catalog**, because `seed` keeps
  non-sample entries (B29), so checking only whether seeding changes anything would miss an added
  entry.
- **The empty narrative is a constant**, matching what compiling no fragments produces, so
  `init-catalog` needs no network (Q2).

### Traceability

| Id | Served by |
| --- | --- |
| B1 | Sample fixture; existing publish-index workflow |
| B2 | Sample fixture (a Required entry and a reference query expecting it); existing search and quality report |
| B3 | Sample fixture (three or more domains with authorities); existing who-to-ask |
| B4 | Sample fixture vocabulary; existing search filters |
| B5 | Sample fixture `reference-queries.yml`; existing quality measure |
| B6 | Guard test (both-ways comparison against seeding an empty catalog); Seed command |
| B7 | Guard test; Names list; Template state history paths |
| B8 | Guard test; Sample fixture README |
| B9 | Initialiser; Empty query set |
| B10 | Initialiser (CODEOWNERS rewrite) |
| B11 | Initialiser (constant empty narrative) |
| B12 | Initialiser (`templateHistory`, `templateOnlyTests`) |
| B13 | Initialiser; Test source switch |
| B15 | Initialiser; Template state `isInitialised` |
| B16 | Initialiser argument checks |
| B17 | Deployed layer |
| B18 | README |
| B33 | Test source switch (frozen acceptance baseline; `SampleCatalog` for unit tests) |
| B22 | README |
| B23 | Initialiser; Template state `sampleIds` |
| B24 | Initialiser (validate before writing) |
| B25 | Guard test; Template state `isTemplateRepository` |
| B26 | Initialiser (closing note) |
| B32 | Initialiser (identity lines) |
| B27 | Deployed layer; Template state `originRepository` |
| B28 | Seed command; Template state `isInitialised` |
| B29 | Seed command; Template state `sampleIds` |
| B30 | Publication note; Template state `sampleIds` |
| B31 | Sample fixture `catalog.yml` |
| Q1 | Seed command and Initialiser plan in memory before writing |
| Q2 | No GitHub calls in either command; constant empty narrative |
| Q3 | Guard test reads tracked files once and runs `seed` on one scratch tree |
| Q4 | Informal reminder for authors of the Sample fixture; not measured (U12) |

### Decisions

- [ADR 0010: The sample catalog is a bundled fixture that toolkit tests read](../../adr/0010-sample-catalog-as-a-bundled-fixture.md) (superseded by ADR 0012)
- [ADR 0011: One-time initialiser, with the template's state read from the tree](../../adr/0011-one-time-initialiser-and-template-state.md)
- [ADR 0012: The sample catalog is a bundled fixture; acceptance reads a frozen baseline](../../adr/0012-sample-fixture-and-frozen-acceptance-baseline.md), superseding ADR 0010
