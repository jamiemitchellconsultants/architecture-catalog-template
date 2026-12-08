# Public catalog template — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

[Design](../../specs/2026-12-07-public-catalog-template-design.md) · [Ontology](../../../ontology.md)

This plan is code-free on purpose, as AGENTS.md requires of a superpowers plan. Most tasks are
repository operations across seven repositories. Task 5 is the one code-bearing piece; it runs as
a lite feature inside the template, whose developer phase writes its detailed implementation plan
there, from the interfaces fixed below.

**Goal:** Create `jamiemitchellconsultants/architecture-catalog-template`, a public GitHub template
that publishes a live synthetic sample catalog and owns all future toolkit work, and update every
connected repository once to match.

**Architecture:** One-time copy of architecture-catalog at the split commit, fresh history. A
bundled synthetic seed populates the template's `catalog/`, a guard test keeps it synthetic, and
`init-catalog` turns a new copy into an empty instance, following division-ontology's
`init-division` pattern. architecture-catalog keeps a frozen toolkit and changes content only.

**Tech stack:** Node 20 ES modules and `node:test` (the toolkit's own), `gh` CLI, GitHub Actions,
Project Narrative, pencils-down lifecycle skills.

**Spec:** `docs/superpowers/specs/2026-12-07-public-catalog-template-design.md`

## Global constraints

- Template repository: `jamiemitchellconsultants/architecture-catalog-template`.
- Every change reaches a `main` through a pull request with code-owner approval; no direct pushes,
  except the template's single initial commit (Task 2), which is pushed before protection exists.
- Every pull request body carries the `AI-Fingerprint:` footer, and decision-bearing ones carry the
  `narrative-required` label and the three Narrative sections, in whichever repository it is opened.
- Run `node scripts/check-ontology-terms.mjs` before each commit in repositories that have it.
- Past narrative entries and accepted ADRs are never edited in any repository.
- Accepted feature artefacts change only through the owning repository's pushback route, never by
  direct edits.
- The template becomes public only after Jamie's explicit sign-off in chat (Task 7).
- No toolkit change merges to architecture-catalog between Task 1 and Task 8.
- Sample content names no real organisation and states that it is invented.

## Review focus

1. **`init-catalog` run twice, or on a copy that already has real entries.** Expected: it refuses
   with a message and changes no file. Test in Task 5 (`refuses on a copy with non-seed entries`,
   `refuses when already initialised`).
2. **Someone edits `catalog/` in the template by hand.** Expected: the guard test fails and names
   `npm run seed` as the fix. Test in Task 5 (`the template's catalog equals the sample seed`).
3. **A copy keeps comment lines and extra owner lines in CODEOWNERS.** Expected: `init-catalog`
   replaces only owner columns on rule lines and keeps comments and blank lines. Test in Task 5
   (`rewrites code owners and keeps comments`).
4. **A copy's acceptance suite after `init-catalog`.** Expected: assertions that quoted the
   template's contact route read it from `catalog/catalog.yml` instead, so they still pass. Test in
   Task 5 (existing acceptance suite passes in a scratch copy after `init-catalog`).
5. **The demo regenerating after its re-pin.** Expected: `npm run generate` twice gives the same
   manifest, and only the catalog tool's files differ from the previous manifest. Verified in
   Task 9.

---

### Task 1: Merge the design and this plan into architecture-catalog (the split commit)

**Files:**
- Create: `docs/superpowers/specs/2026-12-07-public-catalog-template-design.md`
- Create: `docs/superpowers/plans/public-catalog-template/plan.md`

**Interfaces:**
- Produces: `SPLIT_SHA`, the merge commit on architecture-catalog `main`, used by Tasks 2, 3 and 8.

- [ ] **Step 1:** Stage both files, run the ontology check. Expected: `ontology term check: OK`.
- [ ] **Step 2:** Commit, push the branch, open a PR labelled `narrative-required` whose Narrative
  sections record the decision: a public template owns the toolkit, this repository becomes a
  content instance. Add the fingerprint footer.
- [ ] **Step 3:** After Jamie merges, record `SPLIT_SHA` with `git rev-parse origin/main`.

### Task 2: Create the private template with one initial commit

**Files:** the whole tree of architecture-catalog at `SPLIT_SHA`, in a new repository.

**Interfaces:**
- Consumes: `SPLIT_SHA`.
- Produces: the private repository, protected like architecture-catalog.

- [ ] **Step 1:** Export the tree with `git archive SPLIT_SHA` into an empty scratch directory,
  `git init`, commit once with message `chore: create the template from architecture-catalog at SPLIT_SHA`.
- [ ] **Step 2:** `gh repo create jamiemitchellconsultants/architecture-catalog-template --private`
  and push `main`.
- [ ] **Step 3:** Create the labels architecture-catalog has: `narrative-required`, `feature`,
  `side-issue`, `gate-override`, `pushback`, `phase:po`, `phase:analyst`, `phase:architect`,
  `phase:dev`, `phase:user`.
- [ ] **Step 4:** Protect `main` as architecture-catalog is: pull request required, one code-owner
  approval, required checks `ai-fingerprint`, `feature-gate`, `catalog-validation`,
  `catalog-secret-scan`, `catalog-generated-text`; admins not enforced; no force-push or deletion.
  Verify with `gh api repos/<template>/branches/main/protection`.
- [ ] **Step 5:** In a clone, `npm ci && npm test`. Expected: all pass, as at `SPLIT_SHA`.

### Task 3: Give the template its own identity

**Files:**
- Modify: `schemas/semantic-index.v1.schema.json` (`$id` to the template's URL)
- Modify: `scripts/acceptance/support.mjs` (`DEPLOYED_REPOSITORY` default to the template)
- Modify: `catalog/catalog.yml` (`contactRoute` names the template repository)
- Modify: `README.md`, `AGENTS.md` ("What this repository is"), `.project-narrative.json` title,
  `ontology.config.json` `namespaceUri`
- Create: `narrative/entries/<date>-create-the-public-catalog-template.md`, then `narrative compile`
- Create: an origin note in `docs/features/shared-architecture-catalog/` and
  `docs/features/catalog-contract-snapshot/` (a `README.md` in each folder; frontmatter untouched)

**Interfaces:**
- Produces: the template's name in every live reference; history files still name
  architecture-catalog.

- [ ] **Step 1:** Make the edits. The origin notes say: this feature was delivered in
  architecture-catalog as feature 1 (or 54); its issues stay there; a scope change starts a new
  feature here.
- [ ] **Step 2:** `npm test` and the ontology check pass. The acceptance assertions that quote the
  contact route are fixed in Task 5, not here.
- [ ] **Step 3:** `git grep -n "jamiemitchellconsultants/architecture-catalog\b"` lists only files
  under `narrative/`, `Narrative.md`, `docs/adr/`, `docs/features/`, `docs/superpowers/` and
  `docs/detailed-implementations/`.
- [ ] **Step 4:** PR in the template, labelled `narrative-required`, merged by Jamie.

### Task 4: Transfer the toolkit issues

- [ ] **Step 1:** For each of #106, #84, #85, #68, #45, #41, #31, #23, #22, #13, #12:
  `gh issue transfer <n> jamiemitchellconsultants/architecture-catalog-template`.
- [ ] **Step 2:** Record the old-to-new number mapping in a comment on the template's origin PR
  from Task 3. Expected: 11 issues open in the template; none left open in architecture-catalog
  except content issues.

### Task 5: Synthetic seed, guard test and `init-catalog` (lite feature in the template)

Start it with the `feature` skill in the template, lite mode, named "Synthetic sample catalog and
init-catalog". The lifecycle's phases write the vision, behaviours, architecture and detailed plan;
they take the decisions below as fixed input.

**Files:**
- Create: `test/fixtures/sample-catalog/` holding `README.md`, `catalog.yml`,
  `applicability-vocabulary.yml`, `domains/`, `patterns/`, `technologies/`
- Create: `scripts/seed.mjs`, `scripts/seed.test.mjs`
- Create: `scripts/template.test.mjs` (template-only)
- Create: `scripts/init-catalog.mjs`, `scripts/init-catalog.test.mjs` (template-only)
- Modify: `package.json` (`seed` and `init-catalog` scripts)
- Modify: `scripts/catalog/catalog-content.test.mjs` (drop the seed-specific assertion)
- Modify: `scripts/acceptance/outcome1-compliance.acceptance.mjs` (read the contact route from
  `catalog/catalog.yml` instead of quoting it)
- Modify: `catalog/` (the seed's output) and `README.md` (two sections)

**Interfaces:**
- `seedCatalog({ root }) -> { written: string[] }` in `scripts/seed.mjs`: replaces `catalog/domains`,
  `catalog/patterns` and `catalog/technologies` with the fixture's, writes `catalog.yml` and
  `applicability-vocabulary.yml` from it, then runs the catalog build so generated text is in step.
  `npm run seed` calls it on the working directory.
- `initCatalog(argv, { root }) -> { name, contactRoute, stewards }` in `scripts/init-catalog.mjs`;
  `argv` is `--name <text> --contact-route <text> --steward <login> [--steward <login>]...`.
  Exports `templateHistory = ['docs/superpowers', 'docs/detailed-implementations']` and
  `templateOnlyTests = ['scripts/template.test.mjs', 'scripts/init-catalog.test.mjs']`. Shipped
  feature folders and ADRs stay in a copy, as division-ontology keeps its shipped feature docs.
  `npm run init-catalog -- …` calls it.

**Seed coverage (fixed):** an invented organisation whose name is not a real organisation's; at
least one entry at each of Required, Preferred, Permitted, Discouraged and Prohibited; both
ArchitecturePattern and TechnologyChoice entries; at least three guidance domains, each with an
invented authority and contact route; applicability dimensions `workload-type`, `stack` and
`hosting`; circuit-breaker, identity-and-access and integration kept. The fixture README states the
content is invented and is not guidance about any real organisation.

- [ ] **Step 1: Failing tests.**
  - `scripts/seed.test.mjs`: `seed writes the fixture into catalog/` (after `seedCatalog` on a
    scratch copy, the entry ids equal the fixture's); `seed is idempotent` (a second run leaves
    `git status --porcelain` empty); `the seed covers every strength` (the loaded catalog has each
    of the five strengths and at least one Required entry); `the seed validates`
    (`validateCatalog` returns no errors).
  - `scripts/template.test.mjs`: `the template's catalog equals the sample seed` (running
    `seedCatalog` on a scratch copy of the tree changes nothing; the failure message names
    `npm run seed`); `no kept file names a real organisation` (no tracked file outside the history
    paths matches a name in `test/fixtures/real-organisations.txt`, modelled on the demo's
    real-names list).
  - `scripts/init-catalog.test.mjs`: `initialises a fresh copy` (on a scratch copy, `catalog.yml`
    carries the given name and contact route, `catalog/patterns`, `technologies` and the seed
    domains are gone, `Narrative.md` equals the compiled output for zero fragments, every
    `templateHistory` and `templateOnlyTests` path is gone, `npm test` passes in the copy);
    `rewrites code owners and keeps comments`; `refuses on a copy with non-seed entries`;
    `refuses when already initialised`; `requires --name, --contact-route and a --steward`.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests fail because the modules do not exist.
- [ ] **Step 3:** Write the fixture, `seedCatalog` and `initCatalog` to the interfaces above, run
  `npm run seed`, and make the catalog-content and acceptance changes.
- [ ] **Step 4:** `npm test`, `npm run acceptance` and the ontology check pass. In a scratch copy,
  `npm run init-catalog -- --name "Test catalog" --contact-route "Raise an issue" --steward someone`,
  then `npm test` and `npm run acceptance` pass there too.
- [ ] **Step 5:** README sections "Start a catalog from this template" and "See it with sample
  data", as the design describes.
- [ ] **Step 6:** The lite feature's PRs are merged by Jamie. The publish workflow then releases
  the seed's index and snapshot (still private). Run the deployed acceptance, including #106's
  Required-in-search walkthrough, and close #106.

### Task 6: Confirm the template's release meets the contract

- [ ] **Step 1:** On the latest release, `catalog-snapshot.json` has the seed's entry count and a
  Required entry.
- [ ] **Step 2:** `node scripts/catalog.mjs contract-check` passes against the release.

### Task 7: Clean-before-public check, then make it public

- [ ] **Step 1:** gitleaks over the template's tree. Expected: no findings.
- [ ] **Step 2:** `npm test` (includes the guard's real-names test). Expected: pass.
- [ ] **Step 3:** Read every Markdown file under `docs/` and `narrative/`, and the body and
  comments of every transferred issue, for client names, internal URLs and insider knowledge.
  Report findings to Jamie as a list of file or issue and line.
- [ ] **Step 4:** Fix findings by PR (history files are fixed by a new narrative `correction`
  entry, not edited; if a history file itself must not be public, stop and ask Jamie).
- [ ] **Step 5:** On Jamie's explicit yes in chat:
  `gh repo edit jamiemitchellconsultants/architecture-catalog-template --visibility public --accept-visibility-change-consequences`
  then `gh repo edit … --template`. Verify both with `gh repo view --json visibility,isTemplate`.
- [ ] **Step 6:** Record `TEMPLATE_SHA`, the template's `main` after this step, for Task 9.

### Task 8: architecture-catalog becomes a content instance

**Files:**
- Modify: `README.md` (one paragraph: the toolkit lives in the template, linked)
- Modify: `AGENTS.md` (a rule: toolkit changes go to the template; this repository changes
  `catalog/` content and its own governance only)
- Create: a narrative entry through the PR's Narrative sections

- [ ] **Step 1:** Edit, run the ontology check, open a `narrative-required` PR with the fingerprint.
- [ ] **Step 2:** Merged by Jamie. Verify `catalog-validation` and the publish workflow still pass.

### Task 9: Re-pin architecture-governance-demo to the template

**Files (in the demo):**
- Modify: `tools.lock.json` (the catalog tool's `url` and `commit` to the template at `TEMPLATE_SHA`)
- Modify: `scripts/estate/` only if renaming the tool key `architecture-catalog` is a mechanical
  rename; otherwise keep the key
- Modify: `estate.manifest.json` (regenerated)
- Modify: `content/readme/architecture-catalog.md` where it names the private repository
- Create: an ADR following ADR 0005, through the demo's pushback route on the demo-estate feature

- [ ] **Step 1:** Edit `tools.lock.json`; `npm run setup` with no catalog credentials succeeds for
  the catalog tool.
- [ ] **Step 2:** `npm run generate` twice, `npm run manifest`. Expected: identical manifests both
  times; the diff against the previous manifest touches only `repos/architecture-catalog/` files.
- [ ] **Step 3:** `npm test` and `npm run check` pass.
- [ ] **Step 4:** The ADR records that the catalog tool is public; the CI secret stays because
  division-ontology is still private.
- [ ] **Step 5:** PR in the demo with its Narrative sections and fingerprint, merged by Jamie.

### Task 10: pencils-down names the template

- [ ] **Step 1:** Through feature-po on the #56 draft (`docs/features/catalog-sources/vision-draft.md`),
  name the template as the reference provider, with its snapshot release as the example
  `.pencils-down/catalog.json` source. Accepted `docs/features/catalog-consult/` artefacts, ADR 0002
  and past narrative entries stay as they are.
- [ ] **Step 2:** Check the README and the site under `site/` for any name of the private
  repository (`git grep -n architecture-catalog -- README.md site`); point any at the template in
  the same PR.
- [ ] **Step 3:** PR merged by Jamie.

### Task 11: confluence-ontology-import names the template

- [ ] **Step 1:** Record pushback on the accepted vision with the `feature` skill, then rerun
  feature-po, so the vision names the template as the catalog toolkit its import hands over to.
- [ ] **Step 2:** PR merged by Jamie.

### Task 12: Final check

- [ ] **Step 1:** `gh search code "jamiemitchellconsultants/architecture-catalog" --owner jamiemitchellconsultants`
  shows the private repository named only in history files and in architecture-catalog itself.
- [ ] **Step 2:** In a fresh repository created from the template (then deleted, on Jamie's yes),
  `npm ci`, `npm run init-catalog -- …`, `npm test` pass.
