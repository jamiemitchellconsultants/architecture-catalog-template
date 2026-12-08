---
status: accepted
date: 2026-12-05
feature: 1
---

# 0004 — Semantic index format and publication as a GitHub release

Feature: docs/features/shared-architecture-catalog/

## Context

The `SemanticIndex` must name its `CatalogRevision` and format version and be readable from a published description alone, with no code from this repository (B19). A failed publication must leave the last good index in place (B13), only the latest needs to stay published (U20), and every record must resolve to a file at its revision (Q6). Records carry agent considerations (B50), citations (B59) and reverse links (B21, B38). Cloud embedding will be added later, and adding it must not break a reader.

## Decision

- The index is one JSON file, `semantic-index.json`, with a semantic `formatVersion`, the `CatalogRevision`, the repository it came from, one record per entry and per domain, and a list of named vector sets. Each vector set names its model, model revision and hash, dimensions, metric and any query prefix, and its search thresholds: the relevance threshold, the tie margin and the duplicate threshold, tuned for that model. It holds one little-endian float32 vector per record, base64-encoded. A reader uses the vector sets it understands and ignores the rest.
- The format is described in `docs/semantic-index-format.md` and `schemas/semantic-index.v1.schema.json`. A change that would break an existing reader raises the major version. Adding a vector set or an optional field does not.
- The publication workflow runs on each push to the default branch that changes anything the index is built from: `catalog/`, the toolkit, `package.json` and its lockfile, the format description and schema, and the workflow. It can also be run by hand. Its build job, one per push and never cancelled, builds the index and checks it against the schema and against the files at its revision. It then creates release `index-<short commit>` with the index, the model files, the format description and schema, and the quality report. A promote job, run one at a time, then marks that release latest unless a newer commit's release already is. Releases beyond the most recent ten are deleted.

## Consequences

- Any consumer in any language can read the index, and the catalog knows nothing about them.
- A failed run leaves the previous release as latest, and the failure shows on the commit.
- Every merge gets an index that names its own revision. When merges land close together, the latest names the newest, and it contains the earlier merges' changes. A change to the index builder is published straight away, without waiting for a content change.
- One JSON file for 1,000 entries with one 384-dimension vector set is about 2 MB, fine to download and cache. Each added vector set adds about the same.
- Older indexes are not kept forever. Any of them can be rebuilt from its commit.

## Alternatives considered

- **Commit the index to the repository.** Every publication would need a commit to the protected default branch, and the index would bloat the history.
- **Vectors in a separate binary file.** Smaller, but every consumer then has to fetch and pair two files. Base64 in the JSON keeps one file.
- **A vector database or a hosted search service.** A running service to operate, and consumers would depend on it.
- **Keep every release.** Unbounded, with no reader needing them (U20).
- **Publish only when `catalog/` changes.** Fewer runs, but a change to the index builder or its format would wait for the next entry change before it reached any reader.
- **Queue whole runs one at a time.** Simpler, but GitHub cancels a waiting run when a newer one queues, so a merge in a burst would never get an index naming it.
