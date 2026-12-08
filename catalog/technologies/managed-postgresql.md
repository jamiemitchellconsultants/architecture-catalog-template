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
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Data and storage: Sample data office (invented), through sample-data-office channel (invented)

<!-- catalog:generated:who-to-ask:end -->

## Description

A PostgreSQL database run by the cloud provider as a managed service, with backups, patching and failover handled for the application team. It is the default relational database for new services in the cloud.

## Agent considerations

- Use the provider's managed PostgreSQL service rather than running PostgreSQL on a virtual machine.
- Turn on automated backups and point-in-time recovery when the database is created.
- Connect with the application's own identity and least privilege, never a shared administrator account.
