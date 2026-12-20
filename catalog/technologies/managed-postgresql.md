---
id: managed-postgresql
kind: TechnologyChoice
title: Managed PostgreSQL
strength: Preferred
domains:
  - data-and-storage
category: PlatformService
owner: Sample data office (invented)
applicability:
  - dimension: hosting
    value: public-cloud
  - dimension: stack
    value: jvm
  - dimension: stack
    value: dotnet
  - dimension: stack
    value: node
  - dimension: stack
    value: python
sources:
  - title: PostgreSQL documentation
    url: https://www.postgresql.org/docs/
  - repository: sample-org/booking-knowledge
    path: content/_repository/storage-01.md
    revision: 5e1a9c3d7b2f4e6a8c0d1b3f5a7e9c2d4b6f8a01
    fact: F2
    sourceRepository: https://github.com/sample-org/booking-service
    sourceCommit: 9b7d5f3a1c8e6b4d2f0a9c7e5b3d1f8a6c4e2b09
    sourceLocations:
      - path: infra/database.tf
        lines: [4, 27]
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Data and storage: Sample data office (invented), through sample-data-office channel (invented)

<!-- catalog:generated:who-to-ask:end -->

<!-- catalog:generated:evidence-of-practice:start -->

**Evidence of practice**

Cited by 1 source repository.

- https://github.com/sample-org/booking-service: infra/database.tf lines 4-27 at 9b7d5f3 (fact F2)

This is what a repository contained or declared when it was read. It is evidence of practice, not a recommendation, and it does not set this entry's strength.

<!-- catalog:generated:evidence-of-practice:end -->

## Description

A PostgreSQL database run by the cloud provider as a managed service, with backups, patching and failover handled for the application team. It is the default relational database for new services in the cloud.

## Agent considerations

- Use the provider's managed PostgreSQL service rather than running PostgreSQL on a virtual machine.
- Turn on automated backups and point-in-time recovery when the database is created.
- Connect with the application's own identity and least privilege, never a shared administrator account.
