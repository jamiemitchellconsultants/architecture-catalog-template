---
date: 2026-12-20
slug: build-division-evidence-review-increment-03-source-repository-rollup-60
title: "Build: division evidence review, increment 03 source repository rollup (#60)"
summary: "Carry the count as the optional integer `citedBySourceRepositories` on each entry record with fact citations, at index format 1.3.0, and open the evidence block with the same count, both from one `rollup` function, as ADR 0016 and plan…"
kind: product
status: accepted
sequence: 2026-12-20T19:02:56.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/70; merge commit 9446ff0ad18d5a137841f1893f5e78d03ed96784"
---

## Context

Issue #39's decision 10 asked for a "cited by N source repositories" rollup in the index and on the entry page, labelled "source repositories", with the snapshot untouched so Pencils Down needs no change. Increments 01 and 02 gave the catalog committed `ExtractRecord` files and the counting logic that knows which fact citations are superseded.

## Decision

Carry the count as the optional integer `citedBySourceRepositories` on each entry record with fact citations, at index format 1.3.0, and open the evidence block with the same count, both from one `rollup` function, as ADR 0016 and plan #64 set out. Leave it out of the `CatalogSnapshot`. Let the evidence block's text change, and with it #44's test of that text, rather than hide the count behind a default.

## Consequences

Readers of the index and of entry pages see how widely an entry's evidence spreads, and search, strengths and the snapshot are untouched. Index readers get the field additively at 1.3.0. Refreshing a record can now change the generated text of the entries citing it; build brings it into step and the generated-text check catches a record committed without it. A later need for the count in the snapshot would be a contract change.
