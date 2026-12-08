---
status: accepted
date: 2026-12-08
feature: 13
supersedes: ["0010"]
---

# 0012 — The sample catalog is a bundled fixture; acceptance reads a frozen baseline

Feature: docs/features/sample-catalog/

## Context

ADR 0010 had every toolkit test and the local acceptance suite read the `SampleCatalog`. Planning
found about a dozen accepted acceptance tests of features 1 and 54 pinned to the inherited
catalog's exact content: a domain with no authority, entry counts, a one-dimension vocabulary and
the catalog's name. The `SampleCatalog` differs on each by design. B33 replaces B21.

## Decision

- The `SampleCatalog` lives in `test/fixtures/sample-catalog/`. `npm run seed` writes it into
  `catalog/`, and in the template `catalog/` must hold exactly what seeding an empty catalog
  produces, compared both ways (guard test, B6).
- Unit tests that need catalog content read the `SampleCatalog` fixture.
- The local acceptance suite reads `scripts/acceptance/fixtures/approved-catalog/`, a frozen copy of
  the catalog as the template inherited it, made once and changed only with the tests that use it.
- The only test of the live `catalog/` is that it validates.

## Consequences

- Every copy can prove its toolkit whatever its content, and the accepted acceptance tests stay as
  written apart from where they read.
- Editing the `SampleCatalog` cannot break an acceptance test; the sample is checked by the
  `SampleCatalog` unit tests, the guard and each publication's quality report.
- The local walkthroughs prove the toolkit on the frozen baseline, not on the published sample.

## Alternatives considered

- **ADR 0010 as written: acceptance reads the `SampleCatalog`.** Rejected by Jamie (2026-12-08):
  about a dozen accepted tests would be rewritten, and every later change to the sample would risk
  breaking acceptance.
- **Keep acceptance on the live `catalog/`.** Rejected (U1): it fails in any copy that clears the
  sample.
