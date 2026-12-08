---
id: circuit-breaker
kind: ArchitecturePattern
title: Circuit breaker
strength: Preferred
domains:
  - integration
applicability:
  - dimension: workload-type
    value: online
sources:
  - title: Circuit Breaker pattern, Azure Architecture Center
    url: https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
  - title: CircuitBreaker, Martin Fowler
    url: https://martinfowler.com/bliki/CircuitBreaker.html
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Integration: Sample integration guild (invented), through sample-integration channel (invented)

<!-- catalog:generated:who-to-ask:end -->

## Description

A circuit breaker stops an application calling a remote service that keeps failing or timing out. After a set number of failures the breaker opens and calls fail at once, so one slow or broken downstream service cannot tie up threads and connections and take the whole application down. After a pause the breaker lets a trial call through, and closes again once the service has recovered.

## Agent considerations

- Wrap every synchronous call to a remote dependency, such as HTTP, gRPC or a database over the network, in a circuit breaker whose timeout is shorter than the caller's own.
- Give each dependency its own breaker; never share one breaker across unrelated services.
- While the breaker is open, return a defined fallback or a clear error, and log each change of state.
- Expose each breaker's state as a metric so that operations can alert when a breaker opens.

## When to use

- Calls to remote services that can fail or slow down independently of the caller.

## When not to use

- Calls to in-process components or local resources.
- As a substitute for handling the business consequences of a failed call.

## Trade-offs

- Adds a state machine and its tuning, such as failure thresholds and timeouts, for each dependency.
- A breaker that opens too readily rejects calls that would have succeeded.
