---
date: 2026-12-08
slug: test-acceptance-13-deployed-results-and-2-s-required-in-search-walkthrou
title: "test(acceptance): #13 deployed results and #2's Required-in-search walkthrough"
summary: "Jamie kept the relevance threshold at 0.55. The search output was \"good enough for a human to use\", and tuning on six entries with a 0.02 margin would overfit."
kind: product
status: accepted
sequence: 2026-12-08T08:05:51.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/27; merge commit ff2194f35715f6d3034ca6b10e0837b9a70ccf4c"
---

## Context

The first deployed run after #19 merged failed one check, feature #1's B17 and B41. Its no-match question, "can I use a low-code workflow SaaS for our crew rostering approvals", scores 0.589 against the published sample, just above the 0.55 relevance threshold. So search returned three weakly related entries instead of saying nothing matched. The weakest real match among the sample's 12 reference queries scores 0.612. #13's local acceptance could not see this, because feature #1's local tests read the frozen baseline.

## Decision

Jamie kept the relevance threshold at 0.55. The search output was "good enough for a human to use", and tuning on six entries with a 0.02 margin would overfit. The deployed check asks a question the sample has nothing for, which still meets B17's precondition. The behaviour text is unchanged.

## Consequences

- Questions near the sample's topics can surface weak matches at about 0.57–0.59. A future, larger catalog may justify retuning the threshold against its reference queries.
- #2 is done: a Required entry is published and observed in search.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---

AI-Fingerprint: sha256:4688ea4154f4
