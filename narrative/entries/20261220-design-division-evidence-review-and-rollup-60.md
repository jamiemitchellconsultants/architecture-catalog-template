---
date: 2026-12-20
slug: design-division-evidence-review-and-rollup-60
title: "Design: division evidence review and rollup (#60)"
summary: "Build the nudge and the rollup as one lite feature on one counting logic."
kind: product
status: accepted
sequence: 2026-12-20T16:29:17.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/62; merge commit fd5fe94d3a7cbb51239e210c1ec616798984b3a6"
---

## Context

Issue #39 settled how division ontology instances become evidence of practice in the catalog: division-ontology#441 publishes a usage projection, confluence-ontology-import#112 turns it into extract facts in a `GroupRepository`, and the catalog reads those facts with the reader #44 built. Jamie raised one worry while settling it: maintainers may not actually review the evidence. The converter puts every fact on one topic page, nothing tells a maintainer which imported facts no entry cites or which cited facts have been superseded, and because the converter runs only when an owner team member remembers to, evidence quietly ages. Decision 11 asked for a nudge that never blocks, starting with pull-request warnings and a reviewer-notice line, with a weekly digest later once a CI read credential is agreed. Decision 10 asked for a "cited by N source repositories" rollup in the index and on the entry page, with the snapshot unchanged. The catalog's checks run with no access to group repositories, and a citation does not say whether it came through a division.

## Decision

Build the nudge and the rollup as one lite feature on one counting logic. The catalog keeps an `ExtractRecord` per recorded `GroupRepository` under `catalog/evidence/`, written by a new `import-record` command (and by propose with `--fetched`) from the maintainer's fetch and merged by review: the revision, source and commit, the date the extract last changed, an optional division, every fact id with its topic and whether it is in force, and `FactReview` items with which a maintainer clears a fact they rejected. A new `evidence-review` rule reports only warnings for facts awaiting review, citations of superseded facts and extracts older than 90 days, and the reviewer notice gains one line with those counts ([ADR 0015](``` https://github.com/jamiemitchellconsultants/architecture-catalog-template/blob/claude/project-thread-c02hqz/docs/adr/0015-extract-records-in-the-catalog-feed-the-review-nudge.md)). ``` Each index entry record gains `citedBySourceRepositories` at format 1.3.0, and the evidence block opens with the same count; the snapshot does not carry it ([ADR 0016](```` https://github.com/jamiemitchellconsultants/architecture-catalog-template/blob/claude/project-thread-c02hqz/docs/adr/0016-cited-by-rollup-in-the-index-not-the-snapshot.md)). ```` The nudge covers every extract, naming the division where a group records one. The weekly digest is parked as #61.

## Consequences

The nudge works in CI with no new credential, and its state is reviewed catalog content that can be read and corrected. It knows only about groups someone has recorded, and only as freshly as their last fetch, which the old-extract warning and the notice's count of unrecorded groups also nudge. Every import now leaves a record in its pull request, and refreshing a record can change the generated evidence block of the entries citing it. Records hold fact ids and topics, never statements. Index readers get the count additively and the snapshot stays byte-identical, so Pencils Down needs nothing; a later need for the count in the snapshot would be a contract change. The count never sets, suggests or orders strength. Reading a group's division section waits on confluence-ontology-import#112's format and is planned as the last increment so the build never waits on it.
