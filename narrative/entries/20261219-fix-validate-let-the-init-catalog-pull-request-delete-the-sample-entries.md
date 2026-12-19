---
date: 2026-12-19
slug: fix-validate-let-the-init-catalog-pull-request-delete-the-sample-entries
title: "fix(validate): let the init-catalog pull request delete the sample entries"
summary: "The change that initialises a copy may delete the sample catalog's entries; every other deletion of an approved entry is still refused."
kind: product
status: accepted
sequence: 2026-12-19T05:59:05.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/52; merge commit 2cc9923b88b85553cb6cce2926d42dcb259af9c9"
---

## Context

The first real use of the template (the FSBS import trial for #7) showed that no copy could merge its `init-catalog` pull request with green checks.

## Decision

The change that initialises a copy may delete the sample catalog's entries; every other deletion of an approved entry is still refused.

## Consequences

New copies initialise with green checks. The exemption depends on the template marker, so it applies once, to the initialising change only.

AI-Fingerprint: sha256:fe7b1e58c786

🤖 Generated with [Claude Code](https://claude.com/claude-code)
