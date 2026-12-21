---
date: 2026-12-21
slug: skip-catalog-checks-on-narrative-proposal-pull-requests
title: "Skip catalog checks on narrative proposal pull requests"
summary: "A `catalog-scope` job decides whether a pull request is a narrative proposal: an `automation/narrative-pr-*` branch, opened by `github-actions[bot]`, changing only `Narrative.md` or files under `narrative/`."
kind: product
status: accepted
sequence: 2026-12-21T04:48:28.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/82; merge commit 3f058fd38d38380afb8f73fa74c4cd0440ab8e63"
---

## Context

Every narrative proposal pull request opened by `github-actions[bot]` ran the full catalog check: catalog validation, generated-text, reviewer notice and the toolkit's own unit tests, about a minute of runner time and a page of irrelevant results per proposal. The catalog check deliberately has no path filter, because a required check that does not run blocks the merge, so a path filter was not an option.

## Decision

A `catalog-scope` job decides whether a pull request is a narrative proposal: an `automation/narrative-pr-*` branch, opened by `github-actions[bot]`, changing only `Narrative.md` or files under `narrative/`. The catalog validation, generated-text, reviewer-notice and toolkit-test jobs are skipped on such a pull request, through a job-level condition, so they report as skipped, which satisfies the required checks. The secret scan, the feature gate and the Narrative validation still run. The file test was added on top of the branch and author test because someone with write access could push catalog files onto a proposal branch. If `catalog-scope` fails, the catalog jobs run rather than being skipped. Rejected: a path filter (a required check that never starts blocks the merge), and skipping by branch and author alone (it would let catalog changes on a proposal branch bypass validation).

## Consequences

Narrative proposals show only the checks that can say something about them and cost one short scoping job instead of four catalog jobs. Every other pull request waits a few seconds longer, because the catalog jobs other than the secret scan now start after `catalog-scope`. The skip relies on GitHub treating a job skipped by its condition as a passing required check. `.project-narrative.json` is deliberately not on the narrative-only list, so a proposal that changes the configuration runs the full check. The same pattern is not applied to `feature-gate`, which comes from the init-repo kit and stays identical across repositories.
