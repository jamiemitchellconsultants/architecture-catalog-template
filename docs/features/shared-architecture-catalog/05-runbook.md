---
feature: 1
slug: shared-architecture-catalog
phase: user
sources: [02-behaviours.md, 03-architecture.md]
---

# Shared architecture catalog runbook

This runbook is for the people who run the catalog: the catalog maintainers and the owner of the catalog's repository. It covers how to deploy it, how to operate it and how to recover it. Domain terms follow [the ontology](../../ontology.md). Behaviour and quality attribute ids are those in [02-behaviours.md](02-behaviours.md), and component ids are those in [03-architecture.md](03-architecture.md).

The catalog has no server, no AWS account and no sign-in of its own ([ADR 0001](../../adr/0001-github-hosted-catalog-with-no-runtime-of-its-own.md)). GitHub holds the catalog, runs its checks and publishes its index. Everything else runs on a laptop. Access to the catalog is access to its repository on GitHub, so there is no Entra ID integration, and local builds have no Keycloak.

## Environments

| Environment | What it is | Used for |
| --- | --- | --- |
| Local build | A clone of the catalog's repository on a Windows or Mac laptop, run with Node.js 24 LTS, or with Docker Compose. | Authoring, validating and searching from a laptop, and the local layer of acceptance. |
| CI | GitHub Actions on GitHub-hosted Ubuntu runners: the `catalog-check` workflow on every pull request, and the `publish-index` workflow on every push to `main` that changes what the index is built from. | Checking every change, and publishing the index. |
| **Deployed (Published)** | The catalog's repository on GitHub, `jamiemitchellconsultants/architecture-catalog`: its default branch `main`, which is the approved catalog, and its latest `index-<short commit>` release, which holds the `SemanticIndex`. | What developers read and search. **This is the deployed environment that acceptance uses.** |

## Deploy

### What you need

| Tool | Version | Needed for |
| --- | --- | --- |
| Git | Any recent | Every task |
| GitHub CLI (`gh`), signed in with `gh auth login` | Any recent | Search, `similar`, `propose`, and every check of the repository's settings |
| Node.js | 24 LTS | Running the toolkit from a clone |
| Docker Desktop | Any recent | Optional: running the toolkit in a container instead of with Node.js |
| gitleaks | 8.21.2 | Optional: lets a local `validate` run the secret scan too (B27) |

Your GitHub account needs read access to the catalog's repository to search and read it, and write access to push a branch and open a pull request. Who is given access is decided outside this repository (U22).

### One-time setup of the repository

The repository owner does these once. Each one has already been done for `jamiemitchellconsultants/architecture-catalog`. Repeat them for a new copy of the catalog, and check them after any change to the repository's settings.

1. **Required checks.** Run:

   ```bash
   node scripts/catalog.mjs required-checks
   ```

   It prints `Every catalog check is required on main` when `catalog-validation`, `catalog-secret-scan` and `catalog-generated-text` are all required on `main`. If it lists any as missing, the repository owner runs it again with `--apply` to add them.
2. **Code-owner review.** `main` must require a pull request with a code owner's approval. The `/catalog/` line of `.github/CODEOWNERS` names the catalog's approvers. The external process that assigns approvers changes that line by a reviewed pull request. Until it names anyone, the repository owner reviews catalog changes.
3. **Workflow permissions.** The `publish-index` jobs ask for `contents: write`, to create and promote releases, and the `catalog-reviewer-notice` job asks for `pull-requests: write`, to post its notice. If an organisation policy limits workflow tokens to read access, publication fails when it creates the release. Allow these permissions for this repository.
4. **The search model pin.** `scripts/catalog/embedders/bge-small-en-v1.5-q8.json` pins the search model's revision and the SHA-256 of each of its files. It is already committed. Change it only as [Re-pin the search model](#re-pin-the-search-model) describes.

### Deploying a change

There is no separate deployment step. **Merging a pull request into `main` is the deployment.**

- A change to catalog content (`catalog/`) is approved when it merges (B2), and the merge publishes a new index.
- A change to the toolkit (`scripts/catalog/`, `scripts/catalog.mjs`, `package.json`, `package-lock.json`), the index format (`docs/semantic-index-format.md`, `schemas/`), the `publish-index` workflow or the gitleaks installer also publishes a new index, so a toolkit change reaches searchers at once.
- A change to anything else, such as the feature documents, publishes nothing.

Each publication creates a release named `index-<first seven characters of the merge commit>` and marks it latest, unless a newer commit's release already is (C14).

To publish by hand, for example after fixing an organisation policy, run the workflow **on `main` only**:

```bash
gh api -X POST repos/jamiemitchellconsultants/architecture-catalog/actions/workflows/publish-index.yml/dispatches -f ref=main
```

> **Run `publish-index` by hand only on `main`.** The workflow accepts any branch when it is run by hand, and its promote job marks the release latest when the branch's commit is ahead of the latest release's commit. Run on any other branch, it would publish content that has not been reviewed as the latest index. This is parked as #45.

### Setting up a laptop (local build)

From a clone of the repository:

```bash
npm ci
```

```bash
node scripts/catalog.mjs help
```

`help` lists every subcommand. `npm run catalog -- <subcommand>` runs the same command.

To use Docker Compose instead of Node.js, build the image once, and again whenever `package-lock.json` changes:

```bash
docker compose build catalog
```

```bash
docker compose run --rm catalog validate
```

Subcommands that call GitHub need your GitHub sign-in passed in at run time. On a Mac:

```bash
GH_TOKEN=$(gh auth token) docker compose run --rm catalog search "stop one slow downstream service from taking my whole app down"
```

On Windows, in PowerShell:

```powershell
$env:GH_TOKEN = gh auth token; docker compose run --rm catalog search "stop one slow downstream service from taking my whole app down"
```

Run `import-fetch` and `propose` with Node.js, not through Docker Compose. `import-fetch` clones with your own Git access into a folder that must outlive the command, and `propose` pushes with your own Git credentials.

### Configuration

All of the catalog's configuration is in files in the repository, changed by pull request like any other change. The catalog holds no secrets.

| File or variable | What it sets |
| --- | --- |
| `catalog/catalog.yml` | The catalog's `name`; its `contactRoute`, the first port of call when a domain has no authority yet (B46); and, optionally, `import.unreadableMarkers`, the patterns that mark content an export could not convert (B58). |
| `catalog/domains/<id>.md` | One `GuidanceDomain` each: `name`, `description`, and optionally `authority`, `contactRoute` and `lastConfirmed` (written `YYYY-MM-DD`). |
| `catalog/applicability-vocabulary.yml` | Every dimension and value an `ApplicabilityTag` may use (B4). |
| `catalog/search.yml` | For each embedder: `relevanceThreshold` (B17), `tieMargin` (B23) and `duplicateThreshold` (B32), as cosine similarities. Publication copies them into the index, and search reads them from there. |
| `catalog/reference-queries.yml` | The reference query set that each publication measures (Q3). |
| `catalog/templates/` | The template for each kind of entry (B25). |
| `.github/CODEOWNERS` | The catalog's approvers, on the `/catalog/` line (B26). |
| `scripts/catalog/embedders/bge-small-en-v1.5-q8.json` | The pinned search model and its file hashes. |
| `GH_TOKEN` (environment) | Your GitHub sign-in, passed into a container at run time. Never written to a file. |
| `CATALOG_CACHE_DIR` (environment) | Optional: where search keeps the index and model it fetched. By default `%LOCALAPPDATA%\architecture-catalog` on Windows, `$XDG_CACHE_HOME/architecture-catalog` or `~/.cache/architecture-catalog` elsewhere, and a named volume, `catalog-cache`, in Docker Compose. |

### Health checks

Run these after a deployment, and whenever someone reports a problem.

1. **The latest publication succeeded.** List the latest runs of `publish-index` on `main`:

   ```bash
   gh api "repos/jamiemitchellconsultants/architecture-catalog/actions/workflows/publish-index.yml/runs?branch=main&per_page=5" --jq '.workflow_runs[] | "\(.head_sha[0:7]) \(.conclusion // .status) \(.created_at)"'
   ```

   The newest run should show `success`.
2. **The latest release names the newest published commit and holds every asset.**

   ```bash
   gh api repos/jamiemitchellconsultants/architecture-catalog/releases/latest --jq '.tag_name, (.assets[].name)'
   ```

   The tag is `index-<short commit>` for the newest commit with a successful run in check 1. It holds nine assets: `semantic-index.json`, `semantic-index-format.md`, `semantic-index.v1.schema.json`, `quality-report.md`, and five model files whose names start `model__`.
3. **Search answers from that release.**

   ```bash
   node scripts/catalog.mjs search "stop one slow downstream service from taking my whole app down"
   ```

   The first line names the same revision and release as check 2, and "Circuit breaker" is among the results. The first search after a new release downloads the index and the model, about 35 MB, so it is slower than later ones.
4. **The local catalog is valid.**

   ```bash
   node scripts/catalog.mjs validate
   ```

   It reports `Validation rules: 0 errors`, `Generated text: in step with the catalog`, and either the secret scan's result or that the scan was skipped because gitleaks is not installed. It exits 0.
5. **The required checks are still required.** `node scripts/catalog.mjs required-checks` prints `Every catalog check is required on main`.

### Rollback

A rollback is a new pull request, reviewed and merged like any other change. It publishes a new index.

- **A toolkit change went wrong:** revert its pull request. The merge of the revert publishes an index built with the earlier toolkit.
- **Catalog content went wrong:** change the entry in a new pull request. An approved entry cannot be deleted in the initial release (B9), so a revert that would remove an entry fails validation. To withdraw guidance, lower its strength, for example to `Discouraged` (B24). The entry's history stays on `main`.
- **The latest index must be replaced at once, before a fix can merge:** the repository owner can mark the previous release latest by hand. Find its id, then mark it:

  ```bash
  gh api "repos/jamiemitchellconsultants/architecture-catalog/releases?per_page=10" --jq '.[] | "\(.id) \(.tag_name) \(.created_at)"'
  ```

  ```bash
  gh api -X PATCH repos/jamiemitchellconsultants/architecture-catalog/releases/<release id> -f make_latest=true
  ```

  Search uses it from the next query. The next merge that publishes marks its own release latest again, so merge the fix promptly.

## Operate

### What runs on its own

| When | What runs | What to watch |
| --- | --- | --- |
| A pull request is opened, pushed to, reopened or has its description edited | `catalog-check`: `catalog-validation`, `catalog-secret-scan` and `catalog-generated-text` (required), `catalog-reviewer-notice`, and `catalog-toolkit-tests` | A required check that fails blocks the merge. Each failure names the file, the item and what is expected. |
| A pull request adds or changes a positive entry, or an entry that cites a `GroupRepository` | `catalog-reviewer-notice` posts one comment and keeps it up to date | Reviewers read it before approving (B51, B57). |
| A merge to `main` changes what the index is built from | `publish-index`: a build job, then a promote job | A failed run on the merge commit means that commit's index was not published (B13). |
| Each publication | The promote job keeps the ten most recent `index-` releases and deletes older ones, never the latest | Nothing to do. Older indexes can be rebuilt (see [Rebuild an index](#rebuild-an-index-for-an-earlier-commit)). |

### Routine tasks

- **Review catalog pull requests.** Approvers check that a positive entry says enough for a developer, or an agentic tool working on their behalf, to act on, and enough to judge whether and where it applies (B51). For an entry drawn from a `GroupRepository`, they read the publication statement and whether the maintainer's confirmation is recorded (B57). The decision is theirs.
- **Read the quality report.** Each release carries `quality-report.md`, which measures the reference query set against that index (Q3). Q3's target, at least 80% of at least 30 queries found in the first five, comes into force once the catalog holds 30 entries; until then the report says it is not yet in force. Add reference queries with each entry or domain you add, in `catalog/reference-queries.yml`, written without the expected entry's title or id.
- **Tune the search thresholds.** If the quality report shows expected entries falling below the relevance threshold, or search returns weak matches, change the values in `catalog/search.yml` by pull request. They hold only for the model that made the vectors.
- **Keep authorities current.** When an authority is assigned to a domain, add `authority`, `contactRoute` and `lastConfirmed` to its file, then run `node scripts/catalog.mjs build` so that every entry's "Who to ask" block and the domain directory are regenerated. Validation warns, without failing, when a domain's `lastConfirmed` is more than 180 days old (B44). Confirm the authority and update the date.
- **Watch the gaps in authority.** `catalog/domains/README.md` lists the domains with no authority and how many entries each holds (B47).
- **Extend the vocabulary.** Add dimensions and values to `catalog/applicability-vocabulary.yml` by pull request. A value still in use cannot be removed (B6).
- **Rebuild the Docker image** with `docker compose build catalog` after any change to `package-lock.json`. Until you do, the container stops and says so.

### Exit codes

Every subcommand returns the same exit codes, so scripts and CI can act on them.

| Code | Meaning |
| --- | --- |
| 0 | All is well. Warnings, such as a stale authority, still exit 0. |
| 2 | A check failed: a validation rule, the generated-text check or the secret scan. |
| 1 | A usage or input/output error, such as a missing option, a repository that cannot be read or an index that cannot be fetched. |

### Logs and diagnostics

- **CI:** each workflow run's log is on the pull request's or the commit's checks in GitHub. Validation findings also appear as annotations on the changed files.
- **Laptop:** every subcommand writes its results to standard output and its errors to standard error. Nothing is logged elsewhere.
- **Secrets:** the catalog stores none. Workflows use only the token GitHub gives each run. Search, `similar`, `propose` and the import use your own GitHub and Git sign-ins at run time (Q5). A secret scan runs on every pull request and every publication.

## Recover

| Symptom | Likely cause | What to do |
| --- | --- | --- |
| A `publish-index` run failed on a merge commit | A validation finding, the model's hashes, the secret scan, the search test, a network error or the workflow token's permissions | The previous index stays latest and search keeps working (B13). Open the failed run and read the first failing step, then follow the row for that step below. Once the cause is fixed, the next merge publishes an index with every change since. To publish without waiting, run the workflow by hand on `main` (see [Deploying a change](#deploying-a-change)). |
| The run failed at "Validate the catalog" | Something reached `main` that the pull request check did not catch, such as two pull requests that each passed alone | Fix the finding in a new pull request. |
| The run failed at "Fetch the pinned search model" with a hash mismatch | The model's files changed at their source | See [Re-pin the search model](#re-pin-the-search-model). |
| The run failed at "Scan the built files for secrets" | Something that looks like a secret is in the catalog's content | Remove it in a new pull request. If it is a real credential, revoke it first: it is already in the repository's history. |
| The run failed at "Create the release" with a permission error | The workflow token cannot write to the repository | See step 3 of [One-time setup](#one-time-setup-of-the-repository). |
| The promote job says a release "has diverged" | The release was built from a commit that is not on the same line of history as the latest release | Make sure only `main` is published. Run the workflow by hand on `main`. |
| Search says it could not fetch the index, and why | GitHub cannot be reached, you are not signed in, you cannot read the repository, or there is no latest release | Search never falls back to an older index (B16). Run `gh auth status`, and sign in again with `gh auth login` if needed. Check that you can open the repository on GitHub. Run health check 2. If GitHub is down, wait: contributions wait too. |
| Search fails while reading the cached index or model | The cache was damaged, for example by a full disk | Delete the cache folder (see `CATALOG_CACHE_DIR` under [Configuration](#configuration)), or in Docker Compose find the volume whose name ends `catalog-cache` with `docker volume ls` and remove it with `docker volume rm`. The next search downloads the release again. |
| The container stops with "this image was built from a different package-lock.json" | The lockfile changed after the image was built | Run `docker compose build catalog`. |
| `propose` reports findings and "nothing was saved" | Validation failed on the draft | Nothing was pushed. Fix the findings and run the same command again. |
| `propose` says it pushed the branch but could not open the pull request | A GitHub error after the push | It prints the title and description. Open the pull request on GitHub with them, or delete the remote branch and run `propose` again. |
| `propose` says a branch already exists | An earlier attempt created it | Choose another name with `--branch`, or delete the old branch if it is your abandoned draft. |
| A maintainer abandoned a draft after `propose` created its branch | — | Run `git switch main` and `git branch -D <branch>`, then delete each new file under `catalog/` that the draft added and run `git restore <file>` for each file it changed. Nothing was pushed. |
| An import's temporary clone was left behind | The import was interrupted | Run `node scripts/catalog.mjs import-fetch --discard <folder>`. The folder is outside the catalog's clone, so nothing from it can be committed by accident. |
| `catalog-generated-text` fails on a pull request | The "Who to ask" blocks or the domain directory are out of step, usually after a domain was edited by hand | Run `node scripts/catalog.mjs build`, commit the result and push. |

### Re-pin the search model

The publication fetches the search model from Hugging Face and checks every file against the SHA-256 hashes in `scripts/catalog/embedders/bge-small-en-v1.5-q8.json`. If the files change at their source, the check fails and nothing is published. To accept the new files:

1. On a new branch, run:

   ```bash
   node scripts/catalog.mjs model-fetch --pin
   ```

   It records the model's current revision and hashes in the pin file.
2. Run `npm test`, then search a locally built index (see below) with the reference queries, to check the new files still find what they should.
3. Open a pull request with the pin file. A new model revision changes the vectors, so check the quality report of the first publication after the merge, and tune `catalog/search.yml` if it needs it.

### Rebuild an index for an earlier commit

Any earlier index can be rebuilt from its commit, because Git history is the system of record (U20). This is also how to recover an index whose release was pruned. From a clone:

```bash
node scripts/catalog.mjs model-fetch --dir .cache/model
```

```bash
node scripts/catalog.mjs index --revision <commit> --repository jamiemitchellconsultants/architecture-catalog --embedder bge-small-en-v1.5-q8 --model-dir .cache/model --out dist/semantic-index.json
```

```bash
node scripts/catalog.mjs search --index dist/semantic-index.json --model-dir .cache/model "<your query>"
```

A rebuilt index is for inspection on your laptop. Only the `publish-index` workflow publishes.

### If GitHub is unavailable

Nothing can be read, searched, proposed or published until GitHub returns. Search says it cannot fetch the index (B16) rather than reporting no matches. No data is lost: the catalog's Git history is its backup, and every index can be rebuilt from it.
