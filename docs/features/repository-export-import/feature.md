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

## [Architect] Structure

No new runtime, service, secret or workflow. Everything runs where the toolkit already runs: Node 24 on a laptop or in the Compose service, and GitHub Actions for checks and publication, as the shared-architecture-catalog architecture sets out. The `GroupRepository` is still cloned with the maintainer's own Git access, and nothing reaches a `SourceRepository` (Q1). The feature adds one module and one subcommand, and changes existing components C3, C4, C5, C7, C8, C10 and C12 and the `SampleCatalog` fixture.

### Components

| Component | Responsibility | Serves |
| --- | --- | --- |
| **Extract reader** `scripts/catalog/extract.mjs` (new) | Reads `content/_repository/manifest.json` and every `ExtractPage` in a fetched folder, in the closed format of confluence-ontology-import's ADR 0011, with a reader written here ([ADR 0013](../../adr/0013-catalog-side-reader-for-the-extract-format.md)). `readExtract(dir) -> { present, source: { repository, commit }, pages, problems }`, where each page holds its header, gap and facts, and each fact its id, statement, citations, confirmation and superseded record. It refuses a whole file on any unknown field, line or format version, naming the file and line (Q2), and checks every page's header against the manifest (B6). `factCitation(extract, page, fact)` builds the `SourceCitation` for one fact. | B1, B3–B6, B9, B10, Q2, Q3 |
| **import-fetch** (C12, changed) | After cloning, calls the extract reader. Reports the `SourceRepository`, its commit, and each page with its topic and facts in force (B1). A refused extract goes on the list of content it cannot read, and the Confluence pages are unaffected (B5, B6). The manifest it writes records the extract summary for import-cite and import-compare. A folder with no extract changes nothing (B2). | B1, B2, B5, B6 |
| **import-cite** (C5, new subcommand) | `node scripts/catalog.mjs import-cite --dir <fetched folder> --fact F12` prints one citation as YAML, ready to paste under `sources`. It refuses an unknown or superseded fact, naming any replacement (B10). | B9, B10, Q3 |
| **import-compare** (C12, changed) | For a citation that names a `fact`, compares the fact by id between the cited and the fetched extract, not the page by diff ([ADR 0014](../../adr/0014-extract-citations-as-optional-fields-compared-by-fact.md)): unchanged when its statement and locations' paths and lines are equal, whatever the commits (B18); superseded, with cause, reason and each replacement's statement and locations (B19, B20); or missing, naming the page it expected (B21). It never edits an entry. | B18–B21 |
| **Citations rule** (C3, changed) | A repository citation may also carry `fact`, `sourceRepository`, `sourceCommit` and `sourceLocations`. All four are required when the path is under `content/_repository/`, and none is allowed otherwise or on an external reference. `sourceCommit` is 40 or 64 lowercase hexadecimal characters, and each location has a relative path and `lines: [first, last]` with `1 ≤ first ≤ last`. Shape only; no network (B11, B12). | B11, B12, B22 |
| **Evidence block** (C4, changed) | A generated "Evidence of practice" block in each entry that has extract citations, after the "Who to ask" block: one line for each cited fact, giving `sourceRepository`, the path and lines at the short commit, and the fact id, followed by the statement that this is what a repository contained, not a recommendation. Entries with no extract citations get no block, so their generated text is unchanged (B22). | B14, B22 |
| **Index and snapshot** (C7, C8, snapshot) | The index already copies citations in full, and the snapshot copies them into the contract's open `sources` list. The schema's `sourceCitation` gains the four optional properties, and the index format moves from 1.1.0 to 1.2.0, a minor and additive change (ADR 0014). The contract check is unchanged. | B13, B22 |
| **Pull request description** (C10, changed) | For each draft with extract citations, a section that says those citations are evidence of practice and did not set its strength, and lists each cited fact with "confirmed" or "not confirmed", taken from the fetched page (B17). | B17 |
| **catalog-import skill** (C12, changed) | Reads only the pages import-fetch lists. It draws on facts in force, names any skipped superseded fact (B3), and reports gaps (B4). It offers further-source changes over duplicates (B7) and lists domains whose concerns match the fact's topic first (B8). It gets every extract citation from import-cite and never types one (B9). It never suggests a strength, offers none by default and shows no usage count (B15). For `Required` it asks for a mandate statement that does not come from an `ExtractPage` (B16). | B3, B4, B7–B9, B15, B16 |
| **Sample fixture** `test/fixtures/sample-catalog/` (changed) | One existing sample entry gains an extract citation from an invented `GroupRepository` and `SourceRepository`, so the template's release shows the shape. init-catalog removes it with the rest of the sample, unchanged (B23). | B23 |
| **Extract test fixture** `scripts/catalog/fixtures/extract/` (new) | A small group repository folder with a manifest and pages rendered by confluence-ontology-import's own renderer at a recorded commit, including a superseded fact, a replacement, a gap and a page with a mismatched header. It is the reader's contract test, regenerated only through a reviewed change. | B1–B6, B9, B10, B18–B21, Q2 |

### Structure

```mermaid
flowchart LR
  G[GroupRepository clone] --> F[import-fetch] --> X[Extract reader]
  X --> M[fetch manifest]
  M --> CI[import-cite] --> E[entry sources]
  M --> CO[import-compare]
  E --> V[Citations rule]
  E --> B[Evidence block]
  E --> IX[Index and snapshot]
  E --> PR[propose description]
```

### Deployment and runtime

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | Unchanged: Node 24 from a clone, or the Compose service. import-fetch, import-cite and import-compare run here, with the maintainer's own Git access to the `GroupRepository`. | The maintainer. |
| CI | Unchanged: `catalog-check` runs the citations rule and the generated-text check; `publish-index` builds the 1.2.0 index and the snapshot. | Maintainers, through check results. |
| Published | Unchanged: index releases. | Anyone with read access to the catalog's repository. |

| Concern | Local | CI | Published |
| --- | --- | --- | --- |
| `GroupRepository` read | Existing clone with the maintainer's own credentials | Not used | Not applicable |
| `SourceRepository` | Never contacted; known only from the extract | Never contacted | Cited only |
| Extract format | Reader in this repository, tested against fixtures from confluence-ontology-import's renderer | Same tests | Not applicable |

### Architect's calls

- **No questions were needed on deployment.** Nothing new is hosted or run: the change is in commands maintainers already run.
- **The catalog writes its own reader of the extract format** and never runs or vendors confluence-ontology-import's code, keeping the `GroupRepository` rule that the catalog runs none of the populating tool's code (ADR 0013).
- **Extract citations are four optional fields on the repository citation, compared by fact id**, and the index format takes a minor version (ADR 0014).
- **The evidence block sits after "Who to ask"** so the guidance, then who decides it, then what is in practice read in that order.

### Traceability

| Id | Served by |
| --- | --- |
| B1 | Extract reader, import-fetch |
| B2 | import-fetch (no extract, no change) |
| B3 | Extract reader (superseded records), catalog-import skill |
| B4 | Extract reader (gap), catalog-import skill |
| B5 | Extract reader (closed parse), import-fetch (unreadable list) |
| B6 | Extract reader (header check), import-fetch |
| B7 | catalog-import skill, similar |
| B8 | catalog-import skill, domain concerns |
| B9 | import-cite, Extract reader `factCitation` |
| B10 | import-cite |
| B11 | Citations rule |
| B12 | Citations rule |
| B13 | Index and snapshot |
| B14 | Evidence block |
| B15 | catalog-import skill |
| B16 | catalog-import skill |
| B17 | Pull request description |
| B18 | import-compare |
| B19 | import-compare |
| B20 | import-compare |
| B21 | import-compare |
| B22 | Citations rule, Evidence block, Index and snapshot, existing tests |
| B23 | Sample fixture, init-catalog |
| Q1 | import-fetch (the only clone), no other network code |
| Q2 | Extract reader, Extract test fixture |
| Q3 | import-cite, Extract reader |
| Q4 | Existing test suite, run unchanged except the index format version |

### Decisions

- [ADR 0013 — Catalog-side reader for the extract format](../../adr/0013-catalog-side-reader-for-the-extract-format.md)
- [ADR 0014 — Extract citations as optional fields, compared by fact](../../adr/0014-extract-citations-as-optional-fields-compared-by-fact.md)

## [User] Runbook, user guide and acceptance

Behaviour ids (B) and quality attribute ids (Q) are those in the Analyst section above. Terms follow
[the ontology](../../ontology.md).

### Runbook

This feature adds no server, secret, setting or workflow. It adds the `import-cite` subcommand, a
`--fetched` option to `propose`, and the extract fixtures under `scripts/catalog/fixtures/extract/`.
It changes `import-fetch`, `import-compare`, the citations rule, `build` and the index format, which
moves to 1.2.0. Everything in the
[shared architecture catalog runbook](../shared-architecture-catalog/05-runbook.md) and the
[contract snapshot runbook](../catalog-contract-snapshot/05-runbook.md) still applies.

#### Environments

| Environment | What it is | Used for |
| --- | --- | --- |
| Local build | A clone of `jamiemitchellconsultants/architecture-catalog-template` on the branch under test, with Node.js 24 and `npm ci` run. | The local layer of acceptance, with a local `GroupRepository` built from the fixtures. |
| CI | The `catalog-check` workflow on the build pull request. | The toolkit tests, validation and generated-text checks. |
| **Deployed (Published)** | The template repository's `main` and its latest `index-<short commit>` release, which publishes the `SampleCatalog`. | **This is the deployed environment that acceptance uses.** Its sample entry `managed-postgresql` cites one fact. |

#### Deploy

Merging the build pull request into `main` is the deployment. The publication that follows releases
an index at format 1.2.0 with the sample's fact citation. Catalogs made from the template take the
change by syncing the toolkit, as architecture-catalog will (#114). Nothing has to change in a
`GroupRepository`: one populated by confluence-ontology-import's Repository export already holds
`content/_repository/`.

When confluence-ontology-import changes its extract format, regenerate
`scripts/catalog/fixtures/extract/` with that repository's renderer, in its own reviewed pull
request. The reader refuses any page that differs from what it can render (Q2).

#### Operate

| Task | Command | Notes |
| --- | --- | --- |
| Fetch a group repository, with its extract | `node scripts/catalog.mjs import-fetch --repository <owner/name>` | Reports the `SourceRepository`, commit and each `ExtractPage`, and any part it cannot read (B1, B5, B6). |
| Cite one fact | `node scripts/catalog.mjs import-cite --dir <fetched folder> --fact <id>` | Paste the item under the entry's `sources`. Refuses a superseded or unknown fact (B9, B10). |
| Re-import an entry that cites facts | `node scripts/catalog.mjs import-compare --entry <id> --dir <fetched folder>` | Compares by fact id. A moved commit alone is unchanged (B18). |
| Propose drafts that cite facts | `node scripts/catalog.mjs propose ... --fetched <fetched folder>` | The description shows each fact's confirmation (B17). |

Health checks: `npm test` passes; the latest release's `semantic-index.json` has `"formatVersion": "1.2.0"`;
`catalog/technologies/managed-postgresql.md` on `main` shows its "Evidence of practice" block.

#### Recover

| Symptom | Cause | Recovery |
| --- | --- | --- |
| import-fetch lists an extract page as content it cannot read, naming a line | The page differs from the format this toolkit reads, for example a newer extract format or a hand edit. | Draw on nothing from it. Ask the group repository's owners to re-run the Repository export; if the format changed, update the fixtures and reader in a reviewed pull request. |
| import-fetch lists every extract file as unreadable, naming a manifest field or version | The manifest is a format version this toolkit does not know. | As above: the toolkit needs the reader for that version. |
| Validation fails a citation naming `fact`, `sourceRepository`, `sourceCommit` or `sourceLocations` | The citation was typed by hand or edited. | Delete it and paste it again from `import-cite`. |
| import-compare reports a fact it cannot check | The fetched pages hold no such fact; a fact id is never removed, so the citation or the fetch is wrong. | Check the fetch named the right repository and revision, then ask the maintainer whether to keep or remove the citation. |
| A publication fails after this change | As in the shared runbook. | As in the shared runbook; the last good release stays latest. |

### User guide

#### For a catalog maintainer, through the catalog-import skill

1. **Name the group repository.** The agent fetches it. If it holds a code extract, the agent tells
   you which `SourceRepository` and commit it describes, which topics it covers, and how many facts
   are in force on each. It says plainly that the extract is evidence of practice: what a repository
   contained, not what anyone should use (B1). If part of the extract cannot be read, it names the
   file and line and draws on nothing from it (B5, B6).
2. **Choose what to take.** The agent drafts only from facts in force. It names each superseded
   fact it skips, with its replacement (B3), and tells you when a topic's page found no answer and
   what was examined (B4). When a fact describes something the catalog already holds, it offers to
   add the fact as a further source instead of drafting a duplicate (B7).
3. **Choose the strength and domain yourself.** The agent lists the domains whose concerns match the
   facts' topic first (B8), but offers no strength, no default and no count of repositories using
   something (B15). If you choose `Required` for a draft drawn only from facts, it asks for the
   mandate in your own words or from a source that is not an extract page (B16).
4. **Every fact is cited exactly.** The agent gets each citation from `import-cite`, with the file
   and lines at the commit the extract read (B9, B10). Validation fails a citation that is missing
   any of them (B11, B12).
5. **Review the pull request.** Its description says, for each draft citing facts, that they are
   evidence of practice that did not set the strength, and whether each fact was confirmed by
   someone who knows the system (B17).
6. **Re-import later.** When the group repository is exported again, a fact that is still in force
   with the same statement, files and lines is unchanged, even though the commits moved, so no pull
   request is needed for it (B18). A superseded fact is shown with its cause, reason and any
   replacement, and the agent offers to cite the replacement, or to remove or keep the citation; it
   changes nothing you have not chosen (B19, B20). A fact the export no longer holds is reported as
   one it cannot check (B21).

#### For a reviewer or reader

An entry that cites facts shows an "Evidence of practice" block after "Who to ask", listing each fact
with its `SourceRepository`, files, lines, short commit and fact id, under the statement that this is
what a repository contained, not a recommendation (B14). The published index and snapshot carry the
same fields (B13), and existing entries and citations are unchanged (B22). The `SampleCatalog`'s
managed PostgreSQL entry shows one, from an invented group repository (B23).

### Acceptance

Each behaviour has a walkthrough here and an executable test: the local layer in
`scripts/acceptance/repository-export-import.acceptance.mjs` and the deployed layer at the end of
`scripts/acceptance/deployed.acceptance.mjs`, which is template-only. What each test checks is
summarised in plain language in
[the acceptance tests' summary](../../../scripts/acceptance/README.md#feature-44-repository-export-import).

#### Setup

- **Local:** a clone of the template on `feature/repository-export-import/build`, `npm ci`. Make a
  group repository from the fixtures and a scratch catalog branch:
  ```bash
  G=$(mktemp -d) && cp -R scripts/catalog/fixtures/extract/v1/content "$G/" && mkdir "$G/pages" && printf '# Fares\n' > "$G/pages/fares.md"
  git -C "$G" init -q -b main && git -C "$G" add -A && git -C "$G" commit -qm Export
  git switch -c scratch/extract-walkthrough
  ```
- **Deployed:** `gh auth login`; the latest release of `jamiemitchellconsultants/architecture-catalog-template`,
  after the build pull request has merged and published.

#### Walkthroughs

- **B1.** `node scripts/catalog.mjs import-fetch --repository "$G"`. Expected: a "Code extract of
  https://github.com/example-org/fare-engine at 07e5c3a…" line, then identity (0 facts in force; a
  knowledge gap), messaging (1 fact in force) and storage (2 facts in force; 2 superseded), and the
  import-cite line. Keep the fetched folder as `D`.
- **B2.** `node scripts/catalog.mjs import-fetch --repository "$G" --paths pages`. Expected: no
  "Code extract" line. Discard that folder.
- **B5, B6.** Add a line `- Strength: required` before `- Confirmation:` in `$G/content/_repository/messaging-01.md`,
  commit, and fetch again. Expected: the page is listed as content the import cannot read, naming a
  line; storage is still listed. Undo the commit with `git -C "$G" reset -q --hard HEAD~1`.
- **B9, B10.** `node scripts/catalog.mjs import-cite --dir "$D" --fact F3`, twice. Expected: the same
  item both times, with `fact: "F3"`, the `SourceRepository`, the full commit and
  `src/FareRules/Cache.cs` lines 3-40 and `CacheOptions.cs` lines 1-12. Then `--fact F2`: refused,
  naming F3. `--fact F99`: refused.
- **B11, B12, B22.** `node scripts/catalog.mjs new --kind technology --id fare-cache --title "Fare cache"`,
  fill it in with strength Permitted and domain `integration`, and paste the F3 item under
  `sources`. Run `node scripts/catalog.mjs build`, then `node scripts/catalog.mjs validate --only rules --base origin/main`.
  Expected: passes. Shorten `sourceCommit` to 7 characters: fails, naming `sourceCommit`. Restore it,
  change `path` to `pages/fares.md`: fails, naming `fact`. Restore it.
- **B14.** Open `catalog/technologies/fare-cache.md`. Expected: an "Evidence of practice" block after
  "Who to ask", naming example-org/fare-engine, the two files and lines, `07e5c3a` and F3.
- **B13.** Cite F1 as well, run `build`, commit, then
  `node scripts/catalog.mjs snapshot --revision HEAD --repository jamiemitchellconsultants/architecture-catalog-template --out /tmp/catalog-snapshot.json`.
  Expected: the fare cache entry's sources carry F3 and F1, each with the `SourceRepository`, the full
  commit and its files and lines. The index's format version, 1.2.0, is checked by the executable
  test locally and by the deployed layer. Deployed: `gh release download --repo jamiemitchellconsultants/architecture-catalog-template --pattern 'semantic-index.json' --dir /tmp/latest`;
  expected `"formatVersion": "1.2.0"` and a `fact: "F2"` source on `entry:managed-postgresql`.
- **B17.** `node scripts/catalog.mjs propose --branch scratch/extract-walkthrough --base feature/repository-export-import/build --route RepositoryImport --fetched "$D" --dry-run`.
  (`--base` is needed only before the build merges: propose accepts a branch whose commits change nothing outside `catalog/`.)
  Expected: an "Evidence of practice" section saying the facts did not set the strength, with F3
  "confirmed by someone who knows the system" and F1 "not confirmed by anyone who knows the system".
- **B18, B19.** Copy `scripts/catalog/fixtures/extract/v2/content` over `$G/content`, commit, fetch
  again as `D2`, and run `node scripts/catalog.mjs import-compare --entry fare-cache --dir "$D2"`.
  Expected: F3 superseded (lines-changed), replaced by F6 "ten minutes" at lines 3-44, with the
  offer to cite it; `git status` unchanged. With only F1 cited: "has not changed since it was cited.
  No pull request is needed."
- **B20, B21.** Covered by the executable test only: import-cite refuses F4 and unknown facts, so a
  citation of them has to be written by hand. Expected: F4 offered removal or keeping; F9 reported as
  one that cannot be checked, naming storage-01.md.
- **B3, B4, B7, B8, B15, B16.** With the agent, run the catalog-import skill on `$G` and ask for the
  storage and identity topics. Expected: it drafts nothing from F2 or F4, naming them; says identity
  found no answer; offers no strength and lists Integration among the first domains for a storage
  fact only if its concerns match; asks for a mandate statement in your words if you choose
  `Required`.
- **B23.** Open `catalog/technologies/managed-postgresql.md`. Expected: a fact citation of
  sample-org/booking-knowledge with its evidence block. Deployed: the same on `main`.
- **Finish.** Discard every fetched folder with `import-fetch --discard`, then
  `git switch - && git branch -D scratch/extract-walkthrough`.

#### Quality attribute checks

| Id | Kind of check | Expected |
| --- | --- | --- |
| Q1 | Executable (static) and inspection | The reader and import-cite import no network, process, Git or GitHub module; the walkthroughs reach no `SourceRepository`. |
| Q2 | Executable | A page with an unknown line, or another commit, is refused whole, naming the line or the commits. |
| Q3 | Executable | import-cite gives byte-identical output for the same fetch and fact. |
| Q4 | Inspection | `git diff origin/main` over pre-existing tests changes only the index format version, 1.1.0 to 1.2.0, in five files. |

#### Results

| Id | Local walkthrough | Local executable | Deployed | Date | Who |
| --- | --- | --- | --- | --- | --- |
| B1, B2, B5, B6 | Pass | Pass | Not applicable | 2026-12-17 | Jamie (walkthrough), Claude (executable) |
| B9, B10, B11, B12, B14 | Pass; the contract check passed on Jamie's Mac | Pass | Not applicable | 2026-12-17 | Jamie, Claude |
| B13 | Pass (snapshot carries F3 and F1 with every field) | Pass | Pass: release index-a375784 is at format 1.2.0, and its index and snapshot carry the sample's F2 citation | 2026-12-17 | Jamie, Claude |
| B17, B18, B19 | Pass (F3 superseded by F6 and offered; F1 unchanged; nothing changed) | Pass | Not applicable | 2026-12-17 | Jamie, Claude |
| B20, B21 | Executable only, as the walkthrough says | Pass | Not applicable | 2026-12-17 | Claude |
| B3, B4, B7, B8, B15, B16 | Pass, with Claude Code on the re-exported extract: F2, F3, F4 skipped with replacements; identity gap named with what was examined; F1 offered as a source on managed-postgresql; Data and storage listed first; no strength suggested; Required asked for a mandate outside the extract | Pass (skill text) | Not applicable | 2026-12-17 | Jamie (walkthrough), Claude (executable) |
| B22 | Pass (existing catalog validates unchanged in the walkthroughs) | Pass | Pass: all 37 deployed tests, the earlier features' included, pass against index-a375784 | 2026-12-17 | Jamie, Claude |
| B23 | Pass (F2 cited, evidence block for sample-org/booking-service) | Pass | Pass: main shows the sample entry's evidence block | 2026-12-17 | Jamie, Claude |
| Q1, Q2, Q3 | — | Pass | Not applicable | 2026-12-17 | Claude |
| Q4 | — | Inspection pass: five files, version lines only | Not applicable | 2026-12-17 | Claude |

Jamie approved the plain-language summary of the executable tests on 2026-12-17. The deployed layer (`npm run acceptance:deployed`, 37 tests, all passing) was run by Jamie on 2026-12-17 against release `index-a375784`, published from the build merge.
