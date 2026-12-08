---
feature: 1
slug: shared-architecture-catalog
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Shared architecture catalog user guide

The architecture catalog is a shared list of preferred architecture patterns and technology choices, including SaaS applications and technical tooling, for an estate that is cloud-first on AWS. Every entry says how strongly the organisation recommends it, whom to ask about it, and, for recommended entries, what an agentic tool working on your behalf should consider.

This guide is for three groups of people:

- **Application developers**, who find and use the guidance: [Part 1](#part-1-for-application-developers).
- **Catalog maintainers**, who add and change entries: [Part 2](#part-2-for-catalog-maintainers).
- **The compliance team and approvers**, who own the guidance and review every change: [Part 3](#part-3-for-the-compliance-team-and-approvers).

Behaviour ids, such as (B14), point to [02-behaviours.md](02-behaviours.md). Domain terms follow [the ontology](../../ontology.md). To deploy, run or recover the catalog, see [the runbook](05-runbook.md).

## Words used in this guide

| Word | Meaning |
| --- | --- |
| Entry | One `ArchitecturePattern` (a way of building something) or one `TechnologyChoice` (a product, service, tool or library). |
| Strength | How strongly the organisation recommends an entry, its `GuidanceStrength`: `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. `Preferred` and `Permitted` entries are positive; `Discouraged` and `Prohibited` entries are negative. |
| Guidance domain | An area of guidance, such as Integration, with the authority who answers for it and how to reach them, where one is assigned. |
| Index | The `SemanticIndex`: a file published after each merge that the search reads. |
| Catalog revision | The commit of the catalog that an index was built from, its `CatalogRevision`. |
| Approved | On the default branch, `main`. There is no separate approval field: merging is the approval (B2). |

## Part 1: for application developers

### Reading the catalog

**Who can read it (B11).** Anyone with read access to the catalog's repository on GitHub can read every entry, the domain directory and the published index, with no further access to ask for. An agentic tool you direct, using your GitHub identity, can read them too.

**Reading an entry (B1, Q7).** Open the entry's file on GitHub: patterns are in `catalog/patterns/`, technology choices in `catalog/technologies/`, and the file name is the entry's id. The table at the top of the file shows its id, kind, title, strength, owner, guidance domains and applicability tags. Below it, in the same file, you will find:

- **Who to ask**: the entry's guidance domain, its authority and how to reach them.
- **Description** and **Agent considerations**, for a positive entry; **Reason**, for a negative one.
- Where the maintainers have written them: **When to use**, **When not to use**, problem, context, solution, trade-offs and role.
- The links to the entries it connects with.

You do not need any other document to understand an entry.

**Short negative entries (B48, B37).** A `Discouraged` or `Prohibited` entry may hold only its title, strength, domain and a one- or two-sentence reason. Some are kept for compliance or for the record, and need not name an alternative.

**Agent considerations (B49, B50).** Every positive entry lists the elements an agentic tool working on your behalf should take into account, such as "give each dependency its own breaker". Your agentic tool can read them from the index, item by item, without opening the file. You still decide what to do with them.

**How entries connect (B21, B38).** A pattern lists, with a link to each, the technology choices it includes and the patterns it relates to. A technology choice can stand alone, and any number of patterns may include it (B20). An entry can record that it is an alternative to an older entry; the older entry's file does not change, but its index record and its search results name the newer alternative and its strength.

**Where an entry's information came from (B59).** An entry's `sources` list, in the table at the top of the file, shows every `SourceCitation` in full: the title and address of a published reference, or the repository, path and revision of a `GroupRepository` it was drawn from, with the original Confluence page where that repository records one. The index carries the same citations.

**Withdrawn guidance (B24).** Guidance is never deleted in the initial release. It is withdrawn by lowering its strength, for example from `Preferred` to `Discouraged`. The entry's history on GitHub still shows the earlier strength.

### Knowing whom to ask

**On every entry (B39, B46).** The "Who to ask" block at the top of every entry names its guidance domain and the domain's authority and contact route. Where no authority is assigned yet, it says so, and gives the catalog's own contact route as the first place to ask.

**The domain directory (B43, B47).** `catalog/domains/README.md` lists every guidance domain in one file, with its description and its authority and contact route, or that none is assigned yet. It also lists the domains that have no authority yet and how many entries each holds.

### Searching the catalog

You can search the catalog in your own words, even when you do not know the name of the pattern or technology you need.

**Before your first search**, on a Windows or Mac laptop:

1. Clone the catalog's repository and, in the clone, run `npm ci` once. This needs Node.js 24. If you prefer containers, run `docker compose build catalog` instead; see [the runbook](05-runbook.md#setting-up-a-laptop-local-build).
2. Sign in to GitHub with `gh auth login`, if you have not already.

**To search (B14):**

```bash
node scripts/catalog.mjs search "stop one slow downstream service from taking my whole app down"
```

With Docker Compose, pass your GitHub sign-in in. On a Mac:

```bash
GH_TOKEN=$(gh auth token) docker compose run --rm catalog search "stop one slow downstream service from taking my whole app down"
```

On Windows, in PowerShell:

```powershell
$env:GH_TOKEN = gh auth token; docker compose run --rm catalog search "stop one slow downstream service from taking my whole app down"
```

The first search downloads the latest index and its search model, about 35 MB. Later searches use the copy on your laptop until a newer index is published.

**Reading the results (B15, Q7).** The first line names the catalog revision and the release you searched, for example `Catalog revision 0787b7a (index-0787b7a)`. Each result shows:

- its title, kind and strength, in words;
- its id;
- a one-line summary;
- who to ask: its guidance domain with the authority and contact route, or the catalog's contact route where no authority is assigned;
- a link to the entry's file at that revision.

Results are plain text, so they work in any terminal, and strength is always stated in words, never by colour alone.

**What the search finds:**

- **Entries and domains together (B42).** Ask "who decides whether we can use a new identity provider" and the Identity and access domain is returned as a domain, with its authority and contact route.
- **Stronger guidance first (B23).** When two entries match almost equally well, the stronger guidance is listed first: `Preferred` before `Permitted`.
- **Every kind of entry (B20, B37).** Standalone technology choices, such as a SaaS application that no pattern includes, are found in the same way as patterns. Negative entries are found too, with their strength stated.
- **Alternatives (B38).** A result for an older entry names the entries recorded as alternatives to it.

**When nothing matches (B17, B41).** If no entry matches closely enough, the search says so, still names the catalog revision it searched, and suggests describing your need differently, for example the problem you want to solve. It also names the one to three guidance domains closest to your question, with whom to ask in each.

**When the search cannot reach the index (B16).** If the search cannot fetch the latest index, for example because GitHub cannot be reached or you are not signed in, it says so and why, and shows no results. It never reports "no match" when it could not search, and it never searches an older copy instead. Run `gh auth status` to check your sign-in, then try again.

**Narrowing a search (B18).** Add `--strength` to return only entries of that strength, and `--tag` to return only entries with that applicability tag. Repeat either option to give more than one.

```bash
node scripts/catalog.mjs search --strength Preferred --tag workload-type:batch "schedule nightly data loads"
```

With a strength or tag filter, guidance domains are left out of the results. The tags you can use are listed in `catalog/applicability-vocabulary.yml`. Add `--limit <n>` to see more than five results.

**Which index you are searching (B12, B13).** After each merge to `main`, a new index is published that names its own catalog revision and holds every approved entry and domain at that revision, and nothing from an open pull request. If a publication fails, the previous index stays in use until a later one succeeds, so the revision the search names may be a little behind `main`.

### Reading the index from your own tool (B19)

If you build a tool that reads the catalog, read the index directly: you need nothing else from the catalog's repository. Each `index-<short commit>` release of the repository holds `semantic-index.json`, and the latest release is the current one. The same release holds `semantic-index-format.md`, which describes every field, and `semantic-index.v1.schema.json`, its JSON Schema. The index states its `formatVersion` and its `catalogRevision`. A change that would break an existing reader raises the major format version. Ignore any field you do not know.

## Part 2: for catalog maintainers

There are three ways to add or change an entry, each a `ContributionRoute`. All three end in a pull request that goes through the same checks and the same review (B26).

| Route | Use it when | How |
| --- | --- | --- |
| `DirectAuthoring` | You know what to write and want to write it yourself. | [Write an entry by hand](#writing-an-entry-by-hand) |
| `StructuredAuthoring` | You can describe a pattern or technology in your own words and want help shaping it into an entry. | [Use the authoring skill](#using-the-authoring-skill) |
| `RepositoryImport` | The information is already written up in a `GroupRepository`. | [Use the import skill](#using-the-import-skill) |

Work from a clone of the catalog's repository, with Node.js 24, `npm ci` run once, and `gh` signed in. Editing entries in GitHub's browser editor is not supported in the initial release.

### What every entry needs (B48, B49, B4, B10, B45)

| Item | Every entry | Positive entry (`Preferred`, `Permitted`) | Negative entry (`Discouraged`, `Prohibited`) |
| --- | --- | --- | --- |
| Id, kind, title, strength | Required | | |
| At least one guidance domain | Required | | |
| Description | | Required | Optional |
| Agent considerations, at least one bullet | | Required | Optional |
| Reason | | Optional | Required |
| Owner, when to use, when not to use, problem, context, solution, trade-offs, category, role, applicability tags, sources | Optional | | |

- **Ids** are short, lowercase letters, digits and hyphens, unique across patterns and technology choices, and never change once merged (B8).
- **Strength, category and applicability tags** must use the allowed values. Validation lists them when a value is wrong (B4).
- **Links to other entries and to domains** must point at entries and domains that exist (B10, B45).
- **Approved entries cannot be deleted** in the initial release. To withdraw guidance, lower its strength (B9, B24).
- Whether a positive entry says enough for a developer to act on is the reviewer's judgement, not a rule that validation checks (B51). Write for the developer, and for an agentic tool working on their behalf.

### Writing an entry by hand

1. **Start from the template (B25).**

   ```bash
   node scripts/catalog.mjs new --kind technology --id event-streaming --title "Event streaming"
   ```

   Use `--kind pattern` for a pattern. It creates the entry's file from the template. Each section's guidance line, starting `> Guidance:`, says whether that section is required for every entry, for a positive entry, or optional.
2. **Fill it in.** Replace each guidance line with your content, or delete the section if it is optional and does not apply. Replace or delete every value in angle brackets in the table at the top. Validation fails while any guidance text or placeholder is left, and lists each one.
3. **Link related entries** under "Included technology choices", "Related patterns" or "Alternative to", as links to their files, such as `- [Event streaming](../technologies/event-streaming.md)`. To say that your new entry replaces an older, discouraged one, list the older entry under "Alternative to" in your new entry. Do not change the older entry's file (B38).
4. **Check it before you push (B27).**

   ```bash
   node scripts/catalog.mjs build
   ```

   ```bash
   node scripts/catalog.mjs validate --base origin/main
   ```

   `build` writes the "Who to ask" block. `validate` reports exactly what the pull request's checks will: the validation rules, whether the generated text is in step, and the secret scan if gitleaks is installed. It says plainly when it skipped the scan. Each finding names the file, the item and what is expected. `--base origin/main` also runs the rules that compare with the approved catalog: ids that change, entries that are deleted and vocabulary values still in use.
5. **Propose it (B31).**

   ```bash
   node scripts/catalog.mjs propose --branch catalog/add-event-streaming
   ```

   It creates the branch, writes the generated text, runs the validation rules and, only if they pass, commits, pushes and opens the pull request. If validation fails, nothing is pushed: fix the findings and run the same command again. Add `--dry-run` to see the pull request description without saving anything.

### Using the authoring skill

The `catalog-author` skill turns your own description of a pattern or technology into a draft entry. Open your agent tool in the catalog's clone and describe what you want to add, for example: "Add a catalog entry: we use retries with exponential backoff and jitter for calls to partner APIs, and want teams to do the same."

The skill then:

1. **Looks for a likely duplicate (B32).** If an existing entry is very close to your description, it names that entry and offers to draft a change to it instead. If you choose the change, the draft keeps that entry's id.
2. **Proposes the kind, id and title (B28),** and asks you to confirm them.
3. **Asks for what it cannot infer (B28).** It always asks you for the strength and the guidance domain, and asks for any other required item your description does not give. It never invents them.
4. **Structures your description** into the template's sections. For a positive entry it proposes agent considerations for you to confirm or change.
5. **Relates the draft to the catalog (B30).** Each related pattern, technology or alternative that the catalog already holds is linked by its id. Each one it does not hold is named only as a cited reference, and the skill lists them for you as candidate future entries. If your entry is an alternative to an existing discouraged or prohibited entry, the draft records that.
6. **Cites what it drew on (B29).** Each well-known pattern, technology or published pattern catalog it used is cited with its title and address, and each address is checked to respond before the draft is shown to you.
7. **Validates the draft and shows it to you in full,** with its citations and the candidate future entries.

You then **accept, change or abandon** it (B31). When you accept, the skill runs `propose`, which validates again and only then pushes and opens the pull request, listing the citations for the reviewer. When you abandon, nothing is pushed.

### Using the import skill

The `catalog-import` skill drafts entries from a `GroupRepository`: the repository of one import group, holding pages that confluence-ontology-import has exported as Markdown. Run it with Node.js, not Docker Compose. You need your own Git access to the repository. The catalog never contacts Confluence and never needs a Confluence credential.

**A first import (B52).**

1. Name the repository, as `owner/name`, a Git address or a local folder, and optionally a revision and the paths to focus on. Say in your own words what to take, for example "any architecture or tooling information".
2. The skill clones it, read-only, into a temporary folder outside the catalog's clone, and records one revision. It reads only that folder and follows no link out of it.
3. It tells you what it found and proposes how to split it into drafts. You confirm or change the split.
4. For each draft it asks for the strength, the guidance domain and anything else the repository does not give, and cites the repository, the paths and the revision it drew on, and the original Confluence page where the repository records one.

**When the repository cannot be used (B53).** If the repository does not exist or you cannot read it, or a revision or path you named does not exist, or it holds no architecture or tooling information, the skill tells you which and why, drafts nothing and pushes nothing. If only some of the paths you named are missing, it tells you each one and carries on with the others.

**When the catalog already has the entry (B54).** The skill does not draft a duplicate. It refers to the existing entry by its id, lists what the repository says that the entry does not, and offers to add the repository as a further source. It drafts a change only if you accept the offer or ask for one, and then shows you each difference.

**Re-importing a repository (B55, B56).** Run the skill again on the same repository. For each entry that cites it:

- if the cited paths' content is unchanged since it was cited, even though the repository has moved on, the skill tells you so and opens no pull request;
- if the content has changed, the skill drafts a change to the same entry, updates the citation's revision, and shows you each difference, including any hand edits made to the entry since. Nothing is overwritten unless you choose it.

**Content the import could not read (B58).** Images, diagrams, attachments and content the export marked as not converted are listed against each draft and in the pull request description. No draft makes a claim that depends on them.

**Who will be able to read it (B57).** Before proposing, the skill reminds you that once merged, anyone with read access to the catalog's repository can read the entries, while the repository's owner team decides who may read its content. It asks you to confirm, in your own words, that the owner team allows what was taken to be read by the catalog's readers. Your words are recorded in the pull request description. If you cannot confirm, you can still propose, and the reviewer will see that no confirmation is recorded.

You then **accept, change or abandon** each draft (B31), as with the authoring skill.

### After you open the pull request (B26, B7, Q1)

Every pull request, whichever route produced it, runs the same checks, which report within five minutes:

- `catalog-validation`: every validation rule, against the pull request's base;
- `catalog-generated-text`: whether the "Who to ask" blocks and the domain directory are in step (fix it with `node scripts/catalog.mjs build`);
- `catalog-secret-scan`: a scan of the pull request's commits for secrets (Q5).

A pull request cannot merge until all three pass and an approver has approved it. When it merges, the entry is approved, and the next index includes it (B2).

## Part 3: for the compliance team and approvers

### Reviewing a pull request (B26, B51, B57)

Approvers are assigned by an external process and named on the `/catalog/` line of `.github/CODEOWNERS`. Every catalog change needs one of them to approve it.

When a pull request adds or changes a positive entry, a reviewer notice is posted on it. **Reject the entry if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies.** That judgement is yours: validation does not measure length.

When an entry draws on a `GroupRepository`, the notice also states who will be able to read the entry once merged, and whether the pull request description records the maintainer's confirmation that the repository's owner team allows it. A missing confirmation is shown, not blocked: you decide.

The pull request description also lists the references each draft cites (B29) and, for an import, what the import could not read (B58).

### Managing guidance domains (B45, B46, B43, B44, B47)

Each guidance domain is a file in `catalog/domains/`, with a `name` and `description`. Add an `authority`, its `contactRoute` and the date it was `lastConfirmed` once an authority is assigned. A domain may have no authority yet: entries in it, and the domain directory, then point to the catalog's own contact route, set in `catalog/catalog.yml`.

- A domain that names an authority must give a contact route, and a domain still used by an entry cannot be removed (B45).
- The pull request check warns, without failing, when an authority was last confirmed more than 180 days ago (B44). Confirm it, and update `lastConfirmed`.
- The domain directory, `catalog/domains/README.md`, shows which domains have no authority yet and how many entries each holds (B47). It is generated: after changing a domain, run `node scripts/catalog.mjs build`.

### Managing applicability tags (B4, B5, B6)

The dimensions and values that entries may use as applicability tags are listed in `catalog/applicability-vocabulary.yml`. Extend it by pull request. A pull request can add a value and an entry that uses it together, and they are validated together (B5). A value that an entry still uses cannot be removed (B6).

### Changing the strength of guidance (B24, B9)

To withdraw or soften guidance, change the entry's strength by pull request. Approved entries cannot be deleted in the initial release, so the entry stays visible with its new strength and its history. Where a better choice exists, add it as a new entry that records it is an alternative to the old one (B38).
