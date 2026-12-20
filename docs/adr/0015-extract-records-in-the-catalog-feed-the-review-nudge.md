---
status: accepted
date: 2026-12-20
feature: 60
---

# 0015 — Extract records in the catalog feed the review nudge

Feature: docs/features/division-evidence-review/

## Context

Issue #39 decision 11 asks for a nudge, never a block, so that maintainers review division evidence: warnings for facts no entry cites, citations of superseded facts and old exports (B3–B5), and a line in the reviewer notice (B6). The checks that would show it, `catalog-check` and the notice, run in CI on the catalog repository alone, with no access to any `GroupRepository`, and a `SourceCitation` does not record whether its extract came through a division (decision 6). A CI read credential for group repositories is not agreed, which is why the weekly digest waits (#61). So the nudge needs evidence state that the catalog itself holds. A warning that can never be cleared is soon ignored, so a maintainer also needs to record that a fact was reviewed and supports no entry (B7).

## Decision

The catalog keeps one `ExtractRecord` per recorded `GroupRepository`, as YAML under `catalog/evidence/`, written only by `import-record` (and by propose with `--fetched`) from a maintainer's fetch, and merged through the usual reviewed pull request. Its shape is closed:

```yaml
schemaVersion: 1
repository: example-org/payments-group   # as citations name it
revision: <full commit fetched>
source: { repository: example-org/payments, commit: <full commit> }
exportedOn: 2026-12-01                    # last commit at revision that changed content/_repository
division: { repository: example-org/division, commit: <full commit> }   # optional
facts:
  - { id: F1, topic: system }
  - { id: F3, topic: system, superseded: { cause: lines-changed, replacedBy: [F9] } }
reviews:
  - { fact: F7, reason: "Test harness only", reviewer: some-login, date: 2026-12-20 }
```

The record holds ids and topics, never statements. Facts and reviews are sorted by fact number. A review is kept on refresh only while its fact is in force. One module, `evidence.mjs`, computes everything from records and citations. The rule `evidence-review` reports only warnings; the rule `extract-records` reports errors only for a malformed record. Old means `exportedOn` more than 90 days before the check, a constant like `stale-authority`'s 180.

## Consequences

The nudge works in CI with no new credential, and its state is reviewed like any other catalog change, so a record can be read, diffed and corrected. It nudges only about groups someone has recorded, and only as freshly as their last fetch; the old-extract warning and the notice's count of cited but unrecorded groups (B10) nudge that too. Every import now leaves a record in its pull request, and refreshing a record can change the generated evidence block of the entries that cite it. A malformed record can fail validation, as any broken catalog file can, but the evidence it records never fails a check. The weekly digest (#61) can read the same records.

## Alternatives considered

- **The pull-request description only.** propose already has the fetch, so it could list uncited and superseded facts. Rejected: the description is gone once merged, so the catalog could never say which facts await review across all entries, and no later pull request would see it.
- **A CI read credential for group repositories now.** It would make every check current. Rejected for this stage: the credential is not agreed (decision 11), and the digest feature is where it belongs.
- **Committing the fetched pages or statements.** Richer warnings, but the catalog would hold a copy of group content beyond what entries cite, with its own staleness and visibility questions. Ids and topics are enough to nudge; the maintainer reads statements by fetching.
- **Errors instead of warnings for evidence state.** Rejected: Jamie asked for a nudge, not a hard block.
