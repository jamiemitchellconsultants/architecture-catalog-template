---
feature: 54
slug: catalog-contract-snapshot
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Catalog contract snapshot acceptance

This file holds a scripted walkthrough for every behaviour and an acceptance check for every quality attribute in [02-behaviours.md](02-behaviours.md), with a place to record each result. Each behaviour also has an executable acceptance test that automates the same scenario: the local layer is in `scripts/acceptance/contract-snapshot.acceptance.mjs` and the deployed layer in `scripts/acceptance/contract-snapshot.deployed.acceptance.mjs`. What each test checks is summarised in plain language in [the acceptance tests' summary](../../../scripts/acceptance/README.md#feature-54-catalog-contract-snapshot). The results are at the end of this file.

## Environments

| Environment | What it is | Set up as |
| --- | --- | --- |
| **Local build** | A clone of the catalog's repository on a laptop, with Node.js 24 and access to `github.com` for the contract check and Pencils Down | [Local setup](#local-setup) |
| **Deployed** | The deployed environment named in [the runbook](05-runbook.md#environments): `jamiemitchellconsultants/architecture-catalog` on GitHub, its `main` branch, its pull request checks and its latest `index-<short commit>` release | [Deployed setup](#deployed-setup) |

### Local setup

Do the [shared local setup](../shared-architecture-catalog/05-acceptance.md#local-setup) once: `npm ci`, `gh auth login`, and a scratch branch `acceptance/local` from `origin/main`. This feature's walkthroughs need no search model.

The walkthroughs use the shared sample entries ([Appendix A of the shared acceptance file](../shared-architecture-catalog/05-acceptance.md#appendix-a-sample-entries)) and two of their own, in `scripts/acceptance/fixtures/contract/`:

- **House identity provider** (`house-identity-provider`): a `Required` technology choice in the domains `identity-and-access` then `integration`, tagged `workload-type: online`, recorded as an alternative to Local user accounts.
- **Local user accounts** (`local-user-accounts`): a `Prohibited` technology choice in `identity-and-access`.

Steps that recur:

- **Copy the contract samples:** `cp scripts/acceptance/fixtures/contract/catalog/technologies/*.md catalog/technologies/`
- **Commit:** `git add catalog && git commit -qm acceptance`
- **Build the snapshot:** `node scripts/catalog.mjs snapshot --revision HEAD --repository jamiemitchellconsultants/architecture-catalog --out dist/catalog-snapshot.json`
- **Check the snapshot:** `node scripts/catalog.mjs contract-check dist/catalog-snapshot.json`
- **Build a local index:** `node scripts/catalog.mjs index --revision HEAD --repository jamiemitchellconsultants/architecture-catalog --embedder fake-test --out dist/semantic-index.json` (the fake embedder needs `fake-test` settings in `catalog/search.yml`, as the shared setup describes; it is not committed)
- **Check:** `node scripts/catalog.mjs validate --only rules --base origin/main`
- **Reset:** `git reset --hard origin/main && git clean -fd catalog/ && rm -rf dist`

### Deployed setup

- **Download the latest release's files:** `gh release download --repo jamiemitchellconsultants/architecture-catalog --pattern 'catalog-snapshot.json' --pattern 'semantic-index*' --dir /tmp/latest --clobber`
- **Open and close a test pull request:** as in the [shared deployed setup](../shared-architecture-catalog/05-acceptance.md#deployed-setup), on a branch named `acceptance/<behaviour id>`, never merged.

## Behaviour walkthroughs

### Outcome 1: tools that conform to the contract can consult this catalog with no code written for it alone

#### B1: The snapshot sits beside the index in every release

**Local** (GitHub simulated by the executable test only; there is no local release).
1. Build a local index, then `node scripts/catalog.mjs snapshot --index dist/semantic-index.json --out dist/catalog-snapshot.json`. Expected: `Wrote dist/catalog-snapshot.json: 1 entry at revision <HEAD>`.
2. `ls dist`. Expected: `catalog-snapshot.json` and `semantic-index.json`, the two files `publish create` uploads.

**Deployed.**
1. `gh release view --repo jamiemitchellconsultants/architecture-catalog --json tagName,assets --jq '.tagName, [.assets[].name]'`. Expected: the tag `index-<short commit>` and a list holding both `catalog-snapshot.json` and `semantic-index.json`.
2. `gh release list --repo jamiemitchellconsultants/architecture-catalog --limit 1`. Expected: the same tag, marked Latest.

#### B2: The snapshot's header describes the catalog

1. Reset, build the snapshot, then `node -e 'const s=require("./dist/catalog-snapshot.json");delete s.entries;console.log(JSON.stringify(s,null,1))'`. Expected: exactly `contractVersion` `1.0.0`, `name` "Architecture catalog", `revision` the 40-character `git rev-parse HEAD`, `contact` "Raise an issue in the architecture-catalog repository", `vocabulary` `{"workload-type": ["online", "batch"]}`.
2. `grep -c vector dist/catalog-snapshot.json`. Expected: `0`.

**Deployed:** the same two steps on `/tmp/latest/catalog-snapshot.json`; the revision is the commit the release tag names.

#### B3: A Pencils Down repo consults the published snapshot unchanged

1. In a scratch folder, `git clone -q --depth 1 --branch v1.1.0 https://github.com/jamiemitchellconsultants/pencils-down.git pd`.
2. `mkdir consumer && cd consumer && git init -q && cp -R ../pd/installer/assets/lifecycle/scripts scripts && mkdir .pencils-down`.
3. **Local:** copy the snapshot you built to `catalog/catalog-snapshot.json` and write `.pencils-down/catalog.json` as `{"source": {"path": "catalog/catalog-snapshot.json"}}`.
   **Deployed:** write `.pencils-down/catalog.json` as in the [user guide](05-user-guide.md#getting-the-catalogs-guidance-in-pencils-down-b3).
4. `node scripts/feature.mjs catalog consult`. Expected: `"status":"consulted"`, the catalog's name, its revision, the entries that apply and, when deployed, `"releaseTag":"index-<short commit>"`.
5. `grep -ri architecture-catalog scripts`. Expected: no output; nothing in Pencils Down names this catalog.

#### B4: Every vocabulary dimension reaches the snapshot

1. Reset. Add to `catalog/applicability-vocabulary.yml` a dimension `hosting` with the description "Where the workload runs." and the values `on-premises` then `aws`. Commit, then build the snapshot.
2. Expected: `vocabulary` is `{"workload-type": ["online", "batch"], "hosting": ["on-premises", "aws"]}`, in that order.

**Deployed:** the snapshot's `vocabulary` equals `catalog/applicability-vocabulary.yml` at the snapshot's revision, dimension for dimension.

### Outcome 2: every publication yields a contract snapshot at the same revision as its SemanticIndex

#### B5: Index and snapshot name the same revision

1. Reset, copy all shared samples (`node scripts/acceptance/fixtures.mjs copy --all`), commit, build a local index, then build the snapshot from it with `--index dist/semantic-index.json`.
2. Expected: the index's `catalogRevision` and the snapshot's `revision` are both `git rev-parse HEAD`, and each entry's `link` is its index record's `link`.

**Deployed:** the same comparison on `/tmp/latest`, and both equal `gh api repos/jamiemitchellconsultants/architecture-catalog/commits/<tag> --jq .sha`.

#### B6: Publication runs the contract check, and a failure releases nothing

1. Build the snapshot, then change the first entry's `strength` to `mandatory` and delete its `title` in `dist/catalog-snapshot.json`.
2. Check the snapshot. Expected: a non-zero exit, the line `contract check: pencils-down@<commit> (catalog-contract-v1)`, and an error naming `circuit-breaker strength` and one naming `circuit-breaker title`.
3. Read `.github/workflows/publish-index.yml`. Expected: the contract check step comes after the snapshot is built and before the secret scan and "Create the release", and "Delete this commit's release if the run did not complete it" runs `publish discard` on `failure() || cancelled()`.

**Deployed:** a real failed publication is not produced on purpose. The latest release's description names the check commit that passed, and no failed `publish-index` run's commit is the latest release (the shared deployed B13 check).

#### B7: Every pull request runs the contract check

1. Reset, then Check. Expected: exit 0, and the output holds `contract check: pencils-down@<commit> (catalog-contract-v1)` and `Contract check: 0 errors`.
2. Expected in `.github/workflows/catalog-check.yml`: `catalog-validation` runs `validate --only rules` at the pull request's head commit, without `--without-contract-check`.

**Deployed:** open a test pull request `acceptance/b7-b8` that adds the domain and entry of B8. Expected: `catalog-validation` passes, and its log has the contract check's commit line.

The failing path (the check exits 2 on a pull request) is checked only by the executable test, with the check simulated: valid catalog content cannot make the real check fail.

#### B8: Warnings do not block

1. Reset. Copy `plain-ftp`. Add `catalog/domains/payments.md` (id `payments`, name "Payments", a description, no concerns) and a Preferred technology `card-gateway` in `payments`, with a Description and Agent considerations. Commit, then Check.
2. Expected: exit 0, `Contract check: 0 errors, 3 warnings`, warnings naming `card-gateway concerns`, `plain-ftp agentConsiderations` and `plain-ftp alternatives` (a Prohibited entry with no alternative).

**Deployed:** in the `acceptance/b7-b8` test pull request, `catalog-validation` passes and shows the three warnings as annotations on the files. Close the pull request.

#### B9: A maintainer can build and check the snapshot locally

1. Reset, copy all shared samples, commit. Build the snapshot and note its sha256. Build a local index and build the snapshot again with `--index dist/semantic-index.json`.
2. Expected: both runs print the same sha256.
3. Check the snapshot. Expected: the commit line names the same check commit as the latest `catalog-validation` log on GitHub.

#### B10: The format document names the snapshot

1. Open `docs/semantic-index-format.md` at "The catalog snapshot". Expected: it names `catalog-snapshot.json`, contract `1.0.0`, `pencils-down` as where the contract is published, and that both files name the same `CatalogRevision`.

**Deployed:** the same, in `semantic-index-format.md` attached to the latest release.

### Outcome 3: catalog maintainers take on no extra maintenance

#### B11: Entries need no new field

1. Reset, copy all shared samples (written before this feature), commit, build and check the snapshot.
2. Expected: every entry has `id`, `title`, `summary`, `kind`, `strength`, `link`, `applicability` and `domain`, and `Contract check: 0 errors`.
3. `grep -c concerns catalog/templates/*.md`. Expected: `0` for both templates.

#### B12: A guidance domain lists the concerns its entries answer

1. Reset, Check. Expected: exit 0 with `identity-and-access` listing `identity` and `access`.
2. Change `access` to `auth` in `catalog/domains/identity-and-access.md`, Check. Expected: a failure naming `identity-and-access.md`, `concerns`, the value `auth` and the allowed values.
3. Remove its `concerns` list, Check. Expected: exit 0.

#### B13: An entry inherits concerns from its domains

1. Reset, copy the contract samples, add the `payments` domain and `card-gateway` of B8, commit, build and check the snapshot.
2. Expected: `house-identity-provider` has `concerns` `["identity", "access", "integration"]`; `card-gateway` has no `concerns` field; the check exits 0 with a warning naming `card-gateway concerns`.

#### B14: The existing domains are seeded with concerns

1. **Local and Deployed:** read `catalog/domains/identity-and-access.md` and `integration.md` on `main`. Expected: `identity`, `access`; and `integration`.

### Outcome 4: the catalog's guidance is represented faithfully

#### B15: Every approved entry appears once, and nothing else

1. Reset, copy all shared samples, commit, build the snapshot. Expected: 8 entries, sorted by id, none with the id of a domain.
2. Reset, delete `catalog/patterns/circuit-breaker.md`, commit, build and check the snapshot. Expected: `"entries": []` and the check exits 0.

**Deployed:** the latest snapshot has one entry per file under `catalog/patterns` and `catalog/technologies` at its revision, sorted by id.

#### B16: An entry's required fields map from what the index already holds

1. Reset, copy `aws-batch`, commit, build a local index and the snapshot from it.
2. Expected: `aws-batch` has `kind` `technology`, `strength` `preferred`, `applicability` `["workload-type:batch"]`, and the same `summary` and `link` as its index record; `circuit-breaker` has `kind` `pattern` and `applicability` `[]`.

#### B17: Strength maps one to one onto the contract's scale

1. Reset. Add five technology choices in `integration`, one at each strength (positive ones with a Description and Agent considerations, negative ones with a Reason). Commit and build the snapshot.
2. Expected: `required`, `preferred`, `permitted`, `discouraged`, `prohibited`, one each.

#### B18: The owning domain

1. Reset, copy the contract samples. In `identity-and-access.md` add `authority: Identity design authority` and `contactRoute: identity-design-authority channel`. Commit, build the snapshot.
2. Expected: `house-identity-provider`'s `domain` is `{"name": "Identity and access", "authority": "Identity design authority", "contact": "identity-design-authority channel"}`; `circuit-breaker`'s is `{"name": "Integration", "contact": "Raise an issue in the architecture-catalog repository"}`.

#### B19: Alternatives, agent considerations and sources carry over

1. Reset, copy `plain-ftp`, `managed-file-transfer`, `aws-batch` and `crew-roster-feed`, commit, build a local index and the snapshot from it.
2. Expected: `plain-ftp` has `alternatives` `["managed-file-transfer"]` and no `agentConsiderations`; `aws-batch` has its three agent considerations and no `alternatives` or `sources`; `crew-roster-feed` has both its sources exactly as its index record gives them.

#### B20: Status, sunset and other optional fields are left out

1. Reset, copy all shared samples, commit, build the snapshot. `grep -cE '"(status|sunset|includedChoices|relatedPatterns|includedBy)"' dist/catalog-snapshot.json`. Expected: `0`.

#### B21: Validation accepts Required

1. Reset, copy the contract samples, Check. Expected: exit 0.
2. Change `strength: Required` to `strength: Mandatory` in `house-identity-provider.md`, Check. Expected: `strength: expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Mandatory"`.

**Deployed:** open a test pull request `acceptance/b21-b22` adding the contract samples: `catalog-validation` passes and the reviewer notice names House identity provider as Required (B22). Push the change to "Mandatory": `catalog-validation` fails with the same message. Close the pull request.

#### B22: A Required entry is positive

1. Reset, copy the contract samples, delete the Description and Agent considerations sections of `house-identity-provider.md`, Check. Expected: a failure naming both missing sections.
2. Restore the file, `node scripts/catalog.mjs notice --base origin/main --print`. Expected: `House identity provider (house-identity-provider), strength: Required`, with the instruction to reject a thin entry.

#### B23: The index carries Required, as format 1.1.0

1. Reset, copy the contract samples, commit, build a local index. Expected: `formatVersion` `1.1.0`, `house-identity-provider` with `strength` `Required`, and the index valid against `schemas/semantic-index.v1.schema.json`.
2. Expected: `docs/semantic-index-format.md` says readers must tolerate a strength value they do not know.

**Deployed:** the latest index is `1.1.0` and valid against the schema attached to its release.

#### B24: Search filters by Required and ranks it first among equals

1. Reset, copy the contract samples, and copy `house-identity-provider.md` to `identity-twin.md` with only its id changed to `identity-twin` and its strength to `Preferred`. Commit, build a local index.
2. `node scripts/catalog.mjs search --index dist/semantic-index.json "signs people in to every live online application through single sign-on"`. Expected: the first result is `House identity provider — TechnologyChoice, strength: Required`, `id: house-identity-provider`, ahead of `identity-twin`.
3. The same with `--strength Required`. Expected: only `house-identity-provider`.
4. `search --strength Prohibited "user names and passwords held by an application"`. Expected: Local user accounts, with `house-identity-provider (Required)` among its recorded alternatives.

#### B25: Drafted entries propose Required only for a stated mandate

1. Read `.claude/skills/catalog-author/SKILL.md` and `.claude/skills/catalog-import/SKILL.md`. Expected: each proposes `Required` only when the maintainer, or the cited source, states the choice is mandatory, and passes the statement to `propose --mandate-file`.
2. Expected: a pull request description built with a mandate quotes it under "Mandate", and one without has no such section.

An agent following the skills with a maintainer is not run here; the shared feature's skill walkthroughs cover how the skills are driven.

## Quality attribute checks

| Id | Kind | Check | Expected |
| --- | --- | --- | --- |
| Q1 | Executable | Build the snapshot twice from one revision, and from that revision's index. **Deployed:** rebuild from the latest release's revision. | Byte-identical files, with no build time; the rebuild equals the released file. |
| Q2 | Executable | Time building and checking the snapshot locally. **Deployed:** step timings of recent `publish-index-build` and `catalog-validation` runs. | Under 60 s locally; at most 60 s in publication and at most 90 s for the validate step, inside the job's 5 minutes. |
| Q3 | Executable | Build from an index with 1,001 entries, and from one over 5 MB. **Deployed:** the latest snapshot's size and count. | No snapshot is written, and the message names the limit and the size; the published one is within both limits. |
| Q4 | Executable | Every value of the snapshot is in the index at the same revision. The secret scan step covers `dist` after the snapshot is built and before the release. **Deployed:** the same on the latest release, and its run's scan succeeded. | No value outside the index, apart from field names, the contract version, lower-case strengths and kinds; the scan ran first and passed. |
| Q5 | Executable | Search a 1.0.0 index; run the toolkit's tests (`npm test`). **Deployed:** the published 1.1.0 index validates against its schema. | Search reads both versions; every test passes. |
| Q6 | Executable | `publish create` with an index and snapshot from one commit and `--revision` of another. **Deployed:** the latest release's index revision, snapshot revision and tag commit. | Refused, naming the commit, with nothing sent to GitHub; all three are one commit. |

## Results

Walkthrough and executable results are pass or fail. "Automated" means the executable test checked the walkthrough's known expected results in place of a person, as the feature-user skill sets out, and only misses would be reported.

Acceptance was run on 2026-12-07:

- **Local build:** James Mitchell's laptop (macOS, Node 26.7), run by Claude: `npm run acceptance` (91 tests: 82 passed, 9 skipped, all of them the shared feature's search-model tests) and `npm test` (521 tests: 514 passed, 7 skipped).
- **Deployed:** `jamiemitchellconsultants/architecture-catalog`, latest release `index-86303a8` (revision `86303a84c9ca17eaf43353d6db4b27c3a7f0362a`), contract check `pencils-down@4f711add33108434004a6a8fe0068a5b89d6716d`, run by Claude: `npm run acceptance:deployed` (28 tests, all passed), test pull request #103 for B7 and B8, and test pull request #104 for B21 and B22, both closed unmerged.
- **Owner's decision:** James Mitchell accepted B24's deployed layer as not observed, with the follow-up walkthrough in #106.
- **By hand:** James Mitchell approved the tests from [their plain-language summary](../../../scripts/acceptance/README.md#feature-54-catalog-contract-snapshot) on 2026-12-07.

### Local build

| Id | Walkthrough | Executable | Date | Walked by |
| --- | --- | --- | --- | --- |
| B1 | Automated | Pass | 2026-12-07 | Claude, automated |
| B2 | Automated | Pass | 2026-12-07 | Claude, automated |
| B3 | Automated | Pass | 2026-12-07 | Claude, automated |
| B4 | Automated | Pass | 2026-12-07 | Claude, automated |
| B5 | Automated | Pass | 2026-12-07 | Claude, automated |
| B6 | Automated | Pass | 2026-12-07 | Claude, automated |
| B7 | Automated | Pass | 2026-12-07 | Claude, automated |
| B8 | Automated | Pass | 2026-12-07 | Claude, automated |
| B9 | Automated | Pass | 2026-12-07 | Claude, automated |
| B10 | Automated | Pass | 2026-12-07 | Claude, automated |
| B11 | Automated | Pass | 2026-12-07 | Claude, automated |
| B12 | Automated | Pass | 2026-12-07 | Claude, automated |
| B13 | Automated | Pass | 2026-12-07 | Claude, automated |
| B14 | Automated | Pass | 2026-12-07 | Claude, automated |
| B15 | Automated | Pass | 2026-12-07 | Claude, automated |
| B16 | Automated | Pass | 2026-12-07 | Claude, automated |
| B17 | Automated | Pass | 2026-12-07 | Claude, automated |
| B18 | Automated | Pass | 2026-12-07 | Claude, automated |
| B19 | Automated | Pass | 2026-12-07 | Claude, automated |
| B20 | Automated | Pass | 2026-12-07 | Claude, automated |
| B21 | Automated | Pass | 2026-12-07 | Claude, automated |
| B22 | Automated | Pass | 2026-12-07 | Claude, automated |
| B23 | Automated | Pass | 2026-12-07 | Claude, automated |
| B24 | Automated | Pass | 2026-12-07 | Claude, automated |
| B25 | Automated | Pass | 2026-12-07 | Claude, automated |

| Id | Kind | Result | Date | Run by |
| --- | --- | --- | --- | --- |
| Q1 | Executable | Pass | 2026-12-07 | Claude |
| Q2 | Executable | Pass: build and check together took about 2 s | 2026-12-07 | Claude |
| Q3 | Executable | Pass | 2026-12-07 | Claude |
| Q4 | Executable | Pass | 2026-12-07 | Claude |
| Q5 | Executable | Pass | 2026-12-07 | Claude |
| Q6 | Executable | Pass | 2026-12-07 | Claude |

### Deployed

| Id | Walkthrough | Executable | Date | Walked by |
| --- | --- | --- | --- | --- |
| B1 | Automated | Pass | 2026-12-07 | Claude, automated |
| B2 | Automated | Pass | 2026-12-07 | Claude, automated |
| B3 | Automated: Pencils Down 1.1.0 consulted `index-86303a8` and reported its name, revision, tag and 1 applying entry | Pass | 2026-12-07 | Claude, automated |
| B4 | Automated, as part of B2: the vocabulary equals the file at the revision | Pass (B2) | 2026-12-07 | Claude, automated |
| B5 | Automated | Pass | 2026-12-07 | Claude, automated |
| B6 | Automated: the check passed and is named in the release; no failed publication was produced on purpose | Pass | 2026-12-07 | Claude, automated |
| B7 | Test pull request #103: catalog-validation ran the check at its head, `pencils-down@4f711add`, and passed | Pass (B6, B8) | 2026-12-07 | Claude |
| B8 | Test pull request #103: `Contract check: 0 errors, 3 warnings`, each annotated on its file as `card-gateway concerns`, `plain-ftp agentConsiderations` and `plain-ftp alternatives`; closed unmerged | Pass (B6) | 2026-12-07 | Claude |
| B9 | Not applicable: B9 is a local behaviour; its check commit matched CI's | — | 2026-12-07 | — |
| B10 | Automated | Pass | 2026-12-07 | Claude, automated |
| B11 | Automated, as part of B6: the released snapshot passes with 0 errors | Pass (B6) | 2026-12-07 | Claude, automated |
| B12 | Covered by the pull request check in CI; the content on main validates | Pass (B14) | 2026-12-07 | Claude, automated |
| B13 | Automated, as part of Q4: concerns in the snapshot come from the index | Pass (Q4) | 2026-12-07 | Claude, automated |
| B14 | Automated | Pass | 2026-12-07 | Claude, automated |
| B15 | Automated | Pass | 2026-12-07 | Claude, automated |
| B16 to B20 | Automated, as part of B5, Q1 and Q4: the released snapshot is the rebuild of its revision, and holds only index values | Pass (B5, Q1, Q4) | 2026-12-07 | Claude, automated |
| B21 | Test pull request #104: adding House identity provider (Required) passed catalog-validation; changing its strength to "Mandatory" failed with `strength: expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Mandatory"`; closed unmerged | Pass (B23) | 2026-12-07 | Claude |
| B22 | Test pull request #104: the reviewer notice named `House identity provider (house-identity-provider), strength: Required` with the instruction to reject a thin entry | Pass (B23) | 2026-12-07 | Claude |
| B24 | Pass: James Mitchell searched `index-3c94062` of the template, which publishes the `SampleCatalog`'s Required House identity provider: shown as Required and first, alone under `--strength Required`, and named `house-identity-provider (Required)` as Local user accounts' alternative (#2) | Pass (feature #13's deployed B2 check) | 2026-12-08 | James Mitchell |
| B23 | Automated | Pass | 2026-12-07 | Claude, automated |
| B25 | Not applicable: skill instructions are the same files locally and deployed | — | 2026-12-07 | — |

| Id | Kind | Result | Date | Run by |
| --- | --- | --- | --- | --- |
| Q1 | Executable | Pass: the rebuild of `86303a8` equals the released file byte for byte | 2026-12-07 | Claude |
| Q2 | Executable | Pass: snapshot and check steps under 1 s in the last 4 publications; validate step 1–3 s and catalog-validation 21–26 s in the last 10 pull request checks | 2026-12-07 | Claude |
| Q3 | Executable | Pass | 2026-12-07 | Claude |
| Q4 | Executable | Pass | 2026-12-07 | Claude |
| Q5 | Executable | Pass | 2026-12-07 | Claude |
| Q6 | Executable | Pass | 2026-12-07 | Claude |
