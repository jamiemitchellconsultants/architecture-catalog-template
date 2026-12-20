---
date: 2026-12-20
slug: docs-plan-amend-division-evidence-review-plan-to-enable-not-restrict-60
title: "docs(plan): amend division evidence review plan to enable, not restrict (#60)"
summary: "A new increment 04 changes the built code in five tasks before the skill and the sample. The skill and the sample, now increment 05, then describe the relaxed behaviour, and the division, now increment 06, reads `divisionEvidence`."
kind: product
status: accepted
sequence: 2026-12-20T20:31:58.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/74; merge commit 0859b8a7f1f4bb1a3412a2a0ea58da61bb7ac7be"
---

## Context

The design amendment (PR #72) relaxed the division evidence review after Jamie's review of the decisions: nothing about evidence may block a skilled, trusted maintainer where a warning, a default or a setting will do. Increments 01 to 03 were already built to the old behaviours, the skill and sample increment described them, and the division increment read a provisional `division` key, where confluence-ontology-import ADR 0018 has since fixed `divisionEvidence`.

## Decision

A new increment 04 changes the built code in five tasks before the skill and the sample. The skill and the sample, now increment 05, then describe the relaxed behaviour, and the division, now increment 06, reads `divisionEvidence`. Warnings that a setting changes name that setting. `--review awaiting` reuses the nudge's own counting logic. A review keeps exactly the fields it has.

## Consequences

The remaining build is three increments of 5, 2 and 2 tasks instead of two increments of 2. Increment 04 changes several of this feature's own earlier tests where the amended behaviours change their expectations (B5, B7, B8, B11, B14), and no other existing test. Task numbers 10 to 13 now name different tasks than in the merged plan of PR #64.
