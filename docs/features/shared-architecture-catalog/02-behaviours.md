---
feature: 1
slug: shared-architecture-catalog
phase: analyst
sources: [01-vision.md]
---

# Shared architecture catalog behaviours

Behaviours are grouped under the vision outcome they serve. Priorities: P1 is needed for the first usable release, P2 is wanted soon after, P3 would be nice. Domain terms follow [the ontology](../../ontology.md). A negative entry has strength `Discouraged` or `Prohibited`; a positive entry has strength `Preferred` or `Permitted`. The persona in charge is always the human developer: an agentic tool may act on a developer's behalf, but never in their place. An entry's approval is its presence on the default branch (U1), so "approved entry" and "entry on the default branch" mean the same thing throughout.

## Behaviours

### Outcome 1: reduce the compliance burden on application developers

**B1 (P1): An entry states its guidance in one place**
- Given an approved `TechnologyChoice` with strength `Preferred`, an owner, the `ApplicabilityTag` `workload-type: batch`, and "When to use" and "When not to use" text
- When an application developer opens its file on the default branch in the GitHub web view
- Then the metadata at the top of the file shows its id, title, kind, `GuidanceStrength`, owner, `GuidanceDomain` and every `ApplicabilityTag`, and the "When to use" and "When not to use" sections follow in the same file, so the developer does not need to open any other document

**B2 (P1): Merging is approval**
- Given a `DraftEntry` in an open pull request
- When the pull request has not been merged
- Then the entry is not on the default branch and is in no published `SemanticIndex`
- And when the pull request merges after an approving review, the entry is on the default branch and is in the next published `SemanticIndex`, with no separate approval field to set

**B48 (P1): A negative entry (`Discouraged` or `Prohibited`) needs only a short reason**
- Given a pull request adding a `Prohibited` `TechnologyChoice` that has an id, a kind, a title, its strength, a `GuidanceDomain` and a one-sentence reason, and nothing else
- When the catalog validation check runs
- Then the check passes
- And given a `Discouraged` or `Prohibited` entry missing any of the title, strength, `GuidanceDomain` or reason, the check fails and, for each missing item, reports the file, the item and what is expected

**B49 (P1): A positive entry (`Preferred` or `Permitted`) needs a description and agent considerations**
- Given a pull request adding a positive entry
- When the catalog validation check runs
- Then the check fails unless the entry has an id, a kind, a title, its strength, a `GuidanceDomain`, a description for the developer, and an "Agent considerations" list naming at least one element that an agentic tool working on a developer's behalf can consume, and for each missing item it reports the file, the item and what is expected
- And the other sections (owner, when to use, when not to use, problem, context, solution, trade-offs, category, role) are optional, but are validated as B4 describes wherever they are present

**B50 (P1): Agent considerations are in the index**
- Given an approved `Preferred` entry with three agent considerations
- When the next `SemanticIndex` is published
- Then the entry's record holds the three considerations as separate items, so an agentic tool working on a developer's behalf can consume them without opening the entry's file, while the developer decides what to do with them

**B51 (P1): Reviewers are told to reject thin positive entries**
- Given a pull request that adds or changes a positive entry
- When a reviewer opens it
- Then the pull request shows the reviewer instructions to reject the entry if they judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies
- And the decision is the reviewer's judgement; the validation check does not measure length

**B4 (P1): Controlled values are validated**
- Given a pull request with an entry whose strength is not a `GuidanceStrength` value, or whose category is not a `TechnologyCategory` value, or whose `ApplicabilityTag` uses a dimension or value that the `ApplicabilityVocabulary` does not list
- When the catalog validation check runs
- Then the check fails, names the file and the field, and lists the allowed values for that field

**B5 (P1): A vocabulary change and the entries using it are validated together**
- Given a pull request that adds the value `data-classification: restricted` to the `ApplicabilityVocabulary` and adds an entry tagged with it
- When the catalog validation check runs
- Then the entry is validated against the vocabulary as changed in that pull request, and the check passes

**B6 (P1): A vocabulary value in use cannot be removed**
- Given a pull request that removes a value from the `ApplicabilityVocabulary` while an entry on the pull request's head still uses it
- When the catalog validation check runs
- Then the check fails and names each entry that still uses the value

**B7 (P1): A valid pull request passes**
- Given a pull request whose added and changed entries and vocabulary meet every rule in B4 to B6, B8, B10, B45, B48 and B49
- When the catalog validation check runs
- Then the check passes

**B8 (P1): Entry ids are unique and stable**
- Given a pull request that adds an entry whose id is already used by another entry of either kind
- When the catalog validation check runs
- Then the check fails and names both files
- And given a pull request that changes the id of an entry already on the default branch, the check fails and names the old and new ids

**B9 (P2): Approved entries are not deleted in the initial release**
- Given a pull request that deletes an entry that is on the default branch
- When the catalog validation check runs
- Then the check fails and explains that retiring entries is not supported in the initial release, and that guidance is withdrawn by changing its strength (B24) and kept for reference

**B10 (P1): References between entries resolve**
- Given an entry that names, as an included technology choice, a related pattern, an entry it is an alternative to, or its `GuidanceDomain`, an id that does not exist at the pull request's head
- When the catalog validation check runs
- Then the check fails and names the entry and the missing id

**B11 (P1): Anyone who can read the catalog's repository can read the catalog**
- Given a person with read access to the catalog's repository, who holds no catalog-specific role, or an agentic tool directed by that person and using their GitHub identity
- When they open an approved entry or the published `SemanticIndex`
- Then they can read it without asking for any further access

**B39 (P1): An entry says who can answer for it**
- Given an approved entry that belongs to the `GuidanceDomain` "Integration", whose authority is the integration design authority, reached through its named contact route
- When an application developer opens the entry, or sees it as a `SearchResult`
- Then they see the domain, its authority and the contact route, so they know whom to ask about using the entry
- And where the domain has no authority yet, they see that, as B46 describes

**B45 (P1): Guidance domains are validated, and may have no authority yet**
- Given a pull request in which an entry names a `GuidanceDomain` that the catalog does not list, or a `GuidanceDomain` names an authority but no contact route, or a `GuidanceDomain` that an entry still uses is removed
- When the catalog validation check runs
- Then the check fails and names the file, the domain and what is wrong
- And given a pull request adding a `GuidanceDomain` with no authority assigned, the check passes

**B46 (P1): A domain with no authority points to the catalog**
- Given an entry whose `GuidanceDomain` has no authority assigned
- When an application developer opens the entry, or sees it or its domain as a search result
- Then they see that no authority is assigned yet for that domain, and the catalog's own contact route, recorded once in the catalog, as the first port of call

**B47 (P2): Gaps in authority are visible**
- Given some guidance domains have no authority assigned
- When anyone opens the guidance domain directory (B43)
- Then it shows which domains have no authority and how many entries each of those domains holds

**B43 (P1): The guidance domains can be read as one directory**
- Given the catalog lists its guidance domains
- When an application developer opens that list on the default branch in the GitHub web view
- Then they see every `GuidanceDomain` with its description and its authority and contact route, or that no authority is assigned yet, in one file

**B44 (P2): A stale authority is flagged**
- Given a `GuidanceDomain` with an assigned authority and a last-confirmed date more than 180 days before the validation check runs
- When the catalog validation check runs on any pull request
- Then the check passes but warns, naming the domain and the date it was last confirmed
- And a domain with no last-confirmed date, or no authority, gets no warning

### Outcome 2: reduce the support footprint by making preferred choices easy to find and reuse

**B12 (P1): An index is published after each merge**
- Given a pull request that changes entries merges to the default branch, giving `CatalogRevision` C
- When publication completes
- Then the published `SemanticIndex` names C, holds one record for every entry and every `GuidanceDomain` on the default branch at C, and holds nothing from any open pull request

**B13 (P1): A failed publication keeps the last good index**
- Given the published `SemanticIndex` names `CatalogRevision` C1
- When publication for a later merge C2 fails
- Then the published index is still C1's, unchanged, and the failure shows as a failed check on C2 in GitHub
- And when a later merge C3 publishes successfully, the index names C3 and includes C2's changes

**B14 (P1): Search works in the developer's own words**
- Given a published `SemanticIndex` that contains an `ArchitecturePattern` titled "Circuit breaker"
- When an application developer runs the reference search with "stop one slow downstream service from taking my whole app down"
- Then "Circuit breaker" is among the first five `SearchResult`s

**B15 (P1): Results say what they are and which revision they come from**
- Given a search that returns results
- When the reference search shows them
- Then each `SearchResult` shows the entry's id, title, kind, `GuidanceStrength`, a one-line summary, its `GuidanceDomain` with that domain's authority and contact route where available (B39, B46), and a link to the entry's file at the index's `CatalogRevision`, and the output states that `CatalogRevision`

**B16 (P1): An unreachable index is not reported as "no matches"**
- Given the reference search cannot fetch the latest published `SemanticIndex`
- When an application developer runs a search
- Then it reports that it could not fetch the index and why, and shows no results, rather than reporting that nothing matched

**B17 (P1): No good match is stated plainly**
- Given no entry in the published `SemanticIndex` meets the search's relevance threshold
- When an application developer runs a search
- Then the output says that no entry matched, still states the `CatalogRevision` searched, and suggests describing the need differently

**B41 (P1): With no matching entry, search names who to ask**
- Given no entry in the published `SemanticIndex` meets the relevance threshold for "can I use a low-code workflow SaaS for our crew rostering approvals"
- When an application developer runs the search
- Then, as well as saying no entry matched (B17), the output names the one to three guidance domains closest in meaning, each with its authority and contact route, or with the catalog's contact route where no authority is assigned (B46)

**B42 (P1): A developer can search for who has authority**
- Given a published `SemanticIndex` that includes a `GuidanceDomain` for identity and access
- When an application developer searches "who decides whether we can use a new identity provider"
- Then that `GuidanceDomain` is among the first five results, shown as a domain rather than an entry, with its authority and contact route, or with the catalog's contact route where no authority is assigned (B46)

**B18 (P2): Search can be narrowed by strength and applicability**
- Given a published `SemanticIndex`
- When an application developer searches with a filter on `GuidanceStrength` or on an `ApplicabilityTag`
- Then only entries matching the filter are returned

**B19 (P1): Any consumer can read the index without the catalog knowing it**
- Given a published `SemanticIndex`
- When a consumer reads it using only the catalog's published description of the index format
- Then the index states its format version and its `CatalogRevision`, every record has the fields that description lists, and reading it needs no code from this repository
- And given a change to the index format that would break an existing reader, the format version's major number increases

**B20 (P1): A standalone technology choice is searchable**
- Given a `TechnologyChoice` of category `SaasApplication` that no `ArchitecturePattern` includes
- When it merges
- Then it passes validation, appears in the next `SemanticIndex`, and is returned by searches in the same way as a pattern

### Outcome 3: improve reliability through reuse of established patterns and preferred choices

**B21 (P1): Patterns and choices show how they connect**
- Given an `ArchitecturePattern` that includes two technology choices and relates to another pattern
- When an application developer opens it
- Then each included `TechnologyChoice` and each related `ArchitecturePattern` is listed by id with a link to its entry
- And the `SemanticIndex` record for each of those technology choices lists every `ArchitecturePattern` that includes it

**B37 (P1): Discouraged and prohibited entries need no alternative**
- Given a pull request adding an entry with strength `Discouraged` or `Prohibited`, recorded for historical reference or for compliance, that no other entry is an alternative to
- When the catalog validation check runs
- Then the check passes, and once merged the entry appears in the `SemanticIndex` and in search results with its strength stated

**B38 (P1): A later entry records that it is an alternative**
- Given an approved entry X with strength `Prohibited`
- When a later pull request adds entry Y that records it is an alternative to X, and merges without changing X's file
- Then the next `SemanticIndex` record for X lists Y as an alternative with Y's `GuidanceStrength`, a `SearchResult` for X names Y, and the record for Y names X as the entry it is an alternative to; neither entry supersedes the other

**B23 (P2): Search favours stronger guidance when matches are close**
- Given two entries whose semantic similarity scores for a search differ by less than the configured tie margin, one `Preferred` and one `Permitted`
- When an application developer searches
- Then the `Preferred` entry is listed first

**B24 (P1): Guidance is withdrawn by changing its strength**
- Given an approved entry with strength `Preferred`
- When a reviewed pull request changes it to `Discouraged` and merges
- Then the next `SemanticIndex` shows the new strength and any entries recorded as alternatives to it (B38), and the entry's history on the default branch still shows the earlier strength

**B59 (P2): An entry's sources can be read from the entry and from the index**
- Given an approved entry that cites a path of a `GroupRepository` at a revision, with the original Confluence page where the repository records it, and an external reference
- When anyone opens the entry on the default branch, or reads its record in the `SemanticIndex`
- Then every `SourceCitation` is shown in full: the repository, path and revision, the original page, and the external title and URL
- And so someone looking across the catalog can find every entry that drew on one `GroupRepository`, by searching the catalog or reading the index, without the catalog flagging or judging any source

### Outcome 4: make it quicker for maintainers to turn a broad description into a well-structured entry

**B25 (P1): Each kind of entry has a template**
- Given a maintainer starting an entry by hand
- When they copy the template for an `ArchitecturePattern` or a `TechnologyChoice`
- Then the template marks which items every entry needs, which a `Preferred` or `Permitted` entry also needs, and which are optional, with guidance text for each
- And if the copy is submitted with guidance text still in place in any section, required or optional, the catalog validation check fails and lists each section to complete or remove

**B26 (P1): Every contribution route shares one review path**
- Given a `DraftEntry` produced by any `ContributionRoute` (`DirectAuthoring`, `RepositoryImport` or `StructuredAuthoring`)
- When its pull request is opened
- Then the same catalog validation check runs, and the pull request cannot merge until that check passes and an approver assigned by the external process has approved it

**B27 (P2): Maintainers can validate before pushing**
- Given a maintainer with a changed entry in a local clone
- When they run the catalog validation command locally
- Then it reports the same results the pull request's check would

**B28 (P1): The authoring skill structures a broad description**
- Given a maintainer gives the authoring skill a description of a pattern or technology in their own words
- When the skill runs
- Then it proposes the entry's kind, structures the description into every required section, and asks the maintainer for each required item it cannot infer, at least the strength and the `GuidanceDomain`, rather than inventing them
- And for a `Preferred` or `Permitted` entry it proposes agent considerations drawn from the description and the references it used, for the maintainer to confirm or change

**B29 (P1): A structured draft cites what it drew on**
- Given the authoring skill has structured a description
- When it presents the draft
- Then the draft has a `SourceCitation` with title and URL for each well-known pattern, technology or published pattern catalog it drew on, each of those URLs responded when the draft was made, and the pull request description lists them for the reviewer

**B30 (P1): A structured draft relates to what the catalog already holds**
- Given the authoring skill has structured a description that mentions related patterns, technologies and alternatives
- When it presents the draft
- Then each one the catalog already holds is referenced by its entry id, each one it does not hold is named only as a cited external reference, and the skill lists the latter to the maintainer as candidate future entries
- And where the description is an alternative to an existing `Discouraged` or `Prohibited` entry, the draft records that it is an alternative to that entry (B38)

**B31 (P1): The maintainer confirms before anything is saved**
- Given the authoring skill or the repository import has presented a draft
- When the maintainer accepts it
- Then the entry is written on a new branch, the catalog validation command runs, and a pull request is opened only once validation passes
- And when the maintainer abandons the draft, nothing is pushed

**B32 (P2): The authoring skill spots a likely duplicate**
- Given a description whose semantic similarity to an existing entry is at or above the configured duplicate threshold
- When the authoring skill runs
- Then it names that entry and offers to draft a change to it instead, and if the maintainer chooses the change, the `DraftEntry` proposes a change to that entry and keeps its id

**B52 (P1): A group repository is imported as drafts**
- Given a maintainer names a `GroupRepository` that they can read, optionally with a revision or paths to focus on, and tells the agent in their own words what to take, for example "any architecture or tooling information"
- When the import runs, using only the maintainer's own access to that repository
- Then it reads only that repository, at one revision that it records, contacts no Confluence site and needs no Confluence credential
- And it proposes one or more `DraftEntry`s, split as the maintainer decides, for the architecture and tooling information it finds, each citing the repository, the paths and the revision it drew on, and the original Confluence page where the repository records one
- And it asks the maintainer for each required item the repository does not give, at least the strength and the `GuidanceDomain`, rather than inventing them, and saves the drafts as B31 describes

**B53 (P1): A repository that cannot be used is reported, not guessed at**
- Given a named repository that does not exist or that the maintainer cannot read, or a named revision or path that does not exist, or a repository from which the import finds no architecture or tooling information
- When the import runs
- Then it reports which of these it is and why, produces no draft for it, and pushes nothing
- And given several named paths of which only some exist, it reports each missing path and carries on with the others

**B54 (P1): A repository's evidence is linked to what the catalog already holds**
- Given a `GroupRepository` describes a technology or pattern for which the catalog already has an entry
- When the import presents its drafts
- Then it refers to that existing entry by its id instead of drafting a duplicate, lists what the repository says that the entry does not, and offers to add the repository as a further source for that entry
- And it drafts a change to the existing entry only if the maintainer accepts that offer or asks for a change, and then shows each difference as B55 describes

**B55 (P1): Re-importing changed content proposes a change, not a new entry**
- Given an entry cites path p of a `GroupRepository` R at revision r1, its text has since been edited by hand, and p's content at R's current revision r2 differs from p's content at r1
- When the maintainer re-imports R
- Then the import drafts a change to the existing entry with the same id, updates the citation to r2, and shows the maintainer each place where p at r2 differs from p at r1 and from the entry's current text, including the hand edits, so that nothing is overwritten unless the maintainer chooses it

**B56 (P2): Re-importing unchanged content does nothing**
- Given an entry cites path p of a `GroupRepository` R at revision r1, and p's content at R's current revision is identical to its content at r1, whether or not other paths or the revision id have changed
- When the maintainer re-imports R
- Then the import reports that the cited content has not changed since it was cited, and opens no pull request

**B57 (P1): The maintainer confirms who can read a draft taken from a group repository**
- Given a draft built from a `GroupRepository`, whose readers its owner team controls and may be fewer than the catalog's
- When the maintainer accepts it
- Then the pull request description states that, once merged, anyone with read access to the catalog's repository can read the entry (B11), and records the maintainer's confirmation that the repository's owner team allows what was taken to be read by those readers
- And the reviewer sees that statement and the confirmation when they open the pull request

**B58 (P2): A draft says what the import could not read**
- Given repository content that the import cannot read or interpret, such as an image, a diagram, an attachment or content that the export marked as not converted
- When the import presents its drafts
- Then it lists that content against each draft and in the pull request description, and the draft makes no claim that depends on it

## Quality attributes

| Id | Statement and measure | Serves |
| --- | --- | --- |
| Q1 | The catalog validation check reports its result within 5 minutes of a push, for a catalog of up to 1,000 entries. | Outcome 4 |
| Q2 | For at least 95% of merges that change entries, within 15 minutes of the merge an index naming that merge's `CatalogRevision` has been published, or the latest published `SemanticIndex` names a later `CatalogRevision` that contains the merge's changes (U56). | Outcome 2 |
| Q3 | Each publication measures a reference set of queries, kept in the repository and each written without its expected entry's title or id, against the new index, and reports with the publication how many queries there are and how many find their expected record in the first five `SearchResult`s. Once the catalog holds at least 30 entries, the set has at least 30 queries and at least 80% of them find their expected record in the first five; until then, the report says that this target is not yet in force. | Outcome 2 |
| Q4 | Once the index has been fetched, the reference search returns results within 3 seconds at the 95th percentile on an M3 MacBook Pro with 24 GB of memory, or an equivalent machine, for a catalog of 1,000 entries. | Outcome 2 |
| Q5 | The catalog holds no Confluence credential, and any credential the authoring skill, the import or the search uses is supplied at run time. None appears in the repository, a `DraftEntry`, a pull request, a workflow log or the `SemanticIndex`. A secret scan of every pull request and every publication finds none. | All |
| Q6 | Every record in a published `SemanticIndex` resolves to an entry file at that index's `CatalogRevision`. This is checked on every publication, and a single failure fails the publication. | Outcome 2 |
| Q7 | Every entry renders as ordinary Markdown in the GitHub web view with no plugin, with its metadata readable as text. The reference search's output is plain text and states strength in words, never by colour alone. | Outcome 1 |
| Q9 | The maintainers taking part in the user phase's acceptance walkthroughs judge that going from a broad description, or from a named `GroupRepository`, to an open pull request is low-friction. Their judgement is recorded in the acceptance results. | Outcome 4 |

## Uncertainties

| Id | Question | Decision | Decided by |
| --- | --- | --- | --- |
| U1 | Is merging the approval, or does an entry carry a separate status? | Merging is the approval: every entry on the default branch is approved and indexed. There is no status field in the initial release, and it can return with retirement. Issue #1's "status" metadata is met by this rule. | User |
| U2 | How is strength of guidance expressed? | A house scale, `GuidanceStrength`: `Preferred`, `Permitted`, `Discouraged`, `Prohibited`. | User |
| U3 | Does strength apply to patterns as well as technology choices? | Yes, both kinds carry it, so compliance can discourage a pattern as well as a technology. | Analyst's call |
| U4 | Can a technology choice exist without a pattern? | Yes. A `TechnologyChoice` stands alone and any number of patterns may include it, so each technology has one entry. The ontology's relationship changed from one-to-many to many-to-many. | User |
| U5 | What form does applicability take? | "When to use" and "When not to use" prose, plus optional `ApplicabilityTag`s validated against one `ApplicabilityVocabulary` file that the compliance team extends by pull request. The prose is recommended rather than required, since U40 sets the minimum. | User, revised in review |
| U6 | Which applicability dimensions and values does the vocabulary start with? | Deferred. The examples `workload-type` and `data-classification` are illustrative. The initial values are catalog content for the compliance team and maintainers to seed, not behaviour. | Deferred (content) |
| U7 | Is a tag required on every entry? | No. Tags are optional. An entry with no tags states no structured scope restriction. | Analyst's call |
| U8 | Does the catalog offer a search, or only publish the index? | It publishes the index and also provides a reference search over it, so search is usable and testable without any consumer. | User |
| U9 | Is a fixed house template needed, or are well-known references enough to structure an entry? | The required minimum depends on strength (U40), not on kind. A template per kind (B25) recommends the familiar pattern and technology sections, which are optional. | User, revised in review |
| U10 | What does ownership mean? | The owner is a named team or person, as optional free text, maintaining the entry's text. It is not checked against any directory. Who to ask is the domain's authority (U31). | Analyst's call, revised in review |
| U11 | How is an entry identified? | By a short lowercase id, unique across both kinds and unchangeable once merged (B8). | Analyst's call |
| U12 | What kinds of technology choice are there? | `TechnologyCategory`: `SaasApplication`, `TechnicalTooling`, `PlatformService`, `SoftwareComponent`. This covers the vision's SaaS applications and technical tooling. The category is optional (U40), and validated when present. | Analyst's call |
| U13 | Without retirement, what happens to superseded guidance? | It stays visible. It is withdrawn by lowering its strength (B24), a later entry can record that it is the alternative (B38), and deleting an approved entry is rejected (B9). | Analyst's call, revised in review |
| U14 | Should structured drafts cite their external references, as imports cite their sources? | Yes, as the amended vision says. Each citation's URL must respond when the draft is made, so the skill cannot cite a reference that does not exist (B29). | Vision |
| U15 | Do the three routes need different review steps? | No. One validation check and one review path serve all three (B26). Citations are in the entry and the pull request description, so reviewers have the source to hand. | Analyst's call |
| U16 | What does an import read? | Only the `GroupRepository` the maintainer names, at one recorded revision, with the maintainer's own access. It follows no link out of that repository. The catalog contacts no Confluence site and holds no Confluence credential (B52). Restated after architect pushback. | Product owner's ruling, restated by the analyst |
| U17 | How does repository content map to entries? | The maintainer tells the agent what to take, and decides during the import which of what it finds becomes entries and how many (B52). Restated after architect pushback. | Analyst's call |
| U18 | What does a re-import do to hand edits? | It proposes a change to the entry and shows every difference, including hand edits to the entry, so nothing is overwritten unless the maintainer chooses it (B55). There is no continuous sync, as the vision says. Restated after architect pushback. | Analyst's call |
| U19 | How is a weak match handled in search? | Results below a relevance threshold are not shown, and an empty result is stated plainly (B17). The threshold is tuned against Q3's query set. | Analyst's call |
| U20 | Which index does the reference search use? | The latest published one. Only the latest index needs to stay published; earlier states remain recoverable from Git history by regenerating. | Analyst's call |
| U21 | How do consumers stay independent of the catalog, and the catalog of them? | Through a published, versioned description of the index format (B19). The catalog knows nothing about its consumers. | Vision and analyst's call |
| U22 | Who can read the catalog? | Anyone with read access to the catalog's repository, and any agentic tool such a person directs using their own GitHub identity, with no catalog-specific access control (B11). Who is given access to the repository, in the pilot or after it, is decided outside this repository and is out of scope. In the vision, "read access widely available" is a steer not to build layers of access control, not a promise about who the readers are. Restated after architect pushback. | Product owner's ruling, restated by the analyst |
| U23 | Who approves pull requests? | Approvers assigned by the external process. The catalog only requires an approving review (B26). | Vision (out of scope) |
| U24 | What language are entries and search in? | English only in the initial release. | Analyst's call |
| U25 | How fast and how large? | Sized for up to 1,000 entries, with the targets in Q1 to Q4. | Analyst's call |
| U26 | What outcome does the compliance team need? | Deferred, as the vision says, possibly until the initial release. | Deferred (vision) |
| U27 | How is feedback gathered? | Out of scope: an external mechanism. | Deferred (vision) |
| U29 | Must a `Discouraged` or `Prohibited` entry name an alternative? | No. Such entries are kept for historical reference or compliance, and there may be no approved alternative (B37). B22 is retired. | User |
| U30 | Which entry records an alternative relationship? | The newer entry records that it is an alternative to the older one, so the older entry's file need not change; the index shows the link from both sides (B38). | User, direction by analyst's call |
| U31 | What is the developer's hardest step when asking compliance "can I use X?" | Finding someone with authority to answer for the question's domain. The organisation has no good answer to that yet, so the catalog is the first port of call that it organises around. The catalog records each `GuidanceDomain` with its authority and contact route where one exists, shows it on every entry and result, makes domains searchable, and names the closest domains when no entry matches (B39, B41 to B43). | User |
| U32 | Is the entry's owner the same as the domain's authority? | No. The owner maintains the entry's text; the authority answers compliance questions for the domain. They may be the same people. | Analyst's call |
| U33 | Must every entry belong to a domain? | Yes, at least one, so every entry says whom to ask (B45, B48, B49). | Analyst's call |
| U34 | Which domains exist and who is their authority? | Deferred. Domains and authorities are catalog content for the compliance team to seed. Who holds authority is assigned by an external process, as approvers are; the catalog only records it. | Deferred (content) |
| U35 | How is a stale authority detected? | Each domain records when its authority was last confirmed, and validation warns, without failing, after 180 days (B44). | Analyst's call |
| U40 | What is the least an entry must say to be worth finding? | A `Discouraged` or `Prohibited` entry: title, strength, `GuidanceDomain` and a short reason (B48). A `Preferred` or `Permitted` entry: title, strength, `GuidanceDomain`, and a more detailed description naming the elements an AI agent should consider (B49). B3 is retired. | User |
| U41 | How are "elements an AI agent should consider" recorded? | As a separate "Agent considerations" list with at least one item, written for an agentic tool working on a developer's behalf, so validation can check it and the index can carry it item by item (B49, B50). | Analyst's call, revised in review |
| U42 | Are id and kind still required when the user's minimum does not name them? | Yes: the id identifies the entry and the kind selects its template. How they are set, for example from the file's place and name, is file layout and is passed to the architect. | Analyst's call; layout deferred to architect |
| U43 | What does an AI agent need from the catalog that a person does not, and what may it do with what it finds? | Unknown: the whole project is a new idea. In this release agents read the published index (B19, B50) like any consumer, and the reference search is designed for people. Optimising for agent access is deferred to a follow-up feature, parked as #23. | User (later feature) |
| U44 | How are "almost equally well" and "closely matches" measured? | On the search's semantic similarity score between query and entry, for example cosine similarity between embeddings. A tie margin (B23) and a duplicate threshold (B32) are configured values, tuned against Q3's reference query set like the relevance threshold (U19). The algorithm is the architect's choice. | User and analyst's call |
| U45 | What are negative and positive entries? | Negative: strength `Discouraged` or `Prohibited` (do not use, or use is discouraged). Positive: strength `Preferred` or `Permitted`. | User |
| U46 | Who is in charge when an agentic tool uses the catalog, and how is the vision's promise that each entry says whether and where it applies kept? | The human developer, always. Agent considerations are what an agentic tool can consume on a developer's behalf (B49, B50). Whether a positive entry says enough, including whether and where it applies, is the reviewer's judgement, prompted by reviewer instructions (B51), not a validation rule. | User and analyst's call |
| U47 | How is maintainer effort measured? | Subjectively, by the maintainers in the user phase's acceptance walkthroughs (Q9). Q8's 15-minute target is retired. | User |
| U36 | Must every domain have an authority? | No. Most domains may start without one. A domain with no authority is valid, shows the gap, and points to the catalog's contact route (B45 to B47). B40 is retired. | User |
| U37 | Can a developer raise an unanswered question in the catalog? | Deferred to a later feature, parked as #22. | User (later feature) |
| U38 | Who is behind the catalog's own contact route? | The catalog maintainers and the compliance team, recorded once in the catalog. Who staffs it is content, not behaviour. | Analyst's call |
| U39 | Can the right authority depend on more than the domain, such as data, vendor or region? | Not in this release: one authority or none per domain. Routing beyond that waits until the organisation has organised around the catalog. | Analyst's call |
| U28 | Where is the index hosted, how is read access enforced for it, which embedding model is used, and should the existing confluence-ontology-import tool be reused for imports? | The import question is settled: the catalog reads repositories that confluence-ontology-import has already populated and runs none of its code (U16, U48). Hosting, read access and the embedding model are passed to the architect. The behaviours only fix what must be observable (B11, B12, B19, B52). | Deferred (architect), import part decided by the product owner |
| U48 | What does the catalog assume about a `GroupRepository`, and how does an entry cite one? | There will be many. Each is the repository of one import group, which that tooling's README defines as a set of Confluence pages and spaces, typically everything the organisation has written about one subject such as one application or system. By that README a group repository holds the exported pages as Markdown, the owner team's reviewed vocabulary and, optionally, a knowledge graph citing those pages, and it stays living and is maintained by pull request, so it may carry hand edits. The README puts how consumers use a group's approved artefacts out of scope, so the catalog sets no required layout and relies on no schema: an agent reads what is there. A request for any further description is confluence-ontology-import#21, and no behaviour depends on it. A `SourceCitation` names the repository, the paths and the revision read, and the original Confluence page where the repository records one. | Product owner's ruling, restated by the analyst |
| U49 | What does importing from a repository produce? | Ordinary catalog entries, of the two existing kinds. The application's knowledge is source material only: no record of the application itself is kept, and the vision is unchanged. | User |
| U50 | What counts as changed on a re-import, given the repository is living? | The content of the cited paths at the repository's current revision differs from their content at the cited revision (B55, B56). A new revision id on its own is not a change, and hand edits to the repository count. | Analyst's call |
| U51 | What happens when a repository mentions something the catalog already holds? | The draft links to the existing entry by id, lists what the repository adds, and offers to cite it as a further source. A change to the existing entry is drafted only when the maintainer chooses (B54). | User |
| U52 | Does the catalog check that a named repository was populated by confluence-ontology-import? | No. The maintainer names it and answers for it, the citation shows where the content came from, and review judges it (B26, B57). | Analyst's call |
| U53 | The catalog's readers may be wider than a group repository's. What stops restricted material being published? | A maintainer's confirmation that the group's owner team allows it, recorded in the pull request and shown to the reviewer (B57). That README records the data-transfer sign-off as a precondition of importing, which concerns the transfer into the group repository and says nothing about publishing to wider readers, and the owner team controls who can read the repository. The catalog does not compare the two sets of readers, because access control beyond broad read access and review is out of scope. | Analyst's call |
| U54 | Should the catalog flag source-quality problems automatically, such as usage mistaken for approval, a local choice read as a general rule, stale or contradicted sources, confidential detail, or an incident recorded as a fact? | No. The product owner says these happen all the time and that automatic flags would swamp people. The catalog keeps every entry's sources readable and findable (B59), and people adopt a manual process that starts from this repository. Maintainer confirmation (B57) and reviewer judgement (B26, B51) stay the controls on any one entry. | Product owner |
| U55 | How often do these problems occur, and what do they cost? | Deferred. There is no overall view of their rate or impact today. Bringing the guidance together here is hoped to make them discoverable, but the vision sets no outcome or measure for it, and measuring it is outside this feature. | Deferred (out of scope) |
| U56 | When merges land close together, does each merge need to be the latest published index's revision for Q2? | No. A merge counts as published once an index naming its revision has been published, or once the latest index names a later revision that contains its changes. Only one index can be latest at a time, and a later one already holds every earlier merge's changes. Raised by the architect. | Analyst's call |

## Terms

This feature introduces or refines these terms in [the ontology](../../ontology.md):

- `CatalogEntry`, `DraftEntry`, `ApplicabilityVocabulary`, `GuidanceDomain` (entities); `ArchitecturePattern`, `TechnologyChoice` and `SemanticIndex` are refined.
- `CatalogRevision`, `SourceCitation`, `ApplicabilityTag`, `SearchResult` (value objects). `SourceCitation` now also cites a repository, a path and a revision.
- `GuidanceStrength`, `TechnologyCategory`, `ContributionRoute` (enums). A negative entry is one with strength `Discouraged` or `Prohibited`; a positive entry is one with strength `Preferred` or `Permitted`. The `ContributionRoute` value formerly named ConfluenceImport is now `RepositoryImport`.
- `GroupRepository` (external system), which replaces the earlier external system for Confluence. The catalog never contacts Confluence.
- Relationships: includesChoice becomes many-to-many; relatesTo, isAlternativeTo, belongsToDomain, hasApplicabilityTag, citesSource, definesTag, proposesChangeTo, indexesEntry (replacing indexesPattern), indexesDomain and reflectsRevision are new.

## Retired behaviours

| Id | Was | Reason | Replaced by |
| --- | --- | --- | --- |
| B3 | Every entry needs an owner, "When to use" and "When not to use", plus problem, context, solution and trade-offs for a pattern, or category and role for a technology choice. | Too heavy for entries kept for reference or compliance. The minimum now depends on strength. | B48, B49 |
| B40 | Guidance domains are validated, and every domain must name an authority and a contact route. | The organisation has no good answer yet to who holds authority, so a domain may start without one. | B45, B46 |
| B22 | Discouraged and prohibited guidance must name an alternative, or validation fails. | Such entries are kept for historical reference or compliance and may have no approved alternative, and an alternative may be recorded later by a newer entry. | B37, B38 |
| B33 | Selected Confluence pages are imported as drafts, using the maintainer's own Confluence access. | The product owner ruled that the catalog never contacts Confluence. It reads a repository that confluence-ontology-import has already populated, which the maintainer names, and the agent decides what is relevant. | B52 |
| B34 | An unreadable page is reported and skipped. | A page is no longer the unit read. The failures are now an unreadable repository, revision or path, or a repository with nothing usable. | B53 |
| B35 | Re-importing a changed page proposes a change, not a new entry, judged by the Confluence page version. | A group repository is living and hand-edited, so a page version no longer says what changed. The comparison is now the cited paths' content. | B55 |
| B36 | Re-importing an unchanged page does nothing, judged by the Confluence page version. | As B35: unchanged now means the cited paths' content is identical, whatever the revision id. | B56 |
| Q8 | A maintainer reaches an open pull request in no more than 15 minutes of their own time for a typical entry, timed in the acceptance walkthroughs. | Maintainer effort is a subjective judgement for the user phase, not a timed target. | Q9 |
| Q3 (first wording) | A reference set of at least 30 queries, kept in the repository and each written without its expected entry's title or id, finds the expected entry in the first five `SearchResult`s for at least 80% of queries. It is measured against each published index and reported with the publication. | Found in the user phase: with 1 entry and 2 domains, every query lands in the first five, so the target measured nothing. The owner chose to keep the measure on every publication and bring the target into force once the catalog holds 30 entries, after the business adopts it. | Q3 |
