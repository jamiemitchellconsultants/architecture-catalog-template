# Catalog contract snapshot — implementation plan

Feature [#54](https://github.com/jamiemitchellconsultants/architecture-catalog/issues/54) ·
[Vision](../../../features/catalog-contract-snapshot/01-vision.md) ·
[Behaviours](../../../features/catalog-contract-snapshot/02-behaviours.md) ·
[Architecture](../../../features/catalog-contract-snapshot/03-architecture.md) ·
[Ontology](../../../ontology.md) ·
[Detailed implementation plan](../../../detailed-implementations/catalog-contract-snapshot/00-overview.md)

This plan is code-free on purpose. It is the input for spec-driven development. The detailed
implementation plan expands every task below into test files, code fragments and commit commands
that a small local model can carry out.

## Goal

Publish a `CatalogSnapshot` that meets the `CatalogContract` 1.0.0 beside the `SemanticIndex` in
every release, at the same `CatalogRevision`, checked by the contract's own check on every pull
request and before any release is created, and add the `Required` strength to the catalog's
guidance scale. Every one of the 25 behaviours (B1 to B25) is delivered and tested in exactly one
increment, and each increment respects the quality attributes named against it.

## Architecture

The structure is decided in [03-architecture.md](../../../features/catalog-contract-snapshot/03-architecture.md)
and ADRs [0007](../../../adr/0007-snapshot-as-a-transform-of-the-semantic-index.md) and
[0009](../../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md) (which
supersedes 0008). This plan re-decides none of it. In short:

- **C16 snapshot builder**, `scripts/catalog/snapshot.mjs`, is a pure function from
  `SemanticIndex`-shaped data to a `CatalogSnapshot`, with a `snapshot` subcommand that reads a
  built index (`--index`) or builds the records in memory at a revision with no embedder
  (`--revision`).
- **C17 contract check runner**, `scripts/catalog/contract-check.mjs`, resolves
  `catalog-contract-v1` to a commit with `git ls-remote`, runs the contract's npx check at that
  commit, reports the commit, and turns the check's lines into findings and annotations. It is a
  `contract-check` subcommand and part of `validate`'s rules.
- **C18 common sort order**, `scripts/catalog/order.mjs`, is the one ordinal comparator that
  replaces `localeCompare`.
- **Contract constants**, `scripts/catalog/contract.mjs`: the contract version, the check's
  repository, tag and bin, the `CatalogConcern` values and the two limits.
- **C7 and C8** move the index to format 1.1.0 with `catalog.vocabulary` and domain `concerns`.
- **C14** builds and checks the snapshot before the secret scan, deletes a release it could not
  complete, cleans up after a failed run with `publish discard`, refuses to refresh the latest
  release, names the check commit in the release description, and promotes only a release that
  carries both files.
- **C2, C3, C9, C11 to C13** carry `Required`. **C1** gains domain `concerns`. **C15** points npm's
  cache at the cache volume.

### What the plan adds below the architecture

These are implementation details the architecture left open. None changes a component, a
boundary or a decision.

- **One process seam for the contract check.** The io every subcommand receives gains `contract`,
  with two calls: `lsRemote(url, refs)` and `npx(args)`. The real one runs `git ls-remote` and
  `npx`. Tests pass a fake, so no test touches the network, as every other GitHub call already works.
  One opt-in test runs the real check (Task 13).
- **`validate` takes `--revision`, `--repository` and `--without-contract-check`.** `--revision`
  (default `HEAD`) is the commit the snapshot is built at. catalog-validation passes the pull
  request's head commit. `--without-contract-check` is what the publication's validate step uses,
  so the check runs once there, on the released snapshot. The contract check is reported under its
  own heading after the validation rules, and it is not run when the rules fail, because a catalog
  that does not validate is never published.
- **The repository the links name** comes from `--repository`, then `GITHUB_REPOSITORY`, then the
  clone's `origin` remote on GitHub. A clone with none of these gets links naming `local/catalog`,
  and validate says so. Links do not change the check's result, and every maintainer's clone has
  its GitHub origin, so B9's "same snapshot" holds.
- **The contract check's exit code is the verdict.** Lines of the form
  `<error|warning> <entry|snapshot> <field>: <message>` become findings, annotated on the entry's
  file, which is read from the entry's `link`. Any other line is passed through unchanged. A future
  change to the line format can only cost annotations, never change a pass into a fail or back.
- **Exit 1 has two causes, and each is named.** The check exits 1 when it cannot read the file,
  and npx exits 1 when it cannot download or start the check. The runner tells them apart by the
  check's own `check: cannot read` line.
- **The check commit reaches `publish create` through the step output.** Under GitHub Actions,
  `contract-check` appends `commit=<sha>` to `$GITHUB_OUTPUT`, and the workflow passes it to
  `publish create --contract-commit`. Nothing extra is written to `dist/`, which is uploaded whole.
- **`git ls-remote` runs outside the clone**, from the system's temporary folder with
  `GIT_TERMINAL_PROMPT=0`, so the `GITHUB_TOKEN` that `actions/checkout` keeps in the clone's own
  config is never sent to the pencils-down repository. No token is needed or used.
- **C18 covers every `localeCompare` in `scripts/catalog/`**, the search's and `similar`'s
  tie-breaks and `prune`'s date sort included, not only the files the architecture lists. A guard
  test keeps `localeCompare` out of the toolkit, so one rule holds everywhere and cannot creep back.
- **The format document changes once.** Task 3 writes the whole 1.1.0 description, including
  `Required` in the strength list and the rule that readers tolerate an unknown strength. The schema
  accepts `Required` from then on; the model accepts it from Task 19. B10's snapshot section is
  Task 24.
- **The 5 MB limit is 5 × 1024 × 1024 bytes**, the number the contract's reader refuses above, so
  the catalog fails exactly where a reader would.
- **The mandate reaches the pull request through `propose --mandate-file`.** The traceability
  table puts B25 on C10's description, but C10 has no field for it yet. It gains an optional
  "## Mandate" section, filled from a file as the owner team's confirmation already is, so the
  skills never edit a description by hand.
- **The entry templates follow their own convention for `Required`.** Their guidance lines already
  start "Required for…", so they become "Required for a Required, Preferred or Permitted entry",
  and the strength placeholder lists all five strengths. Nothing new is asked of the maintainer
  (B11).

## Global constraints

- **Node.js 24**, ES modules, JSDoc on every public type and member (AGENTS.md, Code comments).
- **No new dependency.** The contract's check is fetched by npx at run time and is never added to
  `package.json` ([ADR 0009](../../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md)).
- **Tests use `node:test` and `node:assert/strict`**, never the network, except the one opt-in
  test in Task 13. GitHub is reached only through `io.github`; the contract check only through
  `io.contract`.
- **Domain terms follow [the ontology](../../../ontology.md).** `CatalogSnapshot`,
  `CatalogContract`, `CatalogConcern`, `Required` and the domain's `concerns` are already defined
  there, so this plan adds no term. Run `node scripts/check-ontology-terms.mjs` before every commit.
- **Byte-identical output (Q1).** The snapshot is written with fields in one fixed order,
  `JSON.stringify(value, null, 2)` and a final newline, with no time in it.
- **The required check names do not change.** Branch protection is not touched.
- **Every task ends with its own commit and push.** One increment per session.

## Increments

| Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 01 Walking skeleton: the snapshot on every release | B1, B2, B4, B5, B6, B11, B15, B16 | Q1, Q2, Q3, Q4, Q5, Q6 | 1–10 |
| 02 The contract check on every pull request | B3, B7, B8 | Q1, Q2 | 11–13 |
| 03 Concerns from guidance domains | B12, B13, B14 | Q1, Q4 | 14–16 |
| 04 The rest of each entry | B18, B19, B20 | Q1, Q4 | 17–18 |
| 05 The Required strength | B17, B21, B22, B23, B24 | Q5 | 19–22 |
| 06 Local parity, the format document and the skills (P2) | B9, B10, B25 | Q2 | 23–26 |

Every behaviour id appears in exactly one row. Quality attributes are respected, not placed.

Why the order is what it is:

- **Increment 1 is the walking skeleton.** The repository already has its CI/CD pipeline, its
  authentication (GitHub only, ADR 0001) and no infrastructure to provision, so the skeleton is the
  thinnest end-to-end path through the new parts: the index at 1.1.0, a snapshot with every field
  the contract requires, the real contract check, and a release that carries both files or none.
  It is the riskiest part of the feature (an external check, GitHub's non-atomic releases), so it
  goes first. Once it is merged, every publication releases a snapshot that passes the check; the
  check warns about the SHOULD fields that increments 3 and 4 add, and warnings never block (B8).
- **The `snapshot` and `contract-check` subcommands land in increment 1**, because the
  publication runs them. B9, the maintainer's local parity, is P2 and is proved in increment 6.
- **Increment 2** puts the same check on every pull request. B3 sits here because its
  developer-side proof is the real contract check run on a snapshot of this repository's own
  catalog (Task 13); the end-to-end consult with Pencils Down 1.1.0 is the user's acceptance run.
- **Increments 3 to 5** are the remaining P1 behaviours, in dependency order: concerns need the
  domain field before the snapshot can inherit them; `Required` touches the most existing code and
  tests, so it comes after the snapshot is complete.
- **Increment 6** holds the P2 behaviours.

## Tasks

### Increment 1 — Walking skeleton: the snapshot on every release

**Task 1: One ordinal sort order (C18).** Add `scripts/catalog/order.mjs` with `compareOrdinal` and
`byKey`. Replace every `localeCompare` in `scripts/catalog/` with it: index records, generated
files and the domain directory, derived relationships, findings, changed paths, the import's file
list, the search's and `similar`'s tie-breaks and `prune`'s date sort. A guard test fails if
`localeCompare` appears in a non-test toolkit file. `build --check` proves that no committed
generated text changes. Tests: ordinal order differs from locale order where it should
(uppercase, accents), is the same for ids, and the guard. Commit `refactor(catalog): one ordinal
sort order (C18)`.

**Task 2: Contract constants.** Add `scripts/catalog/contract.mjs`: `CONTRACT_VERSION` (`1.0.0`),
`CONTRACT_REPOSITORY`, `CONTRACT_TAG` (`catalog-contract-v1`), `CHECK_BIN`, `CATALOG_CONCERNS`
(the twelve values, matching the ontology's `CatalogConcern`), `MAX_ENTRIES` (1,000) and
`MAX_BYTES` (5 MB). Tests: values, frozen, and the concern list equals the ontology's. Commit
`feat(catalog): contract constants`.

**Task 3: Index format 1.1.0 (C7, C8).** `FORMAT_VERSION` becomes `1.1.0`. The catalog block gains
`vocabulary` (each dimension with its description and values, in file order) and each domain
record gains `concerns` (the domain's list, `[]` when it has none). The schema adds both as
optional, restricts concerns to `CatalogConcern` values and adds `Required` to the strength list.
The format document describes 1.1.0, the two fields, `Required` and the rule that readers tolerate
an unknown strength. Tests: the built index carries both fields and validates; a 1.0.0 index still
validates and is still searched (Q5); the schema's concern list equals `CATALOG_CONCERNS`. Commit
`feat(catalog): index format 1.1.0 with vocabulary and domain concerns`.

**Task 4: The snapshot builder (C16).** Add `scripts/catalog/snapshot.mjs`: `buildSnapshot(index)`
and `renderSnapshot(index)`. The header (`contractVersion`, `name`, `revision`, `contact`,
`vocabulary`) and, for each entry record in id order, `id`, `title`, `summary`, `kind`, `strength`,
`link` and `applicability`. No domain records, no vectors, no time. `renderSnapshot` serialises in
the fixed layout and refuses more than 1,000 entries or more than 5 MB, naming the limit and the
size. Tests: B2, B4, B11, B15, B16, Q1, Q3 and Q4 in its wider sense. Commit `feat(catalog): build
the catalog snapshot from the index`.

**Task 5: The `snapshot` subcommand (C5, C16).** `snapshot --index <file>` or `snapshot --revision
<ref> [--repository owner/name]`, `--out` (default `dist/catalog-snapshot.json`). With a revision
it validates the catalog at that commit and builds the records with no embedder. It prints the
entry count, the revision and the file's SHA-256, so two runs can be compared. Tests: both
sources give byte-identical files for the same revision; an invalid catalog writes nothing;
exactly one source is allowed. Commit `feat(catalog): snapshot subcommand`.

**Task 6: The contract check runner (C17).** Add `scripts/catalog/contract-check.mjs`:
`resolveCheckCommit`, `parseCheckOutput` and `runContractCheck`, and the real
`defaultContractRunner`. `io.contract` is added to the io type, to `defaultIo` and, as a passing
fake, to `captureIo`. Tests: an annotated tag is peeled and a lightweight one used as it is; a
missing tag, a failed resolution, exit 2, exit 1 from the check, exit 1 from npx and a timeout
each fail with their cause named; warnings pass and stay visible; findings name the entry's file;
unknown lines pass through. Commit `feat(catalog): contract check runner at a resolved commit`.

**Task 7: The `contract-check` subcommand.** `contract-check <file> [--format text|github]`. The
first line names the check commit and tag. Under Actions it writes `commit=<sha>` to
`$GITHUB_OUTPUT`. Tests: pass, fail, annotations, the output file. Commit `feat(catalog):
contract-check subcommand`.

**Task 8: `publish create` releases both files or none (C14).** `create` takes
`--contract-commit`, refuses unless the index's `catalogRevision`, the snapshot's `revision` and
`--revision` agree, refuses to refresh the latest release, names the check commit in the
description, and deletes the release and its tag when creating it or uploading any file fails.
Tests: each refusal, deletion on an upload failure, deletion on a failed creation, the body.
Commit `feat(catalog): publish create releases the index and snapshot together`.

**Task 9: `publish discard` and the promote guard.** `discard --revision` deletes the revision's
release and tag unless it is the latest; `promote` refuses a release that lacks
`semantic-index.json` or `catalog-snapshot.json`. Tests: discard with and without a release,
never the latest; promote's refusal names the missing file. The acceptance fixture that promotes a
fake release gives it both files. Commit `feat(catalog): discard
incomplete releases and guard promotion`.

**Task 10: The publication workflow (C14).** The build job builds the snapshot from
`dist/semantic-index.json`, runs `contract-check` (step id `contract`), then the format files, the
secret scan and `publish create --contract-commit`. A final step, `if: failure() ||
cancelled()`, runs `publish discard`. A toolkit-level publication test builds an index and a
snapshot in a Git repository and checks the three revisions against each other through `publish
create` (Q6). Tests: step order, the discard condition, Q6. Commit `ci(publish-index): build,
check and release the catalog snapshot`.

### Increment 2 — The contract check on every pull request

**Task 11: `validate` runs the contract check (C5).** `--revision`, `--repository` and
`--without-contract-check`. After the validation rules pass, it builds the snapshot at the
revision, with no embedder, and runs the contract check, under the heading "Contract check". It
says which commit the snapshot was built at, and that changes not committed under `catalog/` are
not in it. Existing validate tests move to Git repositories where they need a commit, and expect
the new section. Tests: B7, B8, not run when rules fail, the repository fallback. Commit
`feat(catalog): validate runs the contract check`.

**Task 12: The workflows pass the head commit (C13, C14).** catalog-validation passes `--revision
"${{ github.event.pull_request.head.sha }}"`; the publication's validate step passes
`--without-contract-check`. Tests on both workflow files. Commit `ci: contract check at the pull
request's head`.

**Task 13: The real check, opt in (B3, Q2).** One test, run only when
`CATALOG_CONTRACT_NETWORK=1`, builds the snapshot of this repository's catalog, resolves the real
tag, runs the real npx check and asserts exit 0 within the Q2 budget. catalog-toolkit-tests sets
the variable, so every pull request logs the real time on a cold cache. Commit `test(catalog):
real contract check, opt in`.

### Increment 3 — Concerns from guidance domains

**Task 14: Domain concerns are validated (C3).** The domains rule fails a concern outside
`CATALOG_CONCERNS`, naming the file, the field and the allowed values, and a concern listed twice;
an absent list is valid. The model's reader, `domainConcerns`, has existed since Task 3, where the
index needed it. Tests: B12. Commit `feat(catalog): guidance domains list their concerns`.

**Task 15: Entries inherit concerns (C16).** Each entry's `concerns` are every concern of each of
its domains, in domain order, each once; none means no field. Tests: B13, Q4. Commit
`feat(catalog): snapshot entries inherit their domains' concerns`.

**Task 16: Seed the two domains (C1).** `identity-and-access` lists `identity` and `access`;
`integration` lists `integration`. Tests: B14 on the repository's own catalog; generated text in
step. Commit `content(catalog): seed the domains' concerns`.

### Increment 4 — The rest of each entry

**Task 17: The owning domain (C16).** `domain` is the first listed domain: its name, its authority
when it has one, and its contact route, or the catalog's when it has no authority. Tests: B18.
Commit `feat(catalog): snapshot entries name their owning domain`.

**Task 18: Alternatives, considerations and sources (C16).** `alternatives` are the ids of the
record's derived alternatives; `agentConsiderations` and `sources` as the record gives them; an
empty list means no field; no `status`, `sunset` or relationship fields. Tests: B19, B20, Q4.
Commit `feat(catalog): snapshot carries alternatives, considerations and sources`.

### Increment 5 — The Required strength

**Task 19: The model and the validator accept Required (C2, C3).** `STRENGTHS` gains `Required`
first; `POSITIVE_STRENGTHS` and `strengthList` are the one place the positive set is kept; the
required-content messages name it. Existing tests and the acceptance assertions that quote the
strength list or the messages are updated. Tests: B21, B22. Commit `feat(catalog): Required
strength`.

**Task 20: Reviewer notice and templates (C13, C1).** The notice and the templates name
`Required` among positive entries. Tests: B22. Commit `feat(catalog): reviewer notice and
templates know Required`.

**Task 21: Required through the index and the snapshot (C7, C16).** A `Required` entry reaches the
index as `Required` at 1.1.0 and validates against the schema; each of the five strengths maps to
its lower-case contract value. Tests: B17, B23. Commit `test(catalog): Required through the index
and the snapshot`.

**Task 22: Search knows Required (C9).** Ranked first among equals, filterable, shown as
"strength: Required" and "(Required)". Tests: B24. Commit `feat(catalog): search ranks and filters
Required`.

### Increment 6 — Local parity, the format document and the skills (P2)

**Task 23: Local parity (C15, B9).** The image sets `npm_config_cache=/cache/npm`. A test shows
that `snapshot --revision`, `snapshot --index` over a full index and `validate` build the same
bytes at one revision, and that the check result names its commit. Commit `feat(catalog): local
snapshot parity and the npm cache in Docker`.

**Task 24: The format document names the snapshot (C8, B10).** A section saying the release also
carries `catalog-snapshot.json`, which contract version it meets, where that contract is
published, and that both files name the same `CatalogRevision`. Tests read the document. Commit
`docs(catalog): the format document names the snapshot`.

**Task 25: The description can quote a mandate (C10, B25).** `renderDescription` takes a
`mandate` and quotes it under "## Mandate"; `propose` reads it from `--mandate-file`. Tests read
the description. Commit `feat(catalog): the pull request description quotes a stated mandate`.

**Task 26: The skills propose Required only for a stated mandate (C11, C12, B25).** Both skills,
in all three skill folders, offer `Required`, set it only for a stated mandate, and pass the
statement to `propose --mandate-file`. Tests read the skills. Commit `feat(skills): propose
Required only for a stated mandate`.

## Answers to the architect's handoffs

**Questions passed to the developer.**

- *How `validate --only rules` takes the contract check, and how publication's validate step
  leaves it out.* The rules check runs the validation rules, then, if they pass, the contract check
  under its own heading. `--without-contract-check` leaves it out, and the publication's validate
  step passes it, so the publication runs the check once, on the snapshot it releases (Tasks 11
  and 12).
- *Which revision catalog-validation builds the snapshot at.* The pull request's head commit,
  passed as `--revision "${{ github.event.pull_request.head.sha }}"`. The checkout keeps the merge
  commit, so the validation rules still check the merged result. The head commit is reachable from
  the merge commit, which is its second parent, so `fetch-depth: 0` already has it, for a fork too.
- *How to fit increments around the release flow.* Increment 1 delivers the whole release flow at
  once (revision agreement, deletion on failure, discard, the promote guard), so no merged
  increment can ever publish a release with one file.
- *Whether C18 changes generated text today.* No. The committed generated text is the domain
  directory and the "Who to ask" blocks, which sort only ids and domain ids, and those are lower
  case letters, digits and hyphens, which ordinal and locale order put in the same order. Task 1
  runs `build --check` to prove it. Output that is not committed, such as findings sorted by file,
  can change order where paths differ in case.
- *How `git ls-remote` peels an annotated tag.* Ask for both `refs/tags/catalog-contract-v1` and
  `refs/tags/catalog-contract-v1^{}`, and use the `^{}` line when it is there; a lightweight tag
  has only the first. Today the tag is annotated (object `b686a51`, commit `4f711ad`), checked on
  2026-12-07.

**Assumptions challenged.**

- *That records with no embedders and the npx download fit Q2's 90 seconds on a cold cache.*
  Building records is in-memory work over the files validate already reads, and the existing
  1,000-entry Q1 test, which runs `validate --only rules`, includes it from Task 11. The check is a 2 MB repository with no dependencies. The plan does not rely on a warm cache:
  setup-node's npm cache is keyed by this repository's lockfile, so it rarely holds the newest
  check. Task 13 measures the real cold run on every pull request and fails above the budget.
- *That `localeCompare` order is the "sorted by id" order.* For ids it happens to be, but it is
  not guaranteed across ICU versions and is wrong for paths in mixed case. C18 replaces it.
- *That the check's output maps to annotations without parsing changes when the tag moves.* It does
  not have to: the exit code decides, and a line the runner does not recognise is shown as it is.
- *That npx accepts `github:owner/repo#<commit>` and caches it by commit.* npx accepts git specs
  with a commit-ish. Caching is not relied on (see Q2 above); Task 13 records the real time.
- *That deleting a tag created by `target_commitish` needs only `contents: write`.* `publish
  prune` already deletes `index-*` tags with the promote job's `contents: write`, in production.
  The repository has no rulesets or tag protection (checked on 2026-12-07); adding one later would
  break prune and discard alike.

**Further challenges for review.**

- B18's contact fallback for a domain that has an authority but no contact route is ignored, as
  the owner decided; such a domain fails validation anyway.
- The templates' guidance lines start "Required for…", which now reads oddly beside a strength
  named `Required`. The plan keeps the convention (Task 20). Rewording the templates' guidance
  markers would be a separate change.
- `validate` locally checks the working tree's rules but builds the snapshot at a commit, `HEAD`
  by default. The plan prints which commit, and says uncommitted changes under `catalog/` are not
  in the snapshot, rather than inventing a snapshot of uncommitted content.
