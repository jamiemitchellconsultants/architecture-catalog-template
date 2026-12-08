---
id: "<Required for every entry: the file name without .md; the new subcommand fills it in>"
kind: ArchitecturePattern
title: "<Required for every entry: a short name for the pattern, such as Circuit breaker>"
strength: "<Required for every entry: Required, Preferred, Permitted, Discouraged or Prohibited>"
domains:
  - "<Required for every entry: the id of a guidance domain in catalog/domains/; add a line for each further domain>"
owner: "<Optional: the team or person who maintains this entry's text>"
applicability:
  - dimension: "<Optional: a dimension from catalog/applicability-vocabulary.yml>"
    value: "<One of that dimension's values; add a dimension and value pair for each further tag>"
sources:
  - title: "<Optional: the name of a published reference this entry draws on>"
    url: "<The reference's address, starting https://>"
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

> Guidance: Required for a Required, Preferred or Permitted entry. Describe the pattern for an application developer: what it does and why the organisation recommends it. Optional otherwise.

## Agent considerations

> Guidance: Required for a Required, Preferred or Permitted entry. One bullet for each element that an agentic tool working on a developer's behalf should consider when it applies the pattern, at least one. Optional otherwise.

## Reason

> Guidance: Required for a Discouraged or Prohibited entry. Say in a sentence or two why the pattern is discouraged or prohibited. Optional otherwise.

## Problem

> Guidance: Optional. The problem the pattern solves.

## Context

> Guidance: Optional. The situation in which the problem arises.

## Solution

> Guidance: Optional. How the pattern solves the problem.

## When to use

> Guidance: Optional. One bullet for each situation that suits the pattern.

## When not to use

> Guidance: Optional. One bullet for each situation in which the pattern is the wrong choice.

## Trade-offs

> Guidance: Optional. One bullet for each cost or risk the pattern brings.

## Included technology choices

> Guidance: Optional. One bullet for each technology choice the pattern includes, each a link to its file, such as - [Event streaming](../technologies/event-streaming.md).

## Related patterns

> Guidance: Optional. One bullet for each related pattern, each a link to its file, such as - [Circuit breaker](circuit-breaker.md).

## Alternative to

> Guidance: Optional. One bullet for each entry this pattern is an alternative to, each a link to its file, such as - [Legacy ESB](../technologies/legacy-esb.md). Record it here, in the newer entry, so the older entry's file need not change.
