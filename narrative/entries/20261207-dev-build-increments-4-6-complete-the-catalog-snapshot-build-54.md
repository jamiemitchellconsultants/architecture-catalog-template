---
date: 2026-12-07
slug: dev-build-increments-4-6-complete-the-catalog-snapshot-build-54
title: "[Dev] Build increments 4–6: complete the catalog snapshot build (#54)"
summary: "Snapshot entries carry their owning domain, alternatives, agent considerations and sources from the index, and leave out what is empty."
kind: product
status: accepted
sequence: 2026-12-07T09:49:26.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/101; merge commit 86303a84c9ca17eaf43353d6db4b27c3a7f0362a"
---

## Context

The snapshot lacked the SHOULD fields of the CatalogContract, and the catalog had no strength for a house mandate. Every Required entry needs a traceable reason, so a mandate can't be claimed without one being stated.

## Decision

Snapshot entries carry their owning domain, alternatives, agent considerations and sources from the index, and leave out what is empty. `Required` joins the strength scale as the strongest positive strength, held in one place so no reader can miss it. A pull request that sets it quotes the stated mandate, and the skills propose it only when a mandate is stated. Local runs and the Docker service give the same snapshot and check result as CI.

## Consequences

The contract check now passes this catalog with no warnings. `Required` changes ranking for equally relevant results, and every message that lists the positive strengths. A `Required` entry with no mandate quoted is not refused by validation: the skills and review enforce it. The first publication after merge carries a complete snapshot.

---

AI-Fingerprint: sha256:7db9189f9d51

🤖 Generated with [Claude Code](https://claude.com/claude-code)
