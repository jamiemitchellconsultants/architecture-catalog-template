---
feature: 1
slug: shared-architecture-catalog
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Shared architecture catalog acceptance

This file holds a scripted walkthrough for every behaviour and an acceptance check for every quality attribute in [02-behaviours.md](02-behaviours.md), with a place to record each result. The person acting as user follows each walkthrough step by step and says pass or fail for every step. Each behaviour also has an executable acceptance test that automates the same scenario. The results are recorded at the end of this file, for both environments.

## Environments

| Environment | What it is | Set up as |
| --- | --- | --- |
| **Local build** | A clone of the catalog's repository on a laptop, with Node.js 24, and the search reading an index built on the laptop | [Local setup](#local-setup) |
| **Deployed** | The deployed environment named in [the runbook](05-runbook.md#environments): the catalog's repository on GitHub, `jamiemitchellconsultants/architecture-catalog`, its `main` branch, its pull request checks and its latest `index-<short commit>` release | [Deployed setup](#deployed-setup) |

Run every walkthrough in the local build first, then in the deployed environment. Where a step differs between them, the walkthrough says so with **Local:** and **Deployed:**.

### Local setup

Do this once, from a clone of the catalog's repository, on a Mac or in Git Bash on Windows.

1. Install and sign in:

   ```bash
   npm ci
   ```

   ```bash
   gh auth login
   ```

2. Make a scratch branch, which is never pushed:

   ```bash
   git switch -c acceptance/local origin/main
   ```

3. Fetch the search model once:

   ```bash
   node scripts/catalog.mjs model-fetch --dir .cache/model
   ```

4. When a walkthrough asks for a [sample entry](#appendix-a-sample-entries), copy it into `catalog/` with the fixtures script, for example:

   ```bash
   node scripts/acceptance/fixtures.mjs copy aws-batch
   ```

   `copy --all` copies every sample entry, and `list` lists them.

Four steps recur in the local walkthroughs:

- **Check** means run the validation rules against the approved catalog:

  ```bash
  node scripts/catalog.mjs validate --only rules --base origin/main
  ```

- **Build a local index** means commit what is in `catalog/` to the scratch branch, then build an index from that commit:

  ```bash
  git add catalog && git commit -m "acceptance"
  ```

  ```bash
  node scripts/catalog.mjs index --revision HEAD --repository jamiemitchellconsultants/architecture-catalog --embedder bge-small-en-v1.5-q8 --model-dir .cache/model --out dist/semantic-index.json
  ```

- **Search locally** means search that index:

  ```bash
  node scripts/catalog.mjs search --index dist/semantic-index.json --model-dir .cache/model "<query>"
  ```

- **Reset** means throw away the walkthrough's changes, so that the next walkthrough starts from the approved catalog:

  ```bash
  git reset --hard origin/main && git clean -fd catalog/
  ```

### Deployed setup

- **Open a test pull request** means push the walkthrough's changes on a new branch named `acceptance/<behaviour id>` and open a draft pull request against `main`, without `propose`, because `propose` refuses to push a change that fails validation:

  ```bash
  git switch -c acceptance/<behaviour id> origin/main
  ```

  Make the walkthrough's change, then:

  ```bash
  git add catalog && git commit -m "acceptance: <behaviour id>" && git push -u origin acceptance/<behaviour id>
  ```

  ```bash
  gh api repos/jamiemitchellconsultants/architecture-catalog/pulls -f title="Acceptance: <behaviour id>" -f head=acceptance/<behaviour id> -f base=main -F draft=true --jq .html_url
  ```

- **Close the test pull request** means close it without merging and delete its branch:

  ```bash
  gh api -X PATCH repos/jamiemitchellconsultants/architecture-catalog/pulls/<number> -f state=closed --jq .state
  ```

  ```bash
  git push origin --delete acceptance/<behaviour id>
  ```

- **The acceptance seed.** Some behaviours can only be seen after a merge, and an approved entry cannot be deleted afterwards (B9). For these, the deployed walkthroughs use real entries that the compliance team and the maintainers want in the catalog anyway, merged by an ordinary reviewed pull request. [Appendix B](#appendix-b-what-the-acceptance-seed-needs) lists what that seed needs to contain. The [sample entries](#appendix-a-sample-entries) show its shape, but must not be merged as they stand unless the compliance team adopts them.

## Behaviour walkthroughs

### Outcome 1: reduce the compliance burden on application developers

#### B1: An entry states its guidance in one place

1. Copy the sample entry `aws-batch` into `catalog/technologies/` and run `node scripts/catalog.mjs build`. **Deployed:** open the seed's positive technology choice on `main` in the GitHub web view instead, and skip to step 3.
   - Expected: `build` reports that it updated `catalog/technologies/aws-batch.md`.
2. **Local:** push the scratch branch's commit to a test pull request (B1) and open the file from the pull request's "Files changed" tab, choosing "View file".
   - Expected: the file opens in the GitHub web view.
3. Read the table at the top of the file.
   - Expected: it shows the id, kind, title, strength, owner, domains and the applicability tag `workload-type: batch` as text.
4. Read on down the same file.
   - Expected: "Who to ask", "Description", "Agent considerations", "When to use" and "When not to use" follow, with no need to open another document.
5. Reset, and close the test pull request.

#### B2: Merging is approval

1. Open a test pull request (B2) that adds the sample entry `aws-batch`, after running `node scripts/catalog.mjs build`. **Local:** skip this step and step 2, and start at step 3.
   - Expected: the pull request is open and its checks run.
2. Search for "run nightly bulk processing jobs on managed compute" with `node scripts/catalog.mjs search`.
   - Expected: AWS Batch is not among the results, and the revision named is the latest release's, which does not contain the pull request.
3. **Local:** build a local index from the scratch branch without the sample entry, and search it for the same words.
   - Expected: AWS Batch is not among the results.
4. **Local:** add the sample entry, commit it, build a local index again, and search again. **Deployed:** once the seed's positive technology choice has merged after an approving review, wait for its `publish-index` run to finish, then search for words describing it.
   - Expected: the entry is now among the results, and the revision named is the merge's. No approval field was set anywhere.
5. Reset, and close the test pull request.

#### B48: A negative entry needs only a short reason

1. Copy the sample entry `plain-ftp` into `catalog/technologies/`. **Deployed:** open a test pull request (B48) that adds it.
   - Expected: the file holds only id, kind, title, strength, a domain and a one-sentence reason.
2. Check. **Deployed:** read the `catalog-validation` check.
   - Expected: `0 errors`; the check passes.
3. Delete the `title` line and the "Reason" section, then check again. **Deployed:** push the change.
   - Expected: the check fails with one finding for `title` and one for "Reason", each naming `catalog/technologies/plain-ftp.md` and saying what is expected.
4. Reset, and close the test pull request.

#### B49: A positive entry needs a description and agent considerations

1. Copy the sample entry `aws-batch` into `catalog/technologies/` and check. **Deployed:** open a test pull request (B49) with it.
   - Expected: `0 errors`.
2. Delete the "Agent considerations" section and check again. **Deployed:** push the change.
   - Expected: the check fails, naming `catalog/technologies/aws-batch.md` and `Agent considerations`, and saying it needs at least one bullet that an agentic tool working on a developer's behalf can consume.
3. Put "Agent considerations" back, delete the "Description" section, and check again.
   - Expected: the check fails, naming the file and "Description".
4. Put "Description" back, and delete "When to use" and "When not to use". Check again.
   - Expected: `0 errors`: those sections are optional.
5. Reset, and close the test pull request.

#### B50: Agent considerations are in the index

1. **Local:** copy the sample entry `aws-batch`, which has three agent considerations, and build a local index. **Deployed:** download the latest release's `semantic-index.json` after the seed has merged:

   ```bash
   gh release download --repo jamiemitchellconsultants/architecture-catalog --pattern semantic-index.json --dir dist --clobber
   ```

   - Expected: `dist/semantic-index.json` exists.
2. Print the entry's agent considerations:

   ```bash
   node -e "const i=require('./dist/semantic-index.json');console.log(i.records.find(r=>r.id==='aws-batch').agentConsiderations)"
   ```

   **Deployed:** use the seed entry's id.
   - Expected: a list of three separate items, matching the entry's three bullets.
3. Reset.

#### B51: Reviewers are told to reject thin positive entries

1. Copy the sample entry `aws-batch` and print the reviewer notice:

   ```bash
   node scripts/catalog.mjs notice --base origin/main --print
   ```

   **Deployed:** open a test pull request (B51) with it, and wait for the `catalog-reviewer-notice` job.
   - Expected: the notice lists AWS Batch with its strength and tells the reviewer to reject it if they judge its description or agent considerations too short to act on, or if it does not say enough to judge whether and where its guidance applies. It says that the decision is the reviewer's, and that validation does not measure length.
2. **Deployed:** change the entry's strength to `Discouraged`, replace its "Description" and "Agent considerations" with a one-line "Reason", and push.
   - Expected: the same comment is updated to say that no reviewer notice applies. There is still only one notice comment.
3. Reset, and close the test pull request.

#### B4: Controlled values are validated

1. Copy the sample entry `aws-batch`. Change `strength` to "Recommended", `category` to "Database", and the tag's `value` to `overnight`. Check. **Deployed:** open a test pull request (B4).
   - Expected: three findings, each naming `catalog/technologies/aws-batch.md` and the field (`strength`, `category`, `applicability`), and listing the allowed values: `Preferred, Permitted, Discouraged, Prohibited`; `SaasApplication, TechnicalTooling, PlatformService, SoftwareComponent`; and `online, batch`.
2. Reset, and close the test pull request.

#### B5: A vocabulary change and the entries using it are validated together

1. Add a dimension to `catalog/applicability-vocabulary.yml`:

   ```yaml
     data-classification:
       description: How sensitive the data is.
       values:
         - restricted
   ```

2. Copy the sample entry `aws-batch` and add a second tag to it, `dimension: data-classification`, `value: restricted`. Check. **Deployed:** open a test pull request (B5) with both changes.
   - Expected: `0 errors`; the check passes.
3. Reset, and close the test pull request.

#### B6: A vocabulary value in use cannot be removed

1. Copy the sample entry `aws-batch`, which uses `workload-type: batch`, and remove `batch` from `catalog/applicability-vocabulary.yml`. Check. **Deployed:** open a test pull request (B6).
   - Expected: the check fails, and the finding on `catalog/applicability-vocabulary.yml` names `catalog/technologies/aws-batch.md` as still using `workload-type: batch`.
2. Reset, and close the test pull request.

#### B7: A valid pull request passes

1. Copy every [sample entry](#appendix-a-sample-entries), run `node scripts/catalog.mjs build`, and run `node scripts/catalog.mjs validate --base origin/main`. **Deployed:** open a test pull request (B7) with them.
   - Expected: `Validation rules: 0 errors` and `Generated text: in step with the catalog`. **Deployed:** `catalog-validation`, `catalog-generated-text` and `catalog-secret-scan` all pass.
2. Reset, and close the test pull request.

#### B8: Entry ids are unique and stable

1. Copy the sample entry `aws-batch` to `catalog/technologies/circuit-breaker.md` and change its `id` to `circuit-breaker`. Check. **Deployed:** open a test pull request (B8).
   - Expected: the check fails, naming `catalog/technologies/circuit-breaker.md` and saying the id is already used by `catalog/patterns/circuit-breaker.md`.
2. Reset. Rename `catalog/patterns/circuit-breaker.md` to `catalog/patterns/breaker.md` with `git mv`, change its `id` to `breaker`, and check. **Deployed:** push this change in place of the first.
   - Expected: the check fails, saying the id of an approved entry cannot change, and naming the old id `circuit-breaker` and the new id `breaker`.
3. Reset, and close the test pull request.

#### B9: Approved entries are not deleted in the initial release

1. Delete `catalog/patterns/circuit-breaker.md` and check. **Deployed:** open a test pull request (B9).
   - Expected: the check fails, saying the approved entry `circuit-breaker` cannot be deleted because retiring entries is not supported in the initial release, and that its guidance is withdrawn by changing its strength and kept for reference.
2. Reset, and close the test pull request.

#### B10: References between entries resolve

1. Copy the sample entries `aws-batch`, `managed-file-transfer`, `plain-ftp` and `scheduled-batch-ingest`, and check.
   - Expected: `0 errors`.
2. In `scheduled-batch-ingest`, change the link `../technologies/aws-batch.md` to `../technologies/aws-lambda.md`, and check. **Deployed:** open a test pull request (B10) with the changed set.
   - Expected: the check fails, naming `catalog/patterns/scheduled-batch-ingest.md` and the missing id `aws-lambda`.
3. Reset. Copy `aws-batch` and change its domain to `payments`. Check.
   - Expected: the check fails, naming the entry and the missing domain `payments`.
4. Reset, and close the test pull request.

#### B11: Anyone who can read the catalog's repository can read the catalog

1. **Deployed only.** Ask a colleague who has read access to the catalog's repository, and no catalog-specific role, to open `catalog/patterns/circuit-breaker.md` on `main` in the GitHub web view.
   - Expected: they can read it without asking for any further access.
2. Ask them to follow [Searching the catalog](05-user-guide.md#searching-the-catalog) and run a search.
   - Expected: the search downloads the latest index with their own sign-in and shows results.
3. Ask them to download the latest index with `gh release download --repo jamiemitchellconsultants/architecture-catalog --pattern semantic-index.json`.
   - Expected: the download succeeds.
4. **Local:** record "not applicable": read access is a property of the deployed repository.

#### B39: An entry says who can answer for it

1. In `catalog/domains/integration.md`, add `authority: Integration design authority`, `contactRoute: integration-design-authority channel` and `lastConfirmed:` with today's date. Run `node scripts/catalog.mjs build`. **Deployed:** use the first domain the compliance team gives an authority, once that change has merged.
   - Expected: `build` updates every entry in the Integration domain.
2. Open `catalog/patterns/circuit-breaker.md`.
   - Expected: "Who to ask" shows `Integration: Integration design authority, through integration-design-authority channel`.
3. **Local:** build a local index and search locally for "stop one slow downstream service from taking my whole app down". **Deployed:** search the latest index.
   - Expected: the Circuit breaker result's "Who to ask" line shows the domain, its authority and its contact route.
4. Reset.

#### B45: Guidance domains are validated, and may have no authority yet

1. Copy the sample entry `aws-batch` and change its domain to `payments`. Check. **Deployed:** open a test pull request (B45) and push each change below to it in turn.
   - Expected: the check fails, naming the file and the domain `payments`, and saying that there is no such domain.
2. Reset. In `catalog/domains/integration.md`, add an `authority` line with no `contactRoute`. Check.
   - Expected: the check fails, naming `catalog/domains/integration.md` and saying that a domain naming an authority needs a contact route.
3. Reset. Delete `catalog/domains/integration.md`. Check.
   - Expected: the check fails, saying that the domain `integration` was removed but is still named by `catalog/patterns/circuit-breaker.md`.
4. Reset. Add `catalog/domains/payments.md` with only `id: payments`, `name: Payments` and a `description`. Check.
   - Expected: `0 errors`: a domain with no authority is valid.
5. Reset, and close the test pull request.

#### B46: A domain with no authority points to the catalog

1. Open `catalog/patterns/circuit-breaker.md`, whose domain Integration has no authority.
   - Expected: "Who to ask" says no authority is assigned yet for Integration, and gives the catalog's contact route, "Raise an issue in the architecture-catalog repository", as the first place to ask.
2. Search for "stop one slow downstream service from taking my whole app down". **Local:** search locally.
   - Expected: the result shows the same: no authority assigned yet, and the catalog's contact route.
3. Search for "who owns decisions about APIs and messaging between applications".
   - Expected: the Integration domain is a result, and it shows no authority assigned yet and the catalog's contact route.

#### B47: Gaps in authority are visible

1. Open `catalog/domains/README.md`. **Deployed:** open it on `main` in the GitHub web view.
   - Expected: a section "Domains with no authority yet" lists each such domain with the number of entries it holds, for example Integration with 1 entry and Identity and access with 0.
2. **Local:** copy the sample entries, run `node scripts/catalog.mjs build`, and open it again.
   - Expected: Integration's count rises to match the entries that name it.
3. Reset.

#### B43: The guidance domains can be read as one directory

1. Open `catalog/domains/README.md` on `main` in the GitHub web view.
   - Expected: one table lists every domain in `catalog/domains/`, each with its description, and either its authority and contact route, or "No authority assigned yet" and a pointer to the catalog's contact route.

#### B44: A stale authority is flagged

1. In `catalog/domains/integration.md`, add `authority: Integration design authority`, `contactRoute: integration-design-authority channel` and `lastConfirmed: 2025-01-15`. Run `node scripts/catalog.mjs build`, then check. **Deployed:** open a test pull request (B44).
   - Expected: `0 errors, 1 warning`. The warning names the domain `integration` and the date 2025-01-15. The command exits 0. **Deployed:** `catalog-validation` passes with a warning annotation.
2. Remove the `lastConfirmed` line, run `build`, and check again.
   - Expected: no warning.
3. Reset, and close the test pull request.

### Outcome 2: reduce the support footprint by making preferred choices easy to find and reuse

#### B12: An index is published after each merge

1. **Local:** copy every sample entry, build a local index, and note the commit `git rev-parse HEAD`. **Deployed:** after the seed's pull request merges, note its merge commit, then run [health checks](05-runbook.md#health-checks) 1 and 2.
   - Expected: **Local:** the index command reports 8 entries and 2 domains at that revision. **Deployed:** a `publish-index` run on the merge commit succeeds, and the latest release is `index-<first seven characters of the merge commit>`.
2. Print the index's revision and its records:

   ```bash
   node -e "const i=require('./dist/semantic-index.json');console.log(i.catalogRevision);console.log(i.records.map(r=>r.key).join('\n'))"
   ```

   **Deployed:** download the release's `semantic-index.json` first, as in B50.
   - Expected: the revision is the commit noted. There is one record for every file in `catalog/patterns/`, `catalog/technologies/` and `catalog/domains/` (except the directory's README) at that commit, and none for any open pull request's entries.
3. Reset.

#### B13: A failed publication keeps the last good index

1. **Deployed only.** List the recent `publish-index` runs on `main`, as in [health check 1](05-runbook.md#health-checks).
   - Expected: if any run failed, the release for that commit is not latest; the latest release is the newest commit whose run succeeded.
2. For a failed run followed by a successful one, download the later release's index.
   - Expected: it names the later commit and includes the failed commit's changes.
3. If no publication has failed, record "not observed in the deployed environment" and rely on the executable test.
4. **Local:** record "not applicable": publication runs only on GitHub.

#### B14: Search works in the developer's own words

1. Search for "stop one slow downstream service from taking my whole app down". **Local:** search locally, after building a local index of `main`.
   - Expected: Circuit breaker is among the first five results.

#### B15: Results say what they are and which revision they come from

1. Search for "stop one slow downstream service from taking my whole app down".
   - Expected: the first line states the catalog revision searched (and, deployed, the release). Each result shows its title, kind, strength in words, id, a one-line summary, "Who to ask" with the domain and its authority and contact route, or the catalog's contact route, and a link to the entry's file at that revision.
2. Open the result's link.
   - Expected: it opens the entry's file at that revision on GitHub.

#### B16: An unreachable index is not reported as "no matches"

1. Search with the network blocked, on a Mac:

   ```bash
   HTTPS_PROXY=http://127.0.0.1:9 node scripts/catalog.mjs search "stop one slow downstream service from taking my whole app down"
   ```

   On Windows, in PowerShell, set `$env:HTTPS_PROXY = "http://127.0.0.1:9"` first, and remove it afterwards with `Remove-Item Env:HTTPS_PROXY`.
   - Expected: `Could not fetch the latest catalog index`, with the reason, then `No results are shown.` It does not say that nothing matched. The command exits 1.
2. Search again without the blocked network.
   - Expected: results are shown.

#### B17: No good match is stated plainly

1. Search for "can I use a low-code workflow SaaS for our crew rostering approvals". **Local:** search locally. **Deployed:** search for "how do we print boarding passes at the gate" instead: the template publishes the `SampleCatalog` (feature #13), on which the first question scores just above the relevance threshold.
   - Expected: "No catalog entry matched closely enough", the catalog revision searched, and a suggestion to describe the need differently.

#### B41: With no matching entry, search names who to ask

1. Search for "can I use a low-code workflow SaaS for our crew rostering approvals". **Deployed:** search for "how do we print boarding passes at the gate" instead: the template publishes the `SampleCatalog` (feature #13), on which the first question scores just above the relevance threshold.
   - Expected: as well as B17's message, a list "Closest guidance domains to ask" names one to three domains, each with its authority and contact route, or, as now, that no authority is assigned and the catalog's contact route.

#### B42: A developer can search for who has authority

1. Search for "who decides whether we can use a new identity provider".
   - Expected: "Domain: Identity and access" is among the first five results, shown as a domain, with its authority and contact route, or that no authority is assigned and the catalog's contact route.

#### B18: Search can be narrowed by strength and applicability

1. **Local:** copy every sample entry and build a local index. **Deployed:** use the seed.
2. Search with filters:

   ```bash
   node scripts/catalog.mjs search --strength Preferred --tag workload-type:batch "schedule nightly data loads"
   ```

   **Local:** add `--index dist/semantic-index.json --model-dir .cache/model`.
   - Expected: the output states the filters, and only entries with strength `Preferred` and the tag `workload-type: batch` are listed, such as AWS Batch. No domain is listed.
3. Search "send files to a partner" with `--strength Prohibited`.
   - Expected: only `Prohibited` entries are listed, such as Plain FTP.
4. Reset.

#### B19: Any consumer can read the index without the catalog knowing it

1. In an empty folder outside the catalog's clone, download the latest release's index, format description and schema:

   ```bash
   gh release download --repo jamiemitchellconsultants/architecture-catalog --pattern semantic-index.json --pattern semantic-index-format.md --pattern semantic-index.v1.schema.json
   ```

   **Local:** build a local index, then copy it and the clone's `docs/semantic-index-format.md` and `schemas/semantic-index.v1.schema.json` into an empty folder outside the clone, and work there. Inside the clone, `npx` finds the clone's own `ajv-formats` and does not install its own, and the next step fails with "Cannot find module 'ajv-formats'".
   - Expected: the three files are downloaded, or copied.
2. Validate the index against the schema with a general JSON Schema tool, not this repository's code:

   ```bash
   npx --yes -p ajv-cli@5 -p ajv-formats ajv validate --spec=draft2020 -c ajv-formats -s semantic-index.v1.schema.json -d semantic-index.json
   ```

   - Expected: `semantic-index.json valid`. A "strict mode: use allowUnionTypes" line before it is a warning about `confluenceVersion`, which may be a whole number or a string, and is expected.
3. Read `semantic-index-format.md`, and compare it with the index's top-level fields and one entry record.
   - Expected: the index states `formatVersion` and `catalogRevision`, and every field the description lists is present.
4. Read the "Versioning" section of `semantic-index-format.md`.
   - Expected: it says that a change that would break an existing reader raises the major version.

#### B20: A standalone technology choice is searchable

1. Copy the sample entry `hosted-status-page`, a `SaasApplication` that no pattern includes. Check, then build a local index. **Deployed:** use the seed's standalone SaaS application, after it merges.
   - Expected: `0 errors`; the index includes it.
2. Search for "status page for customers during an outage".
   - Expected: Hosted status page is among the results, shown in the same way as a pattern.
3. Reset.

### Outcome 3: improve reliability through reuse of established patterns and preferred choices

#### B21: Patterns and choices show how they connect

1. Copy the sample entries `aws-batch`, `managed-file-transfer`, `plain-ftp` and `scheduled-batch-ingest`. **Deployed:** use the seed's pattern that includes two technology choices.
2. Open `catalog/patterns/scheduled-batch-ingest.md` in the GitHub web view (**Local:** through a test pull request, as in B1).
   - Expected: "Included technology choices" lists AWS Batch and Managed file transfer, and "Related patterns" lists Circuit breaker, each a link that opens that entry's file.
3. Build a local index and print the technology choice's record:

   ```bash
   node -e "const i=require('./dist/semantic-index.json');console.log(i.records.find(r=>r.id==='aws-batch').includedBy)"
   ```

   - Expected: `[ 'scheduled-batch-ingest' ]`.
4. Reset, and close any test pull request.

#### B37: Discouraged and prohibited entries need no alternative

1. Copy the sample entry `plain-ftp` on its own. Check. **Deployed:** use the seed's prohibited entry.
   - Expected: `0 errors`; no alternative is asked for.
2. Build a local index and search for "send files to a partner".
   - Expected: Plain FTP is among the results, with "strength: Prohibited" in words.
3. Reset.

#### B38: A later entry records that it is an alternative

1. Copy the sample entry `plain-ftp`, run `node scripts/catalog.mjs build` to fill in its generated text, and commit it. Then copy `managed-file-transfer`, which lists Plain FTP under "Alternative to". **Deployed:** use the seed's later entry that records it is an alternative to an earlier prohibited one, merged in a separate pull request.
2. Run `git diff --stat HEAD -- catalog/technologies/plain-ftp.md`.
   - Expected: no change: the older entry's file was not touched.
3. Build a local index and print both records:

   ```bash
   node -e "const i=require('./dist/semantic-index.json');for(const id of ['plain-ftp','managed-file-transfer']){const r=i.records.find(r=>r.id===id);console.log(id,JSON.stringify({alternatives:r.alternatives,alternativeTo:r.alternativeTo}))}"
   ```

   - Expected: `plain-ftp` lists `managed-file-transfer` with strength `Preferred` as an alternative, and `managed-file-transfer` names `plain-ftp` as the entry it is an alternative to. Neither says it supersedes the other.
4. Search for "send files to a partner".
   - Expected: the Plain FTP result shows "Recorded alternatives: managed-file-transfer (Preferred)".
5. Reset.

#### B23: Search favours stronger guidance when matches are close

1. Copy the sample entry `fail-fast-breaker`, a `Permitted` pattern described almost exactly as Circuit breaker, which is `Preferred`. Build a local index. **Deployed:** use the seed's pair, if it has one; otherwise record "not observed in the deployed environment".
2. See the raw scores:

   ```bash
   node scripts/catalog.mjs similar --index dist/semantic-index.json --model-dir .cache/model --text "stop one slow downstream service from taking my whole app down"
   ```

   - Expected: the two entries' scores differ by no more than the tie margin in `catalog/search.yml` (0.02).
3. Search locally for the same words.
   - Expected: Circuit breaker (`Preferred`) is listed before Fail-fast breaker (`Permitted`), even where `similar` lists the `Permitted` one first.
4. Reset.

#### B24: Guidance is withdrawn by changing its strength

1. Change `strength` in `catalog/patterns/circuit-breaker.md` to `Discouraged`, add a "Reason" section with one sentence, commit, and build a local index. **Deployed:** use the first real strength change the compliance team makes; until one has merged, record "not observed in the deployed environment".
   - Expected: the index command succeeds.
2. Print the record's strength.
   - Expected: `Discouraged`.
3. Run `git log -p --follow -- catalog/patterns/circuit-breaker.md`.
   - Expected: the history shows the earlier strength, `Preferred`.
4. Reset.

#### B59: An entry's sources can be read from the entry and from the index

1. Copy the sample entry `crew-roster-feed`, which cites a path of a `GroupRepository` with its original Confluence page, and an external reference. **Deployed:** use the first entry drawn from a group repository (B52), once it has merged.
2. Open the entry's file in the GitHub web view (**Local:** through a test pull request, as in B1).
   - Expected: the `sources` in the table show the repository, path, revision, Confluence page id and version, and the external title and address, in full.
3. Build a local index and print the record's sources:

   ```bash
   node -e "const i=require('./dist/semantic-index.json');console.log(JSON.stringify(i.records.find(r=>r.id==='crew-roster-feed').sources,null,2))"
   ```

   - Expected: the same citations, with the same values.
4. Find every entry that drew on that repository, from the catalog and from the index:

   ```bash
   git grep -l "repository: example-org/crew-systems-knowledge" -- catalog/
   ```

   ```bash
   node -e "const i=require('./dist/semantic-index.json');console.log(i.records.filter(r=>(r.sources||[]).some(s=>s.repository==='example-org/crew-systems-knowledge')).map(r=>r.id))"
   ```

   - Expected: both list `crew-roster-feed`. Nothing flags or judges the source.
5. Reset, and close any test pull request.

### Outcome 4: make it quicker for maintainers to turn a broad description into a well-structured entry

#### B25: Each kind of entry has a template

1. Run `node scripts/catalog.mjs new --kind technology --id event-streaming --title "Event streaming"`.
   - Expected: `Created catalog/technologies/event-streaming.md`.
2. Open the file.
   - Expected: each section's guidance line says whether it is required for every entry, required for a `Preferred` or `Permitted` entry, required for a `Discouraged` or `Prohibited` entry, or optional, and what to write.
3. Check without changing anything. **Deployed:** open a test pull request (B25) with the untouched copy.
   - Expected: the check fails, listing each section that still holds guidance text and each field that still holds a placeholder, required and optional alike.
4. Repeat steps 1 and 3 with `--kind pattern --id event-sourcing --title "Event sourcing"`.
   - Expected: the same, for the pattern template's sections.
5. Reset, and close the test pull request.

#### B26: Every contribution route shares one review path

1. **Deployed:** for each pull request opened by the B7, B31 and B52 walkthroughs, one per `ContributionRoute`, open its checks.
   - Expected: each ran the same `catalog-validation`, `catalog-generated-text` and `catalog-secret-scan` checks, marked "Required".
2. Look at the merge box of a pull request whose checks pass but that has no approving review.
   - Expected: it cannot be merged until an approver named for `/catalog/` in `.github/CODEOWNERS` approves it.
3. Run `node scripts/catalog.mjs required-checks`.
   - Expected: `Every catalog check is required on main`.
4. **Local:** record "not applicable": review and merge happen only on GitHub.

#### B27: Maintainers can validate before pushing

1. Copy the sample entry `aws-batch`, change its `strength` to "Recommended", and run the full local validation:

   ```bash
   node scripts/catalog.mjs validate --base origin/main
   ```

   - Expected: three headings: "Validation rules" with one error for `strength`, "Generated text" saying it is out of step, and "Secret scan" with its result, or saying it was skipped because gitleaks is not installed.
2. **Deployed:** open a test pull request (B27) with the same change.
   - Expected: `catalog-validation` fails with the same finding, `catalog-generated-text` fails, and `catalog-secret-scan` gives the same result as the local scan, if one ran.
3. Reset, and close the test pull request.

#### B28: The authoring skill structures a broad description

1. Open your agent tool in the catalog's clone and say: "Use the catalog-author skill. We use retries with exponential backoff and jitter for calls to partner APIs, so a partner that is briefly overloaded is not hammered, and we want teams to do the same."
   - Expected: the skill proposes the kind `ArchitecturePattern`, an id such as `retry-with-backoff`, and a title, and asks you to confirm them.
2. Confirm.
   - Expected: it asks you for the strength and the guidance domain, offering the domains in `catalog/domains/README.md`. It does not choose them itself.
3. Answer `Preferred` and Integration.
   - Expected: it creates the entry from the template, fills in "Description" from your words, and proposes "Agent considerations" bullets for you to confirm or change.
4. Leave the draft open for B29 to B31.

#### B29: A structured draft cites what it drew on

1. Continuing from B28, look at the draft's `sources`.
   - Expected: a citation, with a title and an `https://` address, for each well-known pattern or published pattern catalog it drew on.
2. Run `node scripts/catalog.mjs check-urls --entry catalog/patterns/<id>.md`.
   - Expected: every address responds.
3. When the pull request is opened (B31), read its description.
   - Expected: it lists the same citations for the reviewer.

#### B30: A structured draft relates to what the catalog already holds

1. Start a new draft with the skill: "Add a pattern: for calls to partner APIs, we combine a circuit breaker with the Polly resilience library and a bulkhead per partner."
   - Expected: the draft links Circuit breaker by its id under "Related patterns", and names Polly and bulkhead only as cited external references.
2. Look at what the skill tells you.
   - Expected: it lists Polly and bulkhead as candidate future entries.
3. **Local:** copy the sample entry `plain-ftp`, run `node scripts/catalog.mjs build` to fill in its generated "Who to ask" block, and commit it. Then start a draft: "Add a technology: SFTP through AWS Transfer Family replaces plain FTP for partner file exchange."
   - Expected: the draft lists Plain FTP under "Alternative to", and the Plain FTP file is unchanged.
4. Abandon both drafts.

#### B31: The maintainer confirms before anything is saved

1. Continuing from B28, ask the skill to show the draft, then say you abandon it.
   - Expected: nothing is pushed. `git ls-remote --heads origin "catalog/*"` lists no branch for it, and `git status` shows its files removed.
2. Run B28 again, and this time accept the draft.
   - Expected: the skill runs `propose`, which creates the branch `catalog/add-<id>`, runs the validation rules and, only when they pass, pushes and opens a pull request, and the skill gives you its address. **Local:** run `propose` with `--dry-run` instead, which validates and prints the description, and pushes nothing.
3. **Deployed:** close the pull request without merging, unless the compliance team wants the entry, and delete its branch.

#### B32: The authoring skill spots a likely duplicate

1. Start a draft with the skill, describing exactly what Circuit breaker's description says: "A circuit breaker stops an application calling a remote service that keeps failing or timing out. After a set number of failures the breaker opens and calls fail at once, so one slow or broken downstream service cannot take the whole application down."
   - Expected: the skill names `circuit-breaker` as a likely duplicate and offers to draft a change to it instead.
2. Choose the change.
   - Expected: the draft edits `catalog/patterns/circuit-breaker.md` and keeps the id `circuit-breaker`. No new entry file is made, and the branch would be `catalog/change-circuit-breaker`.
3. Abandon the draft.

#### B52: A group repository is imported as drafts

1. **Local:** create the sample group repository in [Appendix C](#appendix-c-a-sample-group-repository). **Deployed:** use a real `GroupRepository` that you can read; finding one is issue #41. Until one is found, record "blocked by #41".
2. Open your agent tool in the catalog's clone and say: "Use the catalog-import skill on `<the repository>`. Take any architecture or tooling information."
   - Expected: the skill runs `import-fetch`, which prints the folder it fetched into, outside the catalog's clone, the one revision it pinned, and the content it cannot read.
3. Watch what it reads and what it asks.
   - Expected: it reads only that folder, contacts no Confluence site, and asks for no Confluence credential. It proposes a split of what it found, such as a draft for the roster change events, and asks you to confirm.
4. Confirm the split.
   - Expected: for each draft, it asks for the strength and the guidance domain, and cites the repository, the path and the pinned revision, with the Confluence page id and version that the page's frontmatter records.
5. Leave the drafts open for B54, B57 and B58.

#### B53: A repository that cannot be used is reported, not guessed at

1. Ask the import skill to import a repository that does not exist, such as `example-org/no-such-repository`.
   - Expected: it says that the repository does not exist or that you cannot read it, drafts nothing and pushes nothing.
2. Ask it to import the sample group repository at revision `v9`.
   - Expected: it says that revision `v9` does not exist, drafts nothing and pushes nothing.
3. Ask it to import the sample group repository with the paths `pages/roster-integration.md` and `pages/missing.md`.
   - Expected: it reports `pages/missing.md` as missing and carries on with `pages/roster-integration.md`.
4. Make a repository with only a `README.md` that says "Holiday rota", and ask it to import that.
   - Expected: it says it found no architecture or tooling information, drafts nothing and pushes nothing.

#### B54: A repository's evidence is linked to what the catalog already holds

1. **Local:** copy the sample entry `managed-file-transfer`, commit it, and import the sample group repository, whose page also describes AWS Transfer Family.
   - Note: the commit that adds `managed-file-transfer` is ahead of `origin/main`, so a later `propose --dry-run` in the same clone lists it, and any other entry that commit adds, alongside the import's draft.
   - Expected: the skill does not draft a new entry for it. It refers to `managed-file-transfer` by its id, lists what the page says that the entry does not, and offers to add the repository as a further source.
2. Decline the offer.
   - Expected: no change to `managed-file-transfer` is drafted.
3. Run the import again and accept the offer.
   - Expected: it drafts a change to `managed-file-transfer`, keeping its id, and shows each difference before changing anything.

#### B55: Re-importing changed content proposes a change, not a new entry

1. **Local:** after B52 has drafted an entry from `pages/roster-integration.md`, commit the draft. Edit one sentence of the entry by hand and commit that too.
2. In the sample group repository, change `pages/roster-integration.md` as [Appendix C](#appendix-c-a-sample-group-repository) describes, and commit.
3. Run the import skill on the repository again.
   - Expected: it runs `import-compare`, which reports the cited path as changed. The skill drafts a change to the same entry, with the same id, updates the citation's revision to the new one, and shows each difference: what changed in the page, beside the entry's current text, including your hand edit. Nothing is overwritten until you choose it.

#### B56: Re-importing unchanged content does nothing

1. **Local:** after B52 has drafted an entry from `pages/roster-integration.md`, commit the draft. In the sample group repository, change only `pages/meeting-notes.md`, and commit.
2. Run the import skill on the repository again.
   - Expected: it reports that the cited content has not changed since it was cited, even though the repository's revision has, and opens no pull request.

#### B57: The maintainer confirms who can read a draft taken from a group repository

1. Continuing from B52, accept a draft.
   - Expected: before proposing, the skill tells you that, once merged, anyone with read access to the catalog's repository can read the entry, while the repository's owner team decides who may read its content, and asks you to confirm in your own words that the owner team allows this.
2. Confirm in your own words.
   - Expected: **Deployed:** the pull request description holds the publication statement and your words. **Local:** `propose --dry-run` prints them in the description.
3. **Deployed:** open the pull request's reviewer notice.
   - Expected: it lists the entry and its repository, states who can read it once merged, and says the description records the confirmation.
4. Run the walkthrough again, and say you cannot confirm.
   - Expected: you can still propose, and the reviewer notice says that the description does not record the confirmation and leaves the decision to the reviewer.

#### B58: A draft says what the import could not read

1. Continuing from B52, look at what `import-fetch` printed.
   - Expected: it lists `attachments/roster-flow.png` as an image and `pages/meeting-notes.md` as marked by the export as not converted.
2. Look at the draft from `pages/roster-integration.md`, which shows the image.
   - Expected: the skill lists the image against that draft, and the draft makes no claim that depends on the diagram.
3. Look at the pull request description (**Local:** `propose --dry-run`).
   - Expected: it lists the content the import could not read against that draft.
4. When the import is finished, check that the fetched folder was discarded with `import-fetch --discard`.

## Quality attribute checks

#### Q1: Validation reports within 5 minutes for up to 1,000 entries

- **Kind:** executable timing check, plus an inspection of the pull request check.
- **Local:** the executable check generates a catalog of 1,000 valid entries and times `validate --only rules` on it. Expected: it finishes in under 5 minutes.
- **Deployed:** on the test pull requests opened above, read the duration of each `catalog-validation` run. Expected: each reports its result within 5 minutes of the push. The job's own limit is 5 minutes, so a slower run fails rather than passing late.

#### Q2: 95% of merges are published within 15 minutes

- **Kind:** inspection of the deployed publication history.
- **Deployed:** for the last 20 merges to `main` that changed what the index is built from, compare each merge's time with the creation time of the first latest release that contains it:

  ```bash
  gh api "repos/jamiemitchellconsultants/architecture-catalog/actions/workflows/publish-index.yml/runs?branch=main&per_page=20" --jq '.workflow_runs[] | "\(.head_sha[0:7]) \(.conclusion) \(.created_at) \(.updated_at)"'
  ```

  Expected: at least 95% are published within 15 minutes of their merge.
- **Local:** not applicable.

#### Q3: The reference queries are measured on every publication, with a target once the catalog holds 30 entries

- **Kind:** executable check, measured on every publication.
- **Local:** run `node scripts/catalog.mjs quality --index dist/semantic-index.json --model-dir .cache/model` against a local index of `main`. **Deployed:** download the latest release's `quality-report.md`.
- Expected: the report states how many queries there are and how many were found in the first five results, and whether the target is in force. While the catalog holds fewer than 30 entries, it says "The target is not yet in force". Once it holds 30 or more, it says "The target is in force", and there are at least 30 queries, with at least 80% found.

#### Q4: Search returns within 3 seconds at the 95th percentile for 1,000 entries

- **Kind:** executable timing check.
- **Local and deployed:** on an M3 MacBook Pro with 24 GB of memory, or an equivalent, the executable check builds an index of 1,000 entries and times repeated searches after the index has been fetched. Deployed, the search first fetches the latest release, then the timings start. Expected: the 95th percentile is under 3 seconds.

#### Q5: No credential appears anywhere

- **Kind:** executable secret scan, plus a scripted inspection.
- **Deployed:** every test pull request's `catalog-secret-scan` passes, and the latest `publish-index` run's "Scan the built files for secrets" step passes.
- **Local:** with gitleaks 8.21.2 installed, `node scripts/catalog.mjs validate` reports the secret scan passing.
- **Inspection:** search the repository, the sample drafts, the pull request descriptions, the workflow logs and the downloaded index for `GH_TOKEN` values, `ghp_`, `github_pat_`, passwords and Confluence credentials. Expected: none is found, and nothing in the catalog's configuration asks for a Confluence credential.

#### Q6: Every index record resolves to an entry file at its revision

- **Kind:** executable check.
- **Local and deployed:** for each record of an index, check that its `path` exists at its `catalogRevision` with `git cat-file -e <revision>:<path>`. Expected: every record resolves. The executable check also confirms that a publication with an unresolved record fails.

#### Q7: Entries render as plain Markdown, and search states strength in words

- **Kind:** scripted inspection.
- **Deployed:** open three entries of different kinds and strengths on `main` in the GitHub web view, with no browser extension. Expected: each renders as ordinary Markdown, with its metadata readable as text in the table at the top.
- **Local and deployed:** run a search and pipe it to a file. Expected: the file is plain text, with no colour codes, and every result states its strength in words.

#### Q9: The routes to a pull request are low-friction

- **Kind:** scripted inspection: the maintainers' judgement.
- **Local and deployed:** each maintainer who walks through B28 to B31 and B52 to B58 says whether going from a broad description, or from a named `GroupRepository`, to an open pull request was low-friction, and why. Record each judgement and the maintainer's name.

## Executable acceptance tests

Each behaviour and each measurable quality attribute has an executable test that automates its walkthrough, in `scripts/acceptance/`. The tests use `node:test`, as the rest of the toolkit's suite does. They are kept apart from `npm test`, so the toolkit's pull request check stays fast, and the person acting as user approves them from [a plain-language summary of what each one checks](../../../scripts/acceptance/README.md), not from their code.

| File | What it holds |
| --- | --- |
| `outcome1-compliance.acceptance.mjs` | B1, B2, B4 to B10, B39, B43 to B51 |
| `outcome2-find-and-reuse.acceptance.mjs` | B12 to B20, B41, B42 |
| `outcome3-reuse-patterns.acceptance.mjs` | B21, B23, B24, B37, B38, B59 |
| `outcome4-contribution.acceptance.mjs` | B25 to B32, B52 to B58 |
| `quality.acceptance.mjs` | Q1, Q3, Q5, Q6, Q7 |
| `deployed.acceptance.mjs` | The deployed layer: B12 to B17, B19, B26, B41 to B43, B47, Q2, Q3, Q5 to Q7 |
| `scripts/catalog/search.timing.model.test.mjs` | Q4, already part of the toolkit's tests, included in the local run |
| `fixtures.mjs`, `fixtures.test.mjs` | The sample entries and sample group repository, and the check that they still pass the catalog's rules, which `npm test` runs |
| `run.mjs` | Runs one environment's layer on Windows, Mac or Linux |

### Running them

Local build, against temporary clones whose approved catalog is the one in your clone:

```bash
npm run acceptance
```

Add the search model, so that the tests of search by meaning (B14, B17, B20, B23, B32, B41, B42, Q3) and the Q4 timing run too. Without it they are skipped, and say so:

```bash
npm run acceptance -- --model-dir .cache/model
```

Deployed, with your own `gh` sign-in. These checks only read: they change nothing in the repository:

```bash
npm run acceptance:deployed
```

### What each layer covers

- **Behaviours checked on a pull request** (B4 to B10, B25, B44, B45, B48, B49, B51, B57) have a local test that runs the same command the pull request check runs. Deployed, their executable result is the `catalog-check` result on the walkthrough's test pull request.
- **Behaviours that need a merge** (B1, B2, B18, B20, B21, B23, B24, B37, B38, B50, B59) are tested locally on a temporary clone. Deployed, B12 and the search tests check the latest published index. The rest are recorded from the acceptance seed's walkthroughs (Appendix B).
- **The two skills** (B28 to B32, B52 to B58) are agent judgement over fixed toolkit steps. Their tests check that every agent tool's copy of the skill tells the agent to do what the behaviour promises, and that each toolkit step the skill relies on behaves as promised. The walkthroughs check the agent's part.
- **B11** and **Q9** have no executable test: B11 needs a second person, and Q9 is the maintainers' judgement.
- **B13** is tested locally with the promotion step and a stand-in for GitHub. Deployed, it checks that no failed publication's commit is the latest release.
- **Q3** asserts the real target of 30 queries with 80% found. It fails until the reference query set grows: the set holds 6.

## Results

Each row is filled in as the walkthrough is followed. Walkthrough and executable results are pass or fail. "Not applicable" and "not observed" are recorded with their reason.

Acceptance was run on 2026-12-07 in the way the feature-user skill sets out:
- **Automated** walkthroughs: where a walkthrough's expected results are known, its executable test checked them instead of a person, and only misses were reported. The local layer ran in a cloud container and on James Mitchell's laptop (macOS, Apple M5 Pro, 24 GB, Node 26). Claude opened, read and closed the deployed test pull requests.
- **By hand:** James Mitchell drove the skill walkthroughs in Claude Desktop, and approved the tests from [their plain-language summary](../../../scripts/acceptance/README.md).
- **Misses:** the only miss was Q3. With 1 entry and 2 domains, every query lands in the first five, so the owner restated Q3 in 02-behaviours.md (see Retired behaviours). Q3 then passes. Bringing the target into force after adoption is #84. Three walkthrough faults were found and fixed in this pull request: B19's local variant, B30's and B38's use of Plain FTP, and the note under B54.
- **Deferred:** the deployed walkthroughs that wait for the acceptance seed or for #41, recorded below as not observed or blocked, are deferred to #85 by the owner's decision, so that the feature can close.

### Local build

| Id | Walkthrough | Executable | Date | Walked by |
| --- | --- | --- | --- | --- |
| B1 | Automated | Pass | 2026-12-07 | Claude, automated |
| B2 | Automated | Pass | 2026-12-07 | Claude, automated |
| B48 | Automated | Pass | 2026-12-07 | Claude, automated |
| B49 | Automated | Pass | 2026-12-07 | Claude, automated |
| B50 | Automated | Pass | 2026-12-07 | Claude, automated |
| B51 | Automated | Pass | 2026-12-07 | Claude, automated |
| B4 | Automated | Pass | 2026-12-07 | Claude, automated |
| B5 | Automated | Pass | 2026-12-07 | Claude, automated |
| B6 | Automated | Pass | 2026-12-07 | Claude, automated |
| B7 | Automated | Pass | 2026-12-07 | Claude, automated |
| B8 | Automated | Pass | 2026-12-07 | Claude, automated |
| B9 | Automated | Pass | 2026-12-07 | Claude, automated |
| B10 | Automated | Pass | 2026-12-07 | Claude, automated |
| B11 | Not applicable: read access is a property of the deployed repository | None | 2026-12-07 | — |
| B39 | Automated | Pass | 2026-12-07 | Claude, automated |
| B45 | Automated | Pass | 2026-12-07 | Claude, automated |
| B46 | Automated | Pass | 2026-12-07 | Claude, automated |
| B47 | Automated | Pass | 2026-12-07 | Claude, automated |
| B43 | Automated | Pass | 2026-12-07 | Claude, automated |
| B44 | Automated | Pass | 2026-12-07 | Claude, automated |
| B12 | Automated | Pass | 2026-12-07 | Claude, automated |
| B13 | Automated | Pass | 2026-12-07 | Claude, automated |
| B14 | Automated | Pass | 2026-12-07 | Claude, automated |
| B15 | Automated | Pass | 2026-12-07 | Claude, automated |
| B16 | Automated | Pass | 2026-12-07 | Claude, automated |
| B17 | Automated | Pass | 2026-12-07 | Claude, automated |
| B41 | Automated | Pass | 2026-12-07 | Claude, automated |
| B42 | Automated | Pass | 2026-12-07 | Claude, automated |
| B18 | Automated | Pass | 2026-12-07 | Claude, automated |
| B19 | Pass: steps 1 and 2 by hand on the laptop, after the walkthrough fix; steps 3 and 4 automated | Pass | 2026-12-07 | James Mitchell |
| B20 | Automated | Pass | 2026-12-07 | Claude, automated |
| B21 | Automated | Pass | 2026-12-07 | Claude, automated |
| B37 | Automated | Pass | 2026-12-07 | Claude, automated |
| B38 | Automated | Pass | 2026-12-07 | Claude, automated |
| B23 | Automated | Pass | 2026-12-07 | Claude, automated |
| B24 | Automated | Pass | 2026-12-07 | Claude, automated |
| B59 | Automated | Pass | 2026-12-07 | Claude, automated |
| B25 | Automated | Pass | 2026-12-07 | Claude, automated |
| B26 | Automated | Pass | 2026-12-07 | Claude, automated |
| B27 | Automated | Pass | 2026-12-07 | Claude, automated |
| B28 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |
| B29 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |
| B30 | Pass, in Claude Desktop. Step 3 needed the walkthrough fix: build and commit Plain FTP first | Pass | 2026-12-07 | James Mitchell |
| B31 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |
| B32 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |
| B52 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |
| B53 | Pass for steps 1 to 3; step 4 (a repository with nothing usable) not run by hand | Pass | 2026-12-07 | James Mitchell |
| B54 | Pass for steps 1 and 2; step 3 (accepting the offer) not run by hand | Pass | 2026-12-07 | James Mitchell |
| B55 | Not run by hand; to be automated by #68 | Pass | 2026-12-07 | Claude, automated |
| B56 | Not run by hand; to be automated by #68 | Pass | 2026-12-07 | Claude, automated |
| B57 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |
| B58 | Pass, in Claude Desktop | Pass | 2026-12-07 | James Mitchell |

| Id | Kind of check | Result | Date | Run by |
| --- | --- | --- | --- | --- |
| Q1 | Executable | Pass: 1,000 entries validated well within 5 minutes, in the container and on the laptop | 2026-12-07 | Claude, automated; James Mitchell |
| Q2 | Not applicable locally | — | 2026-12-07 | — |
| Q3 | Executable | Pass, against the restated Q3: 6 of 6 found, with the target not yet in force (1 entry). The first run, against the first wording, failed on 6 of 30 queries | 2026-12-07 | Claude, automated; James Mitchell |
| Q4 | Executable | Pass: 194 ms at the 95th percentile on an Apple M5 Pro with 24 GB (557 ms in the cloud container) | 2026-12-07 | James Mitchell |
| Q5 | Executable | Pass, including the gitleaks scan in the container (skipped on the laptop, where gitleaks is not installed) | 2026-12-07 | Claude, automated |
| Q6 | Executable | Pass | 2026-12-07 | Claude, automated; James Mitchell |
| Q7 | Executable | Pass | 2026-12-07 | Claude, automated; James Mitchell |
| Q9 | Scripted inspection: maintainer's judgement | Pass: low-friction | 2026-12-07 | James Mitchell |

### Deployed

| Id | Walkthrough | Executable | Date | Walked by |
| --- | --- | --- | --- | --- |
| B1 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B2 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B48 | Pass: test pull request #71, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B49 | Pass: test pull request #70, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B50 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B51 | Pass: test pull request #73, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B4 | Pass: test pull request #74, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B5 | Pass: test pull request #72, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B6 | Pass: test pull request #77, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B7 | Pass: test pull request #75, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B8 | Pass: test pull request #76, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B9 | Pass: test pull request #69, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B10 | Pass: test pull request #78, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B11 | Pass for step 1, with a second GitHub account that has read access only; steps 2 and 3 not run | None | 2026-12-07 | James Mitchell |
| B39 | Not observed: no domain has an authority on main yet | — | 2026-12-07 | — |
| B45 | Pass: test pull request #82, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B46 | Not run | — | 2026-12-07 | — |
| B47 | Automated | Pass | 2026-12-07 | Claude, automated |
| B43 | Automated | Pass | 2026-12-07 | Claude, automated |
| B44 | Pass: test pull request #80, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B12 | Automated | Pass | 2026-12-07 | Claude, automated |
| B13 | Automated | Pass | 2026-12-07 | Claude, automated |
| B14 | Automated | Pass | 2026-12-07 | Claude, automated |
| B15 | Automated | Pass | 2026-12-07 | Claude, automated |
| B16 | Automated | Pass | 2026-12-07 | Claude, automated |
| B17 | Automated | Pass | 2026-12-07 | Claude, automated |
| B41 | Automated | Pass | 2026-12-07 | Claude, automated |
| B42 | Automated | Pass | 2026-12-07 | Claude, automated |
| B18 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B19 | Automated | Pass | 2026-12-07 | Claude, automated |
| B20 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B21 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B37 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B38 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B23 | Not observed: the seed has no close Permitted and Preferred pair yet | — | 2026-12-07 | — |
| B24 | Not observed: no real strength change has merged yet | — | 2026-12-07 | — |
| B59 | Not observed: needs the acceptance seed (Appendix B) | — | 2026-12-07 | — |
| B25 | Pass: test pull request #79, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B26 | Pass: pull request #83, opened by propose (StructuredAuthoring), and the test pull requests all ran the same required checks; the RepositoryImport route is blocked by #41 | Pass | 2026-12-07 | Claude, automated |
| B27 | Pass: test pull request #81, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B28 | Not run separately: the skill runs on the maintainer's laptop in both environments; see the local result | — | 2026-12-07 | — |
| B29 | Not run separately: the skill runs on the maintainer's laptop in both environments; see the local result | — | 2026-12-07 | — |
| B30 | Not run separately: the skill runs on the maintainer's laptop in both environments; see the local result | — | 2026-12-07 | — |
| B31 | Pass: propose validated, pushed and opened pull request #83, closed unmerged | Not in the deployed layer | 2026-12-07 | Claude, automated |
| B32 | Not run separately: the skill runs on the maintainer's laptop in both environments; see the local result | — | 2026-12-07 | — |
| B52 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |
| B53 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |
| B54 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |
| B55 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |
| B56 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |
| B57 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |
| B58 | Blocked by #41: no real group repository yet | — | 2026-12-07 | — |

| Id | Kind of check | Result | Date | Run by |
| --- | --- | --- | --- | --- |
| Q1 | Test pull requests | Pass: the slowest catalog-validation run took 26 s | 2026-12-07 | Claude, automated |
| Q2 | Executable | Pass | 2026-12-07 | Claude, automated |
| Q3 | Executable | Pass, against the restated Q3: the new quality code, run on the latest published index, finds 6 of 6 with the target not yet in force. The published report changes with the first publication after this pull request merges | 2026-12-07 | Claude, automated |
| Q4 | Not applicable: measured locally | — | 2026-12-07 | — |
| Q5 | Executable and test pull requests | Pass: every test pull request's catalog-secret-scan and the latest publication's scan passed | 2026-12-07 | Claude, automated |
| Q6 | Executable | Pass | 2026-12-07 | Claude, automated |
| Q7 | Executable and scripted inspection | Pass: search output; Circuit breaker renders as ordinary Markdown in the web view. The other two entries wait for the seed | 2026-12-07 | Claude, automated; James Mitchell |
| Q9 | Scripted inspection | Recorded once, under Local build | 2026-12-07 | — |

## Appendix A: sample entries

The sample entries are files in `scripts/acceptance/fixtures/catalog/`, laid out as under `catalog/`. The executable tests use the same files, and `npm test` checks that they still pass the catalog's rules. Copy them with `node scripts/acceptance/fixtures.mjs copy <id>`, or `copy --all`, then run `node scripts/catalog.mjs build` to fill in each "Who to ask" block.

| Id | File | What it is for |
| --- | --- | --- |
| `aws-batch` | `catalog/technologies/aws-batch.md` | A `Preferred` technology choice with an owner, the tag `workload-type: batch`, "When to use", "When not to use" and three agent considerations (B1, B18, B49, B50) |
| `plain-ftp` | `catalog/technologies/plain-ftp.md` | A minimal `Prohibited` technology choice with only a one-sentence reason and no alternative (B37, B48) |
| `managed-file-transfer` | `catalog/technologies/managed-file-transfer.md` | A later `Preferred` entry that records it is an alternative to Plain FTP (B38) |
| `hosted-status-page` | `catalog/technologies/hosted-status-page.md` | A standalone `Permitted` technology choice of category `SaasApplication` (B20) |
| `crew-roster-feed` | `catalog/technologies/crew-roster-feed.md` | An entry citing a path of a `GroupRepository` with its original Confluence page, and an external reference (B57, B59) |
| `scheduled-batch-ingest` | `catalog/patterns/scheduled-batch-ingest.md` | A pattern that includes AWS Batch and Managed file transfer and relates to Circuit breaker (B10, B21). It needs `aws-batch`, `managed-file-transfer` and `plain-ftp` |
| `fail-fast-breaker` | `catalog/patterns/fail-fast-breaker.md` | A `Permitted` pattern described almost exactly as the `Preferred` Circuit breaker (B23) |

## Appendix B: what the acceptance seed needs

The deployed walkthroughs for B1, B2, B12, B18, B20, B21, B23, B37, B38, B50 and B59 need real entries on `main`. Before they start, the compliance team and the maintainers merge, through ordinary reviewed pull requests, entries they want in the catalog that between them include:

- a `Preferred` technology choice with an owner, an `ApplicabilityTag`, "When to use" and "When not to use", and at least three agent considerations (B1, B18, B50);
- a standalone technology choice of category `SaasApplication` that no pattern includes (B20);
- a `Prohibited` or `Discouraged` entry with only a short reason (B37);
- a later entry, merged in a separate pull request, that records it is an alternative to that negative entry (B38);
- a pattern that includes two technology choices and relates to another pattern (B21);
- if the compliance team has one, a `Permitted` entry close in meaning to a `Preferred` one (B23);
- an entry drawn from a real `GroupRepository` by the import skill (B59), once one is found (#41).

Each new entry should come with reference queries in `catalog/reference-queries.yml`, which also moves Q3 towards its 30 queries.

## Appendix C: a sample group repository

For the local import walkthroughs, make a small Git repository outside the catalog's clone, shaped like one that confluence-ontology-import has populated:

```bash
node scripts/acceptance/fixtures.mjs group-repo ~/acceptance/crew-systems-knowledge
```

It holds one commit with three files:

- `pages/roster-integration.md`, page 123456 version 7: roster changes are published as events on Amazon EventBridge, and partner files arrive through AWS Transfer Family over SFTP, with plain FTP not allowed. It shows the image below.
- `pages/meeting-notes.md`, page 123457 version 2: a line the export marked "Unsupported macro: jira-issues", and nothing about architecture.
- `attachments/roster-flow.png`: an image the import cannot read.

Name it to the import skill by its folder, such as `~/acceptance/crew-systems-knowledge`. On Windows, in PowerShell, use a folder such as `$env:USERPROFILE\acceptance\crew-systems-knowledge`.

- **For B55**, change the cited page and commit:

  ```bash
  node scripts/acceptance/fixtures.mjs group-repo-change ~/acceptance/crew-systems-knowledge b55
  ```

  The second paragraph's last sentence becomes "Plain FTP is not allowed. FTPS is allowed only for the two legacy partners."
- **For B56**, change only the meeting notes, which no entry cites, and commit:

  ```bash
  node scripts/acceptance/fixtures.mjs group-repo-change ~/acceptance/crew-systems-knowledge b56
  ```
