---
feature: 44
slug: repository-export-import
---

# Repository export import

Moved from architecture-catalog #113 as #43. Follow-on 1 of confluence-ontology-import's Repository export (#64 there).

## [PO] Vision

### Problem

confluence-ontology-import can now examine a code repository and publish what it finds in a group repository, under `content/_repository/`: topic pages of facts, each with a stable id and citations to path@commit and lines, and a manifest that accounts for every path it read. The catalog can't use any of it. The template defines a group repository only as a Confluence import, its source citation has room for one repository and revision (the group repository's), and catalog-import doesn't read the extract. So step 3 of the business-area playbook, "Harvest your repos", produces nothing the catalog can use or cite, and that blocks a first business-area pilot.

### Users

- **Catalog maintainers**, who name a group repository and want what its teams actually build drafted as entries, or added as evidence to entries the catalog already holds.
- **Reviewers of a catalog pull request**, who need to follow each claim in a draft back to the code it came from, at the commit it was read at.
- **Readers of the catalog and its snapshot**, including pencils-down's catalog consult, who need to tell guidance (a strength the maintainers chose) from practice (what a repository happens to use).
- **Owner teams of group repositories**, who decide what of their extract the catalog's readers may see.

### Outcomes and measures

1. **A group repository's code extract reaches the catalog.** Measure: catalog-import, pointed at a group repository whose export source is `repository` or `both`, drafts entries from the facts on its topic pages, as it does from Confluence pages today, and a group repository with only a Confluence export behaves exactly as before.
2. **Every claim drawn from code cites the code.** Measure: each draft citation of an extract fact records the code repository, the path, the full commit and the lines where the fact records them, and the fact id, as well as the group repository and the revision it was read from; validation rejects a citation of `content/_repository/` that lacks the code repository and commit.
3. **Practice never becomes a mandate.** Measure: no command or skill step proposes or suggests a strength from extract content; Required is never proposed on the strength of an extract; the maintainer gives every strength, as today.
4. **Re-import follows the code without re-reviewing everything.** Measure: at a newer group repository revision, import-compare reports a cited fact as unchanged when its statement and citations are unchanged apart from the commit moving, and reports a superseded fact with its replacement.
5. **Existing catalogs keep working.** Measure: every existing entry, citation and snapshot validates unchanged, and the published index and snapshot formats change only additively.

### Scope

- Widen the group repository definition in the template ontology beyond Confluence imports, to say it may also hold a code repository's extract.
- Add the examined code repository, its commit, lines and fact id to the source citation, in entries, the semantic index and the snapshot where citations appear.
- Teach catalog-import, import-fetch and import-compare to read `content/_repository/manifest.json` and the topic pages, using the page and manifest format in confluence-ontology-import ADR 0011.
- Show extract-backed sources as evidence of practice, distinct from guidance, wherever an entry's sources are shown.
- Update the sample catalog and its tests so the template shows one extract-cited entry.

### Out of scope

- Running the repository export, or reading a code repository directly: the catalog reads only the group repository, as today.
- Any strength, rating or mandate inferred from what a repository uses.
- Division ontology instances as evidence (issue #39), though both should share one "evidence of practice" idea.
- The sync into architecture-catalog and the demo act, tracked in architecture-catalog #114.

### Research

- **The extract's shape.** One folder, `content/_repository/`, with its own `manifest.json` beside the Confluence one; topic pages named `<topic>-<nn>.md`; facts with never-reused ids, one statement, evidence kind, citations (path, full commit, lines) and a supersession line; a closed shape with nowhere to put a strength. Source: [confluence-ontology-import ADR 0011](https://github.com/jamiemitchellconsultants/confluence-ontology-import/blob/main/docs/adr/0011-facts-keep-stable-ids-on-topic-pages-beside-their-own-manifest.md).
- **What was promised here.** The Repository export vision lists this as follow-on 1, and measures "a catalog maintainer can find, for each fact, the source repository, path, commit and lines to cite". Source: [Repository export vision](https://github.com/jamiemitchellconsultants/confluence-ontology-import/blob/main/docs/features/repository-export/01-vision.md).
- **Today's citation.** `SourceCitation` has title, url, repository, path, revision, confluencePageId and confluenceVersion; the index schema requires title and url, or repository, path and revision. Source: `docs/ontology.ttl`, `schemas/semantic-index.v1.schema.json`.
- **Topic list.** The extract's first eleven topics copy the catalog's concerns, so a fact's topic can suggest the entry's concerns without a mapping table. Source: ADR 0011.

### In the PO's own words

This records what was said, not what was decided; the sections above are the vision.

> should architecture-catalog#113 really be in architecture-catalog-template then picked up by archticture-catalog

> yes, move it then work on it
