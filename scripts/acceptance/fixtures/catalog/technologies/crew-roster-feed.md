---
id: crew-roster-feed
kind: TechnologyChoice
title: Crew roster feed
strength: Permitted
domains:
  - integration
sources:
  - repository: example-org/crew-systems-knowledge
    path: pages/roster-integration.md
    revision: 0123456789abcdef0123456789abcdef01234567
    confluencePageId: "123456"
    confluenceVersion: 7
  - title: Event-driven architecture, AWS
    url: https://aws.amazon.com/event-driven-architecture/
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

The crew roster feed publishes each change to a crew member's roster as an event, so that other applications learn of changes without polling the rostering system.

## Agent considerations

- Subscribe to the feed rather than calling the rostering system's API on a schedule.
