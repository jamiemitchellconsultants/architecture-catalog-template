---
id: scheduled-batch-ingest
kind: ArchitecturePattern
title: Scheduled batch ingest
strength: Preferred
domains:
  - integration
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

Partners drop files on a schedule, and a batch job picks each file up, checks it and loads it, so that bulk data arrives without a person or a live connection waiting on it.

## Agent considerations

- Make every load idempotent, so that a file processed twice changes nothing the second time.

## Included technology choices

- [AWS Batch](../technologies/aws-batch.md)
- [Managed file transfer](../technologies/managed-file-transfer.md)

## Related patterns

- [Circuit breaker](circuit-breaker.md)
