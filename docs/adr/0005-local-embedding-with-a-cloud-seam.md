---
status: accepted
date: 2026-12-05
feature: 1
---

# 0005 — Local embedding with a small open model, and a seam for cloud embedding

Feature: docs/features/shared-architecture-catalog/

## Context

Search must work in the developer's own words (B14) and find the expected entry in the top five for at least 80% of the reference queries (Q3), within 3 seconds at the 95th percentile on an M3 MacBook Pro for 1,000 entries once the index is fetched (Q4). The index must stay static and consumer-independent (B19). The relevance threshold, tie margin and duplicate threshold need a defined similarity measure (U19, U44). No credential may be stored (Q5). At the pushback the architect and product owner agreed that search embeds the query locally with a small model published beside the index, and that cloud embedding is a seam for a later increment.

## Decision

- Embedding sits behind one interface: an embedder has an id and turns passages or queries into vectors. The index builder writes one vector set per configured embedder. The search uses a vector set whose embedder it can run.
- The initial release's embedder is `bge-small-en-v1.5`, quantised to 8 bits (about 34 MB, MIT licence, 384 dimensions), run on the CPU through `@huggingface/transformers` on ONNX Runtime for Node.js. Its model files are pinned by revision and SHA-256 hash, fetched once by the publication workflow, and attached to each release, so laptops load it from GitHub with remote download switched off.
- Similarity is cosine similarity between L2-normalised vectors. The relevance threshold, tie margin and duplicate threshold are cosine values. Maintainers tune them by pull request in `catalog/search.yml`, one set per embedder id, against the reference query set, whose results are reported with each publication. Publication copies each embedder's values into its vector set in the index. The reference search and the duplicate check use the values in the index they fetched, never the values in a clone.
- A later increment adds a cloud embedder, for example Amazon Bedrock, using the developer's own AWS SSO session locally and GitHub OIDC to an IAM role in CI, as a second vector set.

## Consequences

- Search needs no API key and no network beyond fetching the release, and answers well within Q4: loading the model takes well under a second, and scoring 1,000 vectors takes a few milliseconds.
- Retrieval quality is bounded by a small English model. If Q3 is missed, a larger local model or the cloud embedder can be added as a new vector set without breaking readers.
- Thresholds are model-specific, so each vector set carries its own values. They always match the vectors they apply to, even when a developer's clone is behind the published index. A consumer gets tuned values with the index and needs nothing from this repository (B19). Changing a value publishes a new index.

## Alternatives considered

- **Cloud embedding from the start.** Better quality, but every search needs a credential and network access to AWS, and the initial release has no AWS footprint (ADR 0001).
- **Keyword search (BM25) only.** Fails queries that do not use the catalog's words, which is the point of B14.
- **`all-MiniLM-L6-v2`.** Similar size, but weaker on retrieval benchmarks than `bge-small-en-v1.5`.
- **Larger local models (for example `bge-base`).** Better quality, but roughly three times the size and load time, which is more than the initial release needs.
