---
status: accepted
date: 2026-12-17
feature: 44
---

# 0014 — Extract citations as optional fields, compared by fact

Feature: docs/features/repository-export-import/

## Context

A `SourceCitation` drawn from a `GroupRepository` names that repository, a path and the revision it was read at (B52, B29 of shared-architecture-catalog). A claim drawn from an `ExtractedFact` must also name the code behind it: the `SourceRepository`, the commit, and the paths and lines (B9, B11). Every re-export moves the commit on every page, so comparing a cited page by diff would report nearly every citation as changed (B18). The `SemanticIndex` and `CatalogSnapshot` copy citations in full (B13), and the catalog contract leaves the items of `sources` open.

## Decision

A repository citation of a path under `content/_repository/` carries four more fields, all required there and forbidden elsewhere: `fact` (such as F12), `sourceRepository`, `sourceCommit` (the full commit), and `sourceLocations` (each a path and `lines: [first, last]`). `repository`, `path` and `revision` keep their meaning: the group repository, the page and the revision read. import-compare compares such a citation by fact id. It is unchanged when the statement and the locations' paths and lines are equal, whatever the commits; Jamie confirmed this in review. Otherwise it reports the supersession or the missing fact. The index schema gains the four optional properties, and the index format moves to 1.2.0.

## Consequences

- Every existing citation is still valid, and readers of index 1.1.0 can read 1.2.0.
- An unchanged fact keeps its old commits in the citation, so the cited code is exactly what was read, not the latest.
- Contract 1.0.0 needs no change. A consumer that ignores the extra fields sees an ordinary repository citation.
- A citation from an extract cannot be confused with a guidance source: it is recognisable by `fact`, and the evidence block and pull request description show it as evidence of practice.

## Alternatives considered

- **A third kind of citation, with only the code repository.** It would lose the group repository and revision the claim was read from, which import-compare and the reviewer need. Rejected.
- **One citation per path and lines, without the fact.** It loses the stable fact id, so a re-export could not tell a moved line from a changed claim. Rejected.
- **Compare by page diff, as for Confluence pages.** Every re-export would report every citation as changed. Rejected.
