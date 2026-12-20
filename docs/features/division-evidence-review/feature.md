---
feature: 60
slug: division-evidence-review
---

# Division evidence review and rollup

Part of issue #39 (division ontology instances as evidence of practice), whose Decisions section settles the design questions this feature builds on. The producer side is division-ontology#441 (usage projection) and confluence-ontology-import#112 (division evidence export).

## [PO] Vision

### Problem

Division evidence is about to reach the catalog. confluence-ontology-import#112 will turn a division's published usage projection into `ExtractedFact` blocks in a `GroupRepository`, and the catalog already reads and cites those facts as evidence of practice (#44). But arriving is not the same as being reviewed. The converter puts every fact on one topic page, nothing in the catalog says which imported facts no entry cites yet, a cited fact can be superseded when the code moves without anyone noticing, and because the converter runs only when an owner team member remembers to run it, evidence quietly ages. Jamie's worry is that maintainers will not actually do the review. At the same time, readers of an entry cannot see at a glance how widely the practice behind it spreads: an entry citing facts from twelve source repositories looks the same as one citing a single fact.

### Users

- **Catalog maintainers**, who import division evidence and decide which entries it supports. They need to be told, without being stopped, when evidence is waiting for them, has been superseded or has gone old.
- **Reviewers of a catalog pull request**, who need a one-line view of the evidence awaiting review when they judge the change.
- **Domain authorities** named under "Who to ask", who later receive a weekly digest; in this feature they only gain from maintainers seeing the nudge.
- **Readers of an entry page and consumers of the `SemanticIndex`**, such as search tools and later semantic matching, who want to see how many source repositories an entry's evidence comes from.

### Outcomes and measures

1. **Maintainers are nudged to review division evidence.** Measure: on a catalog pull request, `catalog-check` reports a warning finding for division evidence that no entry cites, for each cited fact that has been superseded, and for each group whose last division export is older than a set age; the reviewer notice carries one line with those counts.
2. **The nudge never blocks.** Measure: every nudge finding is a warning, never an error; a pull request whose only findings are nudges passes every required check, which a test proves.
3. **Readers see how widely an entry's evidence spreads.** Measure: the `SemanticIndex`, at format 1.3.0, carries for each entry the number of distinct source repositories among its cited facts in force, and the entry page shows "cited by N source repositories"; an entry with no fact citations shows nothing.
4. **Breadth never becomes strength.** Measure: no command, skill or rule sets, suggests or orders by `GuidanceStrength` from the count or from the nudge, which a test proves; the count is labelled "source repositories", never "systems".
5. **Existing catalogs and readers keep working.** Measure: the `CatalogSnapshot` is byte-identical and passes the contract check, the index change is additive, existing tests keep their expectations apart from the format version, and the same catalog gives the same bytes.

### Scope

- The first stage of the review nudge (issue #39 decision 11): warning findings in `catalog-check` and a line in the reviewer notice for uncited, superseded and old division evidence, using no credential beyond what the catalog has today.
- The "cited by N source repositories" rollup in the `SemanticIndex` (format 1.3.0) and on the entry page (issue #39 decision 10).
- One counting logic shared by the rollup and the nudge, so the two never disagree.
- The ontology terms, documentation and sample content the above needs.

### Out of scope

- The weekly digest issue to domain authorities. It is the nudge's second stage and waits until a CI read credential for group repositories is agreed; it follows as its own feature.
- Any change to the `CatalogSnapshot` or the `CatalogContract`, and so any work in the Pencils Down repositories.
- Any hard block, required check or merge rule driven by evidence.
- Semantic matching between facts and entries. Node IRIs and kinds are kept on the producer side so it can come later, and any match will stay a suggestion a maintainer confirms.
- The shared division-derived extract fixture and the catalog-import guidance paragraph (issue #39 tasks ACT-2 and ACT-3), which wait for confluence-ontology-import#112's build.
- Producing division evidence: division-ontology#441 and confluence-ontology-import#112 own that, and the catalog still reads only the `GroupRepository`, never a division or a `SourceRepository`.

### Research

- **The decisions this builds on.** Topics: every division-derived fact goes on the `system` topic, with gaps elsewhere (decision 4). Nudge: warnings and a reviewer-notice line first, a weekly digest once a credential is agreed, never a block (decision 11). Converter: run locally by an owner team member, so the nudge should show the age of the last export (decision 8). Rollup: index and entry page, labelled "source repositories", snapshot unchanged (decision 10). Division hop: recorded in the group's `confluence-import.json` and Export pull request, not in the manifest or `SourceCitation` (decision 6). Source: [issue #39, Decisions](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/39).
- **What the catalog already reads.** The extract reader, the `SourceCitation` fact fields and the "Evidence of practice" block from #44 handle a division-derived extract once there is one group per source, so the catalog needs no new input format. Source: ADRs 0013 and 0014, `scripts/catalog/extract.mjs`.
- **"Shown, not blocked" already exists.** `stale-authority` warns when a domain authority was last confirmed more than 180 days ago, and findings carry a warning severity that reports without failing. The reviewer notice is a single comment that each run updates, and it already shows a missing owner-team confirmation without blocking. Source: `scripts/catalog/rules/stale-authority.mjs`, `scripts/catalog/findings.mjs`, `scripts/catalog/notice.mjs`.
- **What CI can see.** `catalog-check` runs on the catalog repository alone with no access to group repositories, and a citation does not say whether its extract was division-derived (decision 6). Anything the pull-request nudge reports has to come from what the catalog holds or what a maintainer's import records. Source: `.github/workflows/catalog-check.yml`, `scripts/catalog/import-fetch.mjs`.
- **The index today.** The `SemanticIndex` is at format 1.2.0 and carries every citation field from #44, so a count of distinct `sourceRepository` values is derivable from content already published. Source: `scripts/catalog/index-builder.mjs`, `docs/semantic-index-format.md`.

### In the PO's own words

This records what was said, not what was decided; the sections above are the vision. No separate open capture was held: these are Jamie's own words from the issue #39 decision session on 20 Dec 2026, in the order given, where they bear on this feature.

> A, but I am worried about maintainers actually doing the review though. there needs to be a way to nudge (not a hard block)

> C, also I expect I will want to add semantic support later
