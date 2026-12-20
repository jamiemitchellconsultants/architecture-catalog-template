---
status: accepted
date: 2026-12-20
feature: 60
---

# 0015 — Extract records in the catalog feed the review nudge

Feature: docs/features/division-evidence-review/

Amended on 20 Dec 2026 after Jamie's review: the catalog's maintainers are skilled, trusted users, so nothing here may block them where a warning, a default or a setting will do.

## Context

Issue #39 decision 11 asks for a nudge, never a block, so that maintainers review division evidence: warnings for facts no entry cites, citations of superseded facts and old exports (B3–B5), and a line in the reviewer notice (B6). The checks that would show it, `catalog-check` and the notice, run in CI on the catalog repository alone, with no access to any `GroupRepository`, and a `SourceCitation` does not record whether its extract came through a division (decision 6). A CI read credential for group repositories is not agreed, which is why the weekly digest waits (#61). So the nudge needs evidence state that the catalog itself holds. A warning that can never be cleared is soon ignored, so a maintainer also needs to record that a fact was reviewed and supports no entry (B7).

## Decision

The catalog keeps one `ExtractRecord` per recorded `GroupRepository`, as YAML under `catalog/evidence/`, written by `import-record` (and by propose with `--fetched`, unless `--no-record`) from a maintainer's fetch, or by a maintainer's own hand, and merged through the usual reviewed pull request. Its shape is:

```yaml
schemaVersion: 1
repository: example-org/payments-group   # as citations name it
revision: <full commit fetched>
source: { repository: example-org/payments, commit: <full commit> }
exportedOn: 2026-12-01                    # last commit at revision that changed content/_repository
division: { repository: example-org/division, commit: <full commit> }   # optional, from divisionEvidence
facts:
  - { id: F1, topic: system }
  - { id: F3, topic: system, superseded: { cause: lines-changed, replacedBy: [F9] } }
reviews:
  - { fact: F7, reason: "Test harness only", reviewer: Some Maintainer, date: 2026-12-20 }   # reason optional
```

The record holds ids and topics, never statements. Facts and reviews are sorted by fact number. A refresh keeps every review; a review of a superseded fact simply stops mattering. One module, `evidence.mjs`, computes everything from records and citations, matching repository names without regard to case. Both rules, `evidence-review` and `extract-records`, report only warnings: a field the toolkit cannot use is skipped, and a record it cannot use at all (unreadable, another `schemaVersion`, no repository, or a second record for the same repository) is counted as unrecorded. Old means `exportedOn` more days before the check than `evidence.oldAfterDays` in `catalog/catalog.yml`, 90 by default and 0 for never; an awaiting-review warning lists `evidence.listedFactIds` ids, 10 by default and 0 for all.

## Consequences

The nudge works in CI with no new credential, and its state is reviewed like any other catalog change, so a record can be read, diffed and corrected. It nudges only about groups someone has recorded, and only as freshly as their last fetch; the old-extract warning and the notice's count of cited but unrecorded groups (B10) nudge that too. Every import now leaves a record in its pull request unless the maintainer opts out, and refreshing a record can change the generated evidence block of the entries that cite it. No record, and no setting, can fail validation: a broken record shows up as warnings and stops influencing counts until it is fixed, which a reviewer sees in the reviewer notice. The weekly digest (#61) can read the same records.

## Alternatives considered

- **The pull-request description only.** propose already has the fetch, so it could list uncited and superseded facts. Rejected: the description is gone once merged, so the catalog could never say which facts await review across all entries, and no later pull request would see it.
- **A CI read credential for group repositories now.** It would make every check current. Rejected for this stage: the credential is not agreed (decision 11), and the digest feature is where it belongs.
- **Committing the fetched pages or statements.** Richer warnings, but the catalog would hold a copy of group content beyond what entries cite, with its own staleness and visibility questions. Ids and topics are enough to nudge; the maintainer reads statements by fetching.
- **Errors instead of warnings for evidence state.** Rejected: Jamie asked for a nudge, not a hard block.
- **Errors for a malformed record, a fixed 90 days and ten ids, exact-case names, required reasons, reviews dropped on supersession, and no hand edits.** This was the decision until 20 Dec. Rejected on review: each one restricted trusted maintainers where a warning or a default does the job, and none guards data integrity, consent or security, because a record the toolkit cannot use is simply left out of every count.
