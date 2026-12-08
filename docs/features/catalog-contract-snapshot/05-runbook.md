---
feature: 54
slug: catalog-contract-snapshot
phase: user
sources: [02-behaviours.md, 03-architecture.md]
---

# Catalog contract snapshot runbook

This runbook is for the people who run the catalog: the catalog maintainers and the owner of the catalog's repository. It covers what this feature adds to deploying, operating and recovering the catalog. Everything in the [shared architecture catalog runbook](../shared-architecture-catalog/05-runbook.md) still applies, and this one does not repeat it. Domain terms follow [the ontology](../../ontology.md). Behaviour ids (B) and quality attribute ids (Q) are those in [02-behaviours.md](02-behaviours.md), and component ids (C) are those in [03-architecture.md](03-architecture.md).

This feature adds no server, secret or infrastructure. It adds one file to every release, `catalog-snapshot.json`, and one check, the `CatalogContract`'s own check, to two jobs that already run.

## Environments

| Environment | What it is | Used for |
| --- | --- | --- |
| Local build | A clone of the catalog's repository on a laptop, with Node.js 24 LTS, or the `catalog` Docker Compose service. | Building and checking a snapshot before you open a pull request (B9), and the local layer of acceptance. |
| CI | GitHub Actions on GitHub-hosted Ubuntu runners. `catalog-validation`, in the `catalog-check` workflow, builds and checks a snapshot on every pull request. The `publish-index-build` job, in the `publish-index` workflow, builds, checks and releases one on every publishing merge to `main`. | Checking every change, and publishing. |
| **Deployed (Published)** | The catalog's repository on GitHub, `jamiemitchellconsultants/architecture-catalog`, and its latest `index-<short commit>` release, which carries `semantic-index.json` and `catalog-snapshot.json` at the same `CatalogRevision`. | What contract readers, such as Pencils Down 1.1.0, consult. **This is the deployed environment that acceptance uses.** |

## Deploy

### What you need

Everything the shared runbook lists. In addition:

| Need | Why |
| --- | --- |
| Network access to `github.com` | The contract check is fetched from the public repository `jamiemitchellconsultants/pencils-down` at the commit its tag `catalog-contract-v1` names. It needs no token. Without access, the check fails and says why. There is no offline mode. |
| `npx`, which comes with Node.js | Runs the contract check. |

### One-time setup

None. The feature needs no new repository setting, secret or required check. The contract check runs inside `catalog-validation`, which is already required on `main`.

### Deploying a change

As before, **merging a pull request into `main` is the deployment.** Each publication now:

1. builds `dist/semantic-index.json` (format 1.1.0);
2. builds `dist/catalog-snapshot.json` from that index (C16);
3. runs the contract check on the snapshot (C17), which stops the run on any error;
4. scans `dist`, the snapshot included, for secrets;
5. creates the `index-<short commit>` release, refusing unless the index, the snapshot and the commit name the same revision;
6. deletes that release and its tag if the run fails or is cancelled after creating it;
7. marks the release latest, in the promote job, only if it carries both `semantic-index.json` and `catalog-snapshot.json`.

The release description ends with the line `Contract check: pencils-down@<commit> (catalog-contract-v1)`, naming the commit of the check that passed.

### Configuration

| Setting | Where | Notes |
| --- | --- | --- |
| Contract version, check repository and tag, `CatalogConcern` values, the 1,000-entry and 5 MB limits | `scripts/catalog/contract.mjs` | Changed only when the catalog adopts a new contract version (U21). |
| Catalog name and contact route | `catalog/catalog.yml` (`name`, `contactRoute`) | Become the snapshot's `name` and `contact`. |
| Applicability vocabulary | `catalog/applicability-vocabulary.yml` | Every dimension reaches the snapshot's `vocabulary` (B4). |
| A domain's concerns | `concerns:` in each `catalog/domains/<id>.md` | Optional. Values from the `CatalogConcern` list. Every entry in the domain inherits them (B12, B13). |
| npm cache in Docker | `npm_config_cache=/cache/npm` in the Compose service | Keeps the check's download between runs. |

### Health checks

Run these from a clone, signed in with `gh`.

1. **The latest release carries both files at one revision:**

   ```bash
   gh release view --repo jamiemitchellconsultants/architecture-catalog --json tagName,assets --jq '.tagName, [.assets[].name | select(test("semantic-index.json|catalog-snapshot.json"))]'
   ```

   Expect the tag `index-<short commit>` and both file names.

2. **The released snapshot passes the contract check now:**

   ```bash
   gh release download --repo jamiemitchellconsultants/architecture-catalog --pattern catalog-snapshot.json --dir /tmp/snapshot --clobber && node scripts/catalog.mjs contract-check /tmp/snapshot/catalog-snapshot.json
   ```

   Expect `contract check: pencils-down@<commit> (catalog-contract-v1)` and `Contract check: 0 errors`. Warnings do not fail it.

3. **Everything at once:** the deployed acceptance layer checks all of the above and more, and only reads:

   ```bash
   npm run acceptance:deployed
   ```

### Rollback

- **A bad entry or domain change:** revert its pull request. The revert's merge publishes a new release with both files.
- **A toolkit change that publishes a wrong snapshot:** revert the toolkit change. Readers that pinned a release tag are unaffected. Readers of "latest" get the reverted output at the next publication.
- **Point "latest" back at an earlier good release** while a fix is prepared:

  ```bash
  gh api -X PATCH repos/jamiemitchellconsultants/architecture-catalog/releases/<release id> -f make_latest=true --jq .tag_name
  ```

  Get the id with `gh api repos/jamiemitchellconsultants/architecture-catalog/releases --jq '.[] | [.id, .tag_name] | @tsv'`. Promote only a release that carries `catalog-snapshot.json`. The next publication marks its own release latest again.

## Operate

### What runs on its own

| When | What | Where to look |
| --- | --- | --- |
| Every pull request | `catalog-validation` validates the catalog, builds the snapshot at the head commit, and runs the contract check. Errors fail it, and warnings are shown as annotations. | The pull request's checks, and the step "Validate the catalog against the pull request's base, and run the contract check". |
| Every publishing merge to `main` | `publish-index-build` builds, checks, scans and releases both files. `publish-index-promote` marks the release latest. | The Actions tab, the `publish-index` workflow. |

### Routine tasks

- **Build and check a snapshot locally** (B9), at any commit:

  ```bash
  node scripts/catalog.mjs snapshot --revision HEAD --out dist/catalog-snapshot.json
  ```

  ```bash
  node scripts/catalog.mjs contract-check dist/catalog-snapshot.json
  ```

  `validate --only rules --base origin/main` runs both, as the pull request does. They read committed content only, and say so if `catalog/` has uncommitted changes. A local result matches CI's when both name the same check commit.

- **Add concerns to a domain:** add or change `concerns:` in the domain's file by pull request, choosing from `identity`, `storage`, `messaging`, `scheduling`, `integration`, `mobile`, `access`, `scaling`, `availability`, `backup`, `security` and `other`. Every new domain should be reviewed for its concerns. A domain with none is valid, but its entries draw a contract warning.

- **Add a vocabulary dimension:** add it to `catalog/applicability-vocabulary.yml` by pull request. It reaches the next snapshot with no other change.

### Exit codes

`snapshot` and `contract-check` follow the toolkit's codes: 0 passed, 2 failed (a check failure, a limit exceeded, or a catalog that does not validate), 1 could not run (bad usage). `contract-check` passes the contract check's own verdict through: it is 0 only when the check exits 0.

### What the messages mean

| Message | Meaning | What to do |
| --- | --- | --- |
| `warning <file>  <id> concerns: is missing (SHOULD)` | The entry's domains list no concerns. | Add `concerns:` to its first domain, or accept the warning. |
| `warning <file>  <id> agentConsiderations: is missing (SHOULD)` | A negative entry has no agent considerations. The catalog does not ask for them. | Nothing; warnings never block (B8). |
| `error <file>  <id> <field>: ...` | The snapshot breaks the contract. | Not expected from valid content: treat it as a toolkit fault and raise an issue with the run's address. |
| `Contract check: failed; the tag catalog-contract-v1 could not be resolved ...` | GitHub could not be reached, or the tag is gone. | Check access to `github.com`, then re-run the job. |
| `Contract check: failed; npx could not download or start the check ...` or `... did not finish within 120 seconds` | The check's download failed or was slow. | Re-run the job. |
| `No snapshot was written: ...` | The catalog is over 1,000 entries or 5 MB (Q3). | The contract's readers would refuse it. Raise this with the Pencils Down maintainers before splitting the catalog. |
| `<tag> does not carry catalog-snapshot.json, so it is not marked latest` | Promote found an incomplete release. | Re-run the publication for that commit. |

## Recover

| Failure | Effect | Recovery |
| --- | --- | --- |
| Publication fails at the snapshot or the contract check | No release for that commit. The previous release stays latest (B6). | Fix the cause, then re-run the `publish-index` run, or merge the fix. |
| Publication fails after creating the release | The cleanup step deletes that release and its tag, so no incomplete release is left. | Re-run the run. If the cleanup itself failed, delete the release and tag by hand: `gh release delete index-<short> --cleanup-tag --yes --repo jamiemitchellconsultants/architecture-catalog`. Never delete the latest release. |
| Pencils Down cannot read the snapshot | The consuming repo carries on without the catalog and says why. | Run the health checks above. If the release is fine, the reader's token cannot read this repository; access is decided outside this repository. |
| A new check release changes a result for unchanged content | Results name the check commit, so the change is visible. | Compare the commit lines of the two runs. A new error from a compatible check release is a pencils-down fault; raise it there. |
| pencils-down moves the contract to a new major version | Nothing changes here: the check stays pinned to `catalog-contract-v1` (U21). | Adopting the new major is a new feature. |
