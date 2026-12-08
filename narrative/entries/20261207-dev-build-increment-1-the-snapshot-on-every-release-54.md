---
date: 2026-12-07
slug: dev-build-increment-1-the-snapshot-on-every-release-54
title: "[Dev] Build increment 1: the snapshot on every release (#54)"
summary: "Every publication now builds the snapshot from the index it releases, runs the contract check at the commit `catalog-contract-v1` resolves to, and names that commit in the release description."
kind: product
status: accepted
sequence: 2026-12-07T09:04:13.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/95; merge commit 9330c2b44ee47c14b6f45c757bac8f172d391f17"
---

## Context

The publication released only the SemanticIndex. Consumers of the CatalogContract need a CatalogSnapshot at the same revision, checked by the contract's own check, and never a release that carries one file without the other (ADR 0007, ADR 0009).

## Decision

Every publication now builds the snapshot from the index it releases, runs the contract check at the commit `catalog-contract-v1` resolves to, and names that commit in the release description. A release that cannot carry both files is deleted with its tag. The latest release is never refreshed or deleted. The toolkit sorts ordinally everywhere, so ordering does not depend on the machine's locale.

## Consequences

The first release after merge carries `catalog-snapshot.json`. Its run log shows the check's SHOULD warnings until increments 3 and 4 add the missing fields. Warnings never block. A re-run on a commit whose release is already latest now fails instead of refreshing it. The index moves to format 1.1.0, which is additive.

---

AI-Fingerprint: sha256:16912208a5c2

🤖 Generated with [Claude Code](https://claude.com/claude-code)
