# architecture-catalog-template — Application Ontology

<!-- GENERATED FROM ontology.ttl. Edit that file, not this one. -->

> **AI instructions:** Read this file in full before starting any task that touches domain
> concepts. To change it, edit `ontology.ttl` and run `node scripts/build-ontology.mjs`. This
> file must never lag behind the code. See the Ontology protocol section in this repository's
> agent-instruction file.

Every domain concept is named here exactly once, as a backticked PascalCase term. Code, specs,
plans and prose use those names; `ontology.ttl` is the source, this file and they are the
consumers. A term that appears in Markdown but not here fails the deterministic check in
`scripts/check-ontology-terms.mjs`.

**Delete the sections that do not apply to this repository from `ontology.ttl`**, and remove the
matching names from `sections` in `ontology.config.json`. An empty section is worse than an
absent one — the optional semantic reviewer treats an empty required section as a configuration
error.
---

## External Systems

| Name | What it is | Description |
| --- | --- | --- |
| `GroupRepository` | The Git repository of one import group, outside this one, made by confluence-ontology-import for one subject such as one application or system: a set of Confluence pages and spaces imported once, an extract of one SourceRepository's as-built architecture, or both. | The catalog's only route to that knowledge. There are many. Each holds the exported pages as Markdown, any ExtractPage files under content/_repository/ with their own manifest, the group's owner team's reviewed vocabulary and, optionally, a knowledge graph citing those pages. Each stays living after its import and is maintained by pull request, so it may carry hand edits. A maintainer names one, and an agent reads it with the maintainer's own access and proposes catalog entries from the architecture and tooling information it finds. The catalog sets no required layout, runs none of the populating tool's code, and never contacts Confluence. |
| `SourceRepository` | A code repository whose as-built architecture confluence-ontology-import has examined at a pinned commit and published as ExtractPage files in a GroupRepository. | The catalog never reads, clones or contacts it. It knows it only by the name, commit, paths and lines that an ExtractedFact cites, and cites them in turn so that a reviewer can follow a claim back to the code. What it uses is evidence of practice, never a mandate. |
| `CatalogContract` | The provider-neutral catalog contract that Pencils Down owns and publishes, with its own semantic version, a JSON Schema for a CatalogSnapshot, and a contract check run with npx. | The shape this catalog publishes its guidance in so that any tool that conforms to it can consult the catalog without code written for this catalog. The catalog follows it and never extends it with fields of its own; it is versioned separately from Pencils Down itself. The catalog knows nothing about who reads its CatalogSnapshot. |

---

## Entities

| Name | Properties | Description |
| --- | --- | --- |
| `CatalogEntry` | `id`, `title`, `kind`, `strength`, `owner`, `reason`, `description`, `agentConsiderations`, `whenToUse`, `whenNotToUse` | One readable Markdown document in the catalog with validated metadata: either an ArchitecturePattern or a TechnologyChoice. An entry on the default branch is approved. |
| `GuidanceDomain` | `id`, `name`, `description`, `authority`, `contactRoute`, `lastConfirmed`, `concerns` | An area of architecture and technology decisions, such as identity and access or integration, with the authority who can answer compliance questions about it and how to reach them, or a visible gap where no authority is assigned yet. The catalog is the first port of call that the organisation organises authority around. The authority is assigned by an external process; the catalog records it, and changes reach it through a reviewed pull request. |
| `ArchitecturePattern` | `problem`, `context`, `solution`, `tradeOffs` | A CatalogEntry describing a reusable approach to an application design problem: the problem, its context, the solution, when to use it and when not to, and its trade-offs. Beyond the minimum its strength sets, every section is optional. |
| `TechnologyChoice` | `category`, `role` | A CatalogEntry describing one technology, SaaS application or tool and, optionally, its category and the role it is suited to. It stands alone and may be used by any number of architecture patterns. |
| `DraftEntry` |  | A new or changed CatalogEntry proposed in an open pull request and not yet approved. Every ContributionRoute produces one. |
| `ExtractPage` | `repository`, `commit`, `topic`, `page` | One Markdown page of a GroupRepository's extract, under content/_repository/, holding the ExtractedFact blocks for one architecture topic of one SourceRepository at one commit, and the topic's knowledge gap on its first page. Its format is closed and is defined by confluence-ontology-import; the catalog reads it and never writes it. |
| `ExtractedFact` | `id`, `statement`, `citations`, `confirmation`, `superseded` | One statement on an ExtractPage about what a SourceRepository contained or declared, with an id such as F12 that is never reused, and the paths, commit and lines it rests on. A superseded fact keeps its block and names any replacement. |
| `ExtractRecord` | `repository`, `revision`, `sourceRepository`, `sourceCommit`, `exportedOn`, `division`, `facts`, `reviews` | The catalog's own record of one GroupRepository's extract as a maintainer last fetched it: the revision read, the SourceRepository and commit the extract names, the date the extract last changed, the division it came through when the group records one, the id and topic of every ExtractedFact with whether it is in force or superseded, and the FactReview items maintainers have recorded. It lets the catalog's own checks nudge maintainers about evidence awaiting review without any access to the GroupRepository. It holds no statements and no strength. |
| `ApplicabilityVocabulary` |  | The single catalog file listing each applicability dimension and its allowed values. The compliance team extends it by pull request like any other change. |
| `SemanticIndex` |  | A static, documented, versioned publication of every approved CatalogEntry and every GuidanceDomain at one CatalogRevision, which supports searching the catalog by meaning without depending on any consumer. |
| `CatalogSnapshot` |  | One JSON file holding every approved CatalogEntry at one CatalogRevision in the shape the CatalogContract sets, published beside the SemanticIndex in the same release. It is generated from the same approved content as the index, carries no vectors, and needs no new entry field. |
| `SampleCatalog` |  | The synthetic catalog bundled with the template as a fixture, for an invented organisation. npm run seed writes it into catalog/, the template's releases publish it, and the toolkit's tests read it. |

---

## Value Objects

| Name | Properties | Description |
| --- | --- | --- |
| `CatalogRevision` | `commit` | The default-branch commit that identifies a state of the catalog. |
| `SourceCitation` | `title`, `url`, `repository`, `path`, `revision`, `confluencePageId`, `confluenceVersion`, `fact`, `sourceRepository`, `sourceCommit`, `sourceLocations` | A reference to the material an entry drew on: a path in a GroupRepository at a revision, with the original Confluence page id and version where the repository records them, or an external reference with its title and URL. A citation of an ExtractPage also names the ExtractedFact, its SourceRepository, the full commit, and each path and line range the fact rests on; it is evidence of practice and never sets or suggests a GuidanceStrength. |
| `FactReview` | `fact`, `reason`, `reviewer`, `date` | A maintainer's record, kept in an ExtractRecord, that they reviewed an ExtractedFact and decided it supports no CatalogEntry, optionally with their reason. It stops the fact being reported as awaiting review, and a refresh of the record keeps it. |
| `ApplicabilityTag` | `dimension`, `value` | A dimension and value pair, drawn from the ApplicabilityVocabulary, stating where an entry's guidance applies. |
| `SearchResult` | `id`, `title`, `kind`, `strength`, `summary`, `link`, `authority` | One CatalogEntry or GuidanceDomain returned by a search of a SemanticIndex, with enough to judge it without opening it, the authority to ask about it, and a link to its file at the index's CatalogRevision. |

---

## Enums

| Name | Values | Description |
| --- | --- | --- |
| `GuidanceStrength` | `Required`, `Preferred`, `Permitted`, `Discouraged`, `Prohibited` | How strongly the catalog recommends an entry. Carried by every ArchitecturePattern and TechnologyChoice. A negative entry is one with strength Discouraged or Prohibited (do not use, or use is discouraged); a positive entry is one with strength Required, Preferred or Permitted. Required marks a house mandate: the entry must be used wherever it applies. |
| `CatalogConcern` | `identity`, `storage`, `messaging`, `scheduling`, `integration`, `mobile`, `access`, `scaling`, `availability`, `backup`, `security`, `other` | Which of an architect's needs an entry answers, from the closed list the CatalogContract sets. A GuidanceDomain lists the concerns its entries answer, and a CatalogEntry inherits the concerns of every domain it belongs to. |
| `TechnologyCategory` | `SaasApplication`, `TechnicalTooling`, `PlatformService`, `SoftwareComponent` | What kind of thing a TechnologyChoice is. |
| `ContributionRoute` | `DirectAuthoring`, `RepositoryImport`, `StructuredAuthoring` | How a DraftEntry was produced. All routes share one validation and review path. |

---

## Relationships

| From | Relationship | To | Cardinality |
| --- | --- | --- | --- |
| `ArchitecturePattern` | includesChoice | `TechnologyChoice` | 0..many → 0..many |
| `ArchitecturePattern` | relatesTo | `ArchitecturePattern` | 0..many → 0..many |
| `CatalogEntry` | isAlternativeTo | `CatalogEntry` | 0..many → 0..many |
| `CatalogEntry` | belongsToDomain | `GuidanceDomain` | 0..many → 1..many |
| `CatalogEntry` | hasApplicabilityTag | `ApplicabilityTag` | 1 → 0..many |
| `CatalogEntry` | citesSource | `SourceCitation` | 1 → 0..many |
| `ExtractPage` | containsFact | `ExtractedFact` | 1 → 0..many |
| `SourceCitation` | citesFact | `ExtractedFact` | 0..many → 0..1 |
| `ExtractRecord` | holdsReview | `FactReview` | 1 → 0..many |
| `FactReview` | reviewsFact | `ExtractedFact` | 0..many → 1 |
| `ApplicabilityVocabulary` | definesTag | `ApplicabilityTag` | 1 → 1..many |
| `DraftEntry` | proposesChangeTo | `CatalogEntry` | 0..many → 0..1 |
| `SemanticIndex` | indexesEntry | `CatalogEntry` | 1 → 0..many |
| `SemanticIndex` | indexesDomain | `GuidanceDomain` | 1 → 0..many |
| `SemanticIndex` | reflectsRevision | `CatalogRevision` | 1 → 1 |
| `CatalogSnapshot` | snapshotsEntry | `CatalogEntry` | 1 → 0..many |
| `CatalogSnapshot` | snapshotsRevision | `CatalogRevision` | 1 → 1 |
| `CatalogSnapshot` | meetsContract | `CatalogContract` | 0..many → 1 |
| `CatalogSnapshot` | publishedWith | `SemanticIndex` | 1 → 1 |

---

## Business Rules & Invariants

- **`CatalogEntry`** — is approved exactly when it is on the default branch, and every addition or change reaches the default branch through a reviewed pull request.
- **`CatalogEntry`** — has an id that is unique across all entries of both kinds and never changes once merged.
- **`CatalogEntry`** — belongs to at least one GuidanceDomain listed in the catalog.
- **`CatalogEntry`** — that is negative needs at least a title, its strength, a GuidanceDomain and a short reason.
- **`CatalogEntry`** — that is positive needs at least a title, its strength, a GuidanceDomain, a description and at least one agent consideration: an element that an agentic tool working on a developer's behalf can consume. The developer always remains in charge.
- **`GuidanceDomain`** — names at most one authority, and names a contact route whenever it names an authority; a domain with no authority yet is valid and shows the gap.
- **`GuidanceDomain`** — lists only CatalogConcern values among its concerns, which every CatalogEntry belonging to it inherits; a domain with no concerns is valid.
- **`DraftEntry`** — produced by RepositoryImport or StructuredAuthoring cites the sources it drew on, where they are available, as SourceCitation entries; one produced by RepositoryImport cites the repository, the paths and the revision it read, and for each ExtractedFact it drew on, the fact and the SourceRepository, commit, paths and lines behind it.
- **`DraftEntry`** — takes its GuidanceStrength from the maintainer, never from an ExtractedFact.
- **`ExtractPage`** — states that it is evidence of practice and not a recommendation, and has nowhere to hold a strength or a rating.
- **`ExtractedFact`** — is in force unless it is superseded; a DraftEntry draws only on facts in force.
- **`ExtractRecord`** — is written by the toolkit from a fetch of its GroupRepository and changes only through a reviewed pull request; there is at most one for each GroupRepository.
- **`ExtractRecord`** — is evidence of what an extract held when it was fetched, never a recommendation; nothing derived from it sets, suggests or orders a GuidanceStrength, and no finding about the evidence it records ever fails a check.
- **`SemanticIndex`** — is regenerated after merges from approved catalog entries and identifies the source catalog revision.
- **`SemanticIndex`** — contains every CatalogEntry and GuidanceDomain at its CatalogRevision and nothing else; a failed regeneration never replaces the last published one.
- **`SemanticIndex`** — is published only together with a CatalogSnapshot at the same CatalogRevision.
- **`SemanticIndex`** — carries, from format 1.3.0, for each CatalogEntry that cites an ExtractedFact, the number of distinct SourceRepository values, compared without regard to case, among its fact citations that no ExtractRecord shows superseded; the count is labelled source repositories, never systems, and the CatalogSnapshot never carries it.
- **`CatalogSnapshot`** — contains every CatalogEntry at its CatalogRevision exactly once and nothing else.
- **`CatalogSnapshot`** — is published only when it passes the contract check of the CatalogContract version it names; when it fails, neither it nor its SemanticIndex is published, and the last published release stays the latest.
- **`SampleCatalog`** — names no real organisation and states that it is invented.
- **`SampleCatalog`** — has at least one CatalogEntry at each GuidanceStrength.
- **`SourceCitation`** — cites an ExtractPage exactly when it names a fact, and then names the fact's SourceRepository, commit and every path and line range it rests on.
- **`FactReview`** — counts only while its fact is in force; a superseded fact's review lapses, and its replacement, having a new id, awaits review again.
- **`ApplicabilityTag`** — uses only a dimension and value listed in the ApplicabilityVocabulary.
