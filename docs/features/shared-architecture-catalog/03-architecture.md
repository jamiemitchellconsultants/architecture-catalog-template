---
feature: 1
slug: shared-architecture-catalog
phase: architect
sources: [01-vision.md, 02-behaviours.md]
---

# Shared architecture catalog architecture

The catalog is a Git repository of Markdown documents plus one Node.js toolkit that validates them, builds and searches a static `SemanticIndex`, and carries out the deterministic steps of the two agent skills. Nothing runs on a server. GitHub holds the catalog, runs its checks and publishes its index, and every other part runs on a maintainer's or developer's laptop. Domain terms follow [the ontology](../../ontology.md). Behaviour and quality attribute ids are those in [02-behaviours.md](02-behaviours.md).

The architecture does not depend on where the catalog's repository sits. Read access to the catalog is read access to its repository. Who is given that access is decided outside this repository and is out of scope (U22), so nothing here builds access control of its own.

## Components

| # | Component | Responsibility | Serves |
| --- | --- | --- | --- |
| C1 | Catalog content | The approved catalog as files under `catalog/`: one Markdown file per `CatalogEntry` (`catalog/patterns/<id>.md`, `catalog/technologies/<id>.md`) with YAML frontmatter for its metadata and Markdown sections for its prose and its links to other entries; one file per `GuidanceDomain` (`catalog/domains/<id>.md`); the `ApplicabilityVocabulary` (`catalog/applicability-vocabulary.yml`); the catalog's own settings, including its contact route (`catalog/catalog.yml`); a template per kind (`catalog/templates/`); the search settings (`catalog/search.yml`); and the reference query set (`catalog/reference-queries.yml`). The default branch is the approved catalog. | B1, B2, B9, B20, B21, B24, B25, B37, B38, B43, B46, B47, B59, Q7 |
| C2 | Catalog model | A library that reads C1 into an in-memory catalog: it parses frontmatter and sections, derives id and kind from each file's place and name (U42), resolves links between entries, and derives the reverse relationships no file holds: which patterns include a technology choice, and which entries are alternatives to an entry (B21, B38). Every other component reads the catalog through it. | B1, B10, B21, B38, B59 |
| C3 | Catalog validator | Every validation rule, written once: required content by strength (B48, B49), controlled values (B4), vocabulary changes validated with the entries using them (B5, B6), unique and stable ids (B8), no deletion of approved entries (B9), references that resolve (B10), domains (B45), guidance text left in a template copy (B25) and the stale-authority warning (B44). Rules that compare with what is already approved (B6, B8, B9) take the pull request's base as a second catalog. Each failure names the file, the item and what is expected. | B4–B10, B25, B44, B45, B48, B49, Q1 |
| C4 | Generated sections | Writes the parts of C1 that are derived from other files, between marked lines, and reports when they are out of step: the "Who to ask" block in each entry, showing each of its domains with the authority and contact route, or that none is assigned and the catalog's contact route (B39, B46); and the guidance domain directory, `catalog/domains/README.md`, listing every domain with its authority, and the domains with no authority with the number of entries each holds (B43, B47). | B39, B43, B46, B47 |
| C5 | Catalog command | One command-line entry point, `node scripts/catalog.mjs <subcommand>`, over C2 to C4 and C6 to C10. The same subcommands run in CI, on a laptop and inside the skills. Subcommands: validate, build (regenerates C4), new (copies a template), index (builds a `SemanticIndex`), search, similar (finds existing entries close to a text), check-urls, import-fetch, import-compare and propose. Run locally, validate reports every result the pull request's required catalog jobs would: the validation rules (C3) and the generated-text check (C4), each under its own heading, and the secret scan when gitleaks is installed. It says plainly when it skipped the scan (B27). propose also serves `DirectAuthoring`: a maintainer who has written or changed an entry by hand runs it to build, validate and open the pull request with its fingerprint. | B27, B31 |
| C6 | Embedder | Turns text into vectors behind one interface, so that the index builder and the search do not depend on a particular model. The initial release's implementation runs a small open embedding model on the local CPU. A cloud implementation is a later increment that plugs in behind the same interface ([ADR 0005](../../adr/0005-local-embedding-with-a-cloud-seam.md)). | B14, B32, B41, B42, Q3, Q4 |
| C7 | Index builder | Builds the `SemanticIndex` for one `CatalogRevision`: one record for every entry and every domain, each holding its metadata, summary, link to its file at that revision, agent considerations as separate items, its `SourceCitation`s in full, its domains with their authorities, and its forward and reverse relationships; plus one vector set per configured embedder, carrying that embedder's search thresholds from `catalog/search.yml`. It then checks that every record resolves to a file at that revision (Q6) and that the index matches its published schema. | B2, B12, B19, B21, B38, B50, B59, Q6 |
| C8 | Index format specification | The published, versioned description of the index (`docs/semantic-index-format.md`) and its JSON Schema (`schemas/semantic-index.v1.schema.json`). Both are attached to every release, so a consumer needs nothing else from this repository. A change that would break a reader raises the major format version ([ADR 0004](../../adr/0004-semantic-index-format-and-publication.md)). | B19, U21 |
| C9 | Reference search | Fetches the latest published index and its model with the developer's own GitHub sign-in, caches them by revision, embeds the query locally and ranks entries and domains by cosine similarity. It applies the relevance threshold (B17) and the tie margin in favour of stronger guidance (B23), taken from the vector set in the fetched index, and filters on strength and applicability (B18); returns domains as results (B42); names the closest domains when no entry passes the threshold (B41); and says plainly when the index cannot be fetched (B16). Output is plain text, states strength in words and names the `CatalogRevision`. Each search first asks GitHub which release is latest. A cached index is used only when its revision is that release's revision, so when the latest release cannot be found or fetched, search reports why and never falls back to an older cached index (B16). | B14–B18, B23, B41, B42, Q4, Q7 |
| C10 | Contribution helper | The deterministic end of every agent-assisted route: on the maintainer's acceptance it writes the drafts to a new local branch, runs build and validate, and only if validation passes commits, pushes and opens the pull request through the GitHub REST API. It writes the pull request description from the drafts: the citations for the reviewer (B29), what the import could not read (B58), the publication statement with the maintainer's recorded confirmation (B57), and the repository's AI-Fingerprint footer. Abandoning a draft pushes nothing. | B26, B29, B31, B57, B58 |
| C11 | Authoring skill | An agent skill (`catalog-author`) for `StructuredAuthoring`. The agent structures a maintainer's description into a draft of the right kind, asks for every required item it cannot infer (at least strength and `GuidanceDomain`), proposes agent considerations for a positive entry, cites the well-known references it drew on and has C5 confirm each URL responds, links what the catalog already holds by id and lists the rest as candidate future entries, and offers a change instead of a likely duplicate. The deterministic steps go through C5. | B28, B29, B30, B32 |
| C12 | Repository import skill | An agent skill (`catalog-import`) for `RepositoryImport`. C5's import-fetch clones the named `GroupRepository` with the maintainer's own Git access, read-only, into a temporary folder outside the catalog's clone; it pins and records one revision, reports a missing repository, revision or path, and lists content that cannot be read, such as images and attachments. The agent reads only that folder, follows no link out of it, and drafts entries as the maintainer directs. C5's similar links what the catalog already holds (B54). C5's import-compare compares each cited path's content between the cited revision and the current one, for a re-import (B55, B56). The catalog never contacts Confluence. | B52–B58, Q9 |
| C13 | Pull request check | A GitHub Actions workflow, `catalog-check`, run on every pull request. It runs C3 against the pull request's base (B7), C4's generated-text check, and a secret scan of the change. A further job posts and keeps up to date one reviewer notice on the pull request: the instructions to reject thin positive entries when any positive entry is added or changed (B51), and the publication statement from B57, with whether the description records the maintainer's confirmation, when any entry cites a `GroupRepository`. The validation, generated-text and secret-scan jobs are required checks, so with code-owner review a pull request cannot merge without them. The approvers for `catalog/` are those that the external process assigns (B26). It records them through a reviewed pull request to the `catalog/` line of `.github/CODEOWNERS`, which marks them as the required reviewers for catalog changes. The catalog only requires their approving review. | B7, B26, B51, B57, Q1, Q5 |
| C14 | Index publication | A GitHub Actions workflow, `publish-index`, run on every push to the default branch that changes anything the index is built from: the catalog content (`catalog/`), the toolkit (`scripts/catalog/`, `scripts/catalog.mjs`, `package.json`, `package-lock.json`), the format specification and schema, or the workflow itself. It can also be run by hand. A build job, one per push and never cancelled, validates the catalog and runs C7. It measures the reference query set against the new index (Q3), scans the built files for secrets (Q5) and publishes the index, its model, its format specification and the quality report as release `index-<short commit>`, so every merge gets an index that names its own `CatalogRevision`. A promote job then marks that release latest, unless a newer commit's release already is. Promote jobs run one at a time. Any failure fails the run on that commit and leaves the previous release as latest (B13). Only the most recent ten index releases are kept. | B2, B12, B13, Q2, Q3, Q5, Q6 |
| C15 | Local runtime | Node.js 24 LTS from a clone (`npm ci`, then `npm run catalog -- <subcommand>`), and a Docker Compose service, `catalog`, that runs the same command in a container with the clone mounted and a named volume for the index and model cache. Developers choose either. | B27, Q4 |

## Structure

```mermaid
flowchart LR
  subgraph laptop["Maintainer or developer laptop (Node.js 24, or Docker)"]
    skills["C11 Authoring skill<br/>C12 Repository import skill"]
    cmd["C5 Catalog command"]
    lib["C2 Catalog model · C3 Validator<br/>C4 Generated sections · C6 Embedder"]
    search["C9 Reference search"]
    helper["C10 Contribution helper"]
    tmp[("Temporary clone<br/>of a GroupRepository")]
    cache[("Local cache:<br/>index and model by revision")]
  end
  subgraph github["GitHub: this repository"]
    main[("C1 Catalog content<br/>default branch")]
    pr["Pull request"]
    check["C13 catalog-check"]
    publish["C14 publish-index<br/>C7 Index builder"]
    release[("Release, latest:<br/>SemanticIndex, model,<br/>C8 format spec, quality report")]
  end
  group[("GroupRepository<br/>(many, outside this repo)")]
  web(("Public web references"))

  skills --> cmd
  cmd --> lib
  cmd --> search
  cmd --> helper
  group -- "git clone, maintainer's own access" --> tmp
  tmp --> skills
  skills -- "check-urls" --> web
  helper -- "branch, push, REST" --> pr
  pr --> check
  check -- "required checks + code-owner review" --> main
  main -- "push to default branch" --> publish
  publish --> release
  release -- "gh, developer's own sign-in" --> cache
  cache --> search
```

How the parts connect:

- **One catalog model, one validator.** The pull request check, the publication workflow, the local command and both skills all call the same library through the same command, so a rule exists once (B27, [ADR 0003](../../adr/0003-one-node-toolkit-for-ci-local-and-skills.md)).
- **Entries hold only what they own.** An entry's file holds its own metadata, prose and outbound links: the technology choices it includes, the patterns it relates to and the entries it is an alternative to, each as a Markdown link to the other entry's file (B21). Reverse links are derived when the index is built, so a later entry recording that it is an alternative never changes the earlier one's file (B38). An entry names its domains by id. The domain's authority is shown in the entry through C4's generated block, so it is written once in the domain's file ([ADR 0002](../../adr/0002-catalog-entries-as-markdown-files.md)).
- **Agent judgement over deterministic steps.** The skills decide what to draft and talk to the maintainer. Fetching a repository, comparing revisions, checking URLs, finding similar entries, validating, writing the branch and opening the pull request are subcommands with fixed behaviour ([ADR 0006](../../adr/0006-authoring-and-import-as-agent-skills-over-the-toolkit.md)).
- **Data stores.** The catalog's Git history is the system of record. The published index is a derived artefact in a GitHub release, and any earlier one can be rebuilt from its commit (U20). The laptop cache and the temporary group-repository clone are disposable. The catalog stores no copy of a `GroupRepository`, beyond what a maintainer chose to draft into an entry.
- **Read access** is read access to the catalog's repository on GitHub. It covers the entry files, the domain directory and the release that holds the index, for a person and for any agentic tool they direct using their GitHub identity (B11).

### Entry layout

An entry is `catalog/<kind folder>/<id>.md`. The folder gives the kind (`patterns` for `ArchitecturePattern`, `technologies` for `TechnologyChoice`), and the file name gives the id. The frontmatter repeats both, so they are visible at the top of the file in the GitHub web view (B1), and C3 checks that they agree with the file's place. The frontmatter holds id, kind, title, strength, domains, owner, applicability tags, category and the `SourceCitation` list. GitHub renders frontmatter as a table, so the metadata reads as text with no plugin (Q7). The body holds the generated "Who to ask" block and then the sections the template defines: reason, description, agent considerations, when to use, when not to use, problem, context, solution, trade-offs, role, and the link sections for included choices, related patterns and alternatives. Template guidance text is marked so that C3 can find any left in place (B25).

### Search and similarity

The relevance threshold (B17, U19), the tie margin (B23) and the duplicate threshold (B32) are cosine similarity values between L2-normalised embeddings of the query and of each record's passage text (U44). They only hold for the model that produced the vectors. Maintainers tune them by pull request in `catalog/search.yml`, one set per embedder id, against the reference query set and the quality report each publication produces (Q3). Publication copies each embedder's values into its vector set in the index (ADR 0004, ADR 0005). The reference search and the similar subcommand use the values in the index they fetched, never those in the clone, so the thresholds always match the vectors and any consumer gets them with the index (B19). Entries and domains are ranked together; a domain is shown as a domain (B42).

## Deployment and runtime

No AWS environment is used in the initial release ([ADR 0001](../../adr/0001-github-hosted-catalog-with-no-runtime-of-its-own.md)). There is no deployed application, and so no sign-in of its own: no Entra ID integration and no Keycloak in local builds. Access is GitHub access to the catalog's repository.

### Environments

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | A clone of this repository on a Windows or Mac laptop. Either Node.js 24 LTS directly, or `docker compose run --rm catalog <subcommand>` with the clone mounted and a named cache volume. The skills run in the maintainer's own agent tool. | The maintainer or developer who owns the laptop, with their own GitHub sign-in (through `gh`) and their own Git access to any `GroupRepository`. |
| CI | GitHub Actions on GitHub-hosted Ubuntu runners: `catalog-check` on every pull request, `publish-index` on every push to the default branch that changes anything the index is built from (C14), and when run by hand. Each job gets the least `GITHUB_TOKEN` permission it needs. | Maintainers see check results on the pull request and the commit. |
| Published | The catalog's repository on GitHub. The default branch holds the approved catalog, and the latest `index-<short commit>` release holds the `SemanticIndex`, the model files, the format specification and the quality report. | Anyone with read access to the catalog's repository, and any agentic tool they direct using their GitHub identity (B11). Granting that access happens outside this repository. |

### Adapters

| Concern | Local | CI | Published |
| --- | --- | --- | --- |
| Catalog source | The working tree of the clone | Checkout of the pull request head and base, or of the pushed commit | The default branch |
| Index storage | Cache folder under the user's cache directory, keyed by `CatalogRevision` and model | Runner workspace | GitHub release assets, latest release |
| Embedding model | Read from the release into the cache; runs on the laptop's CPU, with remote model download switched off | Pinned model and revision fetched from Hugging Face once, checked against recorded SHA-256 hashes, kept in the Actions cache | Model files attached to every release beside the index |
| Embedding runtime | `@huggingface/transformers` on ONNX Runtime for Node.js | Same | Not applicable |
| GitHub API | `gh api` (REST only) with the user's own sign-in | `gh api` with `GITHUB_TOKEN` | Not applicable |
| `GroupRepository` read | `git clone` with the maintainer's own Git credentials, into a temporary folder outside the clone, deleted afterwards | Not used | Not applicable |
| Web reference check (B29) | Direct HTTPS requests from the laptop | Not used | Not applicable |
| Secret scan (Q5) | Optional: the same gitleaks command | gitleaks CLI at a pinned version, checked against its published checksum | Not applicable |
| Identity | The person's GitHub account | `GITHUB_TOKEN` | The person's GitHub account |
| Later increment: cloud embedding | The developer's own AWS SSO session | GitHub OIDC to an IAM role, created by Terraform | An additional vector set in the same index |

### Architect's calls

These are decided so that planning can start. Each can be overturned in review.

- **Everything lives in GitHub in the initial release.** No servers to run, patch or pay for, and readers already have the access they need, wherever the repository sits.
- **The index is a GitHub release of this repository, marked latest, and the ten most recent are kept.** Anyone who can read the repository can download it, and old ones do not pile up. Any earlier one can be rebuilt from its commit.
- **Publication runs when anything the index is built from changes.** That means the catalog content, the toolkit, the format specification and schema, and the workflow. A change to the index builder, such as a new format version, is published at once, without waiting for the next entry. A change to unrelated docs or to the feature tooling publishes nothing.
- **Every merge gets its own index, and the newest is latest.** Builds are never cancelled or queued behind each other, so each merge publishes an index that names its own revision. Only the step that marks a release latest runs one at a time, and it never replaces a newer one. When merges land close together, the latest index names the newest of them, and it contains every earlier merge's changes. This meets Q2 as U56 reads it.
- **The search model is `bge-small-en-v1.5`, quantised to 8 bits, MIT licensed, about 34 MB.** It is small enough to answer within Q4 on a laptop CPU and strong at short English retrieval. A different model would be a new vector set, so swapping it breaks no reader.
- **Laptops only ever talk to GitHub for search.** The model is republished with each index, so a developer's machine never has to reach Hugging Face.
- **The toolkit is Node.js 24 LTS, the language of the repository's existing scripts,** with `node:test` for tests and the fewest dependencies needed: a YAML parser, a JSON Schema validator and the embedding runtime.
- **Node.js first, Docker as well,** as you chose: running from a clone is fastest and simplest, and a Compose service gives the same commands to anyone who prefers containers.
- **The skills are agent skills kept beside the feature skills,** in `.claude/skills/`, `.agents/skills/` and `.kiro/skills/`, so maintainers can use whichever agent tool they already have.
- **Derived text is generated, not hand-written.** The build subcommand rewrites the "Who to ask" block in each entry and the guidance domain directory. A separate required check, the generated-text check, fails when they are out of step and names that command. It is separate from the validation check, so a pull request that meets every rule passes validation, as B7 says. The pull request still cannot merge until the generated text is up to date. The local validate runs both and reports each one, so a maintainer sees before pushing everything the pull request would show (B27). propose and the skills run build first, so no route meets this failure unless the generated text is edited by hand after propose.
- **Direct authoring is done from a clone.** A maintainer copies a template with new, edits the entry, and runs propose, which builds, validates, commits, pushes and opens the pull request with its AI-Fingerprint footer. Editing an entry in GitHub's browser editor is not a supported route in the initial release. The repository requires the AI-Fingerprint check on every pull request, and its hash is computed from a clone. The generated text may need the build command too. Catalog maintainers are the developers who maintain this repository, so they already have a clone.
- **The external process names approvers through `CODEOWNERS`.** The `catalog/` line names the approvers it assigns, as GitHub accounts or as a team, whichever the repository's owner supports. The external process changes that line by a reviewed pull request, like any other change. Whom it names is outside this feature, as the vision says.
- **A cached index never stands in for the latest one.** Search uses its cache only when the cached revision is the one the latest release names. Otherwise it fetches the release, or reports why it cannot.
- **The reviewer notice is a comment posted by the check,** not part of the pull request template. It appears whichever route produced the pull request, including direct edits, and the template stays the repository's.
- **The import never copies a `GroupRepository` into the catalog's clone.** Its temporary clone sits outside it, so nothing from it can be committed except what the maintainer accepts into a draft.
- **A missing B57 confirmation is shown, not blocked.** The notice says whether the pull request description records it. The reviewer decides, as U53 says.
- **Catalog content is outside the ontology term check.** Entries describe external patterns and technologies, not this repository's domain, so `catalog/` is added to `ignorePaths` in `ontology.config.json`, with that reason.
- **Catalog content pull requests carry no Narrative label.** Adding or changing an entry is content, not a decision about the project. They still carry the AI-Fingerprint footer, which the contribution helper computes.
- **No Terraform in the initial release.** There are no cloud resources to describe. Terraform arrives with the cloud embedding increment, for the IAM role it needs.
- **Secrets.** The catalog stores none. The skills use the maintainer's existing GitHub and Git sign-ins and the search uses the developer's, all supplied at run time (Q5). Workflows use only `GITHUB_TOKEN`.
- **Availability and recovery.** If GitHub is unavailable, search says it cannot fetch the index (B16) and contributions wait. Git history is the backup, and the index can be rebuilt from any commit.

## Traceability

| Id | Served by |
| --- | --- |
| B1 | C1 entry layout (frontmatter shows id, title, kind, strength, owner, domains, tags; sections follow), C2 |
| B2 | C1 (default branch is approval), C14 (publishes only from the default branch), C7 |
| B4 | C3 controlled-value rules, C13 |
| B5 | C3 (validates against the vocabulary at the pull request head), C13 |
| B6 | C3 (vocabulary removal against entries at head), C13 |
| B7 | C3, C13 validation job (passes when the listed rules pass; the generated-text check is a separate job) |
| B8 | C3 (ids across both kinds; id change compared with the base), C13 |
| B9 | C3 (deletion compared with the base), C13 |
| B10 | C2 link resolution, C3, C13 |
| B11 | Published environment: read access to the catalog's repository covers files and releases, for a person and the agentic tools they direct with their GitHub identity; C9 reads with the user's own sign-in (ADR 0001) |
| B12 | C14 on push to the default branch, C7 (every entry and domain at that revision, nothing else) |
| B13 | C14 (failed run on the commit; latest release unchanged; next run builds from its own commit) |
| B14 | C6, C9, tuned against the reference query set (Q3) |
| B15 | C9 output, C7 record fields (link at the revision, domain authority) |
| B16 | C9 (fetch failure reported with its reason; no results shown; no fallback to a cached older index) |
| B17 | C9 relevance threshold, from the fetched index's vector set (tuned in `catalog/search.yml`) |
| B18 | C9 filters on strength and applicability tags held in each record |
| B19 | C8 format specification and schema, C7 (format version, revision), ADR 0004 |
| B20 | C1 (technology choices stand alone), C3, C7 |
| B21 | C1 link sections, C2 reverse links, C7 records |
| B23 | C9 tie margin |
| B24 | C1 (strength changed by pull request, history kept in Git), C7 |
| B25 | C1 templates, C3 guidance-text rule, C5 new |
| B26 | C13 required checks, code-owner review by the approvers that the external process lists for `catalog/` in `.github/CODEOWNERS`, C10 (every route, including direct authoring through propose, ends in a pull request) |
| B27 | C5 validate (validation rules, the generated-text check, and the secret scan when available, as the pull request's jobs report them), C15 |
| B28 | C11 |
| B29 | C11, C5 check-urls, C10 (citations in the description) |
| B30 | C11, C5 similar, C2 |
| B31 | C10 (branch, validate, then push and open; abandon pushes nothing) |
| B32 | C11, C5 similar with the duplicate threshold, C6 |
| B37 | C3 (no alternative required), C7, C9 (strength stated) |
| B38 | C1 (the later entry records it), C2 reverse links, C7, C9 |
| B39 | C4 "Who to ask" block, C7 domain fields, C9 |
| B41 | C9 (closest domains when no entry passes the threshold) |
| B42 | C7 domain records, C9 |
| B43 | C4 guidance domain directory `catalog/domains/README.md` |
| B44 | C3 warning, C13 (warning annotation, check passes) |
| B45 | C3 domain rules, C13 |
| B46 | C1 `catalog/catalog.yml` contact route, C4, C9 |
| B47 | C4 directory (domains with no authority and their entry counts) |
| B48 | C3, C13 |
| B49 | C3, C13 |
| B50 | C7 (agent considerations as separate items) |
| B51 | C13 reviewer notice |
| B52 | C12, C5 import-fetch, C10 |
| B53 | C5 import-fetch (missing repository, revision or path), C12 |
| B54 | C12, C5 similar |
| B55 | C5 import-compare, C12 |
| B56 | C5 import-compare (identical content of cited paths), C12 |
| B57 | C10 (statement and confirmation in the description), C13 reviewer notice |
| B58 | C5 import-fetch (unreadable content listed), C12, C10 |
| B59 | C1 frontmatter citations, C7 records |
| Q1 | C3 needs no model and no network; C13 runs it alone |
| Q2 | C14 (cached model; one never-cancelled build per merge; only promotion runs one at a time) |
| Q3 | C1 reference query set, C14 quality report, C6 |
| Q4 | C6 small local model, C9 cache, C15 |
| Q5 | C13 and C14 secret scans; credentials only at run time; no Confluence credential exists |
| Q6 | C7 resolve check, C14 fails the publication on any failure |
| Q7 | C1 Markdown with frontmatter, C9 plain-text output |
| Q9 | C11, C12 and C10 keep the routes short; judged in the user phase |

## Decisions

| ADR | Decision |
| --- | --- |
| [0001](../../adr/0001-github-hosted-catalog-with-no-runtime-of-its-own.md) | The catalog runs entirely on GitHub and laptops, with no runtime and no sign-in of its own, wherever its repository sits. |
| [0002](../../adr/0002-catalog-entries-as-markdown-files.md) | Entries are Markdown files with YAML frontmatter, laid out by kind and id, with derived text generated. |
| [0003](../../adr/0003-one-node-toolkit-for-ci-local-and-skills.md) | One Node.js toolkit and command serves CI, laptops and the skills. |
| [0004](../../adr/0004-semantic-index-format-and-publication.md) | The index is versioned JSON with named vector sets, published as a GitHub release. |
| [0005](../../adr/0005-local-embedding-with-a-cloud-seam.md) | Search embeds locally with a small open model; cloud embedding is a seam for a later increment. |
| [0006](../../adr/0006-authoring-and-import-as-agent-skills-over-the-toolkit.md) | Authoring and import are agent skills whose deterministic steps go through the toolkit; import reads a `GroupRepository` by Git clone. |
