---
feature: 54
slug: catalog-contract-snapshot
phase: architect
sources: [01-vision.md, 02-behaviours.md]
---

# Catalog contract snapshot architecture

This feature adds two components and changes several existing ones. Nothing new is deployed: the snapshot is one more asset on the release the publication workflow already creates, and the contract check is one more step in jobs that already run. The structure of the [shared architecture catalog](../shared-architecture-catalog/03-architecture.md) and its ADRs 0001 to 0006 still hold. Component numbers continue from that feature's C1 to C15. Domain terms follow [the ontology](../../ontology.md). Behaviour and quality attribute ids are those in [02-behaviours.md](02-behaviours.md).

The core of the design: the `CatalogSnapshot` is a pure transform of a `SemanticIndex`. The index gains the two values the snapshot needs that it does not carry today: the `ApplicabilityVocabulary` and each `GuidanceDomain`'s concerns. The snapshot then holds nothing the index does not, and the two always agree, because one is computed from the other ([ADR 0007](../../adr/0007-snapshot-as-a-transform-of-the-semantic-index.md)). The contract check runs inside the existing catalog-validation check on every pull request, and in the publication before any release is created. A release that cannot be completed with both files is deleted, so every release carries both at its own revision, and promote checks this again before marking one latest. Each run resolves the contract's major tag to one commit of the check and reports that commit ([ADR 0009](../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md), which supersedes ADR 0008). Every sort whose output is published, generated or compared uses one ordinal order (C18).

## Components

New components:

| # | Component | Responsibility | Serves |
| --- | --- | --- | --- |
| C16 | Snapshot builder | A pure function from a `SemanticIndex` to a `CatalogSnapshot`, in `scripts/catalog/snapshot.mjs`, with a `snapshot` subcommand on C5. It works from either a built index file (`--index`) or a revision (`--revision`). Given a revision, it builds the index records in memory with no embedder, so it needs no model. The header comes from the index's catalog block: `contractVersion` `1.0.0`, `name`, `revision`, `contact`, and `vocabulary`, mapped from each dimension to its values in file order. There is one entry per entry record, in the index's id order, and no domain records. `kind` maps from `ArchitecturePattern` to "pattern" and from `TechnologyChoice` to "technology". `strength` is lower-cased. `summary` and `link` come from the record as they are. `applicability` becomes "dimension:value" strings. `concerns` are the concerns of each of the entry's domains, in domain order, each listed once. `domain` is the first domain, with no authority when none is assigned, and the catalog's contact route as a fallback. `alternatives` are the ids from the record's derived alternatives. `agentConsiderations` and `sources` come from the record. An empty optional list, and `status`, `sunset` and the relationship fields, are left out. Fields are written in one fixed order with a fixed layout, and the file carries no time. The builder refuses more than 1,000 entries or more than 5 MB, naming the limit and the actual size. All contract constants sit in one module, `scripts/catalog/contract.mjs`: the contract version, the check's package and tag, the `CatalogConcern` values and the two limits. | B2, B4, B5, B11, B13, B15–B20, Q1, Q3, Q4 |
| C17 | Contract check runner | A `contract-check <file>` subcommand on C5 that first resolves the major tag from `scripts/catalog/contract.mjs` (`catalog-contract-v1`) to the commit it points at, with `git ls-remote` on the public pencils-down repository and no token. It then runs the `CatalogContract`'s npx check at that commit, so one run cannot fetch two versions. It reports the commit first ("contract check: pencils-down@<commit> (catalog-contract-v1)"). It passes the check's lines through, as GitHub annotations under `--format github`, keeps warnings visible, and returns 0 only when the check exits 0. Exit 2, exit 1, and a failed or timed-out download of the check all fail it, and each cause is named. | B6–B9, U17 |
| C18 | Common sort order | One comparator, in `scripts/catalog/order.mjs`: ordinal order by UTF-16 code unit, which does not depend on the machine's locale. It replaces `localeCompare` in every sort whose output is published, generated or compared, which covers the index records (`index-builder.mjs`), the generated domain directory and generated files (`generate.mjs`), the derived relationships (`model.mjs`), findings (`findings.mjs`), changed paths (`changes.mjs`) and the import's file list (`import-fetch.mjs`), as well as the new snapshot. It applies to existing code as well as new code. Any generated text whose order changes is rebuilt in the same pull request. | B15, Q1 |

Changed components:

| # | Component | Change | Serves |
| --- | --- | --- | --- |
| C1 | Catalog content | Each `GuidanceDomain` file gains an optional `concerns` list in its frontmatter, seeded with `identity` and `access` for `identity-and-access`, and `integration` for `integration`. `catalog.yml` already holds the name and the contact route that the snapshot header uses. | B12, B14 |
| C2 | Catalog model | `GuidanceStrength` gains `Required`. The set of positive strengths, kept in one place, becomes `Required`, `Preferred` and `Permitted`. The model reads a domain's `concerns`. | B21, B22 |
| C3 | Catalog validator | Accepts `Required`, and rejects any other strength with the message B21 gives. Applies the positive-entry rules to `Required`. Validates a domain's `concerns` against the `CatalogConcern` values in `scripts/catalog/contract.mjs`, naming the file, the field and the allowed values. An absent list is valid. | B12, B21, B22 |
| C5 | Catalog command | Adds the `snapshot` and `contract-check` subcommands. The rules part of `validate` (`--only rules`, which is what catalog-validation runs) builds the snapshot from the revision under check and runs C17 on it, so the local result matches the pull request's. The check needs GitHub to be reachable, and validate does not plan for working offline. | B7, B9 |
| C7 | Index builder | Writes `formatVersion` `1.1.0`. The index's catalog block gains `vocabulary`, the whole `ApplicabilityVocabulary` with each dimension's description and values in file order. Each domain record gains `concerns`. Both are optional in the schema and are always written from 1.1.0 on. Strength `Required` passes through. | B4, B13, B23, Q4 |
| C8 | Index format specification | `schemas/semantic-index.v1.schema.json` adds `Required` to the strength list, and adds the optional catalog `vocabulary` and domain `concerns`. `docs/semantic-index-format.md` describes 1.1.0. It also adds the rule that readers tolerate an unknown strength, as they already tolerate unknown fields, and a section saying that the release also carries `catalog-snapshot.json`, which contract version it meets, where that contract is published, and that both files name the same `CatalogRevision`. The schema keeps its v1 name, because the change is minor. | B10, B23, Q5 |
| C9 | Reference search | Ranks `Required` above `Preferred` on a tie, extending "stronger guidance first". Accepts `Required` as a strength filter. Shows "strength: Required", and "(Required)" against an alternative. Reads a 1.0.0 or a 1.1.0 index. | B24, Q5 |
| C11, C12 | Authoring and import skills | Their instructions say to propose `Required` only when the maintainer or the cited source states a mandate, and to quote that statement in the pull request description that C10 writes. | B25 |
| C13 | Pull request check | catalog-validation gains the contract check through C5's rules (above). It builds the snapshot at the pull request's head commit. The required check names are unchanged. The reviewer notice counts `Required` among positive entries, because it uses C2's positive set. | B7, B8, B22 |
| C14 | Index publication | After building the index, the build job runs `snapshot --index dist/semantic-index.json --out dist/catalog-snapshot.json`, then `contract-check` on the result, and only then the secret scan over `dist` (which now includes the snapshot) and the release. `publish create` refuses to run unless the index's `catalogRevision`, the snapshot's `revision` and `--revision` are the same commit. If creating the release or uploading any file fails, it deletes the release and its `index-<short>` tag before failing. A cleanup step, run only when the job fails or is cancelled (`publish discard --revision`), does the same for a run that died before it could clean up. Neither touches a release that is already marked latest, and `publish create` refuses to refresh such a release, so a re-run can never strip a file from what readers see. The release description names the contract check commit that passed. `publish promote` refuses to mark a release latest unless it carries both `semantic-index.json` and `catalog-snapshot.json`. The publication's own validate step leaves the contract check out, so the snapshot that is checked is the one that is released, and the check runs once. | B1, B5, B6, B8, B9, Q2, Q4, Q6 |
| C15 | Local runtime | Unchanged for Node.js. The Docker image points npm's cache at the existing cache volume (`npm_config_cache=/cache/npm`), so the npx check is downloaded once per check commit, not once per run. The container needs the same GitHub access the host has. | B9 |

## Structure

```mermaid
flowchart LR
  subgraph build["Toolkit (CI, laptop or Docker)"]
    model["C2 Catalog model<br/>(+ Required, domain concerns)"]
    val["C3 Validator"]
    idx["C7 Index builder<br/>format 1.1.0"]
    snap["C16 Snapshot builder"]
    chk["C17 Contract check runner"]
  end
  content[("C1 Catalog content<br/>entries, domains + concerns,<br/>vocabulary, catalog.yml")]
  pd(("CatalogContract<br/>pencils-down@catalog-contract-v1<br/>npx check"))
  subgraph gh["GitHub: this repository"]
    pr["C13 catalog-validation"]
    pub["C14 publish-index"]
    rel[("Release index-‹short›:<br/>semantic-index.json<br/>catalog-snapshot.json<br/>format spec, model, report")]
  end
  consumer(("Contract readers,<br/>such as Pencils Down 1.1.0"))

  content --> model --> val
  model --> idx -- "records (no vectors on PR / local)" --> snap
  idx -- "dist/semantic-index.json" --> snap
  snap -- "catalog-snapshot.json" --> chk
  chk -- "npx, public GitHub" --> pd
  pr --> val
  pr --> chk
  pub --> idx
  pub --> chk
  pub -- "only if both pass and revisions agree" --> rel
  rel -- "GitHub releases API, reader's own token" --> consumer
```

How the parts connect:

- **One transform, two inputs.** The snapshot builder only ever reads index-shaped data. Publication feeds it the index file it is about to release, so the released snapshot is computed from the released index (B5, Q4, Q6). A pull request and a laptop feed it the records `buildIndex` returns with no embedders, built from the same code at the same revision, so they get the same snapshot without loading the model (B9, Q2). The vectors never reach the snapshot, so its bytes do not depend on them.
- **The index carries what the snapshot needs.** The vocabulary and the domain concerns are added to the index as optional 1.1.0 fields. The snapshot therefore holds no value the index lacks, apart from the contract's field names and the lower-cased strengths (Q4), and an index reader gets the vocabulary too ([ADR 0007](../../adr/0007-snapshot-as-a-transform-of-the-semantic-index.md)).
- **Contract constants in one place.** The contract version, the check's package and tag, the `CatalogConcern` list and the limits are in `scripts/catalog/contract.mjs`. A later move to a new major (U21) changes that file and the builder, and nothing else.
- **The check runs before anything is released, and no release is left incomplete.** The build job creates no release until the snapshot passes. It creates the release as it does today, not marked latest. If any upload fails, it deletes that release and its tag, and a cleanup step catches a run that dies partway through. Promote marks a release latest only after checking that it carries both files. A failed run therefore leaves no release for its revision and never changes which release is latest (B1, B6, Q6, [ADR 0009](../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md)).
- **Results name the check they came from.** The check floats on the major tag, so a fix released by pencils-down can change the result for an unchanged catalog between two runs. Each run reports the commit of the check it ran, so two results compare like for like. B9's "same check result" holds at the same check commit ([ADR 0009](../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md)).
- **One sort order everywhere.** Sorting by id means ordinal order by UTF-16 code unit (C18), on every machine, for the snapshot and for everything the toolkit already sorts (Q1, B15).
- **Data stores.** No new store. The snapshot is a derived release asset, like the index, and can be rebuilt from any commit with the `snapshot` subcommand.

## Deployment and runtime

The deployment is unchanged: GitHub and laptops only, with no AWS resources and no sign-in of the catalog's own (ADR 0001, from the shared architecture catalog feature). Scanning the behaviours and quality attributes for infrastructure needs:

- **Who signs in.** No change. Readers use their own GitHub access. A contract reader such as Pencils Down uses a token that can read this repository (B3, U16).
- **Stored files.** One more release asset, of about 1 KB per entry, well under the contract's 5 MB limit at 1,000 entries.
- **Outgoing messages.** None.
- **Scheduled or background work.** None new. The existing publication workflow does the work.
- **External systems.** The `CatalogContract`'s check, fetched by npx from the public pencils-down repository at the tag `catalog-contract-v1`. It has no dependencies of its own and needs no token. The catalog reads nothing else from Pencils Down, and Pencils Down reads only the release.
- **Phones, offline use and app stores.** Not applicable. Offline use is not planned or tested: maintainers manage their own connectivity, as you said.
- **Who must reach it.** No change: anyone with read access to the repository.
- **Quality attributes.** Q2's time budget holds, because the snapshot needs no model and the check is a small download that the npm cache keeps between runs. The Q3 limits are enforced by C16 itself, because the contract check does not enforce them: in contract 1.0.0, only the reader does. Q4's secret scan already covers everything in `dist`. Availability is GitHub's, as before.

### Environments

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | A clone, with Node.js 24 LTS or the `catalog` Compose service. `npm run catalog -- snapshot --revision <ref>` and `npm run catalog -- contract-check <file>`, or `validate`, which runs both. | The maintainer, with their own network access to GitHub. |
| CI | GitHub-hosted Ubuntu runners. catalog-validation (required, 5-minute limit) builds and checks the snapshot at the pull request's head commit. The publish-index build job builds, checks and releases it. | Maintainers see results on the pull request and the commit. |
| Published | The `index-<short commit>` release, marked latest by promote, carrying `semantic-index.json` and `catalog-snapshot.json` at the same `CatalogRevision`. | Anyone with read access to the repository, and any contract reader they configure with a token (B3). |

### Adapters

| Concern | Local | CI | Published |
| --- | --- | --- | --- |
| Snapshot source | Index records built in memory at `--revision`, or a given index file | Pull request: records at the head commit. Publication: `dist/semantic-index.json` | `catalog-snapshot.json` release asset |
| Contract check | `npx` from `github:jamiemitchellconsultants/pencils-down#catalog-contract-v1`, using the user's npm cache (Docker: `/cache/npm`) | Same, using the runner's npm cache, which `setup-node` restores | Not applicable |
| Contract constants | `scripts/catalog/contract.mjs` | Same | Not applicable |
| Index format | 1.1.0, schema `semantic-index.v1.schema.json` | Same | Attached to the release, as today |
| GitHub API | `gh api` with the user's own sign-in | `gh api` with `GITHUB_TOKEN` (`contents: write` in the build and promote jobs, as today) | A reader's own token, through the releases API |
| Identity | The person's GitHub account | `GITHUB_TOKEN`. The npx fetch needs none, because the repository is public. | Unchanged |

### Architect's calls

These are decided so that planning can start. Each can be overturned in review.

- **The snapshot is computed from the index, not from the catalog files.** Both files then agree by construction, so the "same values" behaviours (B5, Q4, Q6) cannot drift apart ([ADR 0007](../../adr/0007-snapshot-as-a-transform-of-the-semantic-index.md)).
- **The index carries the vocabulary and the domain concerns from 1.1.0.** That is the only way the snapshot can hold nothing the index lacks (Q4). Both fields are optional additions, so 1.0.0 readers are unaffected (U5).
- **Pull requests and laptops build the snapshot without the search model.** They use the index records alone, which keeps the pull request inside its 90-second budget (Q2) and makes local runs quick.
- **The contract check is part of catalog-validation, not a check of its own,** as you chose. Branch protection does not change. When it fails, an agent asked to diagnose the failure reads the annotations, which name the entry and the field.
- **No offline handling.** If GitHub cannot be reached, the check fails and says why. Validate does not skip it.
- **The npx check is pinned to the contract's major tag, not added to `package.json`.** A lockfile would pin one commit and miss the compatible fixes that U17 wants to arrive by themselves. The cost is that a fix can change a result with no change here. Each run therefore resolves the tag to one commit and reports it ([ADR 0009](../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md)).
- **The catalog enforces the 1,000-entry and 5 MB limits itself.** The contract's check does not test them, and Q3 wants the catalog to fail before readers refuse the file.
- **A partial release is deleted, not just kept from being latest.** GitHub cannot create a release and upload its files in one atomic step, so the build job deletes a release it could not complete. Promote's two-file check stays as a second guard.
- **Ordinal order, not locale order.** `localeCompare` can order the same ids differently on different machines. Code-unit order is the same everywhere, so Q1's byte-identical rule holds across laptops and runners. It applies to the toolkit's existing sorts too, so every published or generated file follows one rule.
- **The concern list is copied from contract 1.0.0 into `contract.mjs`.** It changes only with the contract's version, and the ontology's `CatalogConcern` lists the same values.
- **The positive-strength set lives in one place,** in the model. The validator, the reviewer notice and the skills' tests all read it, so `Required` cannot be missed in one of them.
- **No new Terraform, secrets or infrastructure.** Nothing beyond what ADR 0001 already sets out.

## Traceability

| Id | Served by |
| --- | --- |
| B1 | C14: the snapshot is added to the existing `index-<short>` release; a release that cannot carry both files is deleted; promote's latest rule is unchanged apart from the two-file guard |
| B2 | C16 header mapping from the index catalog block (C7) |
| B3 | C14 release; C16 contract shape; checked in acceptance with Pencils Down 1.1.0 (user phase) |
| B4 | C7 `vocabulary` in the index; C16 vocabulary mapping |
| B5 | C16 built from the released index file in C14; `publish create` revision check |
| B6 | C17 in C14 before release creation; C14 deletes a release it could not complete; promote's two-file guard |
| B7 | C5 validate rules running C16 and C17; C13 catalog-validation |
| B8 | C17 shows warnings and returns 0; C14 continues |
| B9 | C5 `snapshot` and `contract-check` subcommands; C17 reports the check commit, so results are compared at the same commit; C15 |
| B10 | C8 format document section on the snapshot |
| B11 | C16 maps only existing index fields; C1 entries unchanged |
| B12 | C1 domain `concerns`; C3 concern rule |
| B13 | C7 domain record `concerns`; C16 concern inheritance |
| B14 | C1 seed values for the two domains |
| B15 | C16: one entry per entry record, none per domain record, in C18 order |
| B16 | C16 field mapping (kind, strength, summary, link, applicability) |
| B17 | C2 strength list; C16 lower-casing |
| B18 | C16 first-domain mapping with the contact fallback |
| B19 | C16 alternatives, agent considerations and sources; empty lists left out |
| B20 | C16 leaves out status, sunset and the relationship fields |
| B21 | C2 strength list; C3 message |
| B22 | C2 positive set; C3 positive rules; C13 reviewer notice |
| B23 | C7 format 1.1.0; C8 schema and reader rule |
| B24 | C9 ranking, filter and display |
| B25 | C11, C12 skill instructions; C10 description |
| Q1 | C16 fixed field order and layout, no time; C18 ordinal order |
| Q2 | C16 without the model on pull requests; npm cache for C17 |
| Q3 | C16 limit check |
| Q4 | ADR 0007: the snapshot comes from the index; C14 secret scan over `dist` |
| Q5 | C8 additive schema change; C9 reads both versions |
| Q6 | C14 `publish create` revision check, deletion of an incomplete release, and promote guard; publication test |

## Decisions

| ADR | Decision |
| --- | --- |
| [0007](../../adr/0007-snapshot-as-a-transform-of-the-semantic-index.md) | The `CatalogSnapshot` is a pure transform of the `SemanticIndex`, which gains the vocabulary and the domain concerns as format 1.1.0. |
| [0008](../../adr/0008-contract-check-pinned-to-the-major-tag-and-gating-release.md) | Superseded by 0009. |
| [0009](../../adr/0009-contract-check-at-a-resolved-commit-and-no-partial-releases.md) | The contract check runs through npx at the commit the contract's major tag resolves to, reports that commit, and runs inside catalog-validation and before release creation. A release that cannot carry both files is deleted, and promote marks latest only a release that carries both. |

The product owner decided to add `Required`, and the analyst and user settled how it behaves (U5, U7, U8). Those decisions are behaviours, so there is no ADR for them here.
