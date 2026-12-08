---
status: superseded
superseded-by: "0012"
date: 2026-12-08
feature: 13
---

# 0010 — The sample catalog is a bundled fixture that toolkit tests read

Feature: docs/features/sample-catalog/

## Context

The template must publish a working synthetic catalog (B1–B5) and copies must clear it out
(B9, B23), yet the toolkit's own tests read the repository's `catalog/` and would fail once a copy
empties it (B13, B21). division-ontology solved the same problem with a bundled fixture and a
guard test.

## Decision

The `SampleCatalog` lives in `test/fixtures/sample-catalog/`. `npm run seed` writes it into
`catalog/`, and in the template `catalog/` must hold exactly what seeding an empty catalog
produces, compared both ways so an added entry fails as surely as an edited one (guard test, B6). The
toolkit's tests and local acceptance read the fixture; the only test of the live `catalog/` is that
it validates.

## Consequences

- Every copy can prove its toolkit whatever its content.
- Changing the sample means editing the fixture and running `npm run seed`; editing `catalog/` in
  the template by hand fails the guard.
- The fixture is the one source of the sample's ids, used by `seed`, `init-catalog` and the
  publication note.

## Alternatives considered

- **Keep tests on `catalog/` and have `init-catalog` remove the ones that need sample content.**
  Rejected by Jamie (U1): copies would stop testing those toolkit behaviours.
- **Generate the sample in code.** Rejected: harder to read and review than catalog files in the
  same format a team will write.
