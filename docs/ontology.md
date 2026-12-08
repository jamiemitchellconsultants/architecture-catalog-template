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
| `GroupRepository` | The Git repository of one import group, outside this one: a set of Confluence pages and spaces, typically everything the organisation has written about one subject such as one application or system, that confluence-ontology-import has imported once. | The catalog's only route to that knowledge. There are many. Each holds the exported pages as Markdown, the group's owner team's reviewed vocabulary and, optionally, a knowledge graph citing those pages. Each stays living after its import and is maintained by pull request, so it may carry hand edits. A maintainer names one, and an agent reads it with the maintainer's own access and proposes catalog entries from the architecture and tooling information it finds. The catalog sets no required layout, runs none of the populating tool's code, and never contacts Confluence. |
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
| `ApplicabilityVocabulary` |  | The single catalog file listing each applicability dimension and its allowed values. The compliance team extends it by pull request like any other change. |
| `SemanticIndex` |  | A static, documented, versioned publication of every approved CatalogEntry and every GuidanceDomain at one CatalogRevision, which supports searching the catalog by meaning without depending on any consumer. |
| `CatalogSnapshot` |  | One JSON file holding every approved CatalogEntry at one CatalogRevision in the shape the CatalogContract sets, published beside the SemanticIndex in the same release. It is generated from the same approved content as the index, carries no vectors, and needs no new entry field. |
| `SampleCatalog` |  | The synthetic catalog bundled with the template as a fixture, for an invented organisation. npm run seed writes it into catalog/, the template's releases publish it, and the toolkit's tests read it. |

---

## Value Objects

| Name | Properties | Description |
| --- | --- | --- |
| `CatalogRevision` | `commit` | The default-branch commit that identifies a state of the catalog. |
| `SourceCitation` | `title`, `url`, `repository`, `path`, `revision`, `confluencePageId`, `confluenceVersion` | A reference to the material an entry drew on: a path in a GroupRepository at a revision, with the original Confluence page id and version where the repository records them, or an external reference with its title and URL. |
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
- **`DraftEntry`** — produced by RepositoryImport or StructuredAuthoring cites the sources it drew on, where they are available, as SourceCitation entries; one produced by RepositoryImport cites the repository, the paths and the revision it read.
- **`SemanticIndex`** — is regenerated after merges from approved catalog entries and identifies the source catalog revision.
- **`SemanticIndex`** — contains every CatalogEntry and GuidanceDomain at its CatalogRevision and nothing else; a failed regeneration never replaces the last published one.
- **`SemanticIndex`** — is published only together with a CatalogSnapshot at the same CatalogRevision.
- **`CatalogSnapshot`** — contains every CatalogEntry at its CatalogRevision exactly once and nothing else.
- **`CatalogSnapshot`** — is published only when it passes the contract check of the CatalogContract version it names; when it fails, neither it nor its SemanticIndex is published, and the last published release stays the latest.
- **`SampleCatalog`** — names no real organisation and states that it is invented.
- **`SampleCatalog`** — has at least one CatalogEntry at each GuidanceStrength.
- **`ApplicabilityTag`** — uses only a dimension and value listed in the ApplicabilityVocabulary.
