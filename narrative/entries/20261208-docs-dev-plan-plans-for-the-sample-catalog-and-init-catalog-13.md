---
date: 2026-12-08
slug: docs-dev-plan-plans-for-the-sample-catalog-and-init-catalog-13
title: "docs(dev-plan): plans for the sample catalog and init-catalog (#13)"
summary: "- The local acceptance suite reads a frozen baseline of the inherited catalog, `scripts/acceptance/fixtures/approved-catalog/`. Unit tests read the `SampleCatalog`. No test reads the live `catalog/` except to check that it validates."
kind: product
status: accepted
sequence: 2026-12-08T06:36:54.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/17; merge commit 8aa9cba703f67a34e0c0b086847fcce869431a3e"
---

## Context

Planning the test source switch found that about a dozen accepted acceptance tests of features 1 and 54 are pinned to the inherited catalog's exact content: a domain with no authority, entry counts, a one-dimension vocabulary and the catalog's name. The `SampleCatalog` differs from it on each of these by design.

## Decision

- The local acceptance suite reads a frozen baseline of the inherited catalog, `scripts/acceptance/fixtures/approved-catalog/`. Unit tests read the `SampleCatalog`. No test reads the live `catalog/` except to check that it validates. This is B33 and [ADR 0012](docs/adr/0012-sample-fixture-and-frozen-acceptance-baseline.md), Jamie's decision of 2026-12-08, recorded by pushback from the developer to the analyst.
- The build runs in three increments: the template publishes the sample, then `init-catalog`, then the README.
- The developer's calls:
  - the guard test is written in the same task that seeds the template, because the guard file is the marker that lets `seed` run;
  - a catalog with no reference queries publishes a report that says so;
  - B13's local acceptance run in a copy is opt-in, with `CATALOG_COPY_ACCEPTANCE=1`, while its unit tests always run.

## Consequences

- The accepted acceptance tests change only in where they read the catalog.
- Editing the `SampleCatalog` can't break an acceptance test.
- The local walkthroughs prove the toolkit on the frozen baseline, not on the published sample.

---

AI-Fingerprint: sha256:2d65738277c8
