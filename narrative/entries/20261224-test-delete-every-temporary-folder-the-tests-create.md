---
date: 2026-12-24
slug: test-delete-every-temporary-folder-the-tests-create
title: "test: delete every temporary folder the tests create"
summary: "The test helper that makes temporary folders deletes the ones its own process made when that process ends. It never deletes by name pattern, so it cannot touch another run's folders."
kind: product
status: accepted
sequence: 2026-12-24T05:00:55.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/90; merge commit 45ae37d959783310af7b8d2df4039363528e4332"
---

## Context

The toolkit's tests made folders in the system temporary folder and never deleted them. On one Mac, tens of thousands of catalog test folders were among the more than 700,000 items that built up there and slowed other tools.

## Decision

The test helper that makes temporary folders deletes the ones its own process made when that process ends. It never deletes by name pattern, so it cannot touch another run's folders. CI runs the tests with an empty temporary folder and fails if anything is left in it.

## Consequences

A new test that leaves a temporary folder behind fails the toolkit tests. A run killed by a signal can still leave folders, and existing leftovers are not cleared. Catalogs made from this template get the change at their next toolkit sync.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_013oCLaPZLaQCP7uwFBRcCfW
