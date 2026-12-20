---
date: 2026-12-20
slug: build-division-evidence-review-increment-02-review-nudge-60
title: "Build: division evidence review, increment 02 review nudge (#60)"
summary: "Report evidence awaiting review as warnings only, through a new `evidence-review` rule and one line in the reviewer notice, from the counting logic in `scripts/catalog/evidence.mjs`, as ADR 0015 and plan #64 set out."
kind: product
status: accepted
sequence: 2026-12-20T18:31:06.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/68; merge commit 98026af9f93aeca0e50e17436937204ea15a673f"
---

## Context

Feature #60 exists because maintainers may not review the evidence of practice that division exports bring into the catalog. Increment 01 (#66) gave the catalog committed `ExtractRecord` files, but nothing yet reports on them. Issue #39's decision 11 asked for a nudge that never blocks: pull-request warnings and a reviewer-notice line first.

## Decision

Report evidence awaiting review as warnings only, through a new `evidence-review` rule and one line in the reviewer notice, from the counting logic in `scripts/catalog/evidence.mjs`, as ADR 0015 and plan #64 set out. Read records in import-record's own layout with a line reader that falls back to the YAML parser, because the parser alone took about two seconds for 100 records of 1,000 facts and would break Q5's budget.

## Consequences

Every catalog pull request now shows which recorded evidence awaits review, which citations are superseded and which extracts are old, and none of it can fail a check. A second reader of the record format exists beside the writer; a test compares it with the YAML parser over every layout import-record writes. The nudge knows only about recorded groups, and the notice's count of unrecorded groups nudges maintainers to record them.
