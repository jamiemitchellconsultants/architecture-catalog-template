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

## [Analyst] Behaviours

The extract's format is confluence-ontology-import's ADR 0011: `ExtractPage` files and a manifest under `content/_repository/` of a `GroupRepository`. The catalog reads them; it never reads the `SourceRepository` itself.

### Outcome 1: a group repository's code extract reaches the catalog

- **B1 (P1)** Given a `GroupRepository` that holds `content/_repository/manifest.json`, when import-fetch fetches it, then it reports the `SourceRepository` and the commit the extract read, and lists each `ExtractPage` to read with its topic and the number of facts on it in force.
- **B2 (P1)** Given a `GroupRepository` with no `content/_repository/` folder, when import-fetch fetches it, then its report and the import behave exactly as they did before this feature.
- **B3 (P1)** Given an `ExtractPage` holding facts in force and superseded facts, when catalog-import drafts from it, then it draws only on facts in force, and it tells the maintainer that superseded facts were skipped, naming any replacement.
- **B4 (P1)** Given a topic whose `ExtractPage` records a knowledge gap, when the maintainer asks for that topic, then catalog-import says no answer was found there and what was examined, and drafts nothing from it.
- **B5 (P1)** Given an extract whose manifest or an `ExtractPage` does not parse, or whose manifest names a format version the toolkit does not know, when import-fetch fetches it, then it names the file and the line or field that failed, lists the whole extract as content it cannot read, and carries on with any Confluence pages.
- **B6 (P1)** Given an `ExtractPage` whose header names a different `SourceRepository` or commit from the manifest, when import-fetch fetches it, then it reports the disagreement and lists that page as content it cannot read.
- **B7 (P2)** Given a fact in force that describes a pattern or technology the catalog already holds, when catalog-import drafts, then it drafts no duplicate and offers to add the fact as a further source of that entry, as it does for a Confluence page.
- **B8 (P2)** Given a fact whose topic matches the concerns of one or more `GuidanceDomain` entries, when catalog-import asks for a new entry's domain, then it lists those domains first; the topics `system` and `domain` match no domain, and the maintainer still chooses.

### Outcome 2: every claim drawn from code cites the code

- **B9 (P1)** Given a fetched extract, when the agent asks import-cite for fact F12, then it prints the complete `SourceCitation`: the `GroupRepository` as `repository`, the `ExtractPage` as `path`, the pinned `revision`, and `fact`, `sourceRepository`, `sourceCommit` and `sourceLocations` (each path with its first and last line) exactly as the page records them.
- **B10 (P1)** Given a fact that does not exist on the fetched pages, or is superseded, when the agent asks import-cite for it, then it refuses, says which, and names any replacement.
- **B11 (P1)** Given an entry whose repository citation has a path under `content/_repository/`, when validation runs, then it fails the citation unless it has `fact`, `sourceRepository`, a full `sourceCommit` and at least one location with a path and a line range whose first line is not after its last.
- **B12 (P1)** Given an entry whose citation has `fact`, `sourceRepository`, `sourceCommit` or `sourceLocations` and a path outside `content/_repository/`, or is an external reference, when validation runs, then it fails the citation and names the field.
- **B13 (P1)** Given an approved entry with an extract citation, when the `SemanticIndex` and `CatalogSnapshot` are built, then each carries the citation with every field, and the snapshot still passes the contract check.
- **B14 (P2)** Given an entry with extract citations, when the generated text is brought into step, then the entry shows an "Evidence of practice" block listing each cited fact as `sourceRepository`, path and lines at the short commit, with the statement that this is what a repository contained, not a recommendation.

### Outcome 3: practice never becomes a mandate

- **B15 (P1)** Given a draft drawn from extract facts, when catalog-import needs the entry's strength, then it asks the maintainer and offers no default, no suggestion and no count of repositories using it.
- **B16 (P1)** Given a draft drawn only from extract facts, when the maintainer chooses `Required`, then catalog-import asks for a mandate statement from the maintainer or a non-extract source, and never quotes an `ExtractPage` as one.
- **B17 (P1)** Given a pull request whose drafts cite extract facts, when propose writes its description, then the description says, for each such draft, that its extract citations are evidence of practice and did not set its strength, and shows whether each fact was confirmed by someone who knows the system.

### Outcome 4: re-import follows the code without re-reviewing everything

- **B18 (P1)** Given an entry citing fact F12, when import-compare runs against a newer fetch where F12 is still in force with the same statement and the same paths and lines, then it reports the citation unchanged, even though the commits moved, and no pull request is needed for it.
- **B19 (P1)** Given an entry citing fact F12, when import-compare finds F12 superseded with replacements, then it shows the cause and reason, and each replacement's statement and locations, and offers to cite the replacements in its place; it changes nothing until the maintainer chooses.
- **B20 (P1)** Given an entry citing fact F12, when import-compare finds F12 superseded with no replacement, then it shows the cause and reason and offers to remove the citation or keep it at its old revision; it never removes it unprompted.
- **B21 (P2)** Given an entry citing a fact that no fetched page holds, when import-compare runs, then it reports the citation as one it cannot check, because a fact id is never removed, and names the page it expected.

### Outcome 5: existing catalogs keep working

- **B22 (P1)** Given the catalog as it is before this feature, when validation, the index build and the contract check run, then every existing entry and citation passes unchanged, and the published formats change only by adding optional fields.
- **B23 (P2)** Given the `SampleCatalog`, when it is seeded, then at least one entry cites an extract fact from an invented `GroupRepository` and `SourceRepository`, and init-catalog removes it with the rest of the sample.

### Quality attributes

- **Q1 (all)** No command contacts a `SourceRepository`: the only network or Git access is the existing clone of the `GroupRepository` with the maintainer's own access.
- **Q2 (outcome 1, 2)** Reading is closed: a page or manifest the reader would refuse in any part is never partly used; every refusal names the file and the line or field.
- **Q3 (outcome 2)** import-cite is deterministic: the same fetch and fact give byte-identical output.
- **Q4 (outcome 5)** No existing test changes its expectation, other than for a format version number.

### Uncertainties

| Question | Decision |
| --- | --- |
| A new kind of `SourceCitation`, or new fields on the repository citation? | Analyst's call: new optional fields (`fact`, `sourceRepository`, `sourceCommit`, `sourceLocations`) on the repository citation, so `repository`, `path` and `revision` still name the group repository it was read from. |
| One `SourceRepository` per `GroupRepository`? | Analyst's call: the manifest names one source, so the toolkit reads one. Several sources are deferred until confluence-ontology-import supports them. |
| Should the agent type commits and lines into a citation? | Analyst's call: no. import-cite prints the citation from the fetched page (B9), because a hand-typed 40-character commit is where a citation goes wrong. |
| What happens to a superseded fact on re-import? | Analyst's call: shown with cause, reason and replacements, and the maintainer chooses (B19, B20). |
| May a fact's topic suggest a domain? | Analyst's call: it may order the list the maintainer chooses from (B8), never choose. |
| Must validation check a fact against the extract? | Analyst's call: no. Validation stays offline and checks shape (B11, B12); import-cite and import-compare check facts against the fetched pages. |
| Does a fact's confirmation travel into the citation? | Analyst's call: no. It is shown in the pull request description (B17) and stays on the page, where it can change. |
| Do the index and snapshot carry the new fields? | Analyst's call: yes (B13). The contract leaves the items of `sources` open, so no contract change is needed. |
| Repository export's own open question: does one group examine several repositories? | Deferred, as above. |
| Should validation block `Required` on a draft whose only sources are extract facts? | Jamie, in review: no. B16's prompt for a mandate statement is enough. |
| Is a new import-cite command acceptable toolkit surface? | Jamie, in review: yes (B9). |
| Does a fact count as unchanged when only the commit moved (B18)? | Jamie, in review: yes; the citation keeps its old commit. |
| Does a maintainer need anything no scenario covers, such as a match list with nothing drafted? | Jamie, in review: no. |
| Division ontology instances as evidence (#39) | Deferred: out of scope, but B14's "Evidence of practice" block is the place #39's evidence should also appear. |

### Terms

Added to the ontology: `SourceRepository`, `ExtractPage`, `ExtractedFact`, and the `SourceCitation` fields `fact`, `sourceRepository`, `sourceCommit` and `sourceLocations`. `GroupRepository` is widened to hold an extract as well as, or instead of, Confluence pages.
