---
date: 2026-12-08
slug: docs-design-and-plan-for-the-public-catalog-template
title: "docs: design and plan for the public catalog template"
summary: "- A public GitHub template repository is made once from this repository's `main`, with one fresh initial commit, and becomes the home of all future toolkit work: features, fixes, ADRs and releases."
kind: product
status: accepted
sequence: 2026-12-08T04:36:30.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/108; merge commit 4c11772514ba33359521f65fa44457bd505b33aa"
---

## Context

This repository is about to receive confidential catalog entries. Once it does, nothing derived from its history can be published. Today almost everything in it is generic toolkit: workflows, skills, schemas, scripts and the documents recording how they were designed. Only `catalog/` is specific to an organisation, and it holds one generic pattern and two generic domains. Other repositories already depend on this one, so it cannot be restructured heavily.

## Decision

- A public GitHub template repository is made once from this repository's `main`, with one fresh initial commit, and becomes the home of all future toolkit work: features, fixes, ADRs and releases.
- This repository becomes a content instance: from the split onwards it changes content only, and its toolkit stays frozen.
- The template publishes a live sample catalog built from a bundled synthetic seed, following division-ontology's pattern, and gains a one-time `init-catalog` for new copies.
- Each connected repository is updated once to point at the template. Rejected: consuming a public engine by version, and pushing template changes into instances, because the goal is a one-time restructure, not continuous propagation.

## Consequences

- No toolkit change merges here between this merge and the pull request recording the split in this repository's README and AGENTS.md.
- Later toolkit fixes reach this repository only if ported by hand.
- The open toolkit issues move to the template.
- The template becomes public only after a clean-before-public check and the owner's sign-off.

---

AI-Fingerprint: sha256:0912b57cceca
