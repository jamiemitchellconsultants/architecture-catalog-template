---
status: superseded
date: 2026-12-07
feature: 54
superseded-by: "0009"
---

# 0008 — The contract check is pinned to the contract's major tag and gates the release

Feature: docs/features/catalog-contract-snapshot/

## Context

Every pull request must run the `CatalogContract`'s check on a snapshot built from its head, and fail on errors but not on warnings (B7, B8). A publication whose snapshot fails must release nothing and leave the previous release latest (B6). The check is pinned to the contract's major tag, so that compatible fixes arrive without a change here (U17). The check is an npx package with no dependencies, in the public pencils-down repository. It does not test the contract's 1,000-entry and 5 MB limits, which only the reader enforces (Q3). GitHub cannot create a release and upload its assets in one atomic step. The owner chose to keep branch protection as it is, and to have an agent diagnose failures from the check's output. The owner also chose not to plan for working offline.

## Decision

- A `contract-check` subcommand runs `npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check <file>`, with the package and the tag held in `scripts/catalog/contract.mjs`. It passes the output through as annotations and fails on any exit other than 0, including a download that fails.
- The rules part of `validate`, which is what the required catalog-validation check runs, builds the snapshot at the revision under check and runs the contract check. There is no new required check.
- In the publication's build job, the snapshot is built and checked after the index, before the secret scan and before the release is created. `publish create` refuses to run unless the index, the snapshot and the release name the same commit. `publish promote` marks a release latest only when it carries both `semantic-index.json` and `catalog-snapshot.json`.
- The snapshot builder enforces the 1,000-entry and 5 MB limits itself.

## Consequences

- A snapshot that breaks the contract cannot merge, and if one reaches publication anyway, readers never see it as latest.
- A compatible fix to the check reaches the catalog's CI the next time the tag moves, with no pull request here. A breaking contract change needs a new major tag, which only a change to `contract.mjs` adopts (U21).
- Every pull request and publication depends on GitHub serving the pencils-down repository. When it cannot, the check fails with its cause, and a re-run is the remedy.
- A broken release can exist briefly without being latest, when an upload fails partway through. The prune step removes it in time, and a re-run refreshes its assets.

## Alternatives considered

- **Add pencils-down to `package.json` as a GitHub dependency.** The download would be cached with `npm ci`, but the lockfile pins one commit, so compatible fixes would need a pull request here. That goes against U17.
- **A separate required catalog-contract check.** It gives a clearer signal, but the owner chose to keep branch protection unchanged.
- **Vendor a copy of the contract's schema and validate with this catalog's own JSON Schema validator.** It works offline, but the copy would drift from the contract, and the contract's check also tests rules the schema cannot express.
- **Create the release as a draft and publish it after the uploads.** That makes a single release atomic, but it changes the existing release flow and the prune logic. The promote guard gives readers the same guarantee with a smaller change.
