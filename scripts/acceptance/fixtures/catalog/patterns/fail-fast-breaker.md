---
id: fail-fast-breaker
kind: ArchitecturePattern
title: Fail-fast breaker
strength: Permitted
domains:
  - integration
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

A fail-fast breaker stops an application calling a remote service that keeps failing or timing out. After a set number of failures the breaker opens and calls fail at once, so one slow or broken downstream service cannot tie up threads and connections and take the whole application down.

## Agent considerations

- Wrap each synchronous call to a remote dependency in its own breaker.
