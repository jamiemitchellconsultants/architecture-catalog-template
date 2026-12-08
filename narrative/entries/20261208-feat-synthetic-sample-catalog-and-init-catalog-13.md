---
date: 2026-12-08
slug: feat-synthetic-sample-catalog-and-init-catalog-13
title: "feat: synthetic sample catalog and init-catalog (#13)"
summary: "- The sample is a bundled fixture that the template's `catalog/` must equal, kept honest by a template-only guard test (ADR 0012, superseding ADR 0010)."
kind: product
status: accepted
sequence: 2026-12-08T07:40:43.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/19; merge commit 3c9406277763d0bc4f0efd5c71aff34d3c3c6790"
---

## Context

The template has to be public and show a working catalog, but it inherited a thin one, and anyone starting a catalog from it had to strip the sample, reset the narrative and code owners and remove the template's planning history by hand. While writing acceptance, the user phase found that the build's own B13 test could never fail: a nested `node --test` that inherits `NODE_TEST_CONTEXT` reports to a parent that is not listening and exits 0 whatever happens.

## Decision

- The sample is a bundled fixture that the template's `catalog/` must equal, kept honest by a template-only guard test (ADR 0012, superseding ADR 0010).
- A copy becomes its own catalog through one `init-catalog` run, with "initialised" meaning `scripts/template.test.mjs` is gone (ADR 0011).
- Nested test runs, in B13 and in the new acceptance tests, start from `nestedTestEnv()`, which leaves out `NODE_TEST_CONTEXT`. This was raised as pushback from the user to dev-build on #13 and answered in 4712edb, test first.
- The deployed checks for the sample go in `deployed.acceptance.mjs`, which `init-catalog` already removes from a copy. A new deployed file would not be on `init-catalog`'s explicit list, and it would break B17.
- In lite mode the runbook, user guide and acceptance are one User section of `feature.md`, not three `05-*.md` files.

## Consequences

- The template's releases publish the invented sample once this merges. Its first release is what the deployed acceptance and #2's walkthrough read.
- B13 now really runs an initialised copy's unit tests in CI, which adds about a minute to `catalog-toolkit-tests`.
- To change the sample, edit the fixture and run `npm run seed`; editing `catalog/` directly fails `npm test`.
- Open after merge: the deployed acceptance run, #2's walkthrough at the keyboard, approving the acceptance summary, and the Q4 inspection. Then the parent issue can close.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---

AI-Fingerprint: sha256:d15c56298ffb
