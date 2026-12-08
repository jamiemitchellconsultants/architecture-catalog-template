---
date: 2026-12-07
slug: dev-plan-catalog-contract-snapshot-54
title: "[Dev] Plan: catalog contract snapshot (#54)"
summary: "- Six increments. (1) A walking skeleton: the 1.1.0 index, a snapshot with every field the contract requires, the real check at a resolved commit, and a release that carries both files or none. (2) The check on every pull request."
kind: product
status: accepted
sequence: 2026-12-07T08:35:38.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/93; merge commit 2d9dbf51ce851ff9bff6f00ffb400c3310cc3ffd"
---

## Context

The PO, analyst and architect phases of #54 are merged, including the architect's amendment (ADR 0009, which supersedes 0008). The developer's plan has to deliver 25 behaviours and 6 quality attributes in increments that can each be merged and deployed. The release flow, the external contract check and the index format change are the risky parts. Several existing tests quote the strength list, the validate output or the 1,000-entry catalog, and this feature changes all three.

## Decision

- Six increments. (1) A walking skeleton: the 1.1.0 index, a snapshot with every field the contract requires, the real check at a resolved commit, and a release that carries both files or none. (2) The check on every pull request. (3) Domain concerns. (4) The remaining entry fields. (5) `Required`. (6) The P2 behaviours: local parity, the format document and the skills.
- One process seam, `io.contract`, so tests never reach the network. One opt-in test runs the real check, and catalog-toolkit-tests turns it on, so every pull request measures Q2 on a cold cache.
- `validate` gains `--revision` (catalog-validation passes the pull request's head commit), `--repository` and `--without-contract-check` (the publication's validate step uses it, so the check runs once there).
- The check's exit code is the verdict. Its lines become annotations where the runner can read them, and are shown as they are where it cannot.
- C18 is applied to every `localeCompare` in the toolkit, with a guard test, not only to the files the architecture lists.
- B25's mandate reaches the pull request through a new `propose --mandate-file`, which fills a "## Mandate" section, as the owner team's confirmation already does.

Rejected: a separate snapshot of uncommitted content for a local validate. The plan states which commit the snapshot was built at instead. Also rejected: relying on npm's cache to meet Q2. It is measured cold instead.

## Consequences

The build can stop safely after any increment. After increment 1, releases carry a snapshot that passes with warnings for the SHOULD fields, until increment 4. Existing tests change only where they quote text this feature changes, or where they need `--without-contract-check`. Every pull request and publication now depends on GitHub serving the pencils-down repository, as ADR 0009 accepted. Still open for review: the templates' "Required for…" guidance wording now sits beside a strength named `Required`. The plan keeps the template convention.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:47312e47194d
