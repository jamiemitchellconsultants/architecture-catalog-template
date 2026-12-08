---
date: 2026-12-05
slug: architect-structure-shared-architecture-catalog
title: "[Architect] Structure: shared architecture catalog"
summary: "- [ADR 0001](``` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0001-github-hosted-catalog-with-no-runtime-of-its-own.md): ``` the catalog runs on GitHub and laptops only…"
kind: product
status: accepted
sequence: 2026-12-05T13:58:37.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog/pull/27; merge commit 64093ee43f65b56c982e8f7587b4e2f91ad55c03"
---

## Context

The behaviours (PR #21, amended in PR #25) settled what the catalog does. They left these questions to the architect: where the `SemanticIndex` is hosted and how read access works (B11), the embedding approach for Q3 and Q4, how the validation check and the local command share one implementation (B27), file layout and how id and kind are set (U42), how reverse links are derived (B21, B38), the similarity measure behind the thresholds (U19, U44), the form of the authoring skill and the `RepositoryImport` route (B31, B52, B57), and how reviewers see the B51 and B57 text. The repository has no architecture baseline file. The team's standing practice (AWS, cloud-first, Terraform, Entra ID for live apps) was the starting point. The product owner ruled that who is given access to the repository is decided outside it, and that "read access widely available" is a steer not to build access control (U22, amended in PR #28). So the architecture must not depend on where the repository sits. They chose Node.js first with a Docker Compose option for running locally.

## Decision

- [ADR 0001](``` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0001-github-hosted-catalog-with-no-runtime-of-its-own.md): ``` the catalog runs on GitHub and laptops only, wherever its repository sits. There is no AWS runtime, no Terraform and no sign-in of its own. Read access is the repository's access, for people and the agentic tools they direct with their GitHub identity. Rejected: S3 and CloudFront with Entra ID, a search API on Lambda or Fargate, and GitHub Pages.
- [ADR 0002](```` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0002-catalog-entries-as-markdown-files.md ````): entries are Markdown with YAML frontmatter at `catalog/<kind>/<id>.md`. Domain authority text and the domain directory are generated, and a separate required check keeps them in step.
- [ADR 0003](````` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0003-one-node-toolkit-for-ci-local-and-skills.md): ````` one Node.js 24 toolkit and command serves CI, laptops, Docker and the skills. Rejected: Python, .NET, and separate implementations.
- [ADR 0004](`````` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0004-semantic-index-format-and-publication.md): `````` the index is versioned JSON with named vector sets, published as a GitHub release marked latest, keeping the 10 most recent. Rejected: committing the index to the repository, a hosted vector database, and keeping every release.
- [ADR 0005](``````` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0005-local-embedding-with-a-cloud-seam.md ```````): search embeds locally with `bge-small-en-v1.5` (8-bit), using cosine similarity. Cloud embedding is a seam for a later increment. Rejected: cloud embedding from the start, keyword-only search, MiniLM, and larger local models.
- [ADR 0006](```````` https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/clever-knuth-fzx8ny/docs/adr/0006-authoring-and-import-as-agent-skills-over-the-toolkit.md): ```````` authoring and import are agent skills whose fixed steps are toolkit subcommands. The import clones the named `GroupRepository` with the maintainer's own access into a temporary folder outside the catalog. A comment from the check shows reviewers the B51 and B57 text.

## Consequences

- Nothing to run or pay for in the initial release. Availability is GitHub's, and search reports when it cannot fetch the index (B16).
- The first AWS resources, and the first Terraform, arrive with the cloud embedding increment.
- Direct authoring is done from a clone through the propose command. Browser editing is not supported in the initial release, because of the required AI-Fingerprint check and the generated text. The local validate reports every required catalog job (B27).
- Approvers that the external process assigns are listed for `catalog/` in `.github/CODEOWNERS`, as accounts or a team, and are changed by pull request.
- Every merge publishes an index naming its own revision, and the newest is latest. Toolkit and format changes publish too.
- `catalog/` is to be excluded from the ontology term check, because entries describe outside technologies rather than this repository's own terms.
- Retired behaviours B33 to B36 are not traced. Their replacements B52 to B56 are.
- Deliberately open: who is given access to the repository, which is decided outside it; the tuned threshold values; and the initial content of the vocabulary and domains (U6, U34).

---

AI-Fingerprint: sha256:4a1aa72a35d7

https://claude.ai/code/session_013oCLaQ3vYbDHBhtnb3VXKH

---
_Generated by [Claude Code](https://claude.ai/code)_
