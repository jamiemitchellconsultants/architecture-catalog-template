---
date: 2026-12-08
slug: fix-sample-count-in-releases-and-init-catalog-all-or-nothing-final-revie
title: "fix: sample count in releases and init-catalog all-or-nothing (final review)"
summary: "Sample content is counted only in a copy that still carries the template marker. `init-catalog` reads every file it rewrites before its first change and removes the marker last."
kind: product
status: accepted
sequence: 2026-12-08T11:17:19.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/29; merge commit 3a788ebab65b740a326a84a141048adf0ee286df"
---

## Context

The final whole-branch review of the template plan found that a real catalog's entries could be labelled as invented sample content, and that `init-catalog` could leave a half-initialised copy despite promising to change nothing when it refuses.

## Decision

Sample content is counted only in a copy that still carries the template marker. `init-catalog` reads every file it rewrites before its first change and removes the marker last.

## Consequences

A copy's releases stop calling its own entries sample content once it is initialised. `init-catalog` refuses cleanly on a damaged copy. A failure inside the final build can still leave rewritten files, but the copy stays uninitialised, and the run can be repeated after the cause is fixed.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:adbd683425f1
