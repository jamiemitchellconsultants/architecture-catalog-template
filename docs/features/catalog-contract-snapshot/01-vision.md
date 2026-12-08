---
feature: 54
slug: catalog-contract-snapshot
phase: po
---

# Catalog contract snapshot vision

## Problem

Application developers now often make architecture choices through coding agents and agentic lifecycle tools, such as Pencils Down's architect phase, rather than by reading the catalog themselves. Those tools can only weigh the catalog's guidance if they can read it in a form they understand. Today the catalog publishes its `SemanticIndex` in its own format, with its own words for strength, so every tool that wants to consult it would need code written for this catalog alone. A publicly distributed tool cannot take on that dependency, because it must work with any organisation's catalog, or with none. Pencils Down is defining a small, provider-neutral catalog contract that any catalog can meet. Until this catalog publishes its guidance in that contract's shape, its approved choices stay invisible at the moment a design is being settled, and departures from them go unrecorded. The catalog also has no way to say that something is mandatory: a house mandate such as Entra ID for sign-in to live applications can only be marked Preferred, which an agent may reasonably treat as optional.

## Users

- Application developers, who settle a feature's architecture with an agentic tool and want the catalog's guidance applied, and its departures recorded, without looking it up by hand.
- Tool authors, such as the Pencils Down maintainers, who build a consumer against the provider-neutral contract and need at least one real provider to prove it.
- The compliance team, who want their preferred, discouraged and prohibited choices, and their mandates, to reach design decisions as they are made.
- Catalog maintainers, who keep authoring entries as they do today and should not maintain a second copy of the catalog for agents.

The catalog stays independent of its consumers. Pencils Down is one consumer, and its side of this work is planned in its own repository.

## Outcomes and measures

- Tools that conform to the contract can consult this catalog with no code written for it alone. Measure: in an end-to-end acceptance run, the Pencils Down catalog consult reads this catalog's published snapshot through its generic snapshot binding, unchanged.
- Every publication of the catalog yields a contract snapshot at the same revision as its `SemanticIndex`. Measure: each release that carries a `SemanticIndex` also carries a snapshot naming the same `CatalogRevision`, and CI fails a publication whose snapshot does not validate against the contract's published schema.
- Catalog maintainers take on no extra maintenance. Measure: no entry needs a new field to appear in the snapshot, and maintainers author and review entries exactly as before.
- The catalog's guidance is represented faithfully. Measure: every approved entry appears in the snapshot with its strength mapped onto the contract's scale, and house mandates are published as required rather than preferred.

## Scope

- Publish a contract snapshot of the catalog beside the `SemanticIndex` on every publication, generated from the same approved content at the same `CatalogRevision`.
- Map the catalog's entries, guidance domains, strengths, applicability, alternatives, agent considerations and sources onto the contract. Follow the contract owned by Pencils Down rather than inventing fields of our own.
- Validate each snapshot against the contract's published schema in CI, so that a breaking change on either side is seen before it is released.
- Keep the catalog independent of its consumers: the snapshot follows a published, provider-neutral contract, and the catalog knows nothing about who reads it.
- Add a Required strength to the catalog's guidance scale for house mandates, such as Entra ID for sign-in to live applications, and carry it through entry validation, search, the `SemanticIndex` and the snapshot. The product owner decided this on 2026-12-06.
- Consider whether the catalog's applicability vocabulary needs dimensions such as stack and hosting, so that consumers can filter guidance to their context.

## Out of scope

- The consumer side. Pencils Down's catalog consult, its contract definition and its bindings are planned in the Pencils Down repository.
- A command-line, HTTP or MCP access route to the contract. The snapshot is the first and smallest route, and others follow later. An MCP route belongs with the parked agent-access work in issue #23.
- Semantic search inside the snapshot. The snapshot carries no vectors, and the `SemanticIndex` keeps doing that job.
- Changing how entries are authored, imported or reviewed.
- Making the snapshot readable without GitHub access. Organisation-wide access is its own feature, issue #12. It is still to be confirmed whether a private release asset needs the GitHub API asset address rather than the latest-download address.
- A new field naming which architectural concern an entry answers, unless the analyst finds that the contract needs it now.

## Research

- The design for an optional catalog consult in Pencils Down sets out a provider-neutral catalog contract, version 1. It has one canonical strength scale of required, preferred, permitted, discouraged and prohibited; required entry fields of id, title, summary, kind, strength, link and applicability; and a snapshot binding, in which a provider publishes one JSON file valid against a schema. It names this catalog as the reference adapter, and recommends a snapshot published beside the `SemanticIndex` as the cheapest first step. [Optional architecture catalog consult for pencils-down](https://claude.ai/artifact/H5x7Bwjr5sgWCCZj5qpJK6)
- Pencils Down's draft vision for the optional catalog consult, `feature-catalog-consult-vision.md`, records the contract details agreed so far. The contract is version 1.0. A snapshot's top level carries the contract version, the catalog revision, the provider (name required, contact recommended), when it was generated, the applicability vocabulary (each dimension with its allowed values) and the entries. Strengths are canonical lower-case strings (required, preferred, permitted, discouraged, prohibited), because the first Pencils Down feature does not map a provider's own strength words. Each entry has id, title, summary, kind, strength, link and applicability. Optional extras are concerns (a closed list), alternatives (each an id and strength), domain (name, authority, contact), agent considerations, status (proposed, active or retired, where absent means active), sunset, sources and relations. An entry applies to a repository when, for every dimension the entry tags, the repository's value is among the entry's values; dimensions the repository leaves unset exclude nothing. The schemas themselves are not yet published. [Optional architecture catalog consult for pencils-down](https://claude.ai/artifact/H5x7Bwjr5sgWCCZj5qpJK6)
- The same design finds the gaps on this catalog's side: no Required strength, no field naming which concern an entry answers, an applicability vocabulary seeded only with workload type, and releases that need GitHub authentication to download. [Optional architecture catalog consult for pencils-down](https://claude.ai/artifact/H5x7Bwjr5sgWCCZj5qpJK6)
- The catalog already publishes a versioned `SemanticIndex` on a release after every merge, with a JSON Schema, a `CatalogRevision`, and every entry's strength, applicability, domains, alternatives, agent considerations and sources. Nearly everything the contract needs is already computed at publication. [Semantic index format](../../semantic-index-format.md)
- Widely used strength scales have no mandatory level, so the contract's required level is new to most providers, which is why this catalog adds Required itself. The Thoughtworks Technology Radar's rings (Adopt, Trial, Assess, and Caution, formerly Hold) are maturity advice with no mandatory or prohibited ring. Gartner's TIME model (Tolerate, Invest, Migrate, Eliminate) sorts existing applications by business value and technical fit rather than taking a stance on new work, and its Eliminate end is the nearest it comes to prohibited. Each provider maps its own words onto the contract's scale. [Thoughtworks Radar FAQ](https://www.thoughtworks.com/radar/faq), [SAP LeanIX on the TIME model](https://www.leanix.net/en/wiki/ea/gartner-time-model)

## In the PO's own words

This section records what was said, not what was decided. The sections above it are the vision.

- How can I shape a feature in Pencils Down to consult the architecture catalogue? Pencils Down is a publicly deployed plug-in, a set of skills, so any dependency must be optional, configurable and general. Consider what a general architecture catalog developed by an independent provider might or must deliver in place of the architecture-catalog specified here.
- Start features in pencils-down and architecture-catalog for the above.
- Add Required in this feature (decided on the question "Add a Required strength to the catalog's guidance scale?").
