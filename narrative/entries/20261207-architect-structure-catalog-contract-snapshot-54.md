---
date: 2026-12-07
slug: architect-structure-catalog-contract-snapshot-54
title: "[Architect] Structure: catalog contract snapshot (#54)"
summary: "- The snapshot is a pure transform of the index."
kind: product
status: accepted
sequence: 2026-12-07T07:33:16.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/89; merge commit 7d65388258fcdb557ea364593154d4384994533f"
---

## Context

Every publication must release a `CatalogSnapshot` beside the `SemanticIndex` at the same `CatalogRevision`, holding nothing the index does not, checked against Pencils Down's `CatalogContract` 1.0.0 on every pull request and before release. The analyst asked where the snapshot is built, how CI fetches the npx contract check, how index and snapshot stay atomic in the release, and how local runs match CI. The contract check turned out not to enforce the contract's 1,000-entry and 5 MB limits; only the reader does.

## Decision

- The snapshot is a pure transform of the index. The index moves to format 1.1.0 and gains the applicability vocabulary and each domain's concerns, so the two cannot disagree ([ADR 0007](docs/adr/0007-snapshot-as-a-transform-of-the-semantic-index.md)). Pull requests and laptops build it from index records without the search model.
- The contract check runs through npx at the `catalog-contract-v1` tag, as a step in the existing required catalog-validation check rather than a new required check (the owner's choice), and in publication before any release is created. Promote marks a release latest only when it carries both files at the same revision ([ADR 0008](docs/adr/0008-contract-check-pinned-to-the-major-tag-and-gating-release.md)).
- The snapshot builder enforces the 1,000-entry and 5 MB limits itself.
- No offline handling: maintainers manage their own connectivity (the owner's choice).

Rejected: building the snapshot from the catalog model beside the index builder (two code paths that could drift); a `package.json` dependency on pencils-down (the lockfile would pin one commit, against U17); a vendored copy of the contract schema (it would drift); draft-then-publish releases (a bigger change than the promote guard).

## Consequences

Index and snapshot agree by construction, and readers never see a release as latest without both files. Every pull request and publication now depends on GitHub serving the public pencils-down repository; when it cannot, the check fails with its cause and a re-run is the remedy. A failed upload can briefly leave a release that is not latest, which prune removes. A new contract major version is adopted only by changing `scripts/catalog/contract.mjs` (U21, deferred).

---

AI-Fingerprint: sha256:b7103600fa35
