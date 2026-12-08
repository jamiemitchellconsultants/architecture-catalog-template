# Public catalog template: design

Date: 2026-12-07 · Status: draft for approval

## Intent

architecture-catalog is private, and it is about to receive corporate confidential catalog entries.
Once it does, nothing derived from its history can be made public. Almost everything in it today
is generic: the toolkit, workflows, skills, schemas, templates and the documents that record how
the toolkit was designed. Only `catalog/` content is specific to an organisation, and today it
holds one generic pattern and two generic domains.

The goal is a public template repository that anyone (including Jamie, for a future client) can
create a catalog from, made now while the repository is still clean, with the least manual typing,
and with every connected repository updated once to match the new arrangement.

## Goals

- A public GitHub template repository, `jamiemitchellconsultants/architecture-catalog-template`,
  holding the full toolkit and sample content.
- The template becomes the home of all future toolkit work: features, fixes, ADRs and releases.
- architecture-catalog becomes a content instance: from the split onwards it changes content only.
- Each connected repository is updated once, so nothing public points at the private repository
  and the demo no longer needs access to it.

## Non-goals

- No continuous propagation. Instances made from the template do not receive later toolkit
  changes automatically, and architecture-catalog's toolkit is frozen at the split.
- No change to the catalog contract, the semantic index format or the snapshot format.
- No consolidation of the overlapping mechanisms named in the repo review (two semantic indexes,
  identity done twice); those stay separate work.

## Anti-goals

- Anything confidential, or anything naming a real client, in the public template's files or history.
- Rewriting accepted history: past narrative entries and ADRs in any repository are not edited.
- Breaking the demo's byte-identical regeneration other than through a reviewed pin change.

## Approaches considered

1. **One-time template, template owns the toolkit (chosen).** Copy once; future toolkit work
   happens in the public template; the private repo keeps a frozen toolkit and changes content
   only. Simple, no propagation machinery. Cost: the private repo never gets later toolkit fixes
   unless someone ports them by hand.
2. **Public engine consumed by reference.** Instances call versioned reusable workflows and a
   toolkit package; a bot opens version-bump pull requests. Rejected: Jamie wants a one-time
   restructure, not continuous propagation.
3. **Copy then sync.** The template pushes changed files into each instance as pull requests.
   Rejected for the same reason, and because local edits conflict with it.

Jamie chose approach 1, with the template as the home of toolkit work (2026-12-07).

## Design

### The template repository

- Created from architecture-catalog's tracked files at the current `main`, as **one initial commit
  with fresh history**. The template's files carry the ADRs and feature documents, so the why
  survives without carrying the private repository's history.
- Marked as a GitHub template repository, public, with the same branch protection, labels and
  required checks as architecture-catalog (`ai-fingerprint`, `feature-gate`, catalog checks).
- **A live public sample catalog** (Jamie, 2026-12-07). The template's publish workflow stays on,
  so every merge releases a public semantic index and contract snapshot built from synthetic
  content. pencils-down's documents can then name it as a working reference provider.
- **The synthetic seed**, following division-ontology's pattern (its `test/fixtures/representative/`,
  `init-division` script and `test/template.test.mjs` guard):
  - The seed's source is bundled as a fixture, `test/fixtures/sample-catalog/`, with a README
    stating that every entry, domain and authority is invented and is not guidance about any real
    organisation. A seed command (`npm run seed`) writes it into `catalog/`. In the template,
    `catalog/` holds exactly the seed's output; that is what publishes.
  - The seed is generic, for an invented organisation, not the demo's airline. It has enough
    content to exercise the contract: every strength including at least one Required entry (so the
    deployed Required-in-search walkthrough of #106 can run in the template), more than one guidance
    domain with a named invented authority, and applicability dimensions beyond workload-type
    (stack and hosting at least). It reuses circuit-breaker, identity-and-access and integration.
  - A template guard test (`scripts/template.test.mjs`, where the existing `npm test` glob finds it) asserts that `catalog/` equals the seed's
    output and that no kept file names a real organisation, using the demo's real-names list
    approach. It is a template-only test.
  - `catalog/templates/`, `catalog/applicability-vocabulary.yml`, `catalog/search.yml` and
    `catalog/reference-queries.yml` stay as generic defaults the seed may extend.
- **A one-time `npm run init-catalog`** for a new copy, modelled on `init-division`. It requires the
  catalog's name, contact route and steward logins as arguments; writes `catalog/catalog.yml`;
  sets the stewards as code owners; removes the seed's entries, domains and technologies from
  `catalog/`; empties the narrative to the exact output of compiling zero fragments; removes the
  template's feature history, planning history and template-only tests (listed in exported
  `templateHistory` and `templateOnlyTests` arrays); then rebuilds. The seed fixture stays in the
  copy so anyone can rerun `npm run seed` into a scratch checkout to see a working catalog. It
  refuses to run on a copy that already has non-seed entries.
- **Narrative**: the template keeps architecture-catalog's narrative entries, since they are the
  toolkit's decision history, and adds one entry recording its origin: created from
  architecture-catalog at the split commit, and why. Copies lose it through `init-catalog`.
- **Name-bearing references** updated to the template:
  - `schemas/semantic-index.v1.schema.json` `$id`
  - the default in `scripts/acceptance/support.mjs` (`DEPLOYED_REPOSITORY`)
  - `catalog/catalog.yml` `contactRoute`, and the acceptance assertions that quote it
  - README, `.project-narrative.json` title and `ontology.config.json` namespace
  The cache directory name and the `architecture-catalog-toolkit` package and image names stay,
  as they name the toolkit, not a repository.
- **README** gains two sections, as division-ontology's has: "Start a catalog from this template"
  (use the template, run `init-catalog` once, protect `main`, point a pencils-down repo's
  `.pencils-down/catalog.json` at the new catalog's releases) and "See it with sample data" (the
  template's own live releases, and `npm run seed`).
- **Open toolkit issues** move to the template with `gh issue transfer`: #106, #84, #85, #68, #45,
  #41, #31, #23, #22, #13, #12. #106 moves because the seed's Required entry lets it run there.
  The closed feature issues (#14 to #19) and their sub-issues stay where they are.

- **The split commit** is architecture-catalog's `main` once this design document has merged.
  This document goes into the template too. No toolkit change merges to architecture-catalog
  between creating the template and step 4, so the frozen toolkit equals the template's start.
  (Call made by Claude.)
- **Features 1 and 54 are closed history in the template.** Their issues stay in
  architecture-catalog, and the template's feature frontmatter is not renumbered. A later change
  to either feature's scope starts as a new feature in the template, with its own issues, instead
  of a pushback on the old one. Each of the two feature folders gets a short origin note, not a
  frontmatter change. (Call made by Claude.)

### Clean-before-public check

Before the template is made public, these must all pass on its single commit, and on the
transferred issues:

- gitleaks over the tree;
- the demo's real-names check (`scenario/real-airlines.txt` and `scripts/estate/real-names.mjs`),
  run against the template's files;
- a read of every Markdown file under `docs/` and `narrative/` for client names, internal URLs and
  anything only an insider would know. Jamie signs this off; the repository is created private and
  only switched to public after it.
- the bodies and comments of the transferred issues, read the same way. Issues are transferred
  into the template while it is still private, so they are covered by the same sign-off.
  (Call made by Claude.)

### architecture-catalog (private instance)

- Unchanged toolkit. A README line and a narrative entry record that the toolkit now lives in the
  template and that this repository changes content only.
- An `AGENTS.md` rule: toolkit changes go to the template, not here.
- Its contract check keeps pinning pencils-down as today; its releases and the snapshot are
  unchanged, so pencils-down consumers see nothing.

### architecture-governance-demo

- `tools.lock.json`: replace the `architecture-catalog` tool with the template at its initial
  commit. The tool key is renamed only if the rename is mechanical across `scripts/estate/`.
- `npm run setup` no longer needs a sign-in for the catalog. A new ADR follows ADR 0005,
  recording that the catalog tool is now public; the CI read-only secret is kept only if another
  pinned tool is still private (division-ontology is).
- `estate.manifest.json` is regenerated; the diff is the review evidence.
- `content/readme/architecture-catalog.md` and the feature docs that name the private repository
  are updated through the feature skills' pushback route, as AGENTS.md requires.

### pencils-down (public)

- Forward-looking documents that name architecture-catalog as the reference provider (the #56
  vision draft at `docs/features/catalog-sources/vision-draft.md`, and the README and site if they
  name it) point at the template instead. Accepted artefacts are changed through pushback, not
  directly.
- Past narrative entries and ADR 0002 stay as written. So does the accepted
  `docs/features/catalog-consult/` set: it records what was built against architecture-catalog at
  the time, so it is history, not a forward-looking document. (Call made by Claude.)

### confluence-ontology-import

- Its vision names the catalog its import hands over to. A pushback on the vision names the
  template as the catalog toolkit. Its narrative entries stay as written.

### Unaffected

division-ontology, InternalOntology and Narrative do not reference architecture-catalog.

## Order

1. Create the template (private) and transfer the toolkit issues into it.
2. Build the seed, the guard test and `init-catalog` in the template while it is still private,
   so the first public release is already synthetic content.
3. Run the clean-before-public check over the tree and the issues; make it public on Jamie's
   sign-off, then turn on the template setting.
4. architecture-catalog: README, AGENTS.md rule, narrative entry.
5. architecture-governance-demo: re-pin, ADR, manifest.
6. pencils-down and confluence-ontology-import: pushback-driven document updates.

Each repository change is its own pull request with the Narrative sections and AI fingerprint its
repository requires.

## Left to the builder

- The seed's exact entries, invented organisation and authorities, within the coverage above.
- How the seed, `init-catalog` and the guard test are split into features in the template; the
  first of them is built in the template while it is still private.

- The exact wording of the README section and narrative entries.
- Whether the demo's tool key is renamed (only if mechanical).
- Which demo feature documents need the pushback route and which only mention the repository in
  passing history.
