---
date: 2026-12-19
slug: docs-catalog-import-never-change-the-group-repository
title: "docs(catalog-import): never change the group repository"
summary: "A group repository is read-only to the import route, without exception; re-imports are tested against revisions already in its history."
kind: product
status: accepted
sequence: 2026-12-19T06:01:55.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/53; merge commit 325dc72ef3840c473400615970297dc6dbb520ea"
---

## Context

In the FSBS import trial (#7), testing re-import was nearly done by pushing a throwaway branch to the source repository. The skill said to read only the fetched folder, but never said the source itself is off limits.

## Decision

A group repository is read-only to the import route, without exception; re-imports are tested against revisions already in its history.

## Consequences

Agents running the skill have an explicit bar on writing to a source repository, and a stated alternative for testing changes.

AI-Fingerprint: sha256:76c268c73f71

🤖 Generated with [Claude Code](https://claude.com/claude-code)
