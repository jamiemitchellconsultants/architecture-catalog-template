---
date: 2026-12-01
slug: fix-feature-drive-github-through-rest-gh-api-instead-of-graphql
title: "fix(feature): drive GitHub through REST gh api instead of GraphQL"
summary: "The adapter talks to GitHub only through REST `gh api` calls, so the persona workflow runs the same in local sessions, cloud sessions and Actions. Linked pull requests are derived from timeline cross-references plus closing keywords."
kind: product
status: accepted
sequence: 2026-12-01T05:17:09.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/10; merge commit 8daa60e5b5f421943152499e7fde35f024174315"
---

## Context

The lifecycle kit's GitHub adapter used `gh` porcelain, which runs over GraphQL. Claude Code cloud sessions permit only the REST API, so `status`, `gate`, `tick`, `handoff` and `park` all failed there, and during the PO amendment for #1 the gate had to be evaluated by hand.

## Decision

The adapter talks to GitHub only through REST `gh api` calls, so the persona workflow runs the same in local sessions, cloud sessions and Actions. Linked pull requests are derived from timeline cross-references plus closing keywords. Calling the GraphQL endpoint directly through `gh api graphql` was rejected because cloud sessions block it too.

## Consequences

The workflow can run in cloud sessions. A linked pull request is recognised only if its body uses a closing keyword for the sub-issue, and pull requests linked by hand in the GitHub UI are no longer reported. The upstream copy in pencils-down still uses GraphQL until it is fixed there.

---

AI-Fingerprint: sha256:5d59f535cb07

🤖 Generated with [Claude Code](https://claude.com/claude-code)
