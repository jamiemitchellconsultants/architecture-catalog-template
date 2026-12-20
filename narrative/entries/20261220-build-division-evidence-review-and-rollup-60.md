---
date: 2026-12-20
slug: build-division-evidence-review-and-rollup-60
title: "Build: division evidence review and rollup (#60)"
summary: "Ship the `ExtractRecord` files written by import-record and refreshed by propose, the `extract-records` and `evidence-review` rules, the reviewer notice's evidence line, `citedBySourceRepositories` in the index at format 1.3.0 with the…"
kind: product
status: accepted
sequence: 2026-12-20T18:16:17.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/66; merge commit d23982f38db744e71271a1a250717f6ccf513ae2"
---

## Context

Feature #60 gives the catalog a nudge, never a block, so maintainers review the evidence of practice that division exports bring in, and a count of source repositories behind each entry. The design (#62) and plan (#64) are merged. This pull request is the code that carries them out.

## Decision

Ship the `ExtractRecord` files written by import-record and refreshed by propose, the `extract-records` and `evidence-review` rules, the reviewer notice's evidence line, `citedBySourceRepositories` in the index at format 1.3.0 with the matching line in the evidence block, the catalog-import skill's record and review steps, the sample's record, and the division a record names, exactly as ADRs 0015 and 0016 and the plan set out. No count or nudge sets, suggests or orders an entry's strength.

## Consequences

Catalogs synced from this template can see which recorded evidence awaits review, which citations have been superseded and which extracts have grown old, on every pull request and without any access to group repositories. The index format moves to 1.3.0, an additive change, and the snapshot is unchanged. Records are reviewed catalog content, refreshed only when a maintainer fetches a group.
