---
status: accepted
date: 2026-12-07
feature: 54
supersedes: ["0008"]
---

# 0009 — The contract check runs at a resolved commit, and no partial release is left behind

Feature: docs/features/catalog-contract-snapshot/

## Context

Every pull request must run the `CatalogContract`'s check on a snapshot built from its head, failing on errors but not on warnings (B7, B8). A publication whose snapshot fails must release nothing and leave the previous release latest (B6). Every release created after this feature must carry both `semantic-index.json` and `catalog-snapshot.json` at one revision (B1, Q6). A maintainer must get the same check result locally as the pull request (B9). The check is pinned to the contract's major tag, so compatible fixes arrive without a change here (U17). It is an npx package with no dependencies, in the public pencils-down repository. It does not test the contract's 1,000-entry and 5 MB limits; only the reader enforces those (Q3).

ADR 0008 decided most of this. A `feature-analyze` run, raised as pushback from the developer's plan step, found two gaps in it.

- **Partial releases.** GitHub cannot create a release and upload its files in one atomic step. ADR 0008 accepted that a failed upload could leave an `index-<short>` release with only some of its files, and relied on promote never marking it latest. That breaks B1 and Q6. ADR 0008 also said prune removes such a release "in time", but prune keeps the ten most recent releases whatever they hold.
- **A floating check.** Because the check floats on the major tag, a fix released by pencils-down can change the result for an unchanged catalog between two runs, or turn a green catalog red with no change here. B9's "same check result" then cannot be shown. ADR 0008 recorded only the benefit of the floating tag.

The owner decided to close the first gap by deleting the incomplete release, and asked the architect to fix the second. The owner had already chosen to keep branch protection as it is, and not to plan for working offline.

## Decision

- A `contract-check` subcommand resolves the major tag held in `scripts/catalog/contract.mjs` (`catalog-contract-v1`) to the commit it points at, with `git ls-remote` on the public pencils-down repository. It then runs `npx --yes --package=github:jamiemitchellconsultants/pencils-down#<commit> pencils-down-catalog-check <file>`. Its first line names the commit and the tag. It passes the check's output through as annotations, and fails on any exit other than 0, including a failed resolution or download.
- The rules part of `validate`, which is what the required catalog-validation check runs, builds the snapshot at the revision under check and runs the contract check. There is no new required check.
- In the publication's build job, the snapshot is built and checked after the index, before the secret scan and before any release is created. `publish create` refuses to run unless the index, the snapshot and the release name the same commit. If creating the release or uploading any file fails, it deletes that release and its tag, then fails. A cleanup step, `publish discard --revision`, runs when the job fails or is cancelled, and does the same for a run that died before it could clean up. Neither ever deletes the release that is marked latest, and `publish create` refuses to refresh a release that is already latest. The release description names the contract check commit that passed.
- `publish promote` marks a release latest only when it carries both files. This is now a second guard.
- The snapshot builder enforces the 1,000-entry and 5 MB limits itself.

## Consequences

- A snapshot that breaks the contract cannot merge. If one still fails at publication, no release is left for that revision, and the previous release stays latest.
- Every release, apart from one still being uploaded, carries both files at one revision (B1, Q6). Readers can only ever see the latest release, which always does.
- Every result names the commit of the check that produced it, so a local result and a pull request result can be compared like for like. A difference between two runs at the same check commit is a real difference in the catalog.
- A compatible fix to the check still reaches the catalog's CI by itself, the next time the tag moves. When such a fix changes a result, the report shows that the check commit changed. A breaking contract change needs a new major tag, which only a change to `contract.mjs` adopts (U21).
- Every pull request and publication depends on GitHub serving the pencils-down repository. When it cannot, the check fails with its cause, and a re-run is the remedy.
- A re-run of a publication whose release is already latest does nothing to that release. Changing it means publishing a new commit.

## Alternatives considered

- **Keep incomplete releases, and rely on promote alone (ADR 0008).** Readers would still never see them as latest, but B1 and Q6 would be false for those releases. The owner chose deletion.
- **Create the release as a draft and publish it after the uploads.** That makes a single release atomic, but it changes the existing release flow and the prune logic, and a run that dies still leaves a draft to clean up.
- **Pin the check to an exact commit in `contract.mjs`.** Results would be fully reproducible, but every compatible fix would need a pull request here, which goes against U17.
- **Add pencils-down to `package.json` as a GitHub dependency.** The download would be cached with `npm ci`, but the lockfile pins one commit, so it has the same drawback as pinning a commit.
- **A separate required catalog-contract check.** It gives a clearer signal, but the owner chose to keep branch protection unchanged.
- **Vendor a copy of the contract's schema.** It would drift from the contract, and the check also tests rules the schema cannot express.
