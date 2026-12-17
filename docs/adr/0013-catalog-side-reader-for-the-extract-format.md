---
status: accepted
date: 2026-12-17
feature: 44
---

# 0013 — Catalog-side reader for the extract format

Feature: docs/features/repository-export-import/

## Context

B1 to B6 and Q2 need the toolkit to read the `ExtractPage` files and manifest that confluence-ontology-import publishes under `content/_repository/`. That format is closed and is defined by confluence-ontology-import's ADR 0011, which owns one parser for it. This catalog's `GroupRepository` definition says the catalog runs none of the populating tool's code, and the toolkit keeps few dependencies.

## Decision

The toolkit has its own reader, `scripts/catalog/extract.mjs`, for the published format at manifest `schemaVersion` 1 and topic list version 1. It is as strict as the owner's parser: an unknown field, line or version refuses the whole file. Its contract test reads fixtures rendered by confluence-ontology-import's own renderer at a recorded commit, so a format change there shows up as a reviewed fixture change here.

## Consequences

- The catalog does not depend on, run or vendor confluence-ontology-import's code, and an adopter needs nothing from that repository.
- A new extract format version is refused until this reader learns it through a reviewed change. A maintainer then sees the extract listed as content the import cannot read. Nothing is half-read.
- Two readers of one format must be kept in step. The fixtures are the agreement between them.

## Alternatives considered

- **Vendor the owner's parser.** One parser, but it brings the populating tool's code into the catalog and its other modules (topics, evidence kinds) with it. Rejected.
- **Depend on confluence-ontology-import as a package.** It is not published as one, and doing so would make every catalog copy depend on it. Rejected.
- **Let the agent read the pages as plain Markdown.** No closed parse, so a malformed page or a stray strength could reach a draft, and citations would be typed by hand. Rejected.
