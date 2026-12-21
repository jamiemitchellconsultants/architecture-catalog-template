# What the acceptance tests check

This is a plain-language summary of every executable acceptance test and quality attribute check, one section per feature. The first is for the shared architecture catalog (feature #1, sub-issue #7). It is for the person acting as user to review and approve, instead of reading the test code. The walkthroughs these tests automate, and the results tables, are in [05-acceptance.md](../../docs/features/shared-architecture-catalog/05-acceptance.md).

## How to read this

Each table row is one behaviour or quality attribute. The "Runs" column says where its tests run:

- **Local**: on a laptop, against a temporary copy of the catalog with a fake word-matching search model. It needs no network or sign-in.
- **Local + model**: the same, but with the real search model. These tests run only when the model has been downloaded.
- **Deployed**: against the real catalog on GitHub: its main branch, its publication runs and its latest published index. These tests only read, using your own GitHub sign-in.

The "Not checked" column says what the walkthrough covers that the automated test does not.

Every local test starts from a fresh copy of the catalog and adds the sample entries it needs. The samples are listed in Appendix A of 05-acceptance.md: AWS Batch, Plain FTP, Managed file transfer, Hosted status page, Crew roster feed, Scheduled batch ingest and Fail-fast breaker. Nothing a local test does reaches GitHub.

## Outcome 1: reduce the compliance burden on application developers

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B1 | Local | The AWS Batch entry shows these at the top of its own file: its id, kind, title, strength, owner, domain and applicability tag. Its "Who to ask", Description, Agent considerations, When to use and When not to use sections follow, in that order, in the same file. | How the file looks in GitHub's web view (see Q7). |
| B2 | Local | AWS Batch is in no index before it is committed. After it is committed, the index built from that commit holds it as Preferred, and the entry has no approval or status field. | That a real merge on GitHub publishes it (B12, deployed). |
| B48 | Local | Plain FTP passes the checks with only an id, kind, title, strength, domain and a short Reason. With the title and Reason removed, the check fails and names both missing items. | — |
| B49 | Local | AWS Batch fails without its Agent considerations section, and fails without its Description. Each failure is named. It still passes with When to use and When not to use removed. | — |
| B50 | Local | The built index holds AWS Batch's three agent considerations as three separate items, word for word. | — |
| B51 | Local | The reviewer notice for a pull request adding AWS Batch names the entry and its strength. It tells the reviewer to reject the entry if they judge it too thin, and says this is their judgement, not something validation measures. A pull request adding only Plain FTP gets no such instruction. | That the notice is posted on a real pull request. |
| B4 | Local | Three wrong values in AWS Batch each fail with the file, the field, the allowed values and the value found: strength "Recommended", category "Database" and workload type "overnight". | — |
| B5 | Local | A new applicability value added to the vocabulary, and used by AWS Batch in the same change, passes. | — |
| B6 | Local | Removing the "batch" workload type from the vocabulary while AWS Batch still uses it fails, and the message names the AWS Batch file. | — |
| B7 | Local | With all seven sample entries added, validation reports 0 errors and 0 warnings, and the generated text is in step. | The secret scan, which needs gitleaks (see Q5). |
| B8 | Local | A new entry reusing the id "circuit-breaker" fails, naming both files. Renaming the approved Circuit breaker entry's id to "breaker" fails, saying an approved entry's id cannot change. | — |
| B9 | Local | Deleting the approved Circuit breaker entry fails, saying guidance is withdrawn by changing its strength. | — |
| B10 | Local | Two broken links each fail, naming the entry and the missing id: Scheduled batch ingest linking to an "aws-lambda" entry that doesn't exist, and AWS Batch naming a "payments" domain that doesn't exist. | — |
| B11 | **No test** | Nothing: read access is a property of the deployed repository. | Everything. Only the deployed walkthrough, done with a colleague, covers it. |
| B39 | Local | Once the Integration domain is given an authority and a contact route, the Circuit breaker entry and its search result both show "Integration design authority, through integration-design-authority channel". | — |
| B45 | Local | These fail: naming a domain that doesn't exist; giving a domain an authority with no contact route; and removing a domain that an entry still uses. Adding a new domain with no authority passes. | — |
| B46 | Local | Circuit breaker, whose domain has no authority, tells the reader to raise an issue in the catalog's repository. So do its search result and the Integration domain's own search result. | — |
| B47 | Local | The domain directory has a "Domains with no authority yet" list with an entry count for each domain: Integration 1 and Identity and access 0. Integration rises to 8 once the seven samples are added. | — |
| B43 | Local | The domain directory is one file listing every domain with its description, and "No authority assigned yet" where none is assigned. It also shows the catalog's own contact route. | — |
| B44 | Local | An authority last confirmed on 2025-01-15 gives one warning saying more than 180 days have passed, and the check still passes. With no date, there is no warning. | — |

**Deployed (read-only):** for B43 and B47, the domain directory on main lists every domain file on main, under the columns Domain, Description, Authority and Contact route.

## Outcome 2: make preferred choices easy to find and reuse

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B12 | Local, Deployed | **Local:** an index built from the samples names the commit it was built from. It holds exactly one record for each of the 8 entries and 2 domains at that commit, and nothing else. **Deployed:** the latest release is named after the commit its index was built from, and that commit is on main. Its records match the entry and domain files at that commit, one for one. | — |
| B13 | Local, Deployed | **Local, with GitHub simulated:** promoting a commit whose publication failed is refused, and the last good release stays latest. A later good publication then becomes latest. **Deployed:** no failed publication run's commit is the latest release, and the latest release came from a successful run. | A real failed publication on GitHub. Only the walkthrough can show one, if one happens. |
| B14 | Local + model, Deployed | Searching "stop one slow downstream service from taking my whole app down" puts Circuit breaker in the first five results. | — |
| B15 | Local, Deployed | The search output starts with the catalog revision and where the index came from: the local file, or the release name when deployed. The first result then shows its title, kind, strength, id, a one-line summary, who to ask, and a GitHub link to the file at exactly that revision. | — |
| B16 | Local, Deployed | When the index can't be fetched, search says "Could not fetch the latest catalog index", gives the reason and "No results are shown", and never says "No catalog entry matched". **Local:** GitHub is simulated as unreachable. **Deployed:** the network is blocked for that one search. | — |
| B17 and B41 | Local + model, Deployed | A question the catalog can't answer ("can I use a low-code workflow SaaS for our crew rostering approvals") gets "No catalog entry matched closely enough. Try describing what you need differently". It then lists one to three of the closest domains, each with whom to ask. Locally, it also checks the revision is named. Deployed, the question is "how do we print boarding passes at the gate", because the published `SampleCatalog` (feature #13) scores the first one just above the threshold. | — |
| B42 | Local + model, Deployed | "Who decides whether we can use a new identity provider" puts "Domain: Identity and access" in the first five results, with whom to ask. | — |
| B18 | Local | Narrowed to Preferred and the batch workload type, search returns only AWS Batch. Narrowed to Prohibited, it returns only Plain FTP. Neither search returns any domains. | — |
| B19 | Local, Deployed | The index passes the published JSON schema, using a standard validator that knows nothing about the catalog. It states a 1.x.x format version and a full commit id, and every field it uses is described in the published format description. Locally, it also checks that the description says a breaking change raises the major version. | That the copy-paste ajv command in the walkthrough works. It is untested. |
| B20 | Local, Local + model | **Local:** Hosted status page, a SaaS application that no pattern includes, passes validation, is in the index, and comes first when searched for. **With the model:** "status page for customers during an outage" puts it in the first five. | — |

## Outcome 3: improve reliability through reuse of established patterns

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B21 | Local | Scheduled batch ingest links to AWS Batch and Managed file transfer as included choices, and to Circuit breaker as a related pattern. In the index, AWS Batch and Managed file transfer each list Scheduled batch ingest as a pattern that includes them. | — |
| B37 | Local | Plain FTP, which is Prohibited and names no alternative, passes. It is in the index as Prohibited and comes first in a search, with "strength: Prohibited" shown. | — |
| B38 | Local | Adding Managed file transfer as an alternative to Plain FTP leaves Plain FTP's file unchanged. The index links the two both ways. Plain FTP's search result shows "Recorded alternatives: managed-file-transfer (Preferred)". | — |
| B23 | Local, Local + model | **Local:** two entries with identical text, one Preferred and one Permitted, are listed Preferred first. **With the model:** Circuit breaker (Preferred) is listed above the near-identical Fail-fast breaker (Permitted). | — |
| B24 | Local | Lowering Circuit breaker to Discouraged, with a Reason, passes. The next index shows Discouraged, and the file's history still shows it was Preferred. | That the deployed index changes after a real merge. Only the deployed walkthrough covers this. |
| B59 | Local | Crew roster feed shows both of its sources in full, in the file and in the index: the group repository with its path, revision and Confluence page details, and the AWS web page. Searching both the index and the catalog files for that repository finds only Crew roster feed. | — |

## Outcome 4: quicker structured contributions

These tests check the catalog commands the skills use, and the instructions written in the skill files. They don't run an AI agent with a maintainer. The walkthroughs cover that, and Q9 records the maintainers' judgement.

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B25 | Local | Creating a new technology choice and a new pattern from the templates marks each section Required or Optional. An unfinished copy fails the check, listing every section still holding template text, and the owner placeholder too. | — |
| B26 | Local, Deployed | **Local:** the catalog check runs on every pull request, with no path filter, and has three jobs: validation, secret scan and generated text. Catalog changes need a code owner's approval. Both skills open their pull requests with the same propose command. **Deployed:** all three checks are required on main. | — |
| B27 | Local | A local validate of a broken entry reports what the pull request's validation job would report. It also has separate headings for generated text and the secret scan. | — |
| B28 | Local | The authoring skill tells the agent: never invent the strength or domain, ask for them; propose agent considerations and have the maintainer confirm each one; and start from the template. | That an agent actually does this. The walkthrough covers it. |
| B29 | Local | Checking a draft's addresses passes when they respond and fails when one returns "not found". A draft pull request description lists the entry's sources. The skill says never to cite an address that hasn't been checked. | — |
| B30 | Local | The authoring skill says to link entries the catalog holds by their file; to name the others only as references and candidate future entries; to record "Alternative to"; and never to change another entry's file. | That an agent actually does this. The walkthrough covers it. |
| B31 | Local, GitHub simulated | A draft that fails validation pushes nothing and opens no pull request, and an abandoned draft is never pushed. A valid draft is pushed and opens exactly one pull request, which carries the AI-Fingerprint footer. | — |
| B32 | Local, Local + model | A draft saying what Circuit breaker already says is marked as a "likely duplicate" of it. The skill offers to change the existing entry, keeping its id. | — |
| B52 | Local | Importing from the sample group repository fetches it at one recorded commit, into a folder outside the catalog, and the folder is deleted afterwards. The import skill says never to contact Confluence or ask for its credential, never to invent strength or domain, and to cite the repository, path and full commit. | That an agent drafts entries from it. The walkthrough covers it. |
| B53 | Local | A repository that doesn't exist, and a revision that doesn't exist, are each reported, and nothing is fetched. When some of several paths are missing, those are listed as missing and the rest are read. The skill says to tell the maintainer when nothing useful was found. | — |
| B54 | Local | A page about partner file transfer matches Managed file transfer or Plain FTP as its closest existing entry. The skill says to refer to that entry by id rather than draft a duplicate. | — |
| B55 | Local | After the group repository's cited page changes, a re-import shows that page as changed and shows the new line. It warns that the entry may hold hand edits, and proposes a change to the same entry, citing the new commit. | — |
| B56 | Local | When only other pages change, a re-import reports the cited content as unchanged and says no pull request is needed. | — |
| B57 | Local | An import pull request description says who can read the entries once merged, and records the owner team's confirmation. The reviewer notice says the confirmation is there. Without one, the description says "not recorded", and the notice tells the reviewer to decide whether to approve without it. | — |
| B58 | Local | The fetch lists what it couldn't read: an image, and a page marked as not converted. The pull request description lists the unreadable content under each draft. The skill says never to make a claim that depends on it. | — |

## Quality attributes

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| Q1 | Local | Validating a catalog of 1,000 entries finishes in under 5 minutes on this machine, and the validation job on GitHub stops at 5 minutes. | Timing on GitHub's own runners. |
| Q2 | Deployed | Of the recent publication runs on main, triggered by a merge, at least 95% succeeded within 15 minutes. | — |
| Q3 | Local + model, Deployed | The quality report states how many reference queries there are, how many find their expected entry in the first five results, and whether the target is in force. The target applies once the catalog holds 30 entries: at least 30 queries, with at least 80% found. Until then, the report must say it is not yet in force. | — |
| Q4 | Local + model | Searching a 1,000-entry index answers within 3 seconds at the 95th percentile. Each search starts the command afresh, as a developer would. It uses 20 everyday questions and the real model. | The speed of your laptop compared with the stated M3 MacBook Pro. The result is only as good as the machine it runs on. |
| Q5 | Local, Deployed | **Local:** the two catalog workflows use no stored secret. No GitHub token, AWS key or private key appears in the catalog, the samples or a built index. The catalog has no Confluence setting. If gitleaks is installed, it also finds nothing. **Deployed:** the latest publication's secret scan step succeeded. | Workflow logs and pull request text are not scanned. |
| Q6 | Local, Deployed | Every record in the index points to a file that exists at the index's commit. Locally, an index with one missing file is refused, naming it. | — |
| Q7 | Local, Deployed | **Local:** each entry starts with its metadata as plain text and needs no HTML. **Both:** search output has no colour codes, and each result states its strength in words. | How entries look in GitHub's web view. The walkthrough covers that. |
| Q9 | **No test** | Nothing: this is the maintainers' own judgement. | Everything. It is recorded from the walkthroughs. |

## Running them

```bash
npm run acceptance -- --model-dir <folder model-fetch filled>
```

```bash
npm run acceptance:deployed
```

The first runs everything marked Local and Local + model. The second runs everything marked Deployed. Fuller instructions are in 05-acceptance.md, under "Executable acceptance tests".

## Feature #54: catalog contract snapshot

This section summarises, in plain language, every executable acceptance test and quality attribute check for the catalog contract snapshot (feature #54, sub-issue #60), for the person acting as user to review and approve. The walkthroughs and results are in [05-acceptance.md](../../docs/features/catalog-contract-snapshot/05-acceptance.md).

- **Local** tests run against a temporary copy of the catalog, with the fake search model. Tests marked **(network)** also fetch the contract's own check, or Pencils Down 1.1.0, from their public GitHub repositories. No local test writes to GitHub; where a step would, GitHub is simulated.
- **Deployed** tests only read: the latest release, `main` and the workflow runs, with your own gh sign-in.

The local tests add two samples of their own, kept in `fixtures/contract/`: House identity provider (Required, in Identity and access then Integration) and Local user accounts (Prohibited).

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B1 | Local, Deployed | **Local:** a release created for a commit is tagged `index-<short commit>` and uploads both `catalog-snapshot.json` and `semantic-index.json`. A release with only the index is refused when it would be marked latest; one with both is marked latest. **Deployed:** the latest release carries both files and is tagged after its index's commit. | A real publication run creating the release (the deployed check reads the one it made). |
| B2 | Local, Deployed | The snapshot's header is exactly: contract version 1.0.0, the catalog's name, the full 40-character revision, the catalog's contact route and the vocabulary. Entries have only contract fields. There are no vectors. | — |
| B3 | Local (network), Deployed | Pencils Down 1.1.0's own consult reads the snapshot and reports "consulted", the catalog's name and revision (and, deployed, the release tag), and the entries that apply. Nothing in Pencils Down's scripts names this catalog. **Local** reads a snapshot file; **deployed** reads the latest release through the GitHub API with your token. | Pencils Down's architect phase around the consult, driven by an agent. |
| B4 | Local | A `hosting` dimension added to the vocabulary appears in the snapshot after `workload-type`, values in file order. | — |
| B5 | Local, Deployed | The index and the snapshot name the same revision, and every entry's link in the snapshot is its index record's link. Deployed, both also equal the commit the release tag names. | — |
| B6 | Local (network) | A snapshot broken by hand fails the contract's real check, which names the check's commit and lists `circuit-breaker strength` and `circuit-breaker title`. The publication runs that check after building the snapshot and before the secret scan and the release, and deletes a release it could not complete. **Deployed:** the latest release names the check commit that passed, and passes the check again now. | A real failed publication on GitHub: correct content cannot produce one. |
| B7 | Local (network) | The pull request check runs validation with the contract check at the pull request's head. The approved catalog passes it, naming the check's commit. When the check reports an error (simulated), validation fails, naming the entry's file, its id and the field. | The real check failing on a real pull request, for the same reason as B6. |
| B8 | Local (network) | A domain with no concerns, an entry in it, and Plain FTP with no alternative give warnings, including `card-gateway concerns` and `plain-ftp agentConsiderations`, and the check still passes. | — |
| B9 | Local (network) | The snapshot built from a revision is byte-identical to the one built from that revision's index, and the check names the commit of the check it ran. | The Docker variant. |
| B10 | Local, Deployed | The format document's "The catalog snapshot" section names `catalog-snapshot.json`, contract 1.0.0, pencils-down and the shared `CatalogRevision`, and the publication attaches that document. | — |
| B11 | Local (network) | With all seven shared samples, every entry has every field the contract requires and the check reports 0 errors. Neither entry template mentions concerns. | — |
| B12 | Local | The approved domains pass. `auth` as a concern fails, naming the file, the field, the value and the allowed values. A domain with no concerns passes. | — |
| B13 | Local (network) | House identity provider's concerns are `identity, access, integration`. An entry whose domain has none has no concerns field, and the check only warns. | — |
| B14 | Local, Deployed | Identity and access lists identity and access; Integration lists integration. | — |
| B15 | Local (network), Deployed | 8 entries for the 8 samples, sorted by id, none for a domain. With no entries, the snapshot's entries are an empty list that passes the check. Deployed, one entry per entry file at the release's revision. | — |
| B16 | Local | AWS Batch maps to kind technology, strength preferred, applicability `workload-type:batch`, and its index record's summary and link. Circuit breaker maps to kind pattern with empty applicability. | — |
| B17 | Local | One entry at each strength becomes `required`, `preferred`, `permitted`, `discouraged` and `prohibited`. | — |
| B18 | Local | With an authority given to Identity and access, House identity provider's domain carries its name, authority and contact route. Circuit breaker's domain, which has no authority, carries its name and the catalog's contact route. | — |
| B19 | Local | Plain FTP's alternative is Managed file transfer. AWS Batch's three agent considerations and Crew roster feed's two sources are exactly as the index gives them. Empty lists are left out. | — |
| B20 | Local | No status, sunset or relationship field appears in any entry. | — |
| B21 | Local | Required passes validation. "Mandatory" fails with the list of allowed strengths. | — |
| B22 | Local | A Required entry without its Description and Agent considerations fails, naming both. The reviewer notice names House identity provider as Required and tells the reviewer to reject a thin entry. | — |
| B23 | Local, Deployed | The index is format 1.1.0, holds Required, and validates against the v1 schema. The format document says readers tolerate unknown strengths. Deployed, the latest index is 1.1.0 and valid against the schema attached to its release. | — |
| B24 | Local | Between two entries with identical text, the Required one is listed first. Narrowed to Required, only it is returned. Local user accounts' search result shows `house-identity-provider (Required)` as its alternative. | Ranking with the real search model. |
| B25 | Local | Both skills say to propose Required only for a stated mandate and to pass it to `propose --mandate-file`. A pull request description quotes the mandate, and one without a mandate has no Mandate section. | That an agent follows the skills. |
| Q1 | Local, Deployed | Two builds from one revision are byte-identical and hold no timestamp. Deployed, a snapshot rebuilt here from the released revision equals the released file. | — |
| Q2 | Local (network), Deployed | **Local:** building and checking take under 60 seconds. **Deployed:** in recent publications the snapshot steps took at most 60 seconds; in recent pull request checks the validate step took at most 90 seconds and the job at most 5 minutes. | — |
| Q3 | Local, Deployed | An index with 1,001 entries, and one over 5 MB, get no snapshot, with a message naming the limit and the size. The published snapshot is within both limits. | — |
| Q4 | Local, Deployed | Every value in the snapshot is in the index at the same revision, apart from field names, the contract version, lower-case strengths and kinds. The secret scan covers the snapshot before the release. Deployed, the latest publication's scan succeeded before the release was created. | Workflow logs. |
| Q5 | Local, Deployed | Search reads a 1.0.0 index. Deployed, the 1.1.0 index validates. The toolkit's own tests, run with `npm test`, cover the rest of Q5. | — |
| Q6 | Local, Deployed | Publication refuses an index and snapshot from one commit with `--revision` of another, sending nothing to GitHub. Deployed, the index, snapshot and tag name one commit. | — |

Run them with `npm run acceptance` and `npm run acceptance:deployed`, as above. This feature's tests need no search model.

## Feature #13: sample catalog and init-catalog

This section summarises, in plain language, every executable acceptance test and quality attribute check for the sample catalog and `init-catalog` (feature #13), for the person acting as user to review and approve. The walkthroughs and results are in the User section of [feature.md](../../docs/features/sample-catalog/feature.md#user-runbook-user-guide-and-acceptance).

- **Local** tests work on scratch copies of this repository, running `npm run seed`, `npm run init-catalog` and the guard test as a person types them, or on a temporary clone holding the `SampleCatalog`, indexed with the fake search model. **Local + model** tests use the real search model. Nothing local writes to GitHub; publishing is simulated. In a copy that has been initialised, the tests that start from a fresh copy skip and say why.
- **Deployed** tests only read the template's latest release with your own gh sign-in. They live in `deployed.acceptance.mjs`, which `init-catalog` removes, so they never run against a copy.

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B1 | Local, Deployed | The index and snapshot hold every sample entry and domain, at all five strengths, with both patterns and technologies. | — |
| B2 | Local + model, Local, Deployed | The reviewed reference query "how must people sign in to a new online application" finds House identity provider in the first five, shown as Required. Narrowed to Required, only Required entries come back. Local user accounts names `house-identity-provider (Required)` as its alternative. Deployed, this is the walkthrough #2 asked for. | — |
| B3 | Local, Deployed | Every entry's who-to-ask names an authority or contact route marked "(invented)", across at least three domains including Identity and access and Integration. | — |
| B4 | Local, Deployed | Filtering by a `stack` tag, then a `hosting` tag, returns only entries carrying it, and at least the entry the query names. The vocabulary has workload-type, stack and hosting. | — |
| B5 | Local + model, Deployed | All 12 reference queries name a record in the index, and the quality report states the measure over the 12. | Whether the 80% target holds: it is not in force below the entry threshold. |
| B6 | Local | In a template copy, an edited `circuit-breaker.md` makes the guard test fail, naming that file and `npm run seed`. | — |
| B7 | Local | In a template copy, a new tracked note naming the first listed organisation makes the guard fail with `docs/team-note.md:3: <name>`. | Whether the list of names is complete (U9). |
| B8 | Local | In a template copy, a fixture README that no longer says the content is invented makes the guard fail. | — |
| B25 | Local | In a copy being tried out, with a trial entry, the guard passes with all three of its tests skipped as "applies only in the template repository". | — |
| B9, B10, B11, B12, B23, B26, B32 | Local | One `npm run init-catalog`, in a copy holding a team domain and entry and an edited sample entry, writes the name and route; removes every sample entry and domain, the edited one included; keeps the team's two files; empties the reference queries; leaves vocabulary, templates and search settings; leaves generated text in step; names both stewards on every CODEOWNERS rule; empties the narrative; removes the planning history and the template-only tests but keeps the fixture, feature documents and ADRs; names Acme catalog in the README, AGENTS.md and narrative title; and prints the counts, the kept files and the sample-release note with its `gh release` command. | — |
| B24 | Local | An entry the team put in the sample domain `integration` makes `init-catalog` refuse, naming the file and `integration`, with nothing changed. | — |
| B15 | Local | In a copy already initialised, `init-catalog` refuses, saying so, with nothing changed. | — |
| B16 | Local | No arguments, an empty `--name`, and an unknown `--colour` each make `init-catalog` refuse, naming every problem and the usage, with nothing changed. | — |
| B13, B33 | Local | A copy just initialised, its catalog empty of entries, passes its own `npm test` and `npm run acceptance`. | — |
| B17 | Local | In that copy, `npm run acceptance:deployed` prints that there are no deployed acceptance tests and exits 0. | — |
| B27 | Local | In a copy whose origin is `acme/catalog`, the deployed run would check `acme/catalog`, not the template. | A deployed run against a real copy. |
| B30 | Local, Deployed | Publishing the sample says "Sample content: 6 entries in this release are invented sample content…" in the release description; a catalog of the team's own entries gets no such line. Deployed, the latest release's description gives the right count. | — |
| B31 | Local, Deployed | The snapshot's name is "Sample catalog (invented)" and its contact route is marked invented. | — |
| B18 | Local | The `npm run init-catalog` line copied exactly from the README's "Start a catalog from this template" initialises a fresh copy; the section names Use this template, protecting `main` with `required-checks --apply`, and `.pencils-down/catalog.json`. | A real "Use this template" on GitHub (plan Task 12 does that). |
| B22 | Local | "See it with sample data" links the template's releases, and `npm run seed` in a copy not yet initialised puts the sample back. | — |
| B29 | Local | `npm run seed` undoes an edit to a sample entry, keeps the team's entry, and a second run changes nothing. | — |
| B28 | Local | In an initialised copy, `npm run seed` refuses, saying why and pointing at the template's releases, with nothing changed. | — |
| Q1 | Local | Every refusal above (B15, B16, B24, B28) leaves `git status --porcelain` exactly as it was. | — |
| Q2 | Local | `seed` and then `init-catalog` both succeed with every network connection made to fail, each in under 60 seconds. | Git's own network use, which neither command makes. |
| Q3 | Local | The three guard tests run in under 5 seconds in a template copy. | — |
| Q4 | — | Not automated: an inspection of the fixture, by a person. | Everything: it is an informal reminder (U12). |

Run them with:

```bash
CATALOG_MODEL_DIR=.cache/model node --test --test-concurrency=1 scripts/acceptance/sample-catalog.acceptance.mjs
```

```bash
npm run acceptance:deployed
```

## Feature #44: Repository export import

This section summarises, in plain language, every executable acceptance test and quality attribute check for Repository export import (feature #44), for the person acting as user to review and approve. The walkthroughs and results are in the User section of [feature.md](../../docs/features/repository-export-import/feature.md#user-runbook-user-guide-and-acceptance).

- **Local** tests live in `repository-export-import.acceptance.mjs`. Each makes a temporary clone of the approved catalog and a local `GroupRepository` holding a Confluence page and the code extract fixtures that confluence-ontology-import's renderer wrote. They then run the catalog commands as a maintainer's agent does. Nothing reaches GitHub or a `SourceRepository`; propose runs as a dry run.
- **Deployed** tests live at the end of `deployed.acceptance.mjs`. They only read the template's latest release and its `main` branch with your own gh sign-in, and `init-catalog` removes them.

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B1 | Local | Fetching the group repository reports the `SourceRepository`, the commit it was read at, and each extract page with its topic, its facts in force, any superseded facts and any knowledge gap, and how to cite a fact. | — |
| B2 | Local | Fetching only the Confluence pages reports no extract and records none, as before this feature. | — |
| B5, B6, Q2 | Local | A page with a strength line added is refused, naming the line; a page whose header names another commit is refused, naming both commits. Both are listed as content the import cannot read, and the other page is still read. | — |
| B9, B10, Q3 | Local | `import-cite` for F3 prints the group repository, page, pinned revision, fact, `SourceRepository`, commit and both cited files with their lines, the same both times it runs. It refuses F2 (superseded, naming F3), F4 (superseded, nothing replaces it) and F99 (no such fact). | — |
| B11, B12, B22 | Local | The approved catalog passes the check unchanged. An entry with the pasted F3 citation passes. A shortened commit, a missing location list, and the fact fields on a citation of a Confluence page each fail, naming the field. | — |
| B13, B14 | Local, Deployed | Locally, the entry's generated text shows an "Evidence of practice" block naming the `SourceRepository`, file, lines, short commit and fact; the index is at format 1.2.0 and holds the citation with every field; the snapshot builds. Deployed, the latest release's index is at 1.2.0 and the index and snapshot carry the sample's F2 citation, and the sample entry on `main` shows its block. | The contract check itself, which this cloud session cannot run (it needs npx). |
| B17 | Local | A dry-run pull request description for a draft citing F3 and F1 has an "Evidence of practice" section saying the facts did not set the entry's strength, with F3 confirmed and F1 not confirmed. | — |
| B18 | Local | After a re-export moves every commit, an entry citing F1 and F5, which did not change, is reported unchanged with no pull request needed, and nothing in the clone changes. | — |
| B19 | Local | An entry citing F3, superseded in the re-export, shows the cause and reason, F6 with its statement and lines, and the offer to cite it, and nothing changes. | — |
| B20 | Local | An entry citing F4, which nothing replaces, is offered removal or keeping, and nothing changes. | — |
| B21 | Local | An entry citing F9, which no page holds, is reported as one that cannot be checked, naming the page it was expected on. | — |
| B3, B4, B7, B8, B15, B16 | Local | The catalog-import skill says to draw only on facts in force and name skipped superseded facts, to draft nothing from a knowledge gap, to refer to an existing entry rather than duplicate it, to list domains matching the facts' topic first, never to propose or default a strength from a fact, and never to quote an extract page as a mandate. | What an agent actually does with the skill; the walkthroughs cover that with a person. |
| B23 | Local, Deployed | The sample's managed PostgreSQL entry is sample content, so `init-catalog` removes it, and it cites fact F2 of an invented group repository and `SourceRepository`. | — |
| Q1 | Local | The extract reader and `import-cite` import no network or process module and no Git or GitHub helper, so only `import-fetch`'s existing clone touches Git. | — |
| Q4 | Inspection | Only the index format version changes in existing tests (see 05-acceptance in feature.md). | — |

## Feature #60: Division evidence review and rollup

This section summarises, in plain language, every executable acceptance test and quality attribute check for Division evidence review and rollup (feature #60), for the person acting as user to review and approve. The walkthroughs and results are in the User section of [feature.md](../../docs/features/division-evidence-review/feature.md#user-runbook-user-guide-and-acceptance).

- **Local** tests live in `division-evidence-review.acceptance.mjs`. Each makes a temporary clone of the approved catalog and a local `GroupRepository` holding a Confluence page and the code extract fixtures, sometimes with a `confluence-import.json`. They then run the catalog commands as a maintainer's agent does: import-fetch, import-record, import-cite, validate, notice with `--print`, build, index, snapshot, search and propose as a dry run. Nothing reaches GitHub, a division or a `SourceRepository`.
- **Deployed** tests live at the end of `deployed.acceptance.mjs`. They only read the template's latest release and its `main` branch with your own gh sign-in, and `init-catalog` removes them.

| Id | Runs | What it checks | Not checked |
| --- | --- | --- | --- |
| B1, Q2 | Local | Recording the fetched group writes one `ExtractRecord` with the fetched revision, the `SourceRepository` and its commit, the date the extract last changed, facts F1 to F5 with F2 superseded by F3, and no reviews. Recording the same fetch again gives the same bytes. | — |
| B2 | Local | A dry-run propose with `--no-record` writes no record and says so; without it, the record is written from the same fetch. | — |
| B3, B12, B13, Q2, Q3 | Local | With F3 cited, validation succeeds with 0 errors and exactly one evidence warning: 2 facts of the group (F1, F5) are cited by no entry and have no `FactReview`, naming catalog-import. Running it again prints the same. | The required checks on GitHub, shown instead by #78 and #80. |
| B4, B8 | Local | After a re-export supersedes the cited F3, the record keeps both earlier reviews, the entry gets a warning naming F3, the cause, its replacement F6 and import-compare, and F6 awaits review. | — |
| B5, B22, B23 | Local | A record edited by hand to an extract date of 2026-01-01 warns with the date, the age and more than 90 days. With `oldAfterDays: 0` and `listedFactIds: 1` the age warning goes and one id is listed with "and 2 more" and the setting's name. With `oldAfterDays: -3` a warning names the setting and 90 days is used, and `listedFactIds: 0` lists every id. | — |
| B6, B10 | Local | With no evidence, the printed notice has no evidence line. With an entry citing a group the catalog has not recorded, the line counts 1 cited group repository with no extract record. After recording, it has exactly one evidence line with 2 facts awaiting review, ending "None of this blocks the merge." | Posting on a pull request. |
| B7 | Local | A review naming F1 and F99 is refused, naming F99, and nothing is written. F1 is reviewed with a reason; `awaiting` reviews F3 and F5 under the clone's Git user name. The record then holds three reviews, only the first with a reason, and validation shows no evidence warning. | — |
| B9 | Local | A group whose `confluence-import.json` pins a division at a full commit is recorded with that division, the output says "through" it, and the validation warning names it. A pin with commit `main` gives a record with no division and one `warning:` line saying the section has no full commit hash; the command still succeeds. | — |
| B11, B23 | Local | A record edited by hand with an unknown field and a review of "X7" warns about both and still counts the good hand-written review of F1, which the next import-record keeps. A record with schemaVersion 2 warns and is left out of every count. Validation succeeds throughout. | — |
| B14, B15, B16, B17 | Local | An entry citing F3 and F1 shows "Cited by 1 source repository." and its index record, at format 1.3.0, carries 1; the circuit breaker, citing no fact, carries none. After a re-export, citing only the superseded F3 shows "no source repository with a fact in force" and the count 0. | — |
| B18, B20 | Local | Searching "Fare cache" gives the same output with and without the record, apart from the commit names; the snapshot is the same apart from the commit its links name, and carries no count. | — |
| B19 | Local | Each of the three catalog-import skill copies mentions import-record, `--no-record` and `awaiting`, says reviews are recorded when the maintainer asks, and that no count or nudge sets strength. | What an agent actually does with the skill; the walkthrough covers that with a person. |
| B21 | Local | The sample's record is sample content, so `init-catalog` removes it, and it holds at least one review and a fact awaiting review. | — |
| B14, B16, B20 | Deployed | The latest release's index is at 1.3.0, the managed PostgreSQL entry carries a count of 1, every entry citing no fact carries none, and the snapshot carries none. | — |
| B17, B21 | Deployed | On `main`, the managed PostgreSQL entry's evidence block opens with "Cited by 1 source repository.", and the sample's record has F1 in it and a review of F3. | — |
| Q1 | Local | The evidence logic, both rules and the record reader import no network or process module and no Git or GitHub helper; import-record imports no network module or GitHub helper. | — |
| Q4 | Inspection | Only the index format version changes in existing tests, plus the agreed count line and one added test (see the results in feature.md). | — |
| Q5 | Local (`npm test`) | The toolkit's timing test: 100 records of 1,000 facts each add at most two seconds to validation. | — |
