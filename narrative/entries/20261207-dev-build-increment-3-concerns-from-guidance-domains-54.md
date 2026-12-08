---
date: 2026-12-07
slug: dev-build-increment-3-concerns-from-guidance-domains-54
title: "[Dev] Build increment 3: concerns from guidance domains (#54)"
summary: "Guidance domains list their `CatalogConcern` values, validated against the contract's twelve. Each snapshot entry inherits the union of its domains' concerns, in domain order. The two seed domains are given concerns."
kind: product
status: accepted
sequence: 2026-12-07T09:23:58.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/99; merge commit 587907455a0f2d2a4bb9d0fe697eacd5b0db8a6c"
---

## Context

The CatalogContract expects each entry to say which concerns it answers. The analysis placed that knowledge on guidance domains rather than on every entry, so entries written before this feature need no new field (B11, B13).

## Decision

Guidance domains list their `CatalogConcern` values, validated against the contract's twelve. Each snapshot entry inherits the union of its domains' concerns, in domain order. The two seed domains are given concerns.

## Consequences

Adding a domain, or changing one, now decides the concerns of every entry in it. A concern specific to one entry cannot be expressed without a domain that carries it. The contract check's "concerns is missing" warning stops for every entry whose domains list concerns.

---

AI-Fingerprint: sha256:faffff949d58

🤖 Generated with [Claude Code](https://claude.com/claude-code)
