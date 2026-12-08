---
feature: 54
slug: catalog-contract-snapshot
phase: analyst
sources: [01-vision.md]
---

# Catalog contract snapshot behaviours

Behaviours are grouped under the vision outcome they serve. Priorities: P1 is needed for the first usable release, P2 is wanted soon after, P3 would be nice. Domain terms follow [the ontology](../../ontology.md).

The `CatalogContract` this feature meets is Pencils Down's catalog contract **1.0.0**, published at the tag `catalog-contract-v1.0.0` with its contract document, JSON Schema and example snapshot. It is versioned separately from Pencils Down itself: Pencils Down 1.1.0 is the first plugin release that reads contract 1.0.0 (U1). The contract's check is run with `npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check <file>`. In this document, "the contract check" means that command, pinned to the contract's major tag. It exits 0 on a pass, with warnings for missing SHOULD fields, 2 on a failure and 1 when the file cannot be read.

A positive entry has strength `Required`, `Preferred` or `Permitted`. A negative entry has strength `Discouraged` or `Prohibited`.

## Behaviours

### Outcome 1: tools that conform to the contract can consult this catalog with no code written for it alone

**B1 (P1): The snapshot sits beside the index in every release**
- Given a merge to the default branch that publishes a `SemanticIndex` at `CatalogRevision` R
- When the publication's release is created
- Then the release, tagged `index-<first seven characters of R>`, carries a `CatalogSnapshot` as an asset named `catalog-snapshot.json` beside `semantic-index.json`
- And GitHub marks that release as latest under the same rule as today, so a reader that asks for the latest release's `catalog-snapshot.json` gets the newest snapshot

**B2 (P1): The snapshot's header describes the catalog**
- Given the catalog's settings name the catalog "Architecture catalog" with the contact route "Raise an issue in the architecture-catalog repository", and the `ApplicabilityVocabulary` defines `workload-type` with the values `online` and `batch`
- When a `CatalogSnapshot` is built at `CatalogRevision` R
- Then its `contractVersion` is `1.0.0`, its `name` is "Architecture catalog", its `revision` is the full 40-character commit R, its `contact` is "Raise an issue in the architecture-catalog repository", and its `vocabulary` is `{"workload-type": ["online", "batch"]}`
- And it has no field the contract does not define, and no vectors

**B3 (P1): A Pencils Down repo consults the published snapshot unchanged**
- Given the catalog's latest release carries a `CatalogSnapshot`, and a Pencils Down 1.1.0 repo whose catalog config names a GitHub release source with this catalog's repository, the asset `catalog-snapshot.json` and the latest release, and a token that can read the repository
- When that repo runs Pencils Down's architect phase
- Then the consult reads the snapshot and reports the catalog's name, its revision (the release's `CatalogRevision`), the release tag and how many entries apply
- And no file, setting or code in Pencils Down names or was written for this catalog

**B4 (P1): Every vocabulary dimension reaches the snapshot**
- Given an `ApplicabilityVocabulary` with any number of dimensions, each with its allowed values
- When a `CatalogSnapshot` is built
- Then its `vocabulary` holds every dimension, keyed by its name, with its values as a list in the order the vocabulary file gives them, and nothing else
- And a dimension the compliance team adds by pull request, such as `hosting`, reaches the next snapshot with no other change

### Outcome 2: every publication yields a contract snapshot at the same revision as its SemanticIndex

**B5 (P1): Index and snapshot name the same revision**
- Given a publication at `CatalogRevision` R
- When its release is created
- Then the `SemanticIndex`'s `catalogRevision` and the `CatalogSnapshot`'s `revision` are both R
- And every entry `link` in the snapshot is the same link to the entry's file at R that the index's record gives

**B6 (P1): Publication runs the contract check, and a failure releases nothing**
- Given a publication whose built `CatalogSnapshot` makes the contract check exit 2 (or exit 1)
- When the publication runs
- Then no release is created for that revision: no `SemanticIndex` and no `CatalogSnapshot`
- And the previous release stays the latest
- And the publication fails visibly, listing every error the check reported by entry id and field

**B7 (P1): Every pull request runs the contract check**
- Given a pull request that changes anything under `catalog/`, or the code that builds the snapshot
- When the catalog check runs on the pull request
- Then it builds a `CatalogSnapshot` from the pull request's head and runs the contract check on it
- And the catalog check fails if the contract check exits 2 or 1, listing each error by entry id and field
- And it passes if the contract check exits 0, showing each warning by entry id and field without failing

**B8 (P1): Warnings do not block**
- Given a `CatalogSnapshot` whose only findings from the contract check are warnings, such as a `Prohibited` entry with no alternative or an entry whose domains list no concerns
- When a pull request is checked or a publication runs
- Then the check passes, and the publication releases the index and the snapshot
- And the publication's run log lists each warning by entry id and field

**B9 (P2): A maintainer can build and check the snapshot locally**
- Given a local clone of the catalog, with or without the local Docker build
- When a maintainer runs the catalog command that builds the snapshot, giving a revision, and then the contract check on its output
- Then they get the same `CatalogSnapshot` and the same check result that the pull request's catalog check gets for that revision

**B10 (P2): The format document names the snapshot**
- Given a published release
- When a reader opens the semantic index format document attached to it
- Then it says that the release also carries `catalog-snapshot.json`, which `CatalogContract` version it meets, where that contract is published, and that the snapshot and the index name the same `CatalogRevision`

### Outcome 3: catalog maintainers take on no extra maintenance

**B11 (P1): Entries need no new field**
- Given an approved `CatalogEntry` written before this feature, with no field added
- When a `CatalogSnapshot` is built
- Then the entry appears in it with every field the contract requires
- And no entry template, validation rule or authoring skill asks the maintainer for anything new about an entry

**B12 (P1): A guidance domain lists the concerns its entries answer**
- Given the `GuidanceDomain` `identity-and-access`, whose file lists the concerns `identity` and `access`
- When the catalog is validated
- Then the check passes
- And given a domain whose file lists a concern that is not a `CatalogConcern` value, such as `auth`, the check fails and reports the file, the field and the allowed values
- And a domain with no concerns listed is valid

**B13 (P1): An entry inherits concerns from its domains**
- Given a `CatalogEntry` belonging to the domains `identity-and-access` (concerns `identity`, `access`) and `integration` (concern `integration`), in that order
- When a `CatalogSnapshot` is built
- Then the entry's `concerns` are `identity`, `access`, `integration`: every concern of each of its domains, taken in domain order, each once
- And an entry whose domains list no concerns has no `concerns` field, so the contract check warns about it but does not fail

**B14 (P1): The existing domains are seeded with concerns**
- Given the catalog's two domains at the start of this feature
- When this feature is delivered
- Then `identity-and-access` lists `identity` and `access`, and `integration` lists `integration`
- And every domain added later is reviewed for its concerns like any other field of its file

### Outcome 4: the catalog's guidance is represented faithfully, and house mandates are published as required

**B15 (P1): Every approved entry appears once, and nothing else**
- Given a catalog at `CatalogRevision` R with N approved entries and M guidance domains
- When a `CatalogSnapshot` is built at R
- Then it holds exactly N entries, one per `CatalogEntry`, sorted by id, and no record for any `GuidanceDomain`
- And a catalog with no entries gives a snapshot whose `entries` is an empty list, which passes the contract check

**B16 (P1): An entry's required fields map from what the index already holds**
- Given an approved `TechnologyChoice` with id `aws-batch`, title "AWS Batch", strength `Preferred` and the `ApplicabilityTag` `workload-type: batch`, and an approved `ArchitecturePattern` with id `circuit-breaker` and no tags
- When a `CatalogSnapshot` is built
- Then `aws-batch` has `id` "aws-batch", `title` "AWS Batch", `kind` "technology", `strength` "preferred", `summary` equal to its `SemanticIndex` record's summary, `link` equal to its record's link, and `applicability` `["workload-type:batch"]`
- And `circuit-breaker` has `kind` "pattern" and `applicability` `[]`, meaning it applies everywhere

**B17 (P1): Strength maps one to one onto the contract's scale**
- Given one entry at each `GuidanceStrength`
- When a `CatalogSnapshot` is built
- Then `Required` becomes `required`, `Preferred` becomes `preferred`, `Permitted` becomes `permitted`, `Discouraged` becomes `discouraged` and `Prohibited` becomes `prohibited`
- And no other strength value can appear, because validation accepts no other

**B18 (P1): The owning domain**
- Given an entry whose `domains` list names `identity-and-access` first and `integration` second, where `identity-and-access` names an authority and a contact route
- When a `CatalogSnapshot` is built
- Then the entry's `domain` is the first listed domain: its `name`, its `authority` and its contact route as `contact`
- And given an entry whose first domain has no authority yet, its `domain` has the domain's `name`, no `authority`, and the catalog's own contact route as `contact`, which is where the index already sends such questions

**B19 (P1): Alternatives, agent considerations and sources carry over**
- Given a `Prohibited` entry `plain-ftp` that `managed-file-transfer` records it is an alternative to, and a `Preferred` entry with three agent considerations and two `SourceCitation` entries
- When a `CatalogSnapshot` is built
- Then `plain-ftp`'s `alternatives` are `["managed-file-transfer"]`, the ids of the entries its `SemanticIndex` record lists as alternatives
- And the `Preferred` entry's `agentConsiderations` are its three considerations, in order, and its `sources` are its citations exactly as its index record gives them
- And an entry with no alternatives, no agent considerations or no sources has no field for it, rather than an empty list

**B20 (P1): Status, sunset and other optional fields are left out**
- Given any approved entry
- When a `CatalogSnapshot` is built
- Then it has no `status` field, so readers treat it as active, which an approved entry is, and no `sunset` field
- And it carries none of the index's own relationship fields (included choices, related patterns, included by)

**B21 (P1): Validation accepts Required**
- Given a pull request adding an entry with strength `Required`
- When the catalog validation check runs
- Then `Required` is accepted
- And an entry with a strength off the scale, such as "Mandatory", fails with "expected one of Required, Preferred, Permitted, Discouraged, Prohibited"

**B22 (P1): A Required entry is positive**
- Given a pull request adding a `Required` entry with no description or no "Agent considerations" list
- When the catalog validation check runs
- Then the check fails, reporting each missing item as it does for a `Preferred` or `Permitted` entry
- And the reviewer notice for a pull request that adds or changes a positive entry names `Required` entries too

**B23 (P1): The index carries Required, as format 1.1.0**
- Given an approved `Required` entry
- When a `SemanticIndex` is published
- Then its record's `strength` is `Required`, its `formatVersion` is `1.1.0`, and it validates against the v1 JSON Schema attached to the release, whose strength list now includes `Required`
- And the format document says that readers must tolerate a strength value they do not know, as they already tolerate fields they do not know

**B24 (P1): Search filters by Required and ranks it first among equals**
- Given a `SemanticIndex` with a `Required` entry and a `Preferred` entry whose texts are equally relevant to a query (within the tie margin)
- When a user searches with that query
- Then the `Required` entry is listed first, shown with "strength: Required"
- And a search narrowed to strength `Required` returns only `Required` entries
- And where search lists an entry's recorded alternatives with their strengths, a `Required` alternative is shown as "(Required)"

**B25 (P2): Drafted entries propose Required only for a stated mandate**
- Given a maintainer using the catalog-author or catalog-import skill
- When the skill drafts an entry
- Then it sets strength `Required` only when the maintainer, or the cited source, states that the choice is mandatory, and it names that statement in the pull request it opens
- And otherwise it proposes the other strengths as it does today

## Quality attributes

**Q1 (outcome 2): Reproducible.** Building the `CatalogSnapshot` twice from the same `CatalogRevision` gives byte-identical files: entries sorted by id, fields in a fixed order, and no build time (the contract has no field for one).

**Q2 (outcome 2): Little added time.** Building and checking the snapshot adds no more than 60 seconds to the publication and no more than 90 seconds to the pull request's catalog check, with the catalog's current content, measured on the CI runner. The catalog check still finishes within its 5-minute limit.

**Q3 (outcome 1): Within the contract's limits.** The snapshot holds at most 1,000 entries and is at most 5 MB, the limits the `CatalogContract` sets. A catalog that would exceed either fails the pull request's check and the publication, naming the limit and the actual size, rather than publishing a snapshot readers will refuse.

**Q4 (all outcomes): Nothing new leaks.** The snapshot holds no value that the `SemanticIndex` records at the same revision do not already hold, apart from the contract's own field names and the lower-case strengths. It passes the same secret scan as the index before any release is created.

**Q5 (outcome 4): Existing readers keep working.** Every existing test that reads a format 1.0.0 `SemanticIndex` passes against format 1.1.0. The catalog's own search reads an index of either version.

**Q6 (outcome 2): One revision per release.** In every release created after this feature, `semantic-index.json`'s `catalogRevision` equals `catalog-snapshot.json`'s `revision`, and both equal the commit the release tag names. An automated test checks the three against each other on a publication.

## Uncertainties

| Id | Question | Decision | Decided by |
| --- | --- | --- | --- |
| U1 | Which contract version does the snapshot meet: 1.0.0 or Pencils Down's 1.1.0? | Contract 1.0.0. Pencils Down 1.1.0 is the plugin and installer version that first reads contract 1.0.0. The contract has its own version and tags (`catalog-contract-v1`, `catalog-contract-v1.0.0`), and all three tags point at the same commit. | User's question; analyst checked the pencils-down repository |
| U2 | What does a publication do while the contract's schemas are unpublished? | Moot. Contract 1.0.0 is published with its schema, an example and an npx check, all at a tag that does not move. | Analyst's call (vision question overtaken) |
| U3 | Does the contract need a field naming which concern an entry answers? | Pencils Down's own analysis (its catalog-consult U1, following pencils-down #49) made `concerns` a SHOULD field from a closed list. Its absence is a warning, not a failure, and the consumer then matches by summary. | Pencils Down (#49) |
| U4 | Where does each entry's `concerns` come from? | From its guidance domains: a `GuidanceDomain` lists the `CatalogConcern` values its entries answer, and each entry inherits the concerns of all its domains (B12, B13). Entries get no new field, so the vision's "no new entry field" measure holds. A per-entry override is deferred. | User |
| U5 | How does adding Required affect the `SemanticIndex`? | A minor format change to 1.1.0: the v1 schema's strength list is extended, and the format document gains the rule that readers tolerate unknown strength values (B23). No v2 schema. The only known reader is the catalog's own search. | User |
| U6 | What happens when the snapshot fails the contract check? | The catalog check runs the contract check on every pull request (B7), so a breaking entry cannot merge. If a publication still fails it, nothing is released, neither index nor snapshot, and the previous release stays latest (B6). Warnings never block (B8). | User |
| U7 | Is a Required entry positive? | Yes. It needs a description and agent considerations, like `Preferred` and `Permitted`, and the reviewer notice for positive entries covers it (B22). A mandate is where an agent most needs considerations. | Analyst's call |
| U8 | Where does Required rank in search? | First: on a tie it comes before `Preferred` (B24), extending the existing "stronger guidance first" rule. | Analyst's call |
| U9 | How does `kind` map? | `ArchitecturePattern` becomes "pattern" and `TechnologyChoice` becomes "technology", the contract's own examples of its open string (B16). | Analyst's call |
| U10 | The contract has one domain per entry, but an entry may belong to several. Which domain is used? | The first domain the entry lists, which authors already treat as the primary one. Concerns still come from all its domains (B13, B18). | Analyst's call |
| U11 | What does `domain` hold when the domain has no authority yet? | The domain's name, no authority (the schema does not allow null), and the catalog's contact route as `contact`, the same fallback the index gives (B18). | Analyst's call |
| U12 | What about optional contract fields the catalog does not hold: status, sunset, relations? | They are left out. Every approved entry is active, which is what an absent status means. The catalog has no sunset dates, and contract 1.0.0 has no relations field. Empty optional lists are left out rather than published empty (B19, B20). Adding status and sunset to the catalog is deferred to a feature that adds retirement. | Analyst's call |
| U13 | Does the snapshot carry provider fields of its own, such as the index's relationships? | No. The contract allows them, but nothing reads them, and the vision says to follow the contract rather than invent fields (B2, B20). | Analyst's call |
| U14 | Does the applicability vocabulary need dimensions such as stack and hosting now? | Deferred as content. The snapshot carries the whole vocabulary as it stands (B4), so the compliance team can add `hosting` or `stack` by pull request at any time with no change to code. Which dimensions and values to add is a content decision, not a behaviour. | Deferred (content) |
| U15 | Can the snapshot be generated from what the `SemanticIndex` publication already computes, with no new entry field? | Yes, except `concerns`, which comes from a new field on the domain, not on the entry (U4), and the vocabulary, which publication already reads. The vision's assumption holds for entries. | Analyst's call |
| U16 | Is a release asset behind GitHub authentication good enough for the Pencils Down acceptance run? | Yes. Pencils Down 1.1.0 reads a GitHub release source through the releases API with a token, which works for a private repository (its B47 and U24). Access without GitHub stays out of scope (issue #12). | Analyst's call |
| U17 | Which contract check does CI run, and pinned how? | The npx check pinned to the major tag `catalog-contract-v1`, as the contract recommends, so compatible fixes to the check arrive without a change here, and a breaking contract change, which raises the major, cannot reach this catalog silently. | Analyst's call |
| U18 | Is the Entra ID mandate entry part of this feature? | No. It is catalog content and goes through catalog-author like any other entry. The acceptance run uses a fixture `Required` entry, so it does not depend on the content. | Deferred (content) |
| U19 | Does the snapshot carry the build time, as the vision's research suggested? | No. Contract 1.0.0 has no field for it, and leaving it out keeps the file reproducible (Q1). The release itself records when it was created. | Analyst's call |
| U20 | Do the authoring and import skills change? | Only so far as to know the new strength: they propose `Required` only for a stated mandate (B25). How entries are authored, imported or reviewed is otherwise out of scope. | Analyst's call |
| U21 | What happens when the contract moves to a new major version? | Deferred. The check stays pinned to major 1 and the snapshot keeps meeting 1.x until a later feature adopts the new major. | Deferred (out of scope) |
| U22 | Must a `Required` entry carry applicability tags, so that a mandate is not applied where it does not belong? | No. A `Required` entry is scoped like any other entry: tags are optional, and an entry with none applies everywhere. There is no established way of communicating mandates to learn from yet. This feature is the first step towards one, not a complete solution, and tighter scoping rules can follow once mandates are in use. | User |

## Terms

This feature introduces or refines these terms in [the ontology](../../ontology.md):

- `CatalogContract` (external system): Pencils Down's provider-neutral catalog contract, versioned separately from Pencils Down itself.
- `CatalogSnapshot` (entity): the contract-shaped file published beside the `SemanticIndex` at the same `CatalogRevision`.
- `CatalogConcern` (enum): the contract's closed list of needs an entry answers.
- `GuidanceStrength` gains `Required`, and a positive entry is now one with strength `Required`, `Preferred` or `Permitted`.
- `GuidanceDomain` gains the property `concerns`, which its entries inherit.
- `SemanticIndex` gains the rule that it is published only together with a `CatalogSnapshot` at the same `CatalogRevision`.
- Relationships: snapshotsEntry, snapshotsRevision, meetsContract and publishedWith are new.
