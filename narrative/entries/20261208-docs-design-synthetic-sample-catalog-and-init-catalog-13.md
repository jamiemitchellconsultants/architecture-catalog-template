---
date: 2026-12-08
slug: docs-design-synthetic-sample-catalog-and-init-catalog-13
title: "docs(design): synthetic sample catalog and init-catalog (#13)"
summary: "- The `SampleCatalog` is a bundled fixture; `npm run seed` writes it into `catalog/`, and the toolkit's tests read it rather than the live catalog ([ADR 0010](docs/adr/0010-sample-catalog-as-a-bundled-fixture.md))."
kind: product
status: accepted
sequence: 2026-12-08T06:15:45.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/15; merge commit a62044b27bd40d5ce8810ffdac86d527d3365343"
---

## Context

The template must publish a working synthetic catalog and stay free of any real organisation's content, while a team that makes a catalog from it wants to try the catalog out with the sample and then clear it with the least typing. The toolkit's tests read the live `catalog/`, so they would fail once a copy clears it.

## Decision

- The `SampleCatalog` is a bundled fixture; `npm run seed` writes it into `catalog/`, and the toolkit's tests read it rather than the live catalog ([ADR 0010](docs/adr/0010-sample-catalog-as-a-bundled-fixture.md)).
- A copy starts with the sample. A one-time `npm run init-catalog` removes only sample ids, keeps a team's own trial entries, resets the narrative and code owners, removes template-only history and tests (including the deployed acceptance files), and writes nothing unless every check passes ([ADR 0011](docs/adr/0011-one-time-initialiser-and-template-state.md)).
- "Initialised" is the absence of `scripts/template.test.mjs`; "in the template" is the repository's identity. Guard tests run only in the template.
- Copies are not kept away from real tools; their state is made visible instead: releases say how many entries are sample content, and the sample's name says it is invented.

## Consequences

- After initialisation `seed` refuses; the sample stays visible in the template's releases.
- Sample releases published while a team tries a copy out remain until deleted; `init-catalog` gives the command.
- Deleting `scripts/template.test.mjs` by hand makes a copy look initialised.

---

AI-Fingerprint: sha256:28a4af0a4a32
