---
date: 2026-12-07
slug: user-docs-acceptance-catalog-contract-snapshot
title: "[User] Docs & acceptance: catalog contract snapshot"
summary: "- B3 is accepted by running Pencils Down 1.1.0's own `catalog consult`, fetched at its `v1.1.0` tag, against a local snapshot file and against the latest release. This replaces a person driving Pencils Down's architect phase."
kind: product
status: accepted
sequence: 2026-12-07T10:20:51.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/105; merge commit 5565b66e59d6cf7828c7497ed69566a3bee73db0"
---

## Context

The user phase had to show that a contract reader can consult the published snapshot with no code written for this catalog. It also had to observe every behaviour in a local build and in the deployed catalog. Some behaviours, such as a failed publication, cannot be produced deliberately against correct content.

## Decision

- B3 is accepted by running Pencils Down 1.1.0's own `catalog consult`, fetched at its `v1.1.0` tag, against a local snapshot file and against the latest release. This replaces a person driving Pencils Down's architect phase. Every outcome the consult reports is known in advance, so the check is automated.
- The contract check's failing path (B6, B7) is checked with a snapshot corrupted by hand and with a simulated check. Correct content cannot make the real check fail on a pull request or a publication.
- Pull-request behaviours (B7, B8, B21, B22) are observed in the deployed environment with throwaway draft pull requests that are never merged.
- B24 is not observed in the deployed environment, by the owner's decision: doing so would need a Required entry merged into the catalog, which U18 keeps out of this feature. #106 follows up with a walkthrough at the keyboard once one is merged.

## Consequences

- Both acceptance layers can be re-run at any time without a person: `npm run acceptance` and `npm run acceptance:deployed`. The deployed layer also re-runs B3 against whatever release is latest.
- The local layer needs `github.com`, because it fetches the contract check and Pencils Down.
- B24's deployed layer stays unobserved until the first Required entry is merged (#106).

---

AI-Fingerprint: sha256:3712887c94b1
