---
status: accepted
date: 2026-12-07
feature: 54
---

# 0007 — The catalog snapshot is a transform of the semantic index

Feature: docs/features/catalog-contract-snapshot/

## Context

Each publication must release a `CatalogSnapshot` beside the `SemanticIndex`. Both must name the same `CatalogRevision` and give each entry the same link (B5, Q6). The snapshot must hold no value the index records do not, apart from the contract's field names and the lower-cased strengths (Q4). It must be the same file whether it is built in a pull request, on a laptop or at publication (B7, B9, Q1). It must add little time to a pull request, whose check has no search model (Q2). Two of its values are not in a format 1.0.0 index: the `ApplicabilityVocabulary`, which the snapshot header carries in full (B2, B4), and each `GuidanceDomain`'s concerns, which entries inherit (B12, B13).

## Decision

The snapshot builder is a pure function from index-shaped data to a `CatalogSnapshot`. It never reads the catalog files.

- At publication, it reads the `semantic-index.json` that is about to be released.
- On a pull request and on a laptop, it reads the records `buildIndex` returns at the revision with no embedders, which is the same code with no model.
- The index moves to format 1.1.0 and gains two optional fields, always written from 1.1.0 on: `catalog.vocabulary` (each dimension with its description and its values in file order) and `concerns` on each domain record. The schema keeps its v1 name.

## Consequences

- The index and the snapshot cannot disagree on a revision, a link, a summary or a strength, because one is computed from the other. Q4 holds by construction.
- Index readers get the vocabulary and the domain concerns too, which the catalog's own search can use later.
- The snapshot depends on the index format. A later index change that drops or renames a field the builder reads has to change the builder in the same pull request. The builder's tests catch it.
- Building a snapshot needs no model, so it costs a pull request only the time it takes to build records.

## Alternatives considered

- **Build the snapshot from the catalog model, next to the index builder.** Just as direct, but the two files would be built by two pieces of code from the same input, and could drift. Q4 would then need its own test instead of holding by design.
- **Have the snapshot read the vocabulary and the concerns from the catalog files, and everything else from the index.** This avoids changing the index, but breaks Q4: the snapshot would hold values the index does not.
- **Make the snapshot a view inside the index file.** One file fewer, but contract readers would have to download the vectors and know this catalog's format, which defeats the point of a provider-neutral contract.
