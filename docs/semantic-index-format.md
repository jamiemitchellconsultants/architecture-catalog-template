# Semantic index format, version 1

The architecture catalog publishes its `SemanticIndex` as one JSON file, `semantic-index.json`,
attached to a release of the catalog's repository after every merge to the default branch. The
newest is marked as the repository's latest release, and its tag is `index-<first seven characters
of the commit>`. This document and the JSON Schema `semantic-index.v1.schema.json`, both attached
to every release, are everything a reader needs. Reading the index needs no code from the
catalog's repository, and the catalog knows nothing about its readers (B19).

## Versioning

`formatVersion` is a semantic version. A change that would break an existing reader, such as
removing or renaming a field or changing its meaning, raises the major number, and the new major
version gets a new schema file. Adding an optional field or a vector set raises the minor number
only. Readers must ignore fields they do not know, and use only the vector sets they understand.
Readers must tolerate a `strength` value they do not know, as they tolerate a field they do not
know: treat it as guidance of unknown strength rather than refusing the index.

Format 1.1.0 added `catalog.vocabulary`, each domain record's `concerns`, and the strength
`Required`. A 1.0.0 index has none of them, and is still valid against this schema.

Format 1.2.0 added four optional fields to a repository citation that cites an `ExtractedFact`:
`fact`, `sourceRepository`, `sourceCommit` and `sourceLocations`. A 1.1.0 index has none of them,
and is still valid against this schema.

Format 1.3.0 added the optional `citedBySourceRepositories` to an entry record that cites an
`ExtractedFact`. A 1.2.0 index has none of them, and is still valid against this schema.

## Top-level fields

| Field | Type | Meaning |
| --- | --- | --- |
| `formatVersion` | text | The format version, `1.<minor>.<patch>` for this document. |
| `catalogRevision` | text | The full 40-character commit of the default branch that the index was built from: the `CatalogRevision`. |
| `repository` | text | The catalog's repository as `owner/name`. |
| `generatedAt` | text | When the index was built, as an ISO 8601 date and time. |
| `catalog` | object | The catalog's `name`, its own `contactRoute`, the first port of call when a domain has no authority yet, and its `vocabulary`. |
| `records` | list | One record for every entry and every guidance domain at `catalogRevision`, and nothing else. Entries come first, then domains, each sorted by id. |
| `vectorSets` | list | Zero or more named sets of vectors for searching by meaning. |

Within `catalog`:

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | text | The catalog's name. |
| `contactRoute` | text | How to reach the catalog's maintainers and the compliance team. |
| `vocabulary` | object | From 1.1.0. The `ApplicabilityVocabulary`: each dimension, keyed by its name in the order the vocabulary file gives, with its `values` in that file's order and its `description` when it has one. |

## Entry records

A record whose `type` is `entry` describes one `ArchitecturePattern` or `TechnologyChoice`.

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | text | Always `entry`. |
| `key` | text | `entry:<id>`. Unique across all records, and used by vector sets. |
| `id` | text | The entry's id, unique across both kinds and never changed once merged. |
| `kind` | text | `ArchitecturePattern` or `TechnologyChoice`. |
| `title` | text | The entry's title. |
| `strength` | text | Its `GuidanceStrength`: `Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. `Required` marks a house mandate. |
| `summary` | text | One line: the first sentence of its description, or of its reason for a negative entry. |
| `path` | text | The entry's file in the repository. |
| `link` | text | A link to the entry's file at `catalogRevision`. |
| `domains` | list | Each guidance domain the entry belongs to, with `id`, `name`, `authority` and `contactRoute`. Authority and contact route are null when no authority is assigned yet; use `catalog.contactRoute` then. |
| `owner` | text or null | Who maintains the entry's text. |
| `applicability` | list | Its applicability tags, each a `dimension` and `value`. Empty means no structured restriction. |
| `category` | text or null | For a technology choice: `SaasApplication`, `TechnicalTooling`, `PlatformService` or `SoftwareComponent`. |
| `agentConsiderations` | list of text | Each element an agentic tool working on a developer's behalf can consume, one item each. |
| `includedChoices` | list of ids | For a pattern: the technology choices it includes. |
| `relatedPatterns` | list of ids | For a pattern: the patterns it relates to. |
| `alternativeTo` | list of ids | The entries this entry records that it is an alternative to. |
| `includedBy` | list of ids | Derived: the patterns that include this entry. |
| `alternatives` | list | Derived: the entries recorded as alternatives to this one, each with its `id` and `strength`. |
| `sources` | list | Every `SourceCitation` the entry gives, as described below. |
| `citedBySourceRepositories` | number | From 1.3.0, and only on an entry that cites an `ExtractedFact`. How many distinct `sourceRepository` values its fact citations name, compared without regard to case, leaving out each citation of a fact that the catalog's `ExtractRecord` for its group shows superseded. It can be 0. It counts source repositories, not systems, and it is evidence of practice: it never sets, suggests or orders the entry's strength. The `CatalogSnapshot` does not carry it. |

Each item of `sources` is either an external reference or a path in a group repository:

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | text | The reference's title. Required with `url` for an external reference. |
| `url` | text | The reference's address. |
| `repository` | text | The group repository the entry drew on. Required with `path` and `revision` for a repository citation. |
| `path` | text | The path read in that repository. |
| `revision` | text | The repository revision read. |
| `confluencePageId` | text | The original page's id, where the repository records it. |
| `confluenceVersion` | number or text | The original page's version, where the repository records it. |
| `fact` | text | From 1.2.0. The `ExtractedFact` cited, such as `F12`, when `path` is an `ExtractPage` under `content/_repository/`. |
| `sourceRepository` | text | From 1.2.0. The `SourceRepository` the fact describes. |
| `sourceCommit` | text | From 1.2.0. The full commit of the `SourceRepository` the fact was read at. |
| `sourceLocations` | list | From 1.2.0. Each path in the `SourceRepository` the fact rests on, with `lines`, its first and last line. |

Every citation the entry gives is in its record, with every field the entry gives for it and the
value unchanged, so the record shows the same sources as the entry's own file (B59). To find every
entry that drew on one group repository, select the entry records with a `sources` item whose
`repository` is that repository. The catalog records sources; it does not judge them. A citation
with a `fact` is evidence of practice: what a `SourceRepository` contained, never a recommendation,
and never the reason for an entry's `strength`.

## Domain records

A record whose `type` is `domain` describes one guidance domain.

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | text | Always `domain`. |
| `key` | text | `domain:<id>`. |
| `id` | text | The domain's id. |
| `name` | text | The domain's name. |
| `description` | text | What decisions the domain covers. |
| `authority` | text or null | Who can answer compliance questions for the domain; null when none is assigned yet. |
| `contactRoute` | text or null | How to reach the authority; null when no authority is assigned yet. |
| `concerns` | list | From 1.1.0. The `CatalogConcern` values the domain's entries answer, in the order its file lists them; empty when it lists none. An entry answers the concerns of every domain it belongs to. |
| `lastConfirmed` | text or null | The date the authority was last confirmed, as `YYYY-MM-DD`. |
| `entryCount` | number | How many entries belong to the domain. |
| `path` | text | The domain's file in the repository. |
| `link` | text | A link to the domain's file at `catalogRevision`. |

## Vector sets

Each vector set holds one vector per record, made by one embedding model. Similarity is cosine
similarity between L2-normalised vectors, which for normalised vectors is their dot product.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | text | The embedder's id, for example `bge-small-en-v1.5-q8`. |
| `model` | text | The model's name. |
| `modelRevision` | text | The model revision the vectors were made with. |
| `modelSha256` | text | SHA-256 of the model's weights file. |
| `dimensions` | number | Length of every vector. |
| `metric` | text | Always `cosine`. |
| `queryPrefix` | text | Text to put before a query before embedding it; empty for none. Records were embedded without it. |
| `thresholds` | object | The search settings tuned for this model, below. |
| `vectors` | list | One item per record: its `key` and its `vector`, base64 of little-endian 32-bit floats. |

Within `thresholds`, every value is a cosine similarity:

| Field | Type | Meaning |
| --- | --- | --- |
| `relevance` | number | A result below this is not shown. |
| `tieMargin` | number | Two results closer than this are treated as equally relevant, and the stronger guidance is listed first. |
| `duplicate` | number | A new description at or above this similarity to an entry is probably a duplicate of it. |

To search, embed the query (with `queryPrefix`) with the same model, compute its cosine
similarity with every vector, and rank the records by it.

## The catalog snapshot

Every release that carries `semantic-index.json` also carries `catalog-snapshot.json`: a
`CatalogSnapshot` of the same catalog in the shape of Pencils Down's provider-neutral
`CatalogContract` 1.0.0, so that any tool that conforms to that contract can consult the catalog
with no code written for it. The contract, its JSON Schema, an example and its check are published
at
[https://github.com/jamiemitchellconsultants/pencils-down/tree/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0](https://github.com/jamiemitchellconsultants/pencils-down/tree/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0).

The snapshot's `revision` and this index's `catalogRevision` are always the same `CatalogRevision`,
and each entry's `link` is the link its record gives here. The snapshot is computed from this index:
it carries no vectors and holds nothing the index does not, apart from the contract's own field
names, its lower-case strengths, its `kind` words (`pattern` and `technology`), its version, and
applicability written as `dimension:value`. A release is created only when the snapshot passes the
contract's check, and the release description names the commit of the check that passed.

## Example

```json
{
  "formatVersion": "1.3.0",
  "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
  "repository": "example-org/architecture-catalog",
  "generatedAt": "2026-12-05T10:00:00.000Z",
  "catalog": {
    "name": "Architecture catalog",
    "contactRoute": "Raise an issue",
    "vocabulary": { "workload-type": { "description": "The kind of workload.", "values": ["online", "batch"] } }
  },
  "records": [
    {
      "type": "domain",
      "key": "domain:integration",
      "id": "integration",
      "name": "Integration",
      "description": "How applications exchange data.",
      "authority": null,
      "contactRoute": null,
      "concerns": ["integration"],
      "lastConfirmed": null,
      "entryCount": 0,
      "path": "catalog/domains/integration.md",
      "link": "https://github.com/example-org/architecture-catalog/blob/0123456789abcdef0123456789abcdef01234567/catalog/domains/integration.md"
    }
  ],
  "vectorSets": []
}
```
