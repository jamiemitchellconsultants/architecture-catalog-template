---
date: 2026-12-20
slug: docs-feature-amend-division-evidence-review-to-enable-not-restrict-60
title: "docs(feature): amend division evidence review to enable, not restrict (#60)"
summary: "Nothing about division evidence can fail a check. Record problems are warnings, and a record the toolkit cannot use is counted as unrecorded, which keeps every output deterministic."
kind: product
status: accepted
sequence: 2026-12-20T19:37:25.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/72; merge commit e2ae6682642fba68d3bf27dba2ab954fdda18593"
---

## Context

Jamie reviewed the decisions made so far for the division evidence review with one principle: the catalog's maintainers are highly skilled, technical, trusted users, and the tools should enable them with support rather than impose narrow restrictions. A hard block stays only where data integrity, consent or security needs it. Several of the feature's own design calls failed that test: a malformed record failed validation, records could not be hand-edited, the old-extract age and the listed-id count were fixed, repository names had to match in case, a review needed a reason and was dropped on supersession, and propose always refreshed the record. confluence-ontology-import ADR 0018 had also fixed the group's division section as `divisionEvidence`.

## Decision

Nothing about division evidence can fail a check. Record problems are warnings, and a record the toolkit cannot use is counted as unrecorded, which keeps every output deterministic. The old-extract age and the listed-id count become catalog settings with the old values as defaults. Reviews need no reason, can cover many facts at once and survive a refresh. Repository names compare without case. Records may be written by hand, and propose can skip the record. B9 reads `divisionEvidence`. Five restrictions are kept, each for integrity, consent or security, as listed in the change summary.

## Consequences

Maintainers can shape the nudge to their catalog and correct records directly, and no evidence problem ever blocks a pull request; a broken record shows up as warnings and stops influencing counts until fixed. The plan needs an amendment and the merged increments 01 to 03 change in a new build increment: the extract-records rule moves to warnings, import-record and propose gain options, and the rollup lowercases names. The trade-off is that a hand-written mistake is caught only as a warning, which reviewers see in the notice.
