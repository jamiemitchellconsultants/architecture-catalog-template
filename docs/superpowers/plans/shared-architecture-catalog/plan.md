# Shared architecture catalog — implementation plan

Feature [#1](https://github.com/jamiemitchellconsultants/architecture-catalog/issues/1) ·
[Vision](../../../features/shared-architecture-catalog/01-vision.md) ·
[Behaviours](../../../features/shared-architecture-catalog/02-behaviours.md) ·
[Architecture](../../../features/shared-architecture-catalog/03-architecture.md) ·
[Ontology](../../../ontology.md) ·
[Detailed implementation plan](../../../detailed-implementations/shared-architecture-catalog/00-overview.md)

This plan is code-free on purpose. It is the input for spec-driven development. The detailed
implementation plan expands every task below into test files, code fragments and commit commands
that a small local model can carry out.

## Goal

Build the shared architecture catalog that the vision describes and the architecture structures:
a Git catalog of `ArchitecturePattern` and `TechnologyChoice` entries with validated metadata, one
Node.js 24 toolkit that validates it, generates its derived text, builds and publishes a static
`SemanticIndex` after every merge, and searches it by meaning on a laptop, plus the two agent
skills (`catalog-author` and `catalog-import`) whose fixed steps go through that toolkit. Every
one of the 52 live behaviours (B1 to B59) is delivered and tested in exactly one increment, and
each increment respects the quality attributes named against it.

## Architecture

The structure is decided in [03-architecture.md](../../../features/shared-architecture-catalog/03-architecture.md)
and ADRs [0001](../../../adr/0001-github-hosted-catalog-with-no-runtime-of-its-own.md) to
[0006](../../../adr/0006-authoring-and-import-as-agent-skills-over-the-toolkit.md). This plan
re-decides none of it. In short:

- **C1 catalog content** lives under `catalog/`: entries at `catalog/patterns/<id>.md` and
  `catalog/technologies/<id>.md`, domains at `catalog/domains/<id>.md`, the
  `ApplicabilityVocabulary` at `catalog/applicability-vocabulary.yml`, settings at
  `catalog/catalog.yml`, search thresholds at `catalog/search.yml`, the reference queries at
  `catalog/reference-queries.yml` and the templates under `catalog/templates/`.
- **C2 to C10** are one library under `scripts/catalog/`, reached through one command,
  `node scripts/catalog.mjs <subcommand>` (also `npm run catalog -- <subcommand>`).
- **C11 and C12** are agent skills kept in `.claude/skills/`, `.agents/skills/` and
  `.kiro/skills/`.
- **C13** is the `catalog-check` workflow. **C14** is the `publish-index` workflow. **C15** is
  Node.js 24 from a clone, or the Docker Compose service `catalog`.
- No AWS, no Terraform and no sign-in of its own (ADR 0001). Cloud embedding is a later increment
  outside this plan (ADR 0005).

### What the plan adds below the architecture

These are implementation details the architecture left open. None changes a component, a
boundary or a decision.

- **Maintenance subcommands under the same command.** The workflows also need to create, promote
  and prune releases, fetch and pin the model, measure the reference queries, post the reviewer
  notice and register the required checks. These are `publish`, `model-fetch`, `quality`, `notice`
  and `required-checks`, under the same `node scripts/catalog.mjs` command. ADR 0003 says the
  workflows call the same subcommands as everyone else, so no separate scripts are added.
- **Exit codes** follow `scripts/feature.mjs`: 0 when all is well, 2 when a check fails, 1 on an
  error.
- **The CI validation job runs only the validation rules** (`validate --only rules`), so B7 holds
  while the generated-text check is a separate required job. From increment 7, the local default
  runs every check (B27).
- **Release assets have flat names.** A release cannot hold a folder, so model files are attached
  as `model__<path with / replaced by __>`.
- **The model is pinned in the toolkit**, in `scripts/catalog/embedders/bge-small-en-v1.5-q8.json`
  (revision and SHA-256 of every file). It is not catalog content, so it sits beside the embedder
  that uses it, not under `catalog/`.
- **A pending promotion can be superseded.** The promote job runs one at a time
  (`concurrency` with `cancel-in-progress: false`). GitHub then keeps at most one waiting promote
  job and cancels older waiting ones. The build job is never cancelled, so each merge still gets its
  own release, and the newer promotion that survives contains the cancelled one's changes. This is
  exactly how U56 reads Q2.

## Global constraints

- **Node.js 24 LTS** for the toolkit, the new workflows and the Docker image. The existing
  workflows still pin Node.js 20. They are not changed by this feature.
- **Dependencies:** `yaml`, `ajv` with `ajv-formats`, and, from increment 4,
  `@huggingface/transformers`. Nothing else at run time. Tests use `node:test` and
  `node:assert/strict`.
- **GitHub is reached only through `gh api` (REST)**, through one injectable runner, so every test
  runs without the network.
- **Every public function carries a JSDoc comment** (AGENTS.md, Code comments).
- **Validation needs no model and no network** (Q1).
- **No credential is stored or logged** (Q5). Workflows use only `GITHUB_TOKEN`. Laptops use the
  person's own `gh` sign-in and Git credentials.
- **Plain-text output that states strength in words** (Q7).
- **Domain terms** follow [the ontology](../../../ontology.md). `catalog/` is added to
  `ignorePaths` in `ontology.config.json`, because entries describe external patterns and
  technologies rather than this repository's domain.
- **Catalog content pull requests carry no Narrative label.** They still carry the AI-Fingerprint
  footer, which `propose` computes.
- **One task, one commit, one push.** One increment per session, pencils down at each increment
  boundary.

## Increments

Increment 1 is the walking skeleton. This feature has no authentication and no cloud
infrastructure (ADR 0001), so its skeleton is the toolkit and package setup, the Docker Compose
service, the `catalog-check` workflow running the validator on a first entry and domain, and
`publish-index` producing a release. Then P1 behaviours, ordered by dependency, and finally the
P2 behaviours.

| Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 1 — Walking skeleton: validate and publish | B1, B2, B4, B7, B11, B12, B13, B19, B26, B48, B49, B50 | Q1, Q2, Q5, Q6, Q7 | 1–13 |
| 2 — Rules against the base and between entries | B5, B6, B8, B10, B20, B25, B37, B45 | Q1, Q7 | 14–20 |
| 3 — Who to ask, and how entries connect | B21, B24, B38, B39, B43, B46 | Q6, Q7 | 21–25 |
| 4 — Search by meaning | B14, B15, B16, B17, B41, B42 | Q3, Q4, Q5, Q7 | 26–34 |
| 5 — Contribution helper and authoring skill | B28, B29, B30, B31, B51 | Q5, Q9 | 35–40 |
| 6 — Repository import | B52, B53, B54, B55, B56, B57 | Q5, Q9 | 41–45 |
| 7 — Refinements (P2) | B9, B18, B23, B27, B32, B44, B47, B58, B59 | Q1, Q3, Q4, Q7 | 46–54 |

Why some behaviours sit outside their priority order:

- **B4 in increment 1.** The strength value decides whether an entry is positive or negative, so
  B48 and B49 cannot be checked without it. The rest of B4 (category and applicability tags) is the
  same rule module and is cheap.
- **B50 in increment 1.** The index format (B19) defines the record fields, and agent
  considerations are one of them. Leaving them out would mean a format change in a later increment.
- **B56 (P2) in increment 6.** `import-compare` reports changed and unchanged content from one
  comparison. Leaving the unchanged branch to increment 7 would leave half of a function untested.
- **B7 is delivered in increment 1 and stays true.** Each later increment that adds a rule adds a
  valid fixture to B7's test, so "a valid pull request passes" keeps covering every rule.
- **B11 and B26 need no catalog code.** B11 is read access to the repository (ADR 0001). B26 is
  the required checks and the `catalog/` line in `.github/CODEOWNERS`. Both are delivered by the
  increment 1 workflows, the CODEOWNERS line and the `required-checks` subcommand, and accepted in
  the user phase.

## Tasks

Each task is test-first and ends in its own commit and push. File paths are repository-relative.

### Increment 1 — Walking skeleton: validate and publish (Tasks 1–13)

Delivers B1, B2, B4, B7, B11, B12, B13, B19, B26, B48, B49 and B50. When it is done a maintainer
can validate the catalog on a laptop or in Docker, every pull request runs the validation and
secret-scan checks, and every merge publishes an index release with no vector sets yet.

1. **Toolkit package and command.** Add `package.json`, the lockfile and `.gitignore`. Add the
   command entry point and the subcommand dispatcher, with the exit-code convention. Add the
   `catalog/` line to `.github/CODEOWNERS` and `catalog/**` to the ontology `ignorePaths`. Tests:
   unknown subcommand, help text, exit codes.
2. **Entry document parser.** Parse YAML frontmatter and `##` sections from a Markdown document,
   and report a malformed document as a problem rather than throwing. Tests: frontmatter, sections,
   bullet items, malformed input.
3. **Catalog model and test support.** Load catalog content from the working tree or from a Git
   revision into one model, deriving id and kind from each file's place (U42). Shared test helpers
   write a valid minimal catalog to a temporary folder or Git repository. Tests: both sources load
   the same model; files out of place are reported.
4. **Validator and required content by strength.** The rule runner and the first rules: identity
   (id and kind agree with the file's place), negative minimum (B48), positive minimum with agent
   considerations (B49). Tests: B48 and B49 given/when/then, each missing item named with file,
   item and what is expected.
5. **Controlled values.** Strength, category and applicability tags against the
   `ApplicabilityVocabulary` (B4). Tests: each bad value names file and field and lists the
   allowed values.
6. **validate subcommand.** Text and GitHub-annotation output, `--only rules`, exit 2 on errors.
   Tests: a valid catalog passes (B7), a broken one fails with the findings printed.
7. **Seed catalog content.** `catalog/catalog.yml`, the vocabulary, two domains with no authority
   yet, and a first `Preferred` pattern, "Circuit breaker", laid out as B1 describes. Test: the
   repository's own catalog validates.
8. **Index format specification and schema (C8).** Write `docs/semantic-index-format.md` and
   `schemas/semantic-index.v1.schema.json` before anything depends on them (B19). Tests: a sample
   index passes the schema, and every record field in the schema is described in the document.
9. **Index builder and index subcommand (C7).** One record per entry and per domain at one
   `CatalogRevision`, with agent considerations as separate items (B50), the link at that revision,
   and no vector sets yet. Check every record resolves to a file at that revision (Q6) and the index
   matches its schema. Tests: B12 contents, B50 items, Q6 failure, schema failure.
10. **GitHub runner and release helpers.** One injectable `gh api` runner and the release
    operations: create or refresh `index-<short commit>`, upload assets, promote only when no newer
    commit's release is latest, prune to ten. `publish create|promote|prune` subcommands. Tests use
    a fake runner: B13 (older commit never replaces newer), pruning, REST only.
11. **catalog-check workflow and Docker Compose service.** The validation and secret-scan jobs on
    every pull request, gitleaks pinned and checked against its published checksum, and the
    Compose service `catalog` with a cache volume. Tests read the workflow and Compose files: Node
    24, least permissions, every pull request, the required job names.
12. **publish-index workflow.** On a push to the default branch that changes anything the index is
    built from, or by hand: a build job that is never cancelled (validate, index, secret scan of the
    built files, create the release), then a promote job that runs one at a time. Tests read the
    workflow: path filters, concurrency, permissions (B2, B12, B13, Q2, Q5, Q6).
13. **Required checks.** `required-checks --show|--apply` adds the catalog checks to the default
    branch's protection through REST, for the repository owner to run once after this increment
    merges (B26). Tests with a fake runner: idempotent, keeps existing checks.

### Increment 2 — Rules against the base and between entries (Tasks 14–20)

Delivers B5, B6, B8, B10, B20, B25, B37 and B45. Depends on increment 1.

14. **Validate against the pull request's base.** `validate --base <ref>` loads the base catalog
    from Git and the changes between base and head, including renames. The validation job passes
    the base. Tests: a temporary Git repository with base and head commits.
15. **Vocabulary changes (B5, B6).** Entries are validated against the vocabulary at head, and a
    value removed while an entry at head still uses it fails, naming each entry. Tests: both
    behaviours.
16. **Ids unique and stable (B8).** Duplicate ids across both kinds name both files; a renamed
    approved entry names old and new ids. Tests: both cases.
17. **References resolve (B10), standalone technologies (B20).** Link sections and domain ids must
    resolve at head, naming the entry and the missing id. A technology choice that no pattern
    includes validates. Tests: each kind of reference.
18. **Guidance domain rules (B45).** Unknown domain, authority without contact route, and a
    removed domain still in use fail; a domain with no authority passes. Tests: each case.
19. **Templates, guidance text and the new subcommand (B25).** A template per kind under
    `catalog/templates/`, a rule that fails on guidance text left in any section, and `new` to
    copy a template with the id set. Tests: template copy fails until guidance is replaced.
20. **Negative entries need no alternative (B37), a valid pull request passes (B7), and Q1.** An
    end-to-end validate run over base and head, and a timing test for 1,000 entries. Tests: as
    named.

### Increment 3 — Who to ask, and how entries connect (Tasks 21–25)

Delivers B21, B24, B38, B39, B43 and B46. Depends on increment 2.

21. **Reverse relationships in the model (B21, B38).** Derive which patterns include each
    technology choice and which entries are alternatives to each entry. Tests: derived both ways,
    with no change to the earlier entry's file.
22. **Relationships and authorities in index records (B21, B24, B38, B39).** Records carry
    forward and reverse links, alternatives with their strength, and each domain with its authority
    and contact route. Tests: B38's record for X lists Y; B24's changed strength shows.
23. **The "Who to ask" block (B39, B46).** Generated between marked lines in each entry, from the
    domain files and the catalog's contact route. Tests: with and without an authority.
24. **Guidance domain directory (B43).** Generate `catalog/domains/README.md` listing every domain
    with its description, authority and contact route, or that none is assigned. Tests: contents.
25. **build subcommand and the generated-text check.** `build` rewrites the generated text,
    `build --check` fails naming the command, and the `catalog-generated-text` job runs it on every
    pull request. Seed content is regenerated. Tests: out of step fails, in step passes.

### Increment 4 — Search by meaning (Tasks 26–34)

Delivers B14, B15, B16, B17, B41 and B42. Depends on increment 3.

26. **Embedder interface and vector helpers (C6).** One interface, a deterministic fake embedder
    for tests, cosine similarity on L2-normalised vectors, float32 base64 encoding. Tests:
    normalisation, cosine, round trip.
27. **Local model embedder and model-fetch.** The `bge-small-en-v1.5` 8-bit embedder through
    `@huggingface/transformers` with remote download switched off, the pin file, and
    `model-fetch` that downloads and checks every file's SHA-256. Tests: hash mismatch fails;
    real-model test runs only when a model folder is supplied.
28. **Search thresholds and vector sets in the index.** `catalog/search.yml` holds thresholds per
    embedder id; the index builder writes one vector set per embedder carrying them. Tests: with
    the fake embedder.
29. **Ranking (C9 core).** Rank entries and domains together, apply the relevance threshold,
    return domains as domains (B42), and name the one to three closest domains when no entry passes
    (B41). Tests: pure functions over a small index.
30. **Fetch the latest index and cache it (B16).** Ask GitHub which release is latest, use the
    cache only when its revision matches, otherwise download; on any failure report why and never
    fall back to an older cached index. Tests with a fake runner and a temporary cache.
31. **search subcommand (B15, B17, Q7).** Plain-text results stating id, title, kind, strength in
    words, summary, domain with authority or the catalog's contact route, the link at the revision,
    and the revision searched; a plain "no entry matched" with a suggestion. Tests: output text.
32. **Reference query set and quality report (Q3).** `catalog/reference-queries.yml` and the
    `quality` subcommand measuring how many queries find the expected record in the first five.
    Tests: with the fake embedder.
33. **Publication carries the model and the quality report.** `publish-index` fetches the pinned
    model through the Actions cache, embeds, runs the real-model search test (B14, B42) and attaches
    model files, format specification and report. Tests read the workflow; the real-model test is
    added.
34. **Search in Docker and the Q4 timing test.** The Compose service carries `gh` and the cache.
    A real-model test checks the 95th percentile on 1,000 records. Tests as named.

### Increment 5 — Contribution helper and authoring skill (Tasks 35–40)

Delivers B28, B29, B30, B31 and B51. Depends on increment 4.

35. **check-urls subcommand (B29).** Confirm each cited URL responds. Tests against a local HTTP
    server.
36. **similar subcommand (B30).** Find the existing entries closest to a text, from the latest
    index. Tests with the fake embedder and a local index.
37. **Pull request description (B29).** Render the description from the changed entries: route,
    entries, citations for the reviewer, AI-Fingerprint footer. Tests: rendered text.
38. **propose subcommand (B31, B26).** On acceptance: new branch, build, validate, and only then
    commit, push and open the pull request through REST. Validation failure pushes nothing. Tests:
    temporary repository with a bare remote and a fake runner.
39. **Reviewer notice (B51).** The `notice` subcommand and `catalog-reviewer-notice` job post or
    update one comment with the instructions to reject thin positive entries. Tests: when it
    applies, and the update path.
40. **catalog-author skill (C11, B28, B29, B30).** The skill in three folders, its steps calling
    `similar`, `check-urls`, `new` and `propose`, asking for strength and `GuidanceDomain` rather
    than inventing them. Tests: the copies agree and carry the required steps.

### Increment 6 — Repository import (Tasks 41–45)

Delivers B52, B53, B54, B55, B56 and B57. Depends on increment 5.

41. **Source citation shape.** A rule that each `SourceCitation` is either an external reference
    (title and HTTPS URL) or a repository citation (repository, path, revision, and the original
    page where recorded). Tests: each shape.
42. **import-fetch subcommand (B52, B53).** Clone a named `GroupRepository` with the maintainer's
    own access into a temporary folder outside the clone, record one revision, report a missing
    repository, revision or path, and carry on with the paths that exist. Tests with local bare
    repositories.
43. **import-compare subcommand (B55, B56).** Compare each cited path's content between the cited
    revision and the current one, report changed with the differences, or unchanged with no pull
    request needed. Tests: changed, unchanged with a new revision id, missing.
44. **Publication statement (B57).** `propose` writes the statement and the maintainer's
    confirmation; the reviewer notice shows the statement and whether the confirmation is recorded.
    Tests: both.
45. **catalog-import skill (C12, B52 to B57).** The skill in three folders: read only the fetched
    folder, follow no link out, link what the catalog holds (B54), compare on re-import, confirm
    publication. Tests: the copies agree and carry the required steps.

### Increment 7 — Refinements (Tasks 46–54)

Delivers B9, B18, B23, B27, B32, B44, B47, B58 and B59. Depends on increment 6.

46. **Approved entries are not deleted (B9).** Tests: deletion fails with the explanation.
47. **Stale authority warning (B44).** Tests: older than 180 days warns, the check passes.
48. **Authority gaps in the directory (B47).** Tests: counts per domain with no authority.
49. **Sources in full in the index (B59).** Tests: every citation field reaches the record.
50. **Search filters (B18).** `--strength` and `--tag`. Tests: only matching entries return.
51. **Tie margin (B23).** Tests: `Preferred` listed first within the margin.
52. **Duplicate threshold (B32).** `similar` flags a likely duplicate, and the authoring skill
    offers a change instead. Tests: at and below the threshold.
53. **Unreadable content (B58).** `import-fetch` lists images, attachments and unconverted content;
    `propose` lists them in the description; the import skill makes no claim that depends on them.
    Tests: listing and description.
54. **Local validate reports every required check (B27).** By default `validate` runs the rules,
    the generated-text check and, when gitleaks is installed, the secret scan, each under its own
    heading, and says when it skipped the scan. Tests: headings and the skipped message.
