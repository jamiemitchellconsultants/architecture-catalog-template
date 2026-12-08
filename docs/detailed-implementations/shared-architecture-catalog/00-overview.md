# 00 — Shared architecture catalog: detailed implementation overview

[Superpowers plan](../../superpowers/plans/shared-architecture-catalog/plan.md) · [Ontology](../../ontology.md) ·
[Behaviours](../../features/shared-architecture-catalog/02-behaviours.md) ·
[Architecture](../../features/shared-architecture-catalog/03-architecture.md)

This is the detailed expansion of the superpowers plan for feature
[#1](https://github.com/jamiemitchellconsultants/architecture-catalog/issues/1). It is written for a
small local model (opencode + superpowers + qwen3.6 27b q6) to execute task by task, without
re-deriving any design decision. Read this file in full before starting any increment. Then read
the increment file you are executing in full. Do not read ahead.

## How to execute

- Work on the branch `feature/shared-architecture-catalog/dev-build`. Create it from `main` the
  first time: `git switch -c feature/shared-architecture-catalog/dev-build origin/main`.
- Execute **one increment per session**. Run its tasks in order, one at a time. Each task is
  test-first: write the failing test, run it and see it fail, write the code, run it and see it pass.
- Every task ends with its own commit and push, using the literal commands in its last step.
- Before each commit, run the full test suite and the ontology check (each task's second-last
  step shows them). Both must pass.
- When an increment's last task is pushed and CI is green, post the handoff the increment file
  names, then **stop** (pencils down). The next session starts at the next increment.
- If a step cannot be done as written, stop and raise it. Do not invent a different design.

## Increments

| File | Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- | --- |
| [01](01-walking-skeleton.md) | Walking skeleton: validate and publish | B1, B2, B4, B7, B11, B12, B13, B19, B26, B48, B49, B50 | Q1, Q2, Q5, Q6, Q7 | 1–13 |
| [02](02-rules-against-base.md) | Rules against the base and between entries | B5, B6, B8, B10, B20, B25, B37, B45 | Q1, Q7 | 14–20 |
| [03](03-who-to-ask-and-connections.md) | Who to ask, and how entries connect | B21, B24, B38, B39, B43, B46 | Q6, Q7 | 21–25 |
| [04](04-search-by-meaning.md) | Search by meaning | B14, B15, B16, B17, B41, B42 | Q3, Q4, Q5, Q7 | 26–34 |
| [05](05-contribution-and-authoring.md) | Contribution helper and authoring skill | B28, B29, B30, B31, B51 | Q5, Q9 | 35–40 |
| [06](06-repository-import.md) | Repository import | B52, B53, B54, B55, B56, B57 | Q5, Q9 | 41–45 |
| [07](07-refinements.md) | Refinements (P2) | B9, B18, B23, B27, B32, B44, B47, B58, B59 | Q1, Q3, Q4, Q7 | 46–54 |

Every live behaviour id appears in exactly one row. The superpowers plan explains why B4, B50 and
B56 sit earlier than their priority alone would put them.

After increment 1 merges, the **repository owner** (not the executing agent, which has no admin
rights) runs `node scripts/catalog.mjs required-checks --apply` once, from a clone with their own
`gh` sign-in. After increment 3 merges they run it again, because increment 3 adds the
generated-text job. Each of those two increments' handoffs says so.

## Shared contract

Every increment builds on these names and shapes. Later increments add to them and never rename
them. Code fragments below are JavaScript (ES modules, Node.js 24) with JSDoc, the format
AGENTS.md sets for this language.

### Repository layout added by this feature

```
package.json                      toolkit package, scripts "test" and "catalog"
package-lock.json
Dockerfile, compose.yaml          Docker Compose service "catalog" (C15)
docker/entrypoint.sh
.github/actions/install-gitleaks/action.yml
.github/workflows/catalog-check.yml   (C13)
.github/workflows/publish-index.yml   (C14)
catalog/                          catalog content (C1)
  catalog.yml                     name and contactRoute
  applicability-vocabulary.yml    the ApplicabilityVocabulary
  search.yml                      thresholds per embedder id (increment 4)
  reference-queries.yml           Q3 reference query set (increment 4)
  domains/<id>.md                 one GuidanceDomain per file
  domains/README.md               generated directory (increment 3)
  patterns/<id>.md                ArchitecturePattern entries
  technologies/<id>.md            TechnologyChoice entries
  templates/pattern.md, templates/technology.md  (increment 2)
docs/semantic-index-format.md     index format specification (C8)
schemas/semantic-index.v1.schema.json
scripts/catalog.mjs               the one command
scripts/catalog/                  the library (C2 to C10)
  cli.mjs                         dispatcher, exit codes, io
  commands/registry.mjs           subcommand name → module loader
  commands/<name>.mjs             one file per subcommand
  types.mjs                       shared JSDoc type definitions
  findings.mjs                    the Finding shape and helpers
  report.mjs                      plain-text and GitHub-annotation output
  markdown.mjs                    document parser (C2)
  paths.mjs                       layout constants
  model.mjs                       catalog model (C2)
  sources.mjs                     working-tree and Git content sources
  validate.mjs                    rule runner (C3)
  rules/<name>.mjs                one file per rule group
  generate.mjs                    generated text (C4, increment 3)
  index-builder.mjs               SemanticIndex builder (C7)
  embedders/                      embedder interface and implementations (C6, increment 4)
  search.mjs                      ranking and output (C9, increment 4)
  github.mjs                      the one gh api runner
  publish.mjs                     release helpers (C14)
  git.mjs                         git helpers
  test-support.mjs                shared test helpers (not a test file)
  *.test.mjs                      tests, next to the module they test
.claude/skills/catalog-author/, .agents/skills/catalog-author/, .kiro/skills/catalog-author/  (increment 5)
.claude/skills/catalog-import/, .agents/skills/catalog-import/, .kiro/skills/catalog-import/  (increment 6)
```

### Commands and conventions

- Run all tests: `npm test`, which is `node --test "scripts/**/*.test.mjs"`. Run one file:
  `node --test scripts/catalog/<name>.test.mjs`.
- Every subcommand module in `scripts/catalog/commands/` exports `summary` (one line for the help
  text) and `run(argv, io)`, which returns a promise of an exit code. It parses its own options with
  `parseArgs` from `node:util`, with `strict: true` and `allowPositionals` only where it takes
  positionals.
- Exit codes: `EXIT.OK` (0) all is well, `EXIT.FAILED` (2) a check failed, `EXIT.ERROR` (1) usage or
  I/O error.
- Subcommands never write to `process.stdout` directly. They write through `io.stdout(text)` and
  `io.stderr(text)`, each call one or more whole lines ending in `\n`. They read files relative to
  `io.cwd`, and the environment from `io.env`. They reach GitHub only through `io.github`, made by
  `makeGitHub(runner)` from `scripts/catalog/github.mjs`, and git only through
  `scripts/catalog/git.mjs`.
- Tests never touch the network or the real GitHub. They pass a fake runner to `makeGitHub`.
- Every frontmatter key, section heading and enum value below is exact. Do not translate, pluralise
  or abbreviate them.

### Catalog content formats

An **entry** (`catalog/patterns/<id>.md` or `catalog/technologies/<id>.md`):

```md
---
id: circuit-breaker
kind: ArchitecturePattern
title: Circuit breaker
strength: Preferred
domains:
  - integration
owner: Integration platform team
applicability:
  - dimension: workload-type
    value: online
category: PlatformService
sources:
  - title: Circuit Breaker pattern, Azure Architecture Center
    url: https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
  - repository: example-org/payments-knowledge
    path: pages/resilience.md
    revision: 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f
    confluencePageId: "123456"
    confluenceVersion: 7
---

<!-- catalog:generated:who-to-ask:start -->
(generated from increment 3 on; empty before)
<!-- catalog:generated:who-to-ask:end -->

## Description

Prose for the developer.

## Agent considerations

- One element an agentic tool working on a developer's behalf can consume.
- Another.

## When to use

## When not to use

## Problem

## Context

## Solution

## Trade-offs

## Role

## Reason

## Included technology choices

- [Resilience library](../technologies/resilience-library.md)

## Related patterns

- [Retry with backoff](../patterns/retry-with-backoff.md)

## Alternative to

- [Legacy ESB](../technologies/legacy-esb.md)
```

- `id` is lowercase letters, digits and hyphens, starting with a letter: `/^[a-z][a-z0-9-]*$/`. It
  equals the file name without `.md`.
- `kind` is `ArchitecturePattern` in `catalog/patterns/` and `TechnologyChoice` in
  `catalog/technologies/`.
- `strength` is one of `Preferred`, `Permitted`, `Discouraged`, `Prohibited`. Positive is
  `Preferred` or `Permitted`. Negative is `Discouraged` or `Prohibited`.
- `category` (technology choices only, optional) is one of `SaasApplication`, `TechnicalTooling`,
  `PlatformService`, `SoftwareComponent`.
- `domains` is a non-empty list of domain ids. `owner` is optional free text.
- `applicability` is an optional list of `{dimension, value}` pairs from the vocabulary.
- `sources` is an optional list of `SourceCitation`s. An external one has `title` and `url`. A
  repository one has `repository`, `path`, `revision`, and optionally `title`, `confluencePageId`
  and `confluenceVersion`.
- Section headings are exactly: "Description", "Agent considerations", "When to use",
  "When not to use", "Problem", "Context", "Solution", "Trade-offs", "Role", "Reason",
  "Included technology choices", "Related patterns", "Alternative to". A negative entry needs
  "Reason". A positive entry needs "Description" and "Agent considerations" with at least one bullet.
- Link sections hold bullets of Markdown links. The linked id is the file name of the link
  target, and the kind is its folder (`patterns` or `technologies`).
- Template guidance text is any body line starting with `> Guidance:`, or any frontmatter string
  value that starts with `<` and ends with `>`.

A **domain** (`catalog/domains/<id>.md`). Its fields are all in frontmatter; a body is optional.
`catalog/domains/README.md` is the generated directory, never a domain.

```md
---
id: integration
name: Integration
description: How applications exchange data and events with each other and with partners.
authority: Integration design authority
contactRoute: "#integration-design-authority on Slack"
lastConfirmed: 2026-11-30
---
```

`authority`, `contactRoute` and `lastConfirmed` (an ISO date) are optional, but a domain that names
an `authority` must name a `contactRoute`.

**`catalog/catalog.yml`**:

```yaml
name: Architecture catalog
contactRoute: Raise an issue in the architecture-catalog repository
```

**`catalog/applicability-vocabulary.yml`**:

```yaml
dimensions:
  workload-type:
    description: The kind of workload the guidance applies to.
    values:
      - online
      - batch
```

**`catalog/search.yml`** (increment 4):

```yaml
embedders:
  bge-small-en-v1.5-q8:
    relevanceThreshold: 0.55
    tieMargin: 0.02
    duplicateThreshold: 0.9
```

### Core data shapes

```js
/**
 * One problem found by a validation rule. Every finding names the file, the item and what is expected.
 * @typedef {object} Finding
 * @property {"error"|"warning"} severity  Errors fail the check; warnings are reported and pass.
 * @property {string} rule      Id of the rule that raised it, for example "required-content".
 * @property {string} file      Repository-relative path of the file concerned.
 * @property {string} item      The field, section or value concerned, for example "strength".
 * @property {string} message   What is wrong and what is expected, as one sentence.
 */

/**
 * One parsed Markdown document.
 * @typedef {object} ParsedDocument
 * @property {Record<string, unknown>} frontmatter  Parsed YAML frontmatter; {} when there is none.
 * @property {string} body       Everything after the closing frontmatter line.
 * @property {Section[]} sections  Level-2 sections in file order.
 * @property {string|null} error  Why the document could not be parsed, or null.
 */

/**
 * One level-2 section of a document.
 * @typedef {object} Section
 * @property {string} heading  Heading text without the leading "## ".
 * @property {string} text     Section content, trimmed, without the heading line.
 * @property {string[]} items  Top-level bullet items ("- " or "* "), trimmed, without the marker.
 */

/**
 * One catalog entry file.
 * @typedef {object} EntryFile
 * @property {string} path   Repository-relative path, for example "catalog/patterns/circuit-breaker.md".
 * @property {string} id     Derived from the file name.
 * @property {"ArchitecturePattern"|"TechnologyChoice"} kind  Derived from the folder.
 * @property {ParsedDocument} doc  The parsed file.
 * @property {{includedChoices: string[], relatedPatterns: string[], alternativeTo: string[]}} links
 *   Ids named in the three link sections, in file order.
 */

/**
 * One guidance domain file.
 * @typedef {object} DomainFile
 * @property {string} path  Repository-relative path.
 * @property {string} id    Derived from the file name.
 * @property {ParsedDocument} doc  The parsed file.
 */

/**
 * The whole catalog at one point: a working tree or a Git revision.
 * @typedef {object} Catalog
 * @property {EntryFile[]} entries        Every entry, sorted by path.
 * @property {DomainFile[]} domains       Every domain, sorted by path.
 * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
 * @property {{name?: string, contactRoute?: string}} settings  catalog/catalog.yml, or {}.
 * @property {Record<string, unknown>|null} search  catalog/search.yml, or null (increment 4).
 * @property {string[]} files             Every path under catalog/, sorted.
 * @property {Finding[]} problems         Files that could not be read or are out of place.
 */

/**
 * Everything a validation rule needs.
 * @typedef {object} RuleContext
 * @property {Catalog} head        The catalog being validated.
 * @property {Catalog|null} base   The pull request's base, or null when validating without one.
 * @property {Change[]} changes    Changed paths under catalog/ between base and head ([] without a base).
 * @property {Date} now            The current time, injected so tests are repeatable.
 */

/**
 * One changed path between base and head, from `git diff --name-status -M`.
 * @typedef {object} Change
 * @property {"A"|"M"|"D"|"R"} status  Added, modified, deleted or renamed.
 * @property {string} path      The path at head (for D, the deleted path).
 * @property {string|null} oldPath  For R, the path at base; otherwise null.
 */

/**
 * The io every subcommand receives.
 * @typedef {object} Io
 * @property {(text: string) => void} stdout  Writes whole lines to standard output.
 * @property {(text: string) => void} stderr  Writes whole lines to standard error.
 * @property {string} cwd                     Repository root the command works in.
 * @property {Record<string, string|undefined>} env  Environment variables.
 * @property {import("./github.mjs").GitHub} github  REST access to GitHub.
 */
```

### SemanticIndex records

The format is specified in Task 8. In short, an index is:

```js
/**
 * @typedef {object} SemanticIndexFile
 * @property {string} formatVersion    "1.0.0" for this feature.
 * @property {string} catalogRevision  Full 40-character commit of the CatalogRevision.
 * @property {string} repository       "owner/name" of the catalog's repository.
 * @property {string} generatedAt      ISO 8601 time the index was built.
 * @property {{name: string, contactRoute: string}} catalog  From catalog/catalog.yml.
 * @property {(EntryRecord|DomainRecord)[]} records  Entries then domains, each sorted by id.
 * @property {VectorSet[]} vectorSets  [] until increment 4.
 */

/**
 * @typedef {object} EntryRecord
 * @property {"entry"} type
 * @property {string} key    "entry:<id>".
 * @property {string} id
 * @property {"ArchitecturePattern"|"TechnologyChoice"} kind
 * @property {string} title
 * @property {"Preferred"|"Permitted"|"Discouraged"|"Prohibited"} strength
 * @property {string} summary  First sentence of Description, else of Reason, at most 200 characters.
 * @property {string} path     Repository-relative path of the entry file.
 * @property {string} link     https://github.com/<repository>/blob/<catalogRevision>/<path>
 * @property {DomainRef[]} domains
 * @property {string|null} owner
 * @property {{dimension: string, value: string}[]} applicability
 * @property {string|null} category
 * @property {string[]} agentConsiderations  One item per bullet (B50).
 * @property {string[]} includedChoices   Ids (patterns only, else []).
 * @property {string[]} relatedPatterns   Ids (patterns only, else []).
 * @property {string[]} alternativeTo     Ids this entry records it is an alternative to.
 * @property {string[]} includedBy        Derived: ids of patterns that include this entry (increment 3; [] before).
 * @property {{id: string, strength: string}[]} alternatives  Derived: entries that are alternatives to this one (increment 3; [] before).
 * @property {object[]} sources           SourceCitations in full (increment 7 fills every field; increment 1 copies them as written).
 */

/**
 * @typedef {object} DomainRef
 * @property {string} id
 * @property {string} name
 * @property {string|null} authority     null when no authority is assigned yet.
 * @property {string|null} contactRoute  null when no authority is assigned yet.
 */

/**
 * @typedef {object} DomainRecord
 * @property {"domain"} type
 * @property {string} key   "domain:<id>".
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {string|null} authority
 * @property {string|null} contactRoute
 * @property {string|null} lastConfirmed
 * @property {number} entryCount  Number of entries that belong to the domain.
 * @property {string} path
 * @property {string} link
 */

/**
 * @typedef {object} VectorSet
 * @property {string} id            Embedder id, for example "bge-small-en-v1.5-q8".
 * @property {string} model         Model name, for example "Xenova/bge-small-en-v1.5".
 * @property {string} modelRevision Pinned model revision.
 * @property {string} modelSha256   SHA-256 of the model weights file.
 * @property {number} dimensions
 * @property {"cosine"} metric
 * @property {string} queryPrefix   Prepended to a query before embedding ("" for none).
 * @property {{relevance: number, tieMargin: number, duplicate: number}} thresholds
 * @property {{key: string, vector: string}[]} vectors  One per record; vector is base64 of little-endian float32.
 */
```

### Release and asset names

- Release tag `index-<first 7 characters of the commit>`, name `Catalog index <short commit>`,
  `target_commitish` the full commit, body starting `Catalog revision: <full commit>`.
- Assets: `semantic-index.json`, `semantic-index-format.md`, `semantic-index.v1.schema.json`,
  from increment 4 `quality-report.md` and the model files as `model__<path with / as __>`, for
  example `model__onnx__model_quantized.onnx`.

### Job names that become required checks

| Job (and check name) | Workflow | Added in |
| --- | --- | --- |
| `catalog-validation` | catalog-check | Task 11 |
| `catalog-secret-scan` | catalog-check | Task 11 |
| `catalog-generated-text` | catalog-check | Task 25 |

`catalog-reviewer-notice` (Task 39) is not required: it posts a comment and has nothing to fail on.
