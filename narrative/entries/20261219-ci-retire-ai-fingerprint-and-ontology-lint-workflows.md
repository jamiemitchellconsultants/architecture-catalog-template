---
date: 2026-12-19
slug: ci-retire-ai-fingerprint-and-ontology-lint-workflows
title: "ci: retire ai-fingerprint and ontology-lint workflows"
summary: "Retire both standalone workflows and rely on `feature-gate`. On `main`, remove only `ai-fingerprint` from the required checks, instead of re-running the kit's `pencils-down-github-settings`."
kind: product
status: accepted
sequence: 2026-12-19T07:30:36.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/58; merge commit a000265380f55edba200e88ccb47d89408d4b202"
---

## Context

The 2.2.0 installer reported that `feature-gate` runs both checks, so they ran twice on every pull request. `ai-fingerprint` was also a required status check on `main`, alongside `feature-gate` and three catalog checks.

## Decision

Retire both standalone workflows and rely on `feature-gate`. On `main`, remove only `ai-fingerprint` from the required checks, instead of re-running the kit's `pencils-down-github-settings`. That script would have reduced the required checks to `feature-gate` alone, dropping `catalog-validation`, `catalog-secret-scan` and `catalog-generated-text`.

## Consequences

Each check runs once per pull request. The ontology checks no longer run on pushes to `main`, only on pull requests, which is the only way changes reach `main`. This repository's branch protection now differs from the kit's settings script, so re-running that script here would drop the catalog checks. Run it with care, or not at all.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
