# Repository export import — implementation plan

Feature [#44](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/44) (lite) ·
[Vision](../../../features/repository-export-import/feature.md#po-vision) ·
[Behaviours](../../../features/repository-export-import/feature.md#analyst-behaviours) ·
[Architecture](../../../features/repository-export-import/feature.md#architect-structure) ·
[Ontology](../../../ontology.md) ·
[Detailed implementation plan](../../../detailed-implementations/repository-export-import/00-overview.md)

This plan is code-free on purpose. It is the input for spec-driven development. The detailed
implementation plan expands every task below into test files, code fragments and commit commands
that a small local model can carry out.

## Goal

Let catalog-import take facts from the code extract that confluence-ontology-import's Repository
export writes into a `GroupRepository`, cite each `ExtractedFact` with the `SourceRepository`, the
commit and the lines behind it, and follow those facts on re-import, without any fact ever setting
an entry's strength. Every one of the 23 behaviours (B1 to B23) is delivered and tested in exactly
one increment, and each increment respects the quality attributes named against it.

## Architecture

The structure is decided in the feature's Architect section and ADRs
[0013](../../../adr/0013-catalog-side-reader-for-the-extract-format.md) and
[0014](../../../adr/0014-extract-citations-as-optional-fields-compared-by-fact.md). This plan
re-decides none of it. In short:

- **Extract reader**, `scripts/catalog/extract.mjs` (new): a closed reader of the extract format
  that confluence-ontology-import's ADR 0011 defines. It reads the manifest and every
  `ExtractPage`, refuses any file it cannot read in full, checks each page against the manifest,
  and builds the `SourceCitation` of one fact.
- **import-cite** (new subcommand): prints one fact's citation, ready to paste, or refuses a fact
  that is superseded or not there.
- **import-fetch, the citations rule, the index and snapshot, import-compare, the pull request
  description, the generated text and the catalog-import skill** each gain the part the
  traceability table gives them.
- **The extract fixtures** are rendered by confluence-ontology-import's own renderer at commit
  `4cca23c94f1bb23c2aa2f2e1dc8bdd71745fa2ff` and are the reader's contract test.

### What the plan adds below the architecture

- The fixture's facts are fixed here, so every test can name them: a first export (`v1`) and a
  later export of the same `SourceRepository` at a new commit (`v2`). The overview of the detailed
  plan tabulates them.
- import-fetch adds an `extract` key to the fetched folder's manifest only when it read an
  extract, so a fetch without one writes exactly what it wrote before (B2).
- propose gains a `--fetched <folder>` option, so the description can show whether each cited
  fact was confirmed (B17); without it, the description says confirmation was not checked.
- The skill's re-import steps are renumbered once, in increment 03, when the fact step is added.

## Global constraints

- **Node.js 24**, ES modules, JSDoc on every public type and member (AGENTS.md, Code comments).
- **No new dependency, runtime, secret or workflow.** Nothing reaches a `SourceRepository` (Q1):
  the only Git access is import-fetch's existing clone of the `GroupRepository`.
- **Tests use `node:test` and `node:assert/strict`** and never the network.
- **Reading is closed (Q2).** A page or manifest that does not fit in any part is never partly
  used, and every refusal names the file and the line or field.
- **import-cite is deterministic (Q3).** The same fetch and fact give byte-identical output.
- **Existing expectations do not change (Q4)**, other than the index format version, which moves
  from 1.1.0 to 1.2.0.
- **Domain terms follow [the ontology](../../../ontology.md).** The design phase added
  `SourceRepository`, `ExtractPage`, `ExtractedFact` and the four citation fields, so this plan
  adds no term. Run `node scripts/check-ontology-terms.mjs` before every commit.
- **The three copies of the catalog-import skill stay identical.** `skills.test.mjs` checks it.
- **Every task ends with its own commit and push.** One increment per session.

## Increments

| Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 01 Walking skeleton: a fact from code to a published citation | B1, B2, B5, B6, B9, B10, B11, B12, B13, B22 | Q1, Q2, Q3, Q4 | 1–5 |
| 02 Drafting from facts without setting strength | B3, B4, B7, B8, B15, B16, B17 | Q1, Q4 | 6–7 |
| 03 Re-import follows the code | B18, B19, B20, B21 | Q1, Q4 | 8–9 |
| 04 Evidence block and sample | B14, B23 | Q4 | 10–11 |

The feature adds no infrastructure, so the walking skeleton is the thinnest path through the
pipeline that already exists: fetch, cite, validate, index and snapshot. It goes first because a
citation that validates but cannot be published would leave the catalog unable to release. The
rest follows priority: increment 02 holds the remaining P1 drafting rules with their P2 companions
(B7, B8), because they are all text of the same skill steps. Increment 03 is P1 but depends on the
citations increment 01 creates. Increment 04 holds the P2 behaviours that only show what is
already there.

B22 sits in increment 01 because the format change that could break existing catalogs lands
there. Later increments keep it true, and increment 04's evidence block test checks it again for
the generated text. Some tests in increment 01 name B3 or B4 because they test the reader's record
of superseded facts and gaps; those behaviours are delivered in increment 02, where the skill acts
on that record.

## Tasks

### Increment 01 — Walking skeleton

1. **The extract reader.** Files: `scripts/catalog/extract.mjs` (new), the `v1` and `v2` fixtures
   under `scripts/catalog/fixtures/extract/` (new), `scripts/catalog/test-support.mjs`. Interfaces:
   `readExtract`, `findFact`, `factCitation`, `citationYaml`, `extractSummary`, the page parser and
   renderer, and the format's constants. Tests: `scripts/catalog/extract.test.mjs` (every fixture
   page reads back to its own text; a strength line, an unknown manifest field or version, and a
   mismatched header are each refused, naming the file and line or field). Commit:
   `feat(catalog): read a group repository's code extract`.
2. **import-fetch reports the code extract.** Files: `scripts/catalog/import-fetch.mjs`.
   Interfaces: `readsExtract`, and the manifest's optional `extract` summary. Tests:
   `scripts/catalog/import-fetch-extract.test.mjs` (B1, B2, B5, B6). Commit:
   `feat(catalog): import-fetch reports the code extract`.
3. **import-cite.** Files: `scripts/catalog/commands/import-cite.mjs` (new),
   `scripts/catalog/commands/registry.mjs`. Interfaces: the `import-cite --dir --fact` command
   line. Tests: `scripts/catalog/import-cite.test.mjs` (B9, B10, Q3). Commit:
   `feat(catalog): import-cite prints one fact's citation`.
4. **Validate extract fact citations.** Files: `scripts/catalog/rules/citations.mjs`. Interfaces:
   `FACT_FIELDS`, `EXTRACT_PREFIX`, `FULL_COMMIT_PATTERN`. Tests:
   `scripts/catalog/rules/citations-extract.test.mjs` (B11, B12, B22). Commit:
   `feat(catalog): validate extract fact citations`.
5. **Index format 1.2.0.** Files: `scripts/catalog/index-builder.mjs`,
   `schemas/semantic-index.v1.schema.json`, `docs/semantic-index-format.md`, and the format
   version in five existing tests. Interfaces: `FORMAT_VERSION` "1.2.0". Tests:
   `scripts/catalog/index-sources-facts.test.mjs` (B13). Commit:
   `feat(catalog): carry fact citations in the index at format 1.2.0`.

### Increment 02 — Drafting from facts

6. **Evidence of practice in the pull request description.** Files:
   `scripts/catalog/pr-description.mjs`, `scripts/catalog/commands/propose.mjs`. Interfaces:
   `evidenceOf`, `EVIDENCE_HEADING`, `EVIDENCE_LEAD`, `CONFIRMATION_TEXT`, propose's `--fetched`.
   Tests: `scripts/catalog/pr-description-evidence.test.mjs` (B17). Commit:
   `feat(catalog): describe fact citations as evidence of practice`.
7. **The catalog-import skill drafts from facts.** Files: the three copies of
   `skills/catalog-import/SKILL.md`. Tests: `scripts/catalog/skills-extract.test.mjs` (B3, B4,
   B7, B8, B15, B16, B17). Commit:
   `feat(catalog-import): draft from extract facts without setting strength`.

### Increment 03 — Re-import

8. **import-compare compares by fact.** Files: `scripts/catalog/import-compare.mjs`. Interfaces:
   the statuses `fact-superseded`, `fact-changed` and `fact-missing`. Tests:
   `scripts/catalog/import-compare-facts.test.mjs` (B18 to B21). Commit:
   `feat(catalog): import-compare compares fact citations by fact`.
9. **The skill offers superseded facts on re-import.** Files: the three skill copies. Tests: two
   more tests in `scripts/catalog/skills-extract.test.mjs`. Commit:
   `feat(catalog-import): offer superseded facts on re-import`.

### Increment 04 — Evidence block and sample

10. **The evidence of practice block.** Files: `scripts/catalog/generate.mjs`. Interfaces:
    `EVIDENCE`, `EVIDENCE_STATEMENT`, `renderEvidence`, `placeEvidence`. Tests:
    `scripts/catalog/evidence-block.test.mjs` (B14, B22). Commit:
    `feat(catalog): show an evidence of practice block`.
11. **The sample cites a fact.** Files: the sample fixture's managed PostgreSQL entry, and the
    seeded `catalog/` copy that `npm run seed` regenerates. Tests:
    `scripts/sample-extract.test.mjs` (B23). Commit:
    `feat(sample): cite an extract fact in the SampleCatalog`.

## Review focus

- The extract fixtures are the contract with confluence-ontology-import. They change only through
  a reviewed change that re-renders them with that repository's renderer.
- Nothing in the code or the skill turns a fact into a strength, a default or a usage count (B15,
  B16). The reviewer should check the skill wording in Tasks 7 and 9 for this.
- A fact citation that is unchanged keeps its old revision and commit on re-import (B18, ADR
  0014), so a re-export alone never opens a pull request.
