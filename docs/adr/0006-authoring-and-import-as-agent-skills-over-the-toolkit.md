---
status: accepted
date: 2026-12-05
feature: 1
---

# 0006 — Authoring and import as agent skills over the toolkit

Feature: docs/features/shared-architecture-catalog/

## Context

The authoring skill structures a broad description (B28 to B30, B32), and the import reads a `GroupRepository` that a maintainer names, using only their own access, and drafts entries as they direct (B52 to B58). Both need judgement about content, and both must end in the same validated pull request only after the maintainer accepts (B26, B31). The catalog never contacts Confluence and runs none of confluence-ontology-import's code (U16, U28). Reviewers must see the reviewer instructions (B51) and the publication statement (B57).

## Decision

- Both routes are agent skills, `catalog-author` and `catalog-import`, kept beside the feature skills in `.claude/skills/`, `.agents/skills/` and `.kiro/skills/`. The agent's judgement covers what to draft, how to split it, and what to ask the maintainer. Everything else is a toolkit subcommand with fixed behaviour.
- `import-fetch` clones the named repository with the maintainer's own Git credentials into a temporary folder outside the catalog's clone, checks out and records one revision, reports a missing repository, revision or path, and lists content it cannot read. The skill tells the agent to read only that folder and follow no link out of it. `import-compare` compares each cited path's content between the cited revision and the current one, so unchanged content does nothing and changed content becomes a proposed change.
- `similar` finds existing entries close to a text, for linking and for duplicates. `check-urls` confirms each cited web reference responds.
- `propose`, which also ends `DirectAuthoring` from a clone, does the rest only on acceptance: a new branch, build, validate, then commit, push and open the pull request through `gh api`, with a description holding the citations, the unreadable content, the publication statement with the maintainer's confirmation, and the AI-Fingerprint footer.
- The pull request check posts one reviewer notice comment with the B51 instructions when a positive entry is touched, and the B57 statement, noting whether the confirmation is recorded, when an entry cites a `GroupRepository`.

## Consequences

- Repeated steps behave the same every time and are tested like the rest of the toolkit. Only judgement is left to the agent.
- Maintainers can use whichever agent tool they already have. Each skill is kept in three folders, as the feature skills are.
- Nothing from a group repository can be committed except what the maintainer accepted into a draft.
- The reviewer notice appears for every route, including direct edits. A missing B57 confirmation is shown to the reviewer, not blocked, as U53 intends.

## Alternatives considered

- **Reuse confluence-ontology-import's code or call Confluence.** Ruled out by the product owner.
- **A fully scripted import with a fixed group-repository layout.** Group repositories vary and may be hand-edited, and U48 says the catalog sets no layout.
- **Let the agent run Git and `gh` directly.** Fewer subcommands, but the order of validate, push and open could vary between runs, and B31 could be broken.
- **Put reviewer instructions in the pull request template.** The template is shared with every other pull request, and a supplied body replaces it.
