---
id: transactional-outbox
kind: ArchitecturePattern
title: Transactional outbox
strength: Permitted
domains:
  - integration
  - data-and-storage
sources:
  - title: Pattern - Transactional outbox, microservices.io
    url: https://microservices.io/patterns/data/transactional-outbox.html
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Integration: Sample integration guild (invented), through sample-integration channel (invented)
- Data and storage: Sample data office (invented), through sample-data-office channel (invented)

<!-- catalog:generated:who-to-ask:end -->

## Description

An application writes the events it must publish into an outbox table in the same database transaction as the change they describe. A separate relay reads the outbox and publishes each event, so an event is published if and only if its change was saved.

## Agent considerations

- Write the outbox row in the same transaction as the business change, never after it commits.
- Make consumers idempotent: the relay may publish an event more than once.
- Delete or archive relayed rows on a schedule so the outbox does not grow without limit.

## When to use

- A service must both save a change and tell other services about it, reliably.

## When not to use

- When losing an occasional event is acceptable and a direct publish is simpler.

## Trade-offs

- Adds a relay process to run and monitor.
- Events arrive after a short delay, not at the moment of the change.

## Alternative to

- [Shared database integration](shared-database-integration.md)
