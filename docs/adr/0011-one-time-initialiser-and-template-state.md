---
status: accepted
date: 2026-12-08
feature: 13
---

# 0011 — One-time initialiser, with the template's state read from the tree

Feature: docs/features/sample-catalog/

## Context

A team tries the catalog out in a copy, then clears the sample (B9–B16, B23–B26). `seed` must
refuse once a copy is initialised (B28), the guard tests must run only in the template (B25), and
the deployed layer must check the copy's own repository (B27). These need one shared answer to
"is this the template?" and "is this copy initialised?".

## Decision

- `init-catalog` is a one-time local command modelled on division-ontology's `init-division`. It
  plans every change in memory, validates the catalog as it would be, and writes nothing unless
  every check passes. It removes only sample ids, keeps a team's own entries, and removes the
  exported `templateHistory` and `templateOnlyTests` paths, which include the guard test, its own
  tests and the deployed acceptance files.
- A copy is initialised when `scripts/template.test.mjs` is absent.
- The template is recognised by repository identity: `GITHUB_REPOSITORY` in CI, the `origin`
  remote locally.

## Consequences

- No marker file or setting to keep in step; the tree says what state it is in.
- Deleting `scripts/template.test.mjs` by hand makes a copy look initialised; `seed` then refuses.
- A copy whose `origin` points at the template (a plain clone, not "Use this template") runs the
  guard tests, which is right: it is the template.

## Alternatives considered

- **A marker file written by `init-catalog`.** Rejected: one more file that could drift from the
  tree it describes.
- **A setting in `catalog.yml`.** Rejected: `catalog.yml` is catalog content, published in the
  snapshot.
- **A GitHub action that initialises on first push.** Rejected: it needs the stewards' logins and
  write access in CI, and runs before a team has tried the sample out.
