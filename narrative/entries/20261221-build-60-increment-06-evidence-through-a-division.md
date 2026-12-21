---
date: 2026-12-21
slug: build-60-increment-06-evidence-through-a-division
title: "Build #60 increment 06: evidence through a division"
summary: "Read `divisionEvidence` from the group's `confluence-import.json` at the revision being recorded. Copy its repository and commit into the `ExtractRecord`, and name that division in the nudge's warnings."
kind: product
status: accepted
sequence: 2026-12-21T04:20:44.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/80; merge commit d084bdf0d8442faa94e925cee3490c0659b52819"
---

## Context

Issue #39's decision 6 records the division and its commit in the group's `confluence-import.json`, with no change to the extract format. confluence-ontology-import ADR 0018 fixed that section as `divisionEvidence` {repository, sourceId, commit, committedAt}. Maintainers reviewing evidence in the catalog had no way to tell that a group's facts came through a division.

## Decision

Read `divisionEvidence` from the group's `confluence-import.json` at the revision being recorded. Copy its repository and commit into the `ExtractRecord`, and name that division in the nudge's warnings. An absent configuration or section means no division and no warning, so groups that import only from Confluence are unaffected. A configuration or section that is present but cannot be used still gives no division and never fails the command, but import-record says what is wrong, so a mistyped pin is not invisible.

## Consequences

Evidence that reached a group through a division is visible as such in the catalog's records and warnings, which is what the soft nudge in decision 4 needs. The catalog now depends on the `divisionEvidence` key staying as ADR 0018 defines it. A rename of the section would still be silent, because an absent section is the normal Confluence-only case. A malformed pin is no longer silent. All six increments are built, so the user phase comes next.
