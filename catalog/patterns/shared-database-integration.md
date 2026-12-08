---
id: shared-database-integration
kind: ArchitecturePattern
title: Shared database integration
strength: Discouraged
domains:
  - integration
  - data-and-storage
sources:
  - title: IntegrationDatabase, Martin Fowler
    url: https://martinfowler.com/bliki/IntegrationDatabase.html
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Integration: Sample integration guild (invented), through sample-integration channel (invented)
- Data and storage: Sample data office (invented), through sample-data-office channel (invented)

<!-- catalog:generated:who-to-ask:end -->

## Reason

Applications that read and write each other's tables cannot change their own schema without breaking the others, so every change needs every owner's agreement. Exchange data through an API or events instead.
