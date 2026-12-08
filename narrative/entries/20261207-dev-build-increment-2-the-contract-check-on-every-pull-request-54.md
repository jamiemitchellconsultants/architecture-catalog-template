---
date: 2026-12-07
slug: dev-build-increment-2-the-contract-check-on-every-pull-request-54
title: "[Dev] Build increment 2: the contract check on every pull request (#54)"
summary: "catalog-validation, which is already required, now also builds the snapshot at the pull request's head commit and runs the contract check after the rules pass. Errors fail it; warnings pass and are shown."
kind: product
status: accepted
sequence: 2026-12-07T09:14:09.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/97; merge commit 3a44d6afa4113a708dce0801e441314590868f4c"
---

## Context

The CatalogContract's check ran only on publication, so a pull request could merge a catalog whose snapshot fails the contract and be caught only after merge (B7).

## Decision

catalog-validation, which is already required, now also builds the snapshot at the pull request's head commit and runs the contract check after the rules pass. Errors fail it; warnings pass and are shown. No separate required check was added, as the owner decided. Every pull request also runs the real check once in the toolkit tests and records how long it takes (Q2).

## Consequences

catalog-validation now depends on reaching GitHub for `git ls-remote` and npx, and the owner chose no offline handling. A catalog that fails the rules does not get a contract check until the rules pass. Running `validate` locally now runs the real check too; `--without-contract-check` leaves it out.

---

AI-Fingerprint: sha256:a6cb721040df

🤖 Generated with [Claude Code](https://claude.com/claude-code)
