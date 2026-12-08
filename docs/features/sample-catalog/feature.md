---
feature: 13
slug: sample-catalog
---

# Synthetic sample catalog and init-catalog

## [PO] Vision

### Problem

This template has to be public, and it has to show a working catalog: its own releases are the
reference that pencils-down's documents point readers at. But the catalog content it inherited is
a thin start (one pattern and two domains), which cannot show every strength or a Required entry
in search. Anyone who makes a catalog from the template today also has to strip the sample by hand,
reset the narrative and code owners, and remove the template's own planning history. That is a lot
of manual typing, and a missed step leaves the template's content or owners in their catalog.

### Users

- **Jamie, as the template's maintainer**, who wants its public releases to be a working example
  and wants no real organisation's content ever to reach it.
- **A catalog owner starting a new catalog** from the template (Jamie for a future client, or anyone
  else), who wants an empty, correctly owned catalog with the least typing.
- **Readers of the public sample**: developers and tool authors, including pencils-down's catalog
  consult, who use the template's releases to see what a catalog provides.

### Outcomes and measures

1. **The template publishes a working synthetic catalog.** Measure: the latest release's index and
   contract snapshot hold the seed's entries, including at least one at each of the five strengths
   and at least one Required entry that search returns.
2. **The sample stays synthetic.** Measure: a test fails when `catalog/` differs from the bundled
   seed or a kept file names a real organisation.
3. **Starting a catalog takes one command.** Measure: after "Use this template", one
   `npm run init-catalog` with a name, contact route and stewards leaves a copy whose tests and
   acceptance pass, with no sample content, no template history and the stewards as code owners.
4. **The sample can always be seen again.** Measure: `npm run seed` in any copy, including an
   initialised one, writes the sample catalog into `catalog/`.

### Scope

- A synthetic seed bundled as a test fixture, for an invented organisation, stating that it is
  invented: every strength, both pattern and technology entries, at least three guidance domains
  with invented authorities, and applicability by workload type, stack and hosting. It keeps
  circuit-breaker, identity-and-access and integration.
- A seed command that writes the fixture into `catalog/`.
- A template-only guard test: `catalog/` equals the seed, and no kept file names a real
  organisation.
- A one-time `init-catalog` command for new copies, modelled on division-ontology's
  `init-division`: name, contact route and stewards as arguments; removes the sample entries,
  domains and technologies, the planning history and the template-only tests; resets the narrative
  and code owners; refuses to run on a copy that already has its own entries.
- README sections on starting a catalog from the template and on seeing it with sample data.
- Acceptance tests that quoted the inherited contact route read it from `catalog/catalog.yml`.

### Out of scope

- Any change to the catalog contract, the semantic index format or the snapshot format.
- Pushing later template changes into copies; copies are made once.
- The demo's airline scenario content; the seed is its own invented organisation.
- Removing shipped feature documents or ADRs from copies; they stay as the toolkit's
  documentation.

### Research

- **division-ontology's template pattern** (its `test/fixtures/representative/`, `init-division`
  and `test/template.test.mjs`): a bundled synthetic fixture, a guard test that keeps the template
  empty of real content, and a one-time initialiser that writes config, rewrites code owners,
  empties the narrative to the exact output of compiling no fragments, and deletes exported lists
  of template-only history and tests. This feature follows it.
- **architecture-governance-demo's real-names check** (`scenario/real-airlines.txt` and
  `scripts/estate/real-names.mjs`): a list of real names matched against kept files. The guard
  test follows the same approach with real organisations.
- **The design** (`docs/superpowers/specs/2026-12-07-public-catalog-template-design.md`) and plan
  Task 5 fix the seed's coverage and the commands' interfaces.

### In the PO's own words

This records what was said, not what was decided; the sections above it are the vision.

- Least manual typing for me.
- Yes, publish live. See division-ontology on how it bundles a synthetic seed.
- The demo repo is explicitly synthetic data, there is a seeding set up, no actual data will be
  used; it won't even run in an environment that can access real data.
