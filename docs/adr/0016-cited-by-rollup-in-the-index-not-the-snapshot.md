---
status: accepted
date: 2026-12-20
feature: 60
---

# 0016 — Cited-by rollup in the index, not the snapshot

Feature: docs/features/division-evidence-review/

## Context

Readers want to see how widely an entry's practice spreads (outcome 3). Issue #39 decision 10 settles that the count is built in the `SemanticIndex` and on the entry page, labelled "source repositories" because one system can span several, and that the `CatalogSnapshot` is unchanged. The `CatalogContract` lets a provider add fields readers ignore, but this catalog's ontology says it follows the contract and never extends it with fields of its own; putting the count in the snapshot would need contract 1.1.0 and a release of both Pencils Down editions. The count must never feed strength (outcome 4), and the snapshot is a transform of the index (ADR 0007).

## Decision

Each entry record of the index carries the optional integer `citedBySourceRepositories`: the number of distinct `sourceRepository` values, compared without regard to case (amended 20 Dec 2026, as GitHub compares repository names), among the entry's fact citations that no `ExtractRecord` shows superseded. It is absent for an entry with no fact citations and can be 0. The index format moves from 1.2.0 to 1.3.0, a minor and additive change. The entry's generated "Evidence of practice" block opens with the same number from the same function. The snapshot transform maps entry fields one by one and does not map this one, and search does not read it.

## Consequences

Index readers and entry pages get the count without any contract change, and existing 1.2.0 readers ignore the field. The snapshot stays byte-identical, so Pencils Down needs nothing. A test proves the snapshot is unchanged and that search results do not move with the count. Semantic matching, when it comes, can sit beside the field in the index. If a consumer of the snapshot later needs the count, that is a contract change for Pencils Down to make, not a field this catalog adds.

## Alternatives considered

- **Add it to the snapshot.** Pencils Down consult and `feature-analyze` could show it, but it needs contract 1.1.0, a pencils-down-dev release and a rule change here, putting three more repositories on the path (decision 10, option C).
- **Count systems.** A fact names a `SourceRepository`, not a system, so "systems" would overclaim.
- **Count every fact citation, superseded or not.** Simpler, but it would keep counting practice the code no longer shows; superseded citations already get their own warning.
