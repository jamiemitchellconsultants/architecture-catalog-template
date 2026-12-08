---
date: 2026-12-08
slug: chore-give-the-template-its-own-identity
title: "chore: give the template its own identity"
summary: "- This repository is the public template and the home of all toolkit work from now on; architecture-catalog keeps a frozen toolkit and changes content only."
kind: product
status: accepted
sequence: 2026-12-08T05:12:59.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/1; merge commit 29d1641b1707a938419d253cc21b0b3e4d3c5a30"
---

## Context

This repository was created on 2026-12-08 as one fresh commit from architecture-catalog at its split commit (4c11772), which merged the design for a public catalog template. architecture-catalog is about to hold confidential content and can then never be published, while almost all of it was generic toolkit.

## Decision

- This repository is the public template and the home of all toolkit work from now on; architecture-catalog keeps a frozen toolkit and changes content only.
- History comes across as files, not commits: the narrative entries, ADRs and feature documents stay as written, and still name architecture-catalog where they did.
- Features 1 and 54 are closed history here. Their issues stay in architecture-catalog, their frontmatter is unchanged, and a later scope change starts a new feature in this repository.

## Consequences

- Issue and pull request numbers in the inherited documents refer to architecture-catalog.
- The toolkit's open issues are transferred here.
- The repository stays private until the synthetic seed replaces the sample catalog and a clean-before-public check is signed off.

---

AI-Fingerprint: sha256:41e5f496424c
