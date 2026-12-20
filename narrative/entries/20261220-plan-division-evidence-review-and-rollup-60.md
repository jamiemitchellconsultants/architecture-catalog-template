---
date: 2026-12-20
slug: plan-division-evidence-review-and-rollup-60
title: "Plan: division evidence review and rollup (#60)"
summary: "Build in five increments: a walking skeleton that carries a record from fetch to pull request, then the nudge, the rollup, the skill and the sample, and last the division, so the build never waits on #112 and stops for an amendment if…"
kind: product
status: accepted
sequence: 2026-12-20T17:31:21.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/64; merge commit d1e13b79ed3021c0a4a7eaa39e51fa661b045a25"
---

## Context

Feature #60's design (ADRs 0015 and 0016) settled that the catalog keeps an `ExtractRecord` per recorded group repository, nudges maintainers with warnings only, and carries a count of source repositories in the `SemanticIndex` and the evidence block but not in the `CatalogSnapshot`. The plan had to cut that into increments a small local model can build one session at a time, meet Q5's budget of two seconds for 100 records of 1,000 facts, and cope with B9 depending on a group configuration format that confluence-ontology-import#112 has not fixed yet.

## Decision

Build in five increments: a walking skeleton that carries a record from fetch to pull request, then the nudge, the rollup, the skill and the sample, and last the division, so the build never waits on #112 and stops for an amendment if #112 fixes another shape. Read records in import-record's own layout with a line reader, falling back to the YAML parser, because the parser alone breaks Q5. Accept that B17 changes the text of the generated evidence block, and with it one existing test of that text, rather than hide the count behind a default.

## Consequences

The build is five sessions, each leaving the catalog buildable, tested and publishable, and existing catalogs with no record behave as before apart from the index format version. A second reader of the record format now exists and must agree with the writer; a test compares the two over every layout import-record writes. The division increment may need amending once #112's architecture merges. Every step of the detailed plan reproduces a proven build, so a build that diverges from it is a reason to stop and raise it.
