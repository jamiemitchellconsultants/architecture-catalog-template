# 00 — Synthetic sample catalog and init-catalog: detailed implementation overview

[Superpowers plan](../../superpowers/plans/sample-catalog/plan.md) · [Ontology](../../ontology.md) ·
[Feature](../../features/sample-catalog/feature.md)

This is the detailed expansion of the superpowers plan for feature
[#13](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/13), a lite
feature. It is written for a small local model (opencode + superpowers + qwen3.6 27b q6) to execute
task by task, without re-deriving any design decision. Read this file in full before starting any
increment. Then read the increment file you are executing in full. Do not read ahead.

## How to execute

- Work on the branch `feature/sample-catalog/build`. Create it from `main` the first time:
  `git switch -c feature/sample-catalog/build origin/main`. All three increments use this branch;
  the user phase opens the build pull request at the end.
- Execute **one increment per session**. Run its tasks in order, one at a time. Each task is
  test-first: write the failing test, run it and see it fail, write the code, run it and see it pass.
- Every task ends with its own commit and push, using the literal commands in its last step.
- Before each commit, run `npm test` and `node scripts/check-ontology-terms.mjs`. Both must pass.
  From Task 4 on, run `npm run acceptance` too before the last task of an increment.
- When an increment's last task is pushed and CI is green, post the handoff the increment file
  names, then **stop** (pencils down).
- If a step cannot be done as written, stop and raise it. Do not invent a different design.
- Where a task says **Edit**, replace exactly the text under "Replace" with the text under "With".
  Where a task says **File:**, write the whole file with exactly that content.

## Increments

| File | Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- | --- |
| [01](01-sample-catalog-published.md) | The template publishes the `SampleCatalog` | B1, B2, B3, B4, B5, B6, B7, B8, B25, B28, B29, B30, B31, B33 | Q1, Q2, Q3, Q4 | 1–6 |
| [02](02-init-catalog.md) | One command clears a copy | B9, B10, B11, B12, B13, B15, B16, B17, B23, B24, B26, B27, B32 | Q1, Q2 | 7–11 |
| [03](03-readme.md) | The README | B18, B22 | — | 12 |

Every active behaviour id appears in exactly one row. Retired: B14, B19, B20, B21.

## Shared contract

Code is JavaScript (ES modules, Node.js 24) with JSDoc, the format AGENTS.md sets.

### Files added by this feature

```
scripts/template-state.mjs          template identity, initialised state, sample ids
scripts/seed.mjs                    npm run seed
scripts/init-catalog.mjs            npm run init-catalog
scripts/template.test.mjs           template-only guard (removed by init-catalog)
scripts/init-catalog.test.mjs       template-only (removed by init-catalog)
scripts/seed.test.mjs
scripts/sample-catalog.test.mjs
scripts/template-state.test.mjs
scripts/template-test-support.mjs   scratchTree, scratchCopy, treeSnapshot for the template's tests
scripts/acceptance/baseline.test.mjs
test/fixtures/sample-catalog/**     the SampleCatalog
test/fixtures/real-organisations.txt
scripts/acceptance/fixtures/approved-catalog/**   frozen acceptance baseline
```

### `scripts/template-state.mjs` (Task 1)

```js
/** The template's own repository, owner/name. */
export const TEMPLATE_REPOSITORY = "jamiemitchellconsultants/architecture-catalog-template";
/** Paths that record past decisions; the names guard does not read them (B7). */
export const HISTORY_PATHS = Object.freeze(["narrative/", "Narrative.md", "docs/adr/", "docs/features/", "docs/superpowers/", "docs/detailed-implementations/"]);
/** Absolute path of the SampleCatalog fixture folder (ends with a separator). */
export const SAMPLE_FIXTURE = fileURLToPath(new URL("../test/fixtures/sample-catalog/", import.meta.url));
/** The file whose absence marks an initialised copy (ADR 0011). */
export const TEMPLATE_MARKER = "scripts/template.test.mjs";
/** @returns {Record<string, string>} "catalog/<path>" → text for every SampleCatalog file. */
export function sampleFiles() {}
/** @returns {{entries: Set<string>, domains: Set<string>}} Ids in the SampleCatalog fixture. */
export function sampleIds() {}
/** @param {string} root @returns {boolean} True when root/scripts/template.test.mjs is absent. */
export function isInitialised(root) {}
/** @param {string} root @returns {string|null} owner/name of the origin remote, or null. */
export function originRepository(root) {}
/** @param {string} root @param {Record<string, string|undefined>} [env] @returns {boolean} */
export function isTemplateRepository(root, env = process.env) {}
```

### `scripts/seed.mjs` (Task 3)

```js
/** @param {{root?: string}} [options] @returns {Promise<{written: string[], kept: string[]}>} @throws {Error} when initialised */
export async function seedCatalog(options = {}) {}
```

### `scripts/init-catalog.mjs` (Tasks 8–9)

```js
export const templateHistory = ["docs/superpowers", "docs/detailed-implementations"];
export const templateOnlyTests = [
  "scripts/template.test.mjs",
  "scripts/init-catalog.test.mjs",
  "scripts/acceptance/deployed.acceptance.mjs",
  "scripts/acceptance/contract-snapshot.deployed.acceptance.mjs",
];
/** @param {string[]} argv @param {{root?: string}} [options]
 *  @returns {Promise<{name: string, contactRoute: string, stewards: string[], removed: string[], kept: string[]}>}
 *  @throws {Error} with every problem and the usage, before any write */
export async function initCatalog(argv, options = {}) {}
```
