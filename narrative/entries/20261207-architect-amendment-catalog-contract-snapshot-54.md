---
date: 2026-12-07
slug: architect-amendment-catalog-contract-snapshot-54
title: "[Architect] Amendment: catalog contract snapshot (#54)"
summary: "- The build job deletes a release and its tag when it cannot create the release or upload every file. A cleanup step does the same for a run that fails or is cancelled."
kind: product
status: accepted
sequence: 2026-12-07T07:53:15.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/91; merge commit fc27a7d9b8616209de4d82c4a7b5df81f9dc1cd7"
---

## Context

`feature-analyze` found three gaps in the merged architecture:
- ADR 0008 let a failed upload leave an `index-<short>` release without both files. That breaks B1 and Q6, and prune does not remove such a release as ADR 0008 claimed.
- Because the contract check floats on its major tag, the result for an unchanged catalog can change between runs, so B9's "same result" could not be shown.
- No sort order was specified, and the toolkit sorts with locale-dependent `localeCompare`, so Q1's byte-identical rule could not be guaranteed across machines.

The owner decided to delete incomplete releases, asked the architect to fix the floating check, and asked for one common order, applied to existing code too.

## Decision

- The build job deletes a release and its tag when it cannot create the release or upload every file. A cleanup step does the same for a run that fails or is cancelled. Neither touches the latest release, and a release that is already latest is never refreshed. Promote's two-file check stays as a second guard.
- The contract check resolves `catalog-contract-v1` to a commit with `git ls-remote`, runs npx at that commit, and reports it. The release description names the commit that passed. This keeps U17's floating tag while making results comparable.
- A new component, C18, gives one ordinal (UTF-16 code unit) comparator in `scripts/catalog/order.mjs`. It replaces `localeCompare` in every sort whose output is published, generated or compared, across the existing toolkit as well as the snapshot.

Rejected: keeping incomplete releases (ADR 0008), draft releases, and pinning the check to an exact commit, which goes against U17.

## Consequences

Every completed release carries both files at one revision, and a failed run leaves nothing for its revision. Results name the check commit they came from, and a compatible fix still arrives without a pull request here. A re-run never changes a release that is already latest. The toolkit's existing sorts change to ordinal order, and any generated text whose order changes is rebuilt in the same pull request.

Later items that trace to this change, for the developer's plan:
- C14 (release deletion and the cleanup step);
- C17 (resolving and reporting the check commit);
- C18 (new);
- B1, B6, B9, B15, Q1 and Q6 in the traceability table.

---

AI-Fingerprint: sha256:fcd4efc64a6e
