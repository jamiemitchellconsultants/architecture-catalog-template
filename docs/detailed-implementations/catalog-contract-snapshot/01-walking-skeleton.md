# 01 — Walking skeleton: the snapshot on every release (Tasks 1–10)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B1, B2, B4, B5, B6, B11, B15 and B16, and respects Q1, Q2, Q3, Q4, Q5 and
Q6. It depends on nothing earlier in this feature. When it is done and merged, every publication
builds a `CatalogSnapshot` from the `SemanticIndex` it is about to release, runs the
`CatalogContract`'s check on it at a resolved commit, and creates a release that carries both
files or none. The snapshot carries every field the contract requires. The SHOULD fields
(`concerns`, `domain`, `agentConsiderations`) come in increments 3 and 4, so until then the check
passes with warnings, which never block (B8).

- One ordinal comparator replaces `localeCompare` in the whole toolkit (C18, Q1).
- The contract's constants sit in one module (C16, C17).
- The index moves to format 1.1.0 with `catalog.vocabulary` and domain `concerns` (C7, C8, Q5).
- The snapshot builder and its subcommand (C16, Q1, Q3, Q4).
- The contract check runner and its subcommand (C17).
- `publish create`, `publish discard` and `publish promote` keep every release whole (C14, Q6).
- The publication workflow runs it all before the secret scan and the release (C14, B6).

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 1: One ordinal sort order

**Files:**
- Create: `scripts/catalog/order.mjs`
- Modify: `scripts/catalog/findings.mjs`
- Modify: `scripts/catalog/import-fetch.mjs`
- Modify: `scripts/catalog/changes.mjs`
- Modify: `scripts/catalog/similar.mjs`
- Modify: `scripts/catalog/publish.mjs`
- Modify: `scripts/catalog/generate.mjs`
- Modify: `scripts/catalog/search.mjs`
- Modify: `scripts/catalog/model.mjs`
- Modify: `scripts/catalog/index-builder.mjs`
- Test: `scripts/catalog/order.test.mjs`

**Interfaces:**

Produces C18. Every later task sorts with these and never with `localeCompare`.

```js
// scripts/catalog/order.mjs
/**
 * Compares two strings by UTF-16 code unit, the same on every machine and in every locale.
 * @param {string} a
 * @param {string} b
 * @returns {number} Negative when a sorts first, positive when b does, 0 when they are equal.
 */
export function compareOrdinal(a, b) {}

/**
 * Makes a comparator that orders items by one string key, ordinally.
 * @template T
 * @param {(item: T) => string} key  Reads the key from an item.
 * @returns {(a: T, b: T) => number} A comparator for Array.prototype.sort.
 */
export function byKey(key) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/order.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { byKey, compareOrdinal } from "./order.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));

test("Q1: ordinal order compares UTF-16 code units, whatever the machine's locale", () => {
  assert.deepEqual(["b", "B", "a", "é", "f", "A"].sort(compareOrdinal), ["A", "B", "a", "b", "f", "é"]);
  assert.equal(compareOrdinal("same", "same"), 0);
});

test("B15: ids made of lower-case letters, digits and hyphens sort as expected", () => {
  assert.deepEqual(["circuit-breaker", "aws-batch", "ab", "a1", "a-b", "a"].sort(compareOrdinal), ["a", "a-b", "a1", "ab", "aws-batch", "circuit-breaker"]);
});

test("byKey orders items by one key", () => {
  assert.deepEqual([{ id: "b" }, { id: "B" }, { id: "a" }].sort(byKey((item) => item.id)), [{ id: "B" }, { id: "a" }, { id: "b" }]);
});

test("C18: no toolkit module sorts by locale", () => {
  const modules = readdirSync(HERE, { recursive: true })
    .map(String)
    .filter((path) => path.endsWith(".mjs") && !path.endsWith(".test.mjs"));
  const offenders = modules.filter((path) => readFileSync(join(HERE, path), "utf8").includes("localeCompare"));
  assert.deepEqual(offenders, []);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/order.test.mjs`
Expected: FAIL, because `./order.mjs` does not exist.

- [ ] **Step 3: Write the comparator**

File: scripts/catalog/order.mjs

```js
// The common sort order (C18): ordinal order by UTF-16 code unit. It does not depend on the
// machine's locale, so every file the toolkit publishes, generates or compares is ordered the same
// way on every laptop and runner (Q1).

/**
 * Compares two strings by UTF-16 code unit, the same on every machine and in every locale.
 * @param {string} a
 * @param {string} b
 * @returns {number} Negative when a sorts first, positive when b does, 0 when they are equal.
 */
export function compareOrdinal(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Makes a comparator that orders items by one string key, ordinally.
 * @template T
 * @param {(item: T) => string} key  Reads the key from an item.
 * @returns {(a: T, b: T) => number} A comparator for Array.prototype.sort.
 */
export function byKey(key) {
  return (a, b) => compareOrdinal(key(a), key(b));
}
```

- [ ] **Step 4: Replace every locale sort**

Make each edit below. Add the import line shown at the end of each file's existing `import` lines.

`scripts/catalog/findings.mjs` — add `import { compareOrdinal } from "./order.mjs";` at the top, after the header comment. Replace
```js
    (a, b) => a.file.localeCompare(b.file) || a.item.localeCompare(b.item) || a.message.localeCompare(b.message),
```
with
```js
    (a, b) => compareOrdinal(a.file, b.file) || compareOrdinal(a.item, b.item) || compareOrdinal(a.message, b.message),
```

`scripts/catalog/import-fetch.mjs` — add `import { byKey } from "./order.mjs";`. Replace
```js
  return found.sort((a, b) => a.path.localeCompare(b.path));
```
with
```js
  return found.sort(byKey((item) => item.path));
```

`scripts/catalog/changes.mjs` — add `import { byKey } from "./order.mjs";`. Replace
```js
  return parseNameStatus(output).sort((a, b) => a.path.localeCompare(b.path));
```
with
```js
  return parseNameStatus(output).sort(byKey((change) => change.path));
```

`scripts/catalog/similar.mjs` — add `import { compareOrdinal } from "./order.mjs";`. Replace
```js
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key))
```
with
```js
    .sort((a, b) => b.score - a.score || compareOrdinal(a.record.key, b.record.key))
```

`scripts/catalog/publish.mjs` — add `import { compareOrdinal } from "./order.mjs";` after the `node:path` import. Replace
```js
  const releases = listIndexReleases(github).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
```
with
```js
  const releases = listIndexReleases(github).sort((a, b) => compareOrdinal(String(b.created_at), String(a.created_at)));
```

`scripts/catalog/generate.mjs` — add `import { byKey, compareOrdinal } from "./order.mjs";`. Make three replacements:
```js
    .sort((a, b) => b.count - a.count || a.domain.id.localeCompare(b.domain.id));
```
becomes
```js
    .sort((a, b) => b.count - a.count || compareOrdinal(a.domain.id, b.domain.id));
```
then
```js
  const domains = [...readableDomains(catalog)].sort((a, b) => a.id.localeCompare(b.id));
```
becomes
```js
  const domains = [...readableDomains(catalog)].sort(byKey((domain) => domain.id));
```
then
```js
  return new Map([...files].sort(([a], [b]) => a.localeCompare(b)));
```
becomes
```js
  return new Map([...files].sort(([a], [b]) => compareOrdinal(a, b)));
```

`scripts/catalog/search.mjs` — add `import { compareOrdinal } from "./order.mjs";`. Replace
```js
      .sort((a, b) => strengthRank(a.record) - strengthRank(b.record) || b.score - a.score || a.record.key.localeCompare(b.record.key));
```
with
```js
      .sort((a, b) => strengthRank(a.record) - strengthRank(b.record) || b.score - a.score || compareOrdinal(a.record.key, b.record.key));
```
and replace
```js
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key));
```
with
```js
    .sort((a, b) => b.score - a.score || compareOrdinal(a.record.key, b.record.key));
```

`scripts/catalog/model.mjs` — add `import { compareOrdinal } from "./order.mjs";`. Replace
```js
  const sorted = (ids) => [...ids].sort((a, b) => a.localeCompare(b));
```
with
```js
  const sorted = (ids) => [...ids].sort(compareOrdinal);
```

`scripts/catalog/index-builder.mjs` — add `import { byKey } from "./order.mjs";`. Replace
```js
  const entries = [...readableEntries(catalog)].sort((a, b) => a.id.localeCompare(b.id));
```
with
```js
  const entries = [...readableEntries(catalog)].sort(byKey((entry) => entry.id));
```
and replace
```js
  const domainFiles = [...readableDomains(catalog)].sort((a, b) => a.id.localeCompare(b.id));
```
with
```js
  const domainFiles = [...readableDomains(catalog)].sort(byKey((domain) => domain.id));
```

- [ ] **Step 5: Run the tests and check the generated text**

Run: `node --test scripts/catalog/order.test.mjs`
Expected: PASS.

Run: `grep -rn localeCompare scripts/catalog --include=*.mjs | grep -v "\.test\.mjs"`
Expected: no output.

Run: `node scripts/catalog.mjs build --check`
Expected: exit 0, "in step". The committed generated text sorts only lower-case ids, which both
orders put in the same order, so nothing is rebuilt. If it reports a file out of step, run
`node scripts/catalog.mjs build` and include the rebuilt files in this commit (C18).

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes; the ontology check reports no problems.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "refactor(catalog): one ordinal sort order (C18)"
git push
```

### Task 2: Contract constants

**Files:**
- Create: `scripts/catalog/contract.mjs`
- Test: `scripts/catalog/contract.test.mjs`

**Interfaces:**

Produces the constants listed in [the overview](00-overview.md#contract-constants-scriptscatalogcontractmjs-task-2).
Every later task reads the contract's version, check, concerns and limits from here and nowhere else.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/contract.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATALOG_CONCERNS, CHECK_BIN, CONTRACT_REPOSITORY, CONTRACT_TAG, CONTRACT_VERSION, MAX_BYTES, MAX_ENTRIES } from "./contract.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("U1, U17: the snapshot meets contract 1.0.0, checked at the contract's major tag", () => {
  assert.equal(CONTRACT_VERSION, "1.0.0");
  assert.equal(CONTRACT_REPOSITORY, "jamiemitchellconsultants/pencils-down");
  assert.equal(CONTRACT_TAG, "catalog-contract-v1");
  assert.equal(CHECK_BIN, "pencils-down-catalog-check");
});

test("Q3: the contract's limits are 1,000 entries and 5 MB", () => {
  assert.equal(MAX_ENTRIES, 1000);
  assert.equal(MAX_BYTES, 5 * 1024 * 1024);
});

test("the CatalogConcern values are the contract's twelve, frozen, as the ontology lists them", () => {
  assert.ok(Object.isFrozen(CATALOG_CONCERNS));
  const ontology = readFileSync(`${ROOT}docs/ontology.ttl`, "utf8");
  const listed = [...ontology.matchAll(/^:CatalogConcern_([a-z]+) a :CatalogConcern ;$/gm)].map((match) => match[1]);
  assert.deepEqual([...CATALOG_CONCERNS], listed);
  assert.deepEqual([...CATALOG_CONCERNS], ["identity", "storage", "messaging", "scheduling", "integration", "mobile", "access", "scaling", "availability", "backup", "security", "other"]);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/contract.test.mjs`
Expected: FAIL, because `./contract.mjs` does not exist.

- [ ] **Step 3: Write the module**

File: scripts/catalog/contract.mjs

```js
// The CatalogContract's constants, in one place (C16, C17). A move to a new major version of the
// contract (U21) changes this file and the snapshot builder, and nothing else.

/** The CatalogContract version every CatalogSnapshot meets. */
export const CONTRACT_VERSION = "1.0.0";

/** The public repository that publishes the CatalogContract and its check, as owner/name. */
export const CONTRACT_REPOSITORY = "jamiemitchellconsultants/pencils-down";

/** The contract's major tag; the check runs at the commit it points at (ADR 0009). */
export const CONTRACT_TAG = "catalog-contract-v1";

/** The check's executable, as the contract's package.json names it. */
export const CHECK_BIN = "pencils-down-catalog-check";

/** Every CatalogConcern value, in the contract's order. */
export const CATALOG_CONCERNS = Object.freeze([
  "identity",
  "storage",
  "messaging",
  "scheduling",
  "integration",
  "mobile",
  "access",
  "scaling",
  "availability",
  "backup",
  "security",
  "other",
]);

/** The most entries a CatalogSnapshot may hold. */
export const MAX_ENTRIES = 1000;

/** The largest a CatalogSnapshot file may be, in bytes: 5 MB as the contract's reader counts it. */
export const MAX_BYTES = 5 * 1024 * 1024;
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/contract.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): contract constants"
git push
```

### Task 3: Index format 1.1.0

**Files:**
- Modify: `scripts/catalog/model.mjs`
- Modify: `scripts/catalog/index-builder.mjs`
- Modify: `schemas/semantic-index.v1.schema.json`
- Modify: `docs/semantic-index-format.md`
- Modify: `scripts/catalog/index-builder.test.mjs`
- Test: `scripts/catalog/index-format-1-1.test.mjs`

**Interfaces:**

Consumes `CATALOG_CONCERNS` (Task 2). Produces format 1.1.0 as [the overview](00-overview.md#the-semanticindex-at-format-110-task-3)
describes, and two readers:

```js
// scripts/catalog/model.mjs (added)
/**
 * Reads the CatalogConcern values a guidance domain lists. Validation of the values is the domains
 * rule's job (B12); this reader only takes what the file gives.
 * @param {import("./types.mjs").DomainFile|undefined} domain  Undefined when no such domain exists.
 * @returns {string[]} The text items of the domain's concerns list, in file order; [] when the
 *   domain lists none or does not exist.
 */
export function domainConcerns(domain) {}

// scripts/catalog/index-builder.mjs (added)
/** The format version this builder writes. */
export const FORMAT_VERSION = "1.1.0";

/**
 * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
 * @param {{dimensions?: Record<string, {description?: string, values?: unknown[]}>}|null} vocabulary
 *   The parsed catalog/applicability-vocabulary.yml, or null.
 * @returns {Record<string, {description?: string, values: string[]}>} Every dimension in file
 *   order, with its values in file order and its description when the file gives one; {} when
 *   there are none.
 */
export function vocabularyRecord(vocabulary) {}
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/index-format-1-1.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATALOG_CONCERNS } from "./contract.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { buildIndex, FORMAT_VERSION, vocabularyRecord } from "./index-builder.mjs";
import { domainConcerns } from "./model.mjs";
import { indexValidator, loadIndexSchema } from "./schema.mjs";
import { searchWith } from "./search.mjs";
import { catalogFrom, domainMarkdown, fakeIndex, searchCatalogFiles, TEST_REVISION } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const VOCABULARY =
  "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n  hosting:\n    values:\n      - aws\n      - on-premises\n";

function filesWithConcerns() {
  return {
    ...searchCatalogFiles(),
    "catalog/applicability-vocabulary.yml": VOCABULARY,
    "catalog/domains/identity-and-access.md": domainMarkdown({
      id: "identity-and-access",
      name: "Identity and access",
      description: "Identity providers, single sign-on and authorisation.",
      authority: "Identity design authority",
      contactRoute: "#identity-design-authority on Slack",
      concerns: ["identity", "access"],
    }),
  };
}

test("U5: the index is format 1.1.0", async () => {
  assert.equal(FORMAT_VERSION, "1.1.0");
  assert.equal((await fakeIndex()).formatVersion, "1.1.0");
});

test("B4, ADR 0007: the index's catalog block carries the whole vocabulary, in file order", async () => {
  const index = await fakeIndex(filesWithConcerns());
  assert.equal(
    JSON.stringify(index.catalog.vocabulary),
    JSON.stringify({
      "workload-type": { description: "The kind of workload.", values: ["online", "batch"] },
      hosting: { values: ["aws", "on-premises"] },
    }),
  );
});

test("vocabularyRecord gives {} for a missing or empty vocabulary", () => {
  assert.deepEqual(vocabularyRecord(null), {});
  assert.deepEqual(vocabularyRecord({}), {});
  assert.deepEqual(vocabularyRecord({ dimensions: { size: { values: [1, "large"] } } }), { size: { values: ["1", "large"] } });
});

test("B13, ADR 0007: every domain record carries its concerns, [] when it lists none", async () => {
  const index = await fakeIndex(filesWithConcerns());
  const domain = (id) => index.records.find((record) => record.key === `domain:${id}`);
  assert.deepEqual(domain("identity-and-access").concerns, ["identity", "access"]);
  assert.deepEqual(domain("integration").concerns, []);
});

test("domainConcerns reads only text items, and nothing for a missing domain", () => {
  const catalog = catalogFrom({
    ...filesWithConcerns(),
    "catalog/domains/integration.md": domainMarkdown({ id: "integration", name: "Integration", description: "Data.", concerns: ["integration", 7] }),
  });
  assert.deepEqual(domainConcerns(catalog.domains.find((d) => d.id === "integration")), ["integration"]);
  assert.deepEqual(domainConcerns(undefined), []);
});

test("B23, Q5: a 1.1.0 index validates against the v1 schema, and so does a 1.0.0 index without the new fields", async () => {
  const index = await fakeIndex(filesWithConcerns());
  assert.deepEqual(indexValidator()(index), []);
  const old = structuredClone(index);
  old.formatVersion = "1.0.0";
  delete old.catalog.vocabulary;
  for (const record of old.records) delete record.concerns;
  assert.deepEqual(indexValidator()(old), []);
});

test("B23: the schema accepts Required and refuses an unknown strength", async () => {
  const index = await fakeIndex(filesWithConcerns());
  index.records.find((record) => record.type === "entry").strength = "Required";
  assert.deepEqual(indexValidator()(index), []);
  index.records.find((record) => record.type === "entry").strength = "Mandatory";
  assert.notDeepEqual(indexValidator()(index), []);
});

test("the schema's concern values are the contract's, and a domain may not list another", async () => {
  const schema = loadIndexSchema();
  assert.deepEqual(schema.$defs.concern.enum, [...CATALOG_CONCERNS]);
  const index = await fakeIndex(filesWithConcerns());
  index.records.find((record) => record.key === "domain:integration").concerns = ["auth"];
  assert.match(indexValidator()(index).join("\n"), /concerns/);
});

test("Q5: the catalog's own search reads a 1.0.0 index as it reads a 1.1.0 one", async () => {
  const index = await fakeIndex(filesWithConcerns());
  const old = structuredClone(index);
  old.formatVersion = "1.0.0";
  delete old.catalog.vocabulary;
  for (const record of old.records) delete record.concerns;
  const keys = async (from) => (await searchWith({ index: from, embedder: fakeEmbedder(), query: "circuit breaker failing dependency" })).results.map((r) => r.record.key);
  assert.deepEqual(await keys(old), await keys(index));
});

test("B23: the format document describes 1.1.0, Required, and readers tolerating unknown strengths", () => {
  const text = readFileSync(`${ROOT}docs/semantic-index-format.md`, "utf8");
  assert.match(text, /`Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`/);
  assert.match(text, /Readers must tolerate a `strength` value they do not know/);
  assert.match(text, /\| `vocabulary` \| object \|/);
  assert.match(text, /\| `concerns` \| list \|/);
  assert.match(text, /"formatVersion": "1\.1\.0"/);
});

test("the built index for a revision still names it", async () => {
  const index = await buildIndex({ catalog: catalogFrom(filesWithConcerns()), revision: TEST_REVISION, repository: "o/r" });
  assert.equal(index.catalogRevision, TEST_REVISION);
});
```

In `scripts/catalog/index-builder.test.mjs`, replace
```js
  assert.equal(index.formatVersion, "1.0.0");
```
with
```js
  assert.equal(index.formatVersion, "1.1.0");
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/index-format-1-1.test.mjs scripts/catalog/index-builder.test.mjs`
Expected: FAIL: `vocabularyRecord` and `domainConcerns` are not exported, and the format is 1.0.0.

- [ ] **Step 3: Add the domain concerns reader to the model**

In `scripts/catalog/model.mjs`, add after `domainAuthority`:

```js
/**
 * Reads the CatalogConcern values a guidance domain lists. Validation of the values is the domains
 * rule's job (B12); this reader only takes what the file gives.
 * @param {import("./types.mjs").DomainFile|undefined} domain  Undefined when no such domain exists.
 * @returns {string[]} The text items of the domain's concerns list, in file order; [] when the
 *   domain lists none or does not exist.
 */
export function domainConcerns(domain) {
  const concerns = domain?.doc.frontmatter.concerns;
  return Array.isArray(concerns) ? concerns.filter((item) => typeof item === "string") : [];
}
```

- [ ] **Step 4: Write format 1.1.0 in the index builder**

In `scripts/catalog/index-builder.mjs`:

Replace
```js
import { deriveRelationships, domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
```
with
```js
import { deriveRelationships, domainAuthority, domainConcerns, domainMap, readableDomains, readableEntries } from "./model.mjs";
```

Replace
```js
/** The format version this builder writes. */
export const FORMAT_VERSION = "1.0.0";
```
with
```js
/** The format version this builder writes. */
export const FORMAT_VERSION = "1.1.0";

/**
 * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
 * @param {{dimensions?: Record<string, {description?: string, values?: unknown[]}>}|null} vocabulary
 *   The parsed catalog/applicability-vocabulary.yml, or null.
 * @returns {Record<string, {description?: string, values: string[]}>} Every dimension in file
 *   order, with its values in file order and its description when the file gives one; {} when
 *   there are none.
 */
export function vocabularyRecord(vocabulary) {
  const dimensions = vocabulary?.dimensions;
  if (dimensions === null || typeof dimensions !== "object" || Array.isArray(dimensions)) return {};
  return Object.fromEntries(
    Object.entries(dimensions).map(([name, dimension]) => [
      name,
      {
        ...(typeof dimension?.description === "string" ? { description: dimension.description } : {}),
        values: Array.isArray(dimension?.values) ? dimension.values.map(String) : [],
      },
    ]),
  );
}
```

In the domain record, replace
```js
      ...domainAuthority(domain),
      lastConfirmed: frontmatter.lastConfirmed ? String(frontmatter.lastConfirmed) : null,
```
with
```js
      ...domainAuthority(domain),
      concerns: domainConcerns(domain),
      lastConfirmed: frontmatter.lastConfirmed ? String(frontmatter.lastConfirmed) : null,
```

Replace
```js
    catalog: { name: catalog.settings.name ?? "Architecture catalog", contactRoute: catalog.settings.contactRoute ?? "" },
```
with
```js
    catalog: {
      name: catalog.settings.name ?? "Architecture catalog",
      contactRoute: catalog.settings.contactRoute ?? "",
      vocabulary: vocabularyRecord(catalog.vocabulary),
    },
```

- [ ] **Step 5: Extend the schema**

In `schemas/semantic-index.v1.schema.json`:

Replace
```json
        "name": { "type": "string" },
        "contactRoute": { "type": "string" }
      }
    },
```
with
```json
        "name": { "type": "string" },
        "contactRoute": { "type": "string" },
        "vocabulary": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "required": ["values"],
            "properties": {
              "description": { "type": "string" },
              "values": { "type": "array", "items": { "type": "string" } }
            }
          }
        }
      }
    },
```

Replace
```json
    "strength": { "enum": ["Preferred", "Permitted", "Discouraged", "Prohibited"] },
```
with
```json
    "strength": { "enum": ["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"] },
    "concern": {
      "enum": ["identity", "storage", "messaging", "scheduling", "integration", "mobile", "access", "scaling", "availability", "backup", "security", "other"]
    },
```

In `domainRecord`'s properties, replace
```json
        "contactRoute": { "$ref": "#/$defs/nullableText" },
        "lastConfirmed": { "$ref": "#/$defs/nullableText" },
```
with
```json
        "contactRoute": { "$ref": "#/$defs/nullableText" },
        "concerns": { "type": "array", "uniqueItems": true, "items": { "$ref": "#/$defs/concern" } },
        "lastConfirmed": { "$ref": "#/$defs/nullableText" },
```

`domainRecord`'s `required` list does not change: the two new fields are optional, so a 1.0.0
index still validates (Q5).

- [ ] **Step 6: Describe 1.1.0 in the format document**

In `docs/semantic-index-format.md`:

Replace
```md
only. Readers must ignore fields they do not know, and use only the vector sets they understand.
```
with
```md
only. Readers must ignore fields they do not know, and use only the vector sets they understand.
Readers must tolerate a `strength` value they do not know, as they tolerate a field they do not
know: treat it as guidance of unknown strength rather than refusing the index.

Format 1.1.0 added `catalog.vocabulary`, each domain record's `concerns`, and the strength
`Required`. A 1.0.0 index has none of them, and is still valid against this schema.
```

Replace
```md
| `catalog` | object | The catalog's `name` and its own `contactRoute`, the first port of call when a domain has no authority yet. |
```
with
```md
| `catalog` | object | The catalog's `name`, its own `contactRoute`, the first port of call when a domain has no authority yet, and its `vocabulary`. |
```

Replace
```md
| `contactRoute` | text | How to reach the catalog's maintainers and the compliance team. |
```
with
```md
| `contactRoute` | text | How to reach the catalog's maintainers and the compliance team. |
| `vocabulary` | object | From 1.1.0. The `ApplicabilityVocabulary`: each dimension, keyed by its name in the order the vocabulary file gives, with its `values` in that file's order and its `description` when it has one. |
```

Replace
```md
| `strength` | text | Its `GuidanceStrength`: `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. |
```
with
```md
| `strength` | text | Its `GuidanceStrength`: `Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. `Required` marks a house mandate. |
```

Replace
```md
| `contactRoute` | text or null | How to reach the authority; null when no authority is assigned yet. |
| `lastConfirmed` | text or null | The date the authority was last confirmed, as `YYYY-MM-DD`. |
```
with
```md
| `contactRoute` | text or null | How to reach the authority; null when no authority is assigned yet. |
| `concerns` | list | From 1.1.0. The `CatalogConcern` values the domain's entries answer, in the order its file lists them; empty when it lists none. An entry answers the concerns of every domain it belongs to. |
| `lastConfirmed` | text or null | The date the authority was last confirmed, as `YYYY-MM-DD`. |
```

In the example, replace
```json
  "formatVersion": "1.0.0",
```
with
```json
  "formatVersion": "1.1.0",
```
replace
```json
  "catalog": { "name": "Architecture catalog", "contactRoute": "Raise an issue" },
```
with
```json
  "catalog": {
    "name": "Architecture catalog",
    "contactRoute": "Raise an issue",
    "vocabulary": { "workload-type": { "description": "The kind of workload.", "values": ["online", "batch"] } }
  },
```
and replace
```json
      "contactRoute": null,
      "lastConfirmed": null,
```
with
```json
      "contactRoute": null,
      "concerns": ["integration"],
      "lastConfirmed": null,
```

- [ ] **Step 7: Run the tests and see them pass**

Run: `node --test scripts/catalog/index-format-1-1.test.mjs scripts/catalog/index-builder.test.mjs scripts/catalog/index-format.test.mjs`
Expected: PASS. `index-format.test.mjs` is unchanged: its 1.0.0 sample still validates (Q5).

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): index format 1.1.0 with vocabulary and domain concerns"
git push
```

### Task 4: The snapshot builder

**Files:**
- Create: `scripts/catalog/snapshot.mjs`
- Test: `scripts/catalog/snapshot.test.mjs`

**Interfaces:**

Consumes `CONTRACT_VERSION`, `MAX_ENTRIES`, `MAX_BYTES` (Task 2), `byKey` (Task 1) and a format
1.1.0 index (Task 3). Produces C16: the shape in [the overview](00-overview.md#the-catalogsnapshot-tasks-4-15-17-18),
with every field the contract requires. Tasks 15, 17 and 18 extend `snapshotEntry` and nothing else.

```js
// scripts/catalog/snapshot.mjs
/** The contract's kind for each catalog entry kind (U9). */
export const KINDS = Object.freeze({ ArchitecturePattern: "pattern", TechnologyChoice: "technology" });

/** A snapshot over one of the CatalogContract's limits (Q3). */
export class SnapshotLimitError extends Error {
  /** @param {string} message  Names the limit and the actual size. */
  constructor(message) {}
}

/**
 * What every entry's mapping may read besides its own record.
 * @typedef {object} SnapshotContext
 * @property {Map<string, object>} domains  Domain record by id.
 * @property {string} contact               The catalog's own contact route; "" when it has none.
 */

/**
 * Maps one entry record onto the contract's entry.
 * @param {object} record  An entry record of a SemanticIndex.
 * @param {SnapshotContext} context
 * @returns {object} The contract entry, with its fields in the fixed order.
 */
export function snapshotEntry(record, context) {}

/**
 * Transforms a SemanticIndex into a CatalogSnapshot (ADR 0007). Pure: reads only the index.
 * @param {object} index  A SemanticIndexFile of format 1.1.0 or later.
 * @returns {object} The snapshot, fields in the fixed order.
 */
export function buildSnapshot(index) {}

/**
 * Builds the snapshot and its file text, refusing one over the contract's limits (Q3).
 * @param {object} index
 * @returns {{snapshot: object, text: string}} text is JSON with two-space indentation and a
 *   final newline.
 * @throws {SnapshotLimitError} When it would hold more than MAX_ENTRIES entries or be more than
 *   MAX_BYTES bytes.
 */
export function renderSnapshot(index) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/snapshot.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BYTES } from "./contract.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { buildIndex } from "./index-builder.mjs";
import { buildSnapshot, renderSnapshot, SnapshotLimitError } from "./snapshot.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, searchCatalogFiles, TEST_REVISION } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CONTRACT_ENTRY_FIELDS = ["id", "title", "summary", "kind", "strength", "link", "applicability", "concerns", "alternatives", "domain", "agentConsiderations", "sources"];
const CONTRACT_TOP_FIELDS = ["contractVersion", "name", "revision", "contact", "vocabulary", "entries"];

/**
 * @param {Record<string, string|null>} files
 * @param {{embedders?: object[], generatedAt?: string}} [options]
 * @returns {Promise<object>} The index at TEST_REVISION.
 */
function indexOf(files, { embedders = [], generatedAt = "2026-12-07T09:00:00.000Z" } = {}) {
  return buildIndex({ catalog: catalogFrom(files), revision: TEST_REVISION, repository: REPOSITORY, generatedAt, embedders });
}

/** @returns {Record<string, string>} The search catalog plus aws-batch, tagged batch, as B16 sets out. */
function withAwsBatch() {
  return {
    ...searchCatalogFiles(),
    "catalog/technologies/aws-batch.md": entryMarkdown(
      {
        id: "aws-batch",
        kind: "TechnologyChoice",
        title: "AWS Batch",
        strength: "Preferred",
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: "batch" }],
      },
      { Description: "Runs batch jobs on managed compute. It scales to the queue.", "Agent considerations": "- Size job queues per workload." },
    ),
  };
}

test("B2: the header describes the catalog, at the full revision, with nothing the contract does not define", async () => {
  const files = {
    ...minimalCatalogFiles(),
    "catalog/catalog.yml": "name: Architecture catalog\ncontactRoute: Raise an issue in the architecture-catalog repository\n",
  };
  const snapshot = buildSnapshot(await indexOf(files));
  assert.equal(snapshot.contractVersion, "1.0.0");
  assert.equal(snapshot.name, "Architecture catalog");
  assert.equal(snapshot.revision, TEST_REVISION);
  assert.equal(snapshot.revision.length, 40);
  assert.equal(snapshot.contact, "Raise an issue in the architecture-catalog repository");
  assert.equal(JSON.stringify(snapshot.vocabulary), JSON.stringify({ "workload-type": ["online", "batch"] }));
  assert.deepEqual(Object.keys(snapshot), CONTRACT_TOP_FIELDS);
  assert.doesNotMatch(JSON.stringify(snapshot), /vector|generatedAt/);
});

test("B2: a catalog with no contact route of its own has no contact field", async () => {
  const snapshot = buildSnapshot(await indexOf({ ...minimalCatalogFiles(), "catalog/catalog.yml": "name: Architecture catalog\n" }));
  assert.ok(!Object.hasOwn(snapshot, "contact"));
});

test("B4: every vocabulary dimension reaches the snapshot, keyed by name, values in file order, and nothing else", async () => {
  const files = {
    ...minimalCatalogFiles(),
    "catalog/applicability-vocabulary.yml":
      "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n  hosting:\n    description: Where it runs.\n    values:\n      - on-premises\n      - aws\n",
  };
  const snapshot = buildSnapshot(await indexOf(files));
  assert.equal(JSON.stringify(snapshot.vocabulary), JSON.stringify({ "workload-type": ["online", "batch"], hosting: ["on-premises", "aws"] }));
});

test("B15: exactly one entry per entry record, sorted by id, and none for a domain", async () => {
  const index = await indexOf(withAwsBatch());
  const snapshot = buildSnapshot(index);
  const entryIds = index.records.filter((r) => r.type === "entry").map((r) => r.id);
  assert.deepEqual(snapshot.entries.map((e) => e.id), ["aws-batch", "circuit-breaker", "legacy-esb"]);
  assert.equal(snapshot.entries.length, entryIds.length);
  assert.ok(!snapshot.entries.some((e) => ["integration", "identity-and-access"].includes(e.id)));
});

test("B15: a catalog with no entries gives an empty entries list", async () => {
  const files = minimalCatalogFiles();
  delete files["catalog/patterns/circuit-breaker.md"];
  delete files["catalog/technologies/legacy-esb.md"];
  assert.deepEqual(buildSnapshot(await indexOf(files)).entries, []);
});

test("B16, B5: required fields map from the index record", async () => {
  const index = await indexOf(withAwsBatch());
  const snapshot = buildSnapshot(index);
  const record = (id) => index.records.find((r) => r.key === `entry:${id}`);
  const aws = snapshot.entries.find((e) => e.id === "aws-batch");
  assert.equal(aws.title, "AWS Batch");
  assert.equal(aws.kind, "technology");
  assert.equal(aws.strength, "preferred");
  assert.equal(aws.summary, record("aws-batch").summary);
  assert.equal(aws.link, record("aws-batch").link);
  assert.deepEqual(aws.applicability, ["workload-type:batch"]);
  const breaker = snapshot.entries.find((e) => e.id === "circuit-breaker");
  assert.equal(breaker.kind, "pattern");
  assert.deepEqual(breaker.applicability, []);
  assert.equal(snapshot.revision, index.catalogRevision);
});

test("B11: an entry written before this feature, with no field added, has every field the contract requires", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  for (const entry of snapshot.entries) {
    for (const field of ["id", "title", "summary", "kind", "strength", "link", "applicability"]) {
      assert.ok(Object.hasOwn(entry, field), `${entry.id} has ${field}`);
    }
    assert.ok(entry.summary.length > 0 && entry.title.length > 0);
    assert.match(entry.link, /^https:\/\/github\.com\//);
  }
});

test("Q1: fields are written in one fixed order", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  for (const entry of snapshot.entries) {
    const keys = Object.keys(entry);
    assert.deepEqual(keys, CONTRACT_ENTRY_FIELDS.filter((field) => keys.includes(field)));
  }
});

test("Q1: two builds from the same revision are byte-identical, whatever the build time and the vectors", async () => {
  const first = renderSnapshot(await indexOf(withAwsBatch())).text;
  const second = renderSnapshot(await indexOf(withAwsBatch(), { embedders: [fakeEmbedder()], generatedAt: "2027-01-01T00:00:00.000Z" })).text;
  assert.equal(first, second);
  assert.ok(first.endsWith("}\n"));
  assert.equal(first, `${JSON.stringify(JSON.parse(first), null, 2)}\n`);
});

test("Q3: more than 1,000 entries is refused, naming the limit and the size", () => {
  const records = Array.from({ length: 1001 }, (_, n) => ({
    type: "entry",
    id: `entry-${String(n).padStart(4, "0")}`,
    kind: "ArchitecturePattern",
    title: "T",
    strength: "Preferred",
    summary: "S.",
    link: "https://github.com/o/r/blob/x/y.md",
    domains: [],
    applicability: [],
    agentConsiderations: [],
    alternatives: [],
    sources: [],
  }));
  const index = { catalogRevision: TEST_REVISION, catalog: { name: "C", contactRoute: "", vocabulary: {} }, records };
  assert.throws(() => renderSnapshot(index), (error) => error instanceof SnapshotLimitError && /1001 entries/.test(error.message) && /limit of 1000/.test(error.message));
  index.records.pop();
  assert.equal(renderSnapshot(index).snapshot.entries.length, 1000);
});

test("Q3: more than 5 MB is refused, naming the limit and the size", () => {
  const record = { type: "entry", id: "big", kind: "TechnologyChoice", title: "Big", strength: "Permitted", summary: "x".repeat(MAX_BYTES), link: "https://github.com/o/r/blob/x/y.md", domains: [], applicability: [], agentConsiderations: [], alternatives: [], sources: [] };
  const index = { catalogRevision: TEST_REVISION, catalog: { name: "C", contactRoute: "", vocabulary: {} }, records: [record] };
  assert.throws(() => renderSnapshot(index), (error) => error instanceof SnapshotLimitError && /bytes, over the CatalogContract's limit of 5242880 bytes/.test(error.message));
});

/**
 * Collects every string and number in a value, keys excluded.
 * @param {unknown} value
 * @param {Set<string>} into
 * @returns {Set<string>}
 */
function leaves(value, into = new Set()) {
  if (Array.isArray(value)) for (const item of value) leaves(item, into);
  else if (value !== null && typeof value === "object") for (const item of Object.values(value)) leaves(item, into);
  else if (value !== undefined && value !== null) into.add(String(value));
  return into;
}

/**
 * Collects every key used anywhere in a value.
 * @param {unknown} value
 * @param {Set<string>} into
 * @returns {Set<string>}
 */
function keysOf(value, into = new Set()) {
  if (Array.isArray(value)) for (const item of value) keysOf(item, into);
  else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      keysOf(item, into);
    }
  }
  return into;
}

/**
 * Q4, read in the wider sense the owner set on issue #54: every snapshot value is a value the index
 * holds at the same revision, or one of the mappings the behaviours define.
 * @param {object} index
 * @param {object} snapshot
 * @returns {void}
 */
function assertNothingLeaks(index, snapshot) {
  const held = leaves(index);
  const mappings = new Set(["1.0.0", "pattern", "technology", "required", "preferred", "permitted", "discouraged", "prohibited"]);
  for (const record of index.records) for (const tag of record.applicability ?? []) mappings.add(`${tag.dimension}:${tag.value}`);
  for (const value of leaves(snapshot)) assert.ok(held.has(value) || mappings.has(value), `the snapshot value ${JSON.stringify(value)} is not in the index`);
  const vocabularyKeys = Object.keys(index.catalog.vocabulary ?? {});
  const sourceKeys = [...keysOf(index.records.flatMap((r) => r.sources ?? []))];
  const allowed = new Set([...CONTRACT_TOP_FIELDS, ...CONTRACT_ENTRY_FIELDS, "name", "authority", "contact", ...vocabularyKeys, ...sourceKeys]);
  for (const key of keysOf(snapshot)) assert.ok(allowed.has(key), `the snapshot field ${key} is not a contract field`);
}

test("Q4: nothing new leaks into the snapshot", async () => {
  const index = await indexOf(withAwsBatch(), { embedders: [fakeEmbedder()] });
  assertNothingLeaks(index, buildSnapshot(index));
});

test("Q4: the leak check catches a value the index does not hold", async () => {
  const index = await indexOf(withAwsBatch());
  const snapshot = buildSnapshot(index);
  snapshot.entries[0].title = "Invented";
  assert.throws(() => assertNothingLeaks(index, snapshot), /Invented/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: FAIL, because `./snapshot.mjs` does not exist.

- [ ] **Step 3: Write the builder**

File: scripts/catalog/snapshot.mjs

```js
// The snapshot builder (C16, ADR 0007): a pure transform of a SemanticIndex into a
// CatalogSnapshot that meets the CatalogContract. It reads only the index, never the catalog's
// files, so the snapshot holds nothing the index lacks (Q4) and both name the same revision and
// links (B5). Fields are written in one fixed order with no time, so the same index always gives
// the same bytes (Q1).

import { CONTRACT_VERSION, MAX_BYTES, MAX_ENTRIES } from "./contract.mjs";
import { byKey } from "./order.mjs";

/** The contract's kind for each catalog entry kind (U9). */
export const KINDS = Object.freeze({ ArchitecturePattern: "pattern", TechnologyChoice: "technology" });

/** A snapshot over one of the CatalogContract's limits (Q3). */
export class SnapshotLimitError extends Error {
  /** @param {string} message  Names the limit and the actual size. */
  constructor(message) {
    super(message);
    this.name = "SnapshotLimitError";
  }
}

/**
 * What every entry's mapping may read besides its own record.
 * @typedef {object} SnapshotContext
 * @property {Map<string, object>} domains  Domain record by id.
 * @property {string} contact               The catalog's own contact route; "" when it has none.
 */

/**
 * Maps one entry record onto the contract's entry.
 * @param {object} record  An entry record of a SemanticIndex.
 * @param {SnapshotContext} context
 * @returns {object} The contract entry, with its fields in the fixed order.
 */
export function snapshotEntry(record, context) {
  return {
    id: record.id,
    title: record.title,
    summary: record.summary,
    kind: KINDS[record.kind],
    strength: String(record.strength).toLowerCase(),
    link: record.link,
    applicability: (record.applicability ?? []).map(({ dimension, value }) => `${dimension}:${value}`),
  };
}

/**
 * Maps the index's vocabulary onto the contract's: each dimension to its list of values (B4).
 * @param {object} index
 * @returns {Record<string, string[]>} In the index's dimension order.
 */
function vocabularyOf(index) {
  const vocabulary = index.catalog?.vocabulary ?? {};
  return Object.fromEntries(Object.entries(vocabulary).map(([dimension, { values }]) => [dimension, [...(values ?? [])]]));
}

/**
 * Transforms a SemanticIndex into a CatalogSnapshot (ADR 0007). Pure: reads only the index.
 * @param {object} index  A SemanticIndexFile of format 1.1.0 or later.
 * @returns {object} The snapshot, fields in the fixed order.
 */
export function buildSnapshot(index) {
  const contact = index.catalog?.contactRoute ?? "";
  /** @type {SnapshotContext} */
  const context = {
    domains: new Map(index.records.filter((record) => record.type === "domain").map((record) => [record.id, record])),
    contact,
  };
  const entries = index.records
    .filter((record) => record.type === "entry")
    .sort(byKey((record) => record.id))
    .map((record) => snapshotEntry(record, context));
  return {
    contractVersion: CONTRACT_VERSION,
    name: index.catalog.name,
    revision: index.catalogRevision,
    ...(contact ? { contact } : {}),
    vocabulary: vocabularyOf(index),
    entries,
  };
}

/**
 * Builds the snapshot and its file text, refusing one over the contract's limits (Q3).
 * @param {object} index
 * @returns {{snapshot: object, text: string}} text is JSON with two-space indentation and a
 *   final newline.
 * @throws {SnapshotLimitError} When it would hold more than MAX_ENTRIES entries or be more than
 *   MAX_BYTES bytes.
 */
export function renderSnapshot(index) {
  const snapshot = buildSnapshot(index);
  if (snapshot.entries.length > MAX_ENTRIES) {
    throw new SnapshotLimitError(`the snapshot would hold ${snapshot.entries.length} entries, over the CatalogContract's limit of ${MAX_ENTRIES}`);
  }
  const text = `${JSON.stringify(snapshot, null, 2)}\n`;
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes > MAX_BYTES) {
    throw new SnapshotLimitError(`the snapshot would be ${bytes} bytes, over the CatalogContract's limit of ${MAX_BYTES} bytes (5 MB)`);
  }
  return { snapshot, text };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): build the catalog snapshot from the index"
git push
```

### Task 5: The `snapshot` subcommand

**Files:**
- Create: `scripts/catalog/commands/snapshot.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Modify: `scripts/catalog/git.mjs`
- Test: `scripts/catalog/commands/snapshot.test.mjs`

**Interfaces:**

Consumes `renderSnapshot` (Task 4), `buildIndex` and `validateCatalog`. Produces the subcommand,
and two helpers that `validate` reuses in Task 11:

```js
// scripts/catalog/git.mjs (added)
/**
 * Reads the GitHub repository the clone's origin remote points at.
 * @param {string} cwd  Repository folder.
 * @returns {string|null} owner/name, or null when there is no origin or it is not on github.com.
 */
export function originRepository(cwd) {}

/**
 * Says which repository the links in an index or snapshot name.
 * @param {{given?: string, env: Record<string, string|undefined>, cwd: string}} input  given is
 *   the --repository option.
 * @returns {{repository: string, from: "option"|"environment"|"origin"|"none"}} When nothing names
 *   one, repository is "local/catalog" and from is "none".
 */
export function linkRepository({ given, env, cwd }) {}

// scripts/catalog/commands/snapshot.mjs
/**
 * Builds the index records at a revision with no embedder, after checking the catalog validates.
 * @param {{cwd: string, revision: string, repository: string}} input  revision is any ref.
 * @returns {Promise<{ok: true, commit: string, index: object}|{ok: false, message: string}>}
 *   message is whole lines saying why nothing was built.
 * @throws {import("../git.mjs").GitError} When the ref names no commit.
 */
export async function indexAtRevision({ cwd, revision, repository }) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/commands/snapshot.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { linkRepository, originRepository } from "../git.mjs";
import { captureIo, entryMarkdown, gitRepoWith, gitRepoWithOrigin, searchCatalogFiles } from "../test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";

test("B9, Q1: a snapshot from a built index and one from the revision are byte-identical", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const io = () => captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["index", "--revision", "HEAD", "--out", "dist/semantic-index.json"], io().io), EXIT.OK);
  const fromIndex = io();
  assert.equal(await main(["snapshot", "--index", "dist/semantic-index.json", "--out", "dist/a.json"], fromIndex.io), EXIT.OK);
  const fromRevision = io();
  assert.equal(await main(["snapshot", "--revision", "HEAD", "--out", "dist/b.json"], fromRevision.io), EXIT.OK);
  const a = readFileSync(join(repo.root, "dist/a.json"));
  assert.ok(a.equals(readFileSync(join(repo.root, "dist/b.json"))));
  const sha = createHash("sha256").update(a).digest("hex");
  assert.equal(fromIndex.stdout(), `Wrote dist/a.json: 2 entries at revision ${repo.first}, sha256 ${sha}.\n`);
  assert.equal(fromRevision.stdout(), `Wrote dist/b.json: 2 entries at revision ${repo.first}, sha256 ${sha}.\n`);
});

test("the default output is dist/catalog-snapshot.json", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["snapshot", "--revision", "HEAD"], c.io), EXIT.OK);
  assert.equal(JSON.parse(readFileSync(join(repo.root, "dist/catalog-snapshot.json"), "utf8")).revision, repo.first);
});

test("a catalog that does not validate at the revision gives no snapshot", async () => {
  const files = searchCatalogFiles();
  files["catalog/technologies/legacy-esb.md"] = entryMarkdown({ id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] });
  const repo = gitRepoWith(files);
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["snapshot", "--revision", "HEAD"], c.io), EXIT.FAILED);
  assert.match(c.stderr(), /does not validate, so no snapshot was built/);
  assert.ok(!existsSync(join(repo.root, "dist/catalog-snapshot.json")));
});

test("exactly one of --index and --revision is given", async () => {
  const neither = captureIo();
  assert.equal(await main(["snapshot"], neither.io), EXIT.ERROR);
  assert.match(neither.stderr(), /give --index <file> or --revision <ref>/);
  const both = captureIo();
  assert.equal(await main(["snapshot", "--index", "x.json", "--revision", "HEAD"], both.io), EXIT.ERROR);
  assert.match(both.stderr(), /not both/);
});

test("links name --repository, then GITHUB_REPOSITORY, then the GitHub origin, then local/catalog", () => {
  const repo = gitRepoWith(searchCatalogFiles());
  assert.deepEqual(linkRepository({ given: "a/b", env: { GITHUB_REPOSITORY: "c/d" }, cwd: repo.root }), { repository: "a/b", from: "option" });
  assert.deepEqual(linkRepository({ env: { GITHUB_REPOSITORY: "c/d" }, cwd: repo.root }), { repository: "c/d", from: "environment" });
  assert.deepEqual(linkRepository({ env: {}, cwd: repo.root }), { repository: "local/catalog", from: "none" });
});

test("originRepository reads owner/name from a GitHub origin in https or ssh form, and nothing else", () => {
  const repo = gitRepoWithOrigin(searchCatalogFiles());
  assert.equal(originRepository(repo.root), null, "a local bare clone is not on GitHub");
  for (const url of ["https://github.com/example-org/architecture-catalog.git", "git@github.com:example-org/architecture-catalog.git", "https://github.com/example-org/architecture-catalog"]) {
    repo.run("remote", "set-url", "origin", url);
    assert.equal(originRepository(repo.root), REPOSITORY, url);
  }
  assert.deepEqual(linkRepository({ env: {}, cwd: repo.root }), { repository: REPOSITORY, from: "origin" });
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/commands/snapshot.test.mjs`
Expected: FAIL: `linkRepository` is not exported, and `snapshot` is an unknown subcommand.

- [ ] **Step 3: Add the repository helpers to `git.mjs`**

Append to `scripts/catalog/git.mjs`:

```js
const GITHUB_REMOTE = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

/**
 * Reads the GitHub repository the clone's origin remote points at.
 * @param {string} cwd  Repository folder.
 * @returns {string|null} owner/name, or null when there is no origin or it is not on github.com.
 */
export function originRepository(cwd) {
  let url;
  try {
    url = git(["remote", "get-url", "origin"], { cwd }).trim();
  } catch {
    return null;
  }
  const match = url.match(GITHUB_REMOTE);
  return match ? `${match[1]}/${match[2]}` : null;
}

/**
 * Says which repository the links in an index or snapshot name.
 * @param {{given?: string, env: Record<string, string|undefined>, cwd: string}} input  given is
 *   the --repository option.
 * @returns {{repository: string, from: "option"|"environment"|"origin"|"none"}} When nothing names
 *   one, repository is "local/catalog" and from is "none".
 */
export function linkRepository({ given, env, cwd }) {
  if (given) return { repository: given, from: "option" };
  if (env.GITHUB_REPOSITORY) return { repository: env.GITHUB_REPOSITORY, from: "environment" };
  const origin = originRepository(cwd);
  if (origin) return { repository: origin, from: "origin" };
  return { repository: "local/catalog", from: "none" };
}
```

- [ ] **Step 4: Write the subcommand**

File: scripts/catalog/commands/snapshot.mjs

```js
// snapshot: builds the CatalogSnapshot (C16) from a built SemanticIndex file, as the publication
// does, or from a catalog revision, as a pull request and a laptop do, with no search model
// (ADR 0007). The same revision gives the same bytes either way (Q1, B9).

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { linkRepository, resolveCommit } from "../git.mjs";
import { buildIndex } from "../index-builder.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { renderSnapshot, SnapshotLimitError } from "../snapshot.mjs";
import { gitSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";

/** One line for the help text. */
export const summary = "Build the CatalogSnapshot from a built index or a catalog revision.";

/** Never read by the snapshot; fixed so that nothing in a snapshot run depends on the clock. */
const NO_TIME = "1970-01-01T00:00:00.000Z";

/**
 * Builds the index records at a revision with no embedder, after checking the catalog validates.
 * @param {{cwd: string, revision: string, repository: string}} input  revision is any ref.
 * @returns {Promise<{ok: true, commit: string, index: object}|{ok: false, message: string}>}
 *   message is whole lines saying why nothing was built.
 * @throws {import("../git.mjs").GitError} When the ref names no commit.
 */
export async function indexAtRevision({ cwd, revision, repository }) {
  const commit = resolveCommit(revision, cwd);
  const catalog = loadCatalog(gitSource(commit, cwd));
  const validation = validateCatalog({ head: catalog });
  if (validation.errors.length > 0) {
    return { ok: false, message: `${formatFindings("Validation rules", validation)}The catalog at ${commit} does not validate, so no snapshot was built.\n` };
  }
  return { ok: true, commit, index: await buildIndex({ catalog, revision: commit, repository, generatedAt: NO_TIME }) };
}

/**
 * Builds and writes the snapshot.
 * @param {string[]} argv  --index <file> or --revision <ref>; --repository owner/name (with
 *   --revision; defaults as linkRepository says); --out <file> (default dist/catalog-snapshot.json).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when written; EXIT.FAILED when the catalog does not validate
 *   or the snapshot is over a contract limit.
 * @throws {UsageError} When neither or both sources are given, or the revision names no commit.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    index: { type: "string" },
    revision: { type: "string" },
    repository: { type: "string" },
    out: { type: "string", default: "dist/catalog-snapshot.json" },
  });
  if (values.index === undefined && values.revision === undefined) throw new UsageError("give --index <file> or --revision <ref>");
  if (values.index !== undefined && values.revision !== undefined) throw new UsageError("give --index <file> or --revision <ref>, not both");
  let index;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
  } else {
    const { repository } = linkRepository({ given: values.repository, env: io.env, cwd: io.cwd });
    let built;
    try {
      built = await indexAtRevision({ cwd: io.cwd, revision: values.revision, repository });
    } catch {
      throw new UsageError(`--revision ${values.revision} is not a commit in this repository`);
    }
    if (!built.ok) {
      io.stderr(built.message);
      return EXIT.FAILED;
    }
    index = built.index;
  }
  let rendered;
  try {
    rendered = renderSnapshot(index);
  } catch (error) {
    if (!(error instanceof SnapshotLimitError)) throw error;
    io.stderr(`No snapshot was written: ${error.message}.\n`);
    return EXIT.FAILED;
  }
  const out = resolve(io.cwd, values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, rendered.text);
  const count = rendered.snapshot.entries.length;
  const sha = createHash("sha256").update(rendered.text).digest("hex");
  io.stdout(`Wrote ${values.out}: ${count} ${count === 1 ? "entry" : "entries"} at revision ${rendered.snapshot.revision}, sha256 ${sha}.\n`);
  return EXIT.OK;
}
```

- [ ] **Step 5: Register the subcommand**

In `scripts/catalog/commands/registry.mjs`, replace
```js
  similar: () => import("./similar.mjs"),
```
with
```js
  similar: () => import("./similar.mjs"),
  snapshot: () => import("./snapshot.mjs"),
```

- [ ] **Step 6: Run the test and see it pass**

Run: `node --test scripts/catalog/commands/snapshot.test.mjs`
Expected: PASS.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass. If a help-text test lists every subcommand, add `snapshot` to its expected
list in alphabetical order.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): snapshot subcommand"
git push
```

### Task 6: The contract check runner

**Files:**
- Create: `scripts/catalog/contract-check.mjs`
- Modify: `scripts/catalog/types.mjs`
- Modify: `scripts/catalog/cli.mjs`
- Modify: `scripts/catalog/test-support.mjs`
- Test: `scripts/catalog/contract-check.test.mjs`

**Interfaces:**

Consumes the contract constants (Task 2), `finding` and `formatFindings`. Produces C17's library,
and `io.contract` as [the overview](00-overview.md#the-contract-check-process-seam-task-6) describes.

```js
// scripts/catalog/contract-check.mjs
/** How long the npx check may run before it is stopped, in milliseconds. */
export const CHECK_TIMEOUT_MS = 120000;
/** Where the CatalogContract's check is fetched from. */
export const CONTRACT_URL = "https://github.com/jamiemitchellconsultants/pencils-down.git";

/** @returns {import("./types.mjs").ContractProcess} The real git ls-remote and npx. */
export function defaultContractProcess() {}

/**
 * Picks the commit a tag points at from `git ls-remote` output, peeling an annotated tag.
 * @param {string} output  Lines of "<sha>\t<ref>".
 * @param {string} [tag]  Defaults to CONTRACT_TAG.
 * @returns {string} The 40-character commit.
 * @throws {Error} When the output names no such tag.
 */
export function resolveCheckCommit(output, tag) {}

/**
 * Turns the check's output into findings, by entry id and field.
 * @param {string} output  The check's standard output.
 * @param {{paths: Map<string, string>, file: string}} where  Entry id → its catalog file, and the
 *   snapshot file to name for findings about the snapshot as a whole.
 * @returns {{errors: import("./types.mjs").Finding[], warnings: import("./types.mjs").Finding[], other: string[]}}
 *   other holds every non-empty line the runner does not read, except the check's count line.
 */
export function parseCheckOutput(output, where) {}

/**
 * Runs the CatalogContract's check on a snapshot file at the commit the contract's major tag
 * points at (ADR 0009).
 * @param {{file: string, label: string, process: import("./types.mjs").ContractProcess, format?: "text"|"github"}} input
 *   file is the absolute path; label is how to name it in output.
 * @returns {{ok: boolean, commit: string|null, text: string}} ok only when the check exited 0;
 *   commit is null when the tag could not be resolved; text is whole lines, starting with the
 *   commit line when there is a commit.
 */
export function runContractCheck({ file, label, process, format }) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/contract-check.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONTRACT_URL, parseCheckOutput, resolveCheckCommit, runContractCheck } from "./contract-check.mjs";
import { FAKE_CHECK_COMMIT, fakeContract, tempDir } from "./test-support.mjs";

const TAG_OBJECT = "b686a51bf6313198d1bc4e148159c28286d961e9";
const PEELED = "4f711add33108434004a6a8fe0068a5b89d6716d";
const REVISION = "0123456789abcdef0123456789abcdef01234567";

/** @returns {{file: string, dir: string}} A snapshot file with two entries. */
function snapshotFile() {
  const dir = tempDir();
  const file = join(dir, "catalog-snapshot.json");
  const link = (path) => `https://github.com/o/r/blob/${REVISION}/${path}`;
  writeFileSync(
    file,
    JSON.stringify({
      revision: REVISION,
      entries: [
        { id: "plain-ftp", link: link("catalog/technologies/plain-ftp.md") },
        { id: "circuit-breaker", link: link("catalog/patterns/circuit-breaker.md") },
      ],
    }),
  );
  return { file, dir };
}

test("ADR 0009: an annotated tag is peeled to its commit", () => {
  const output = `${TAG_OBJECT}\trefs/tags/catalog-contract-v1\n${PEELED}\trefs/tags/catalog-contract-v1^{}\n`;
  assert.equal(resolveCheckCommit(output), PEELED);
});

test("ADR 0009: a lightweight tag is used as it is", () => {
  assert.equal(resolveCheckCommit(`${PEELED}\trefs/tags/catalog-contract-v1\n`), PEELED);
});

test("a tag that is not there is named", () => {
  assert.throws(() => resolveCheckCommit(`${PEELED}\trefs/tags/catalog-contract-v1.0.0\n`), /the tag catalog-contract-v1 was not found in jamiemitchellconsultants\/pencils-down/);
  assert.throws(() => resolveCheckCommit(""), /not found/);
});

test("ADR 0009: the check runs through npx at the resolved commit, and the first line names it", () => {
  const { file } = snapshotFile();
  const contract = fakeContract();
  const result = runContractCheck({ file, label: "dist/catalog-snapshot.json", process: contract });
  assert.equal(result.ok, true);
  assert.equal(result.commit, FAKE_CHECK_COMMIT);
  assert.equal(result.text.split("\n")[0], `contract check: pencils-down@${FAKE_CHECK_COMMIT} (catalog-contract-v1)`);
  assert.deepEqual(contract.calls.lsRemote, [[CONTRACT_URL, ["refs/tags/catalog-contract-v1", "refs/tags/catalog-contract-v1^{}"]]]);
  assert.deepEqual(contract.calls.npx, [["--yes", `--package=github:jamiemitchellconsultants/pencils-down#${FAKE_CHECK_COMMIT}`, "pencils-down-catalog-check", file]]);
});

test("B8: warnings pass and stay visible, by entry id and field, on the entry's file", () => {
  const { file } = snapshotFile();
  const stdout = ["warning plain-ftp alternatives: a prohibited entry should name an alternative (SHOULD)", "warning circuit-breaker concerns: is missing (SHOULD)", "check: 0 errors, 2 warnings", ""].join("\n");
  const result = runContractCheck({ file, label: "catalog-snapshot.json", process: fakeContract({ stdout }), format: "github" });
  assert.equal(result.ok, true);
  assert.match(result.text, /^Contract check: 0 errors, 2 warnings$/m);
  assert.match(result.text, /^warning catalog\/patterns\/circuit-breaker\.md {2}circuit-breaker concerns: is missing \(SHOULD\)$/m);
  assert.match(result.text, /^::warning file=catalog\/technologies\/plain-ftp\.md,title=plain-ftp alternatives::a prohibited entry should name an alternative \(SHOULD\)$/m);
});

test("B6, B7: exit 2 fails, listing every error by entry id and field", () => {
  const { file } = snapshotFile();
  const stdout = ["error plain-ftp strength: must be equal to one of the allowed values", "error snapshot contractVersion: must match pattern", "check: 2 errors, 0 warnings", ""].join("\n");
  const result = runContractCheck({ file, label: "catalog-snapshot.json", process: fakeContract({ status: 2, stdout }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /^Contract check: 2 errors, 0 warnings$/m);
  assert.match(result.text, /^error {3}catalog\/technologies\/plain-ftp\.md {2}plain-ftp strength: must be equal to one of the allowed values$/m);
  assert.match(result.text, /^error {3}catalog-snapshot\.json {2}snapshot contractVersion: must match pattern$/m);
});

test("a line the runner does not read is shown as it is, and exit 2 still fails with none read", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "catalog-snapshot.json", process: fakeContract({ status: 2, stdout: "ERROR: something new\n" }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /^ERROR: something new$/m);
  assert.match(result.text, /the check exited 2 without an error line the runner reads; its output is above/);
});

test("exit 1 from the check names an unreadable snapshot", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "x.json", process: fakeContract({ status: 1, stdout: "check: cannot read x.json: no such file\n" }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /Contract check: failed; the check could not read x\.json: check: cannot read x\.json: no such file/);
});

test("exit 1 from npx names a failed download, with npx's own words", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "x.json", process: fakeContract({ status: 1, stdout: "", stderr: "npm error code ENOTFOUND\nnpm error network request failed\n" }) });
  assert.equal(result.ok, false);
  assert.match(result.text, new RegExp(`Contract check: failed; npx could not download or start the check at pencils-down@${FAKE_CHECK_COMMIT} \\(exit 1\\)`));
  assert.match(result.text, /^ {2}npm error network request failed$/m);
});

test("a timeout is named", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "x.json", process: fakeContract({ status: null, timedOut: true }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /Contract check: failed; the check did not finish within 120 seconds/);
});

test("a tag that cannot be resolved fails before npx runs, naming the cause", () => {
  const { file } = snapshotFile();
  const contract = fakeContract({ lsRemoteError: new Error("git ls-remote failed: Could not resolve host: github.com") });
  const result = runContractCheck({ file, label: "x.json", process: contract });
  assert.equal(result.ok, false);
  assert.equal(result.commit, null);
  assert.match(result.text, /^Contract check: failed; the tag catalog-contract-v1 could not be resolved in jamiemitchellconsultants\/pencils-down: git ls-remote failed: Could not resolve host: github\.com$/m);
  assert.deepEqual(contract.calls.npx, []);
});

test("parseCheckOutput reads findings, drops the count line and keeps the rest", () => {
  const parsed = parseCheckOutput("warning a concerns: is missing (SHOULD)\ncheck: 0 errors, 1 warnings\nsomething else\n", { paths: new Map([["a", "catalog/patterns/a.md"]]), file: "s.json" });
  assert.deepEqual(parsed.warnings, [{ severity: "warning", rule: "contract-check", file: "catalog/patterns/a.md", item: "a concerns", message: "is missing (SHOULD)" }]);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.other, ["something else"]);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/contract-check.test.mjs`
Expected: FAIL, because `./contract-check.mjs` and `fakeContract` do not exist.

- [ ] **Step 3: Add the process type**

In `scripts/catalog/types.mjs`, replace
```js
 * @property {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 */
```
with
```js
 * @property {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @property {ContractProcess} contract  How the CatalogContract's check is reached (C17).
 */

/**
 * How the toolkit reaches the CatalogContract's check: the two outside processes C17 runs.
 * @typedef {object} ContractProcess
 * @property {(url: string, refs: string[]) => string} lsRemote  Runs `git ls-remote <url> <refs…>`
 *   from outside any clone and returns its standard output. Throws an Error naming git's message
 *   when git fails.
 * @property {(args: string[], options: {timeoutMs: number}) => {status: number|null, stdout: string, stderr: string, timedOut: boolean}} npx
 *   Runs npx with the arguments and returns how it ended.
 */
```

- [ ] **Step 4: Write the runner**

File: scripts/catalog/contract-check.mjs

```js
// The contract check runner (C17, ADR 0009): resolves the CatalogContract's major tag to the
// commit it points at, runs the contract's own check through npx at that commit, and reports the
// commit, so every result names the check that produced it. The check's exit code is the verdict;
// its lines become findings by entry id and field where the runner can read them, and are shown as
// they are where it cannot.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { CHECK_BIN, CONTRACT_REPOSITORY, CONTRACT_TAG } from "./contract.mjs";
import { finding } from "./findings.mjs";
import { git } from "./git.mjs";
import { formatFindings } from "./report.mjs";

/** How long the npx check may run before it is stopped, in milliseconds. */
export const CHECK_TIMEOUT_MS = 120000;

/** Where the CatalogContract's check is fetched from. */
export const CONTRACT_URL = `https://github.com/${CONTRACT_REPOSITORY}.git`;

const FINDING_LINE = /^(error|warning) (\S+) ([^:]+): (.*)$/;
const COUNT_LINE = /^check: \d+ errors?, \d+ warnings?$/;

/**
 * Quotes one argument for the Windows shell, which npx.cmd needs.
 * @param {string} arg
 * @returns {string}
 */
function quoteForWindows(arg) {
  return `"${arg.replace(/"/g, '""')}"`;
}

/** @returns {import("./types.mjs").ContractProcess} The real git ls-remote and npx. */
export function defaultContractProcess() {
  return {
    lsRemote(url, refs) {
      // Run outside the clone, so a token actions/checkout keeps in its config is never sent.
      return String(git(["ls-remote", url, ...refs], { cwd: tmpdir(), env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }));
    },
    npx(args, { timeoutMs }) {
      const windows = process.platform === "win32";
      const result = spawnSync(windows ? "npx.cmd" : "npx", windows ? args.map(quoteForWindows) : args, {
        encoding: "utf8",
        timeout: timeoutMs,
        shell: windows,
        maxBuffer: 64 * 1024 * 1024,
      });
      return {
        status: result.status,
        stdout: result.stdout ?? "",
        stderr: result.stderr || (result.error ? String(result.error.message) : ""),
        timedOut: result.error?.code === "ETIMEDOUT",
      };
    },
  };
}

/**
 * Picks the commit a tag points at from `git ls-remote` output, peeling an annotated tag.
 * @param {string} output  Lines of "<sha>\t<ref>".
 * @param {string} [tag]  Defaults to CONTRACT_TAG.
 * @returns {string} The 40-character commit.
 * @throws {Error} When the output names no such tag.
 */
export function resolveCheckCommit(output, tag = CONTRACT_TAG) {
  const refs = new Map(
    output
      .split("\n")
      .map((line) => line.trim().split(/\s+/))
      .filter((parts) => parts.length === 2)
      .map(([sha, ref]) => [ref, sha]),
  );
  const commit = refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`);
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) throw new Error(`the tag ${tag} was not found in ${CONTRACT_REPOSITORY}`);
  return commit;
}

/**
 * Reads each entry's catalog file from the snapshot's links, for annotations.
 * @param {string} file  The snapshot file.
 * @returns {Map<string, string>} Entry id → repository-relative path; empty when the file cannot
 *   be read.
 */
function entryPaths(file) {
  try {
    const snapshot = JSON.parse(readFileSync(file, "utf8"));
    const marker = `/blob/${snapshot.revision}/`;
    return new Map(
      (snapshot.entries ?? [])
        .filter((entry) => typeof entry?.link === "string" && entry.link.includes(marker))
        .map((entry) => [entry.id, entry.link.slice(entry.link.indexOf(marker) + marker.length)]),
    );
  } catch {
    return new Map();
  }
}

/**
 * Turns the check's output into findings, by entry id and field.
 * @param {string} output  The check's standard output.
 * @param {{paths: Map<string, string>, file: string}} where  Entry id → its catalog file, and the
 *   snapshot file to name for findings about the snapshot as a whole.
 * @returns {{errors: import("./types.mjs").Finding[], warnings: import("./types.mjs").Finding[], other: string[]}}
 *   other holds every non-empty line the runner does not read, except the check's count line.
 */
export function parseCheckOutput(output, { paths, file }) {
  const errors = [];
  const warnings = [];
  const other = [];
  for (const line of output.split("\n").map((text) => text.trimEnd())) {
    const match = line.match(FINDING_LINE);
    if (match) {
      const [, severity, entry, field, message] = match;
      const item = finding("contract-check", paths.get(entry) ?? file, `${entry} ${field}`, message, severity);
      (severity === "error" ? errors : warnings).push(item);
    } else if (line !== "" && !COUNT_LINE.test(line)) {
      other.push(line);
    }
  }
  return { errors, warnings, other };
}

/**
 * @param {string} text  Possibly several lines.
 * @returns {string} The last 20 non-empty lines, each indented by two spaces, ending in "\n".
 */
function tail(text) {
  const lines = text.split("\n").filter((line) => line.trim() !== "").slice(-20);
  return lines.length === 0 ? "" : `${lines.map((line) => `  ${line}`).join("\n")}\n`;
}

/**
 * Runs the CatalogContract's check on a snapshot file at the commit the contract's major tag
 * points at (ADR 0009).
 * @param {{file: string, label: string, process: import("./types.mjs").ContractProcess, format?: "text"|"github"}} input
 *   file is the absolute path; label is how to name it in output.
 * @returns {{ok: boolean, commit: string|null, text: string}} ok only when the check exited 0;
 *   commit is null when the tag could not be resolved; text is whole lines, starting with the
 *   commit line when there is a commit.
 */
export function runContractCheck({ file, label, process: contract, format = "text" }) {
  let commit;
  try {
    commit = resolveCheckCommit(contract.lsRemote(CONTRACT_URL, [`refs/tags/${CONTRACT_TAG}`, `refs/tags/${CONTRACT_TAG}^{}`]));
  } catch (error) {
    const cause = String(error.message).split("\n")[0];
    return { ok: false, commit: null, text: `Contract check: failed; the tag ${CONTRACT_TAG} could not be resolved in ${CONTRACT_REPOSITORY}: ${cause}\n` };
  }
  const header = `contract check: pencils-down@${commit} (${CONTRACT_TAG})\n`;
  const result = contract.npx(["--yes", `--package=github:${CONTRACT_REPOSITORY}#${commit}`, CHECK_BIN, file], { timeoutMs: CHECK_TIMEOUT_MS });
  if (result.timedOut) {
    return { ok: false, commit, text: `${header}Contract check: failed; the check did not finish within ${CHECK_TIMEOUT_MS / 1000} seconds, so it was stopped. Run it again; a slow download is the usual cause.\n` };
  }
  if (result.status === 0 || result.status === 2) {
    const parsed = parseCheckOutput(result.stdout, { paths: entryPaths(file), file: label });
    let text = header + formatFindings("Contract check", parsed, format);
    if (parsed.other.length > 0) text += `${parsed.other.join("\n")}\n`;
    if (result.status === 2 && parsed.errors.length === 0) text += "Contract check: the check exited 2 without an error line the runner reads; its output is above.\n";
    return { ok: result.status === 0, commit, text };
  }
  const unreadable = result.stdout.split("\n").find((line) => line.startsWith("check: cannot read"));
  if (result.status === 1 && unreadable) {
    return { ok: false, commit, text: `${header}Contract check: failed; the check could not read ${label}: ${unreadable}\n` };
  }
  return {
    ok: false,
    commit,
    text: `${header}Contract check: failed; npx could not download or start the check at pencils-down@${commit} (exit ${result.status ?? "none"}):\n${tail(result.stderr || result.stdout)}`,
  };
}
```

- [ ] **Step 5: Wire the real process into `defaultIo`**

In `scripts/catalog/cli.mjs`, add `import { defaultContractProcess } from "./contract-check.mjs";`
after the `./commands/registry.mjs` import, and replace
```js
    github: makeGitHub(defaultRunner),
  };
```
with
```js
    github: makeGitHub(defaultRunner),
    contract: defaultContractProcess(),
  };
```

- [ ] **Step 6: Add the fake to the test support**

In `scripts/catalog/test-support.mjs`, add before `captureIo`:

```js
/** The check commit the fake contract process resolves the tag to. */
export const FAKE_CHECK_COMMIT = "c0ffee0000000000000000000000000000c0ffee";

/**
 * A fake ContractProcess that records its calls. By default the tag resolves to
 * FAKE_CHECK_COMMIT and the check passes with nothing to report.
 * @param {{status?: number|null, stdout?: string, stderr?: string, timedOut?: boolean, lsRemoteError?: Error}} [options]
 * @returns {import("./types.mjs").ContractProcess & {calls: {lsRemote: [string, string[]][], npx: string[][]}}}
 */
export function fakeContract({ status = 0, stdout = "check: 0 errors, 0 warnings\n", stderr = "", timedOut = false, lsRemoteError } = {}) {
  const calls = { lsRemote: [], npx: [] };
  return {
    calls,
    lsRemote(url, refs) {
      calls.lsRemote.push([url, refs]);
      if (lsRemoteError) throw lsRemoteError;
      return `b686a51bf6313198d1bc4e148159c28286d961e9\trefs/tags/catalog-contract-v1\n${FAKE_CHECK_COMMIT}\trefs/tags/catalog-contract-v1^{}\n`;
    },
    npx(args) {
      calls.npx.push(args);
      return { status, stdout, stderr, timedOut };
    },
  };
}
```

Then change `captureIo` so a test can pass its own fake, and every other test gets a passing one.
Replace
```js
 * @param {{cwd?: string, env?: Record<string, string>, runner?: Function}} [options]
 *   runner replaces gh; without one, any GitHub call fails.
```
with
```js
 * @param {{cwd?: string, env?: Record<string, string>, runner?: Function, contract?: import("./types.mjs").ContractProcess}} [options]
 *   runner replaces gh; without one, any GitHub call fails. contract replaces the contract check's
 *   processes; without one, the check passes with nothing to report.
```
replace
```js
export function captureIo({ cwd = process.cwd(), env = {}, runner } = {}) {
```
with
```js
export function captureIo({ cwd = process.cwd(), env = {}, runner, contract = fakeContract() } = {}) {
```
and replace
```js
    github: makeGitHub(runner ?? refuse),
  };
```
with
```js
    github: makeGitHub(runner ?? refuse),
    contract,
  };
```

- [ ] **Step 7: Run the test and see it pass**

Run: `node --test scripts/catalog/contract-check.test.mjs`
Expected: PASS.

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): contract check runner at a resolved commit"
git push
```

### Task 7: The `contract-check` subcommand

**Files:**
- Create: `scripts/catalog/commands/contract-check.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/commands/contract-check.test.mjs`

**Interfaces:**

Consumes `runContractCheck` (Task 6). Produces the subcommand in [the overview](00-overview.md#subcommands-and-options-added-or-changed).
Task 10's workflow reads the step output `commit`.

```js
// scripts/catalog/commands/contract-check.mjs
/** One line for the help text. */
export const summary = "Run the CatalogContract's check on a snapshot file, at the commit its major tag names.";
/**
 * @param {string[]} argv  One snapshot file; --format text|github (default text).
 * @param {import("../types.mjs").Io} io  Appends commit=<sha> to io.env.GITHUB_OUTPUT when set
 *   and the check passed.
 * @returns {Promise<number>} EXIT.OK when the check passed; EXIT.FAILED otherwise.
 * @throws {UsageError} When there is not exactly one file, it does not exist, or the format is unknown.
 */
export async function run(argv, io) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/commands/contract-check.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { captureIo, FAKE_CHECK_COMMIT, fakeContract, tempDir } from "../test-support.mjs";

/** @returns {string} A folder holding catalog-snapshot.json. */
function folder() {
  const dir = tempDir();
  writeFileSync(join(dir, "catalog-snapshot.json"), JSON.stringify({ revision: "r", entries: [] }));
  return dir;
}

test("ADR 0009: a passing check exits 0 and names the commit it ran", async () => {
  const c = captureIo({ cwd: folder() });
  assert.equal(await main(["contract-check", "catalog-snapshot.json"], c.io), EXIT.OK);
  assert.equal(c.stdout(), `contract check: pencils-down@${FAKE_CHECK_COMMIT} (catalog-contract-v1)\nContract check: 0 errors, 0 warnings\n`);
});

test("B6: a failing check exits 2", async () => {
  const c = captureIo({ cwd: folder(), contract: fakeContract({ status: 2, stdout: "error snapshot name: is required\n" }) });
  assert.equal(await main(["contract-check", "catalog-snapshot.json", "--format", "github"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^::error file=catalog-snapshot\.json,title=snapshot name::is required$/m);
});

test("under Actions, the passing commit is written as the step output", async () => {
  const dir = folder();
  const output = join(dir, "github-output");
  writeFileSync(output, "");
  assert.equal(await main(["contract-check", "catalog-snapshot.json"], captureIo({ cwd: dir, env: { GITHUB_OUTPUT: output } }).io), EXIT.OK);
  assert.equal(readFileSync(output, "utf8"), `commit=${FAKE_CHECK_COMMIT}\n`);
  writeFileSync(output, "");
  const failing = captureIo({ cwd: dir, env: { GITHUB_OUTPUT: output }, contract: fakeContract({ status: 2, stdout: "" }) });
  assert.equal(await main(["contract-check", "catalog-snapshot.json"], failing.io), EXIT.FAILED);
  assert.equal(readFileSync(output, "utf8"), "");
});

test("exactly one existing file is needed", async () => {
  const none = captureIo({ cwd: folder() });
  assert.equal(await main(["contract-check"], none.io), EXIT.ERROR);
  assert.match(none.stderr(), /give one snapshot file/);
  const missing = captureIo({ cwd: folder() });
  assert.equal(await main(["contract-check", "nope.json"], missing.io), EXIT.ERROR);
  assert.match(missing.stderr(), /no file nope\.json/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/commands/contract-check.test.mjs`
Expected: FAIL: `contract-check` is an unknown subcommand.

- [ ] **Step 3: Write the subcommand**

File: scripts/catalog/commands/contract-check.mjs

```js
// contract-check: runs the CatalogContract's check on a snapshot file (C17, ADR 0009), at the
// commit the contract's major tag points at, and names that commit.

import { appendFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { runContractCheck } from "../contract-check.mjs";

/** One line for the help text. */
export const summary = "Run the CatalogContract's check on a snapshot file, at the commit its major tag names.";

const FORMATS = ["text", "github"];

/**
 * Runs the check.
 * @param {string[]} argv  One snapshot file; --format text|github (default text).
 * @param {import("../types.mjs").Io} io  Appends commit=<sha> to io.env.GITHUB_OUTPUT when set
 *   and the check passed.
 * @returns {Promise<number>} EXIT.OK when the check passed; EXIT.FAILED otherwise.
 * @throws {UsageError} When there is not exactly one file, it does not exist, or the format is unknown.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(argv, { format: { type: "string", default: "text" } }, { allowPositionals: true });
  if (positionals.length !== 1) throw new UsageError("give one snapshot file: contract-check <file>");
  if (!FORMATS.includes(values.format)) throw new UsageError(`--format must be one of ${FORMATS.join(", ")}`);
  const [label] = positionals;
  const file = resolve(io.cwd, label);
  if (!existsSync(file)) throw new UsageError(`no file ${label}`);
  const result = runContractCheck({ file, label, process: io.contract, format: values.format });
  io.stdout(result.text);
  if (result.ok && io.env.GITHUB_OUTPUT) appendFileSync(io.env.GITHUB_OUTPUT, `commit=${result.commit}\n`);
  return result.ok ? EXIT.OK : EXIT.FAILED;
}
```

- [ ] **Step 4: Register the subcommand**

In `scripts/catalog/commands/registry.mjs`, replace
```js
  "check-urls": () => import("./check-urls.mjs"),
```
with
```js
  "check-urls": () => import("./check-urls.mjs"),
  "contract-check": () => import("./contract-check.mjs"),
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/commands/contract-check.test.mjs`
Expected: PASS.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): contract-check subcommand"
git push
```

### Task 8: `publish create` releases both files or none

**Files:**
- Modify: `scripts/catalog/publish.mjs`
- Modify: `scripts/catalog/commands/publish.mjs`
- Test: `scripts/catalog/publish.test.mjs`

**Interfaces:**

Consumes the GitHub client and `releaseTag`. Produces, in `scripts/catalog/publish.mjs`:

```js
/** The index's asset name. */
export const INDEX_ASSET = "semantic-index.json";
/** The snapshot's asset name. */
export const SNAPSHOT_ASSET = "catalog-snapshot.json";
/** The assets every index release must carry (B1, Q6). */
export const REQUIRED_ASSETS = Object.freeze([INDEX_ASSET, SNAPSHOT_ASSET]);

/**
 * @param {string} revision        Full commit.
 * @param {string} contractCommit  The commit of the contract check that passed.
 * @returns {string} The release description.
 */
export function releaseBody(revision, contractCommit) {}

/**
 * Checks that the index, the snapshot and the release name one commit (B5, Q6).
 * @param {{revision: string, index: any, snapshot: any}} input
 * @returns {string[]} One message per disagreement; [] when all three agree.
 */
export function revisionProblems({ revision, index, snapshot }) {}

/**
 * Deletes a revision's release and its tag, unless that release is the latest (ADR 0009).
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} revision  Full commit.
 * @returns {{removed: boolean, message: string}}
 */
export function discardRelease(github, revision) {}

/**
 * Creates the release for a revision, never marked latest, or refreshes one that is not latest,
 * and uploads every file. If any step fails, the release and its tag are deleted first.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {{revision: string, files: string[], contractCommit: string}} input
 * @returns {{tag: string, id: number, uploaded: string[]}}
 * @throws {Error} When the release is already the latest, or when creating or uploading failed
 *   (after deleting what was made).
 */
export function createOrRefreshRelease(github, { revision, files, contractCommit }) {}
```

`publish create` now requires `--contract-commit <40 hex>`, reads `semantic-index.json` and
`catalog-snapshot.json` from `--dir`, and returns `EXIT.FAILED` with each problem when either is
missing or `revisionProblems` reports anything, before calling GitHub at all.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/publish.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { makeGitHub } from "./github.mjs";
import { createOrRefreshRelease, discardRelease, promoteRelease, pruneReleases, releaseBody, releaseTag, revisionProblems } from "./publish.mjs";
import { captureIo, fakeRunner, tempDir, writeFiles } from "./test-support.mjs";

const NEW = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const OLD = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const CHECK = "4f711add33108434004a6a8fe0068a5b89d6716d";
const UPLOAD = "https://uploads.github.com/repos/o/r/releases/7/assets";
const BOTH = [{ id: 1, name: "semantic-index.json" }, { id: 2, name: "catalog-snapshot.json" }];

function release(id, revision, extra = {}) {
  return {
    id,
    tag_name: releaseTag(revision),
    target_commitish: revision,
    upload_url: `https://uploads.github.com/repos/o/r/releases/${id}/assets{?name,label}`,
    assets: [],
    created_at: "2026-12-05T10:00:00Z",
    ...extra,
  };
}

/**
 * @param {{indexRevision?: string, snapshotRevision?: string}} [revisions]
 * @returns {string} A dist folder with the index, the snapshot and the format document.
 */
function distFolder({ indexRevision = NEW, snapshotRevision = NEW } = {}) {
  const dir = tempDir();
  writeFiles(dir, {
    "semantic-index.json": JSON.stringify({ catalogRevision: indexRevision }),
    "catalog-snapshot.json": JSON.stringify({ revision: snapshotRevision }),
    "semantic-index-format.md": "# Format\n",
  });
  return dir;
}

const FILES = (dir) => ["catalog-snapshot.json", "semantic-index-format.md", "semantic-index.json"].map((name) => join(dir, name));

test("releaseTag uses the first seven characters of the revision", () => {
  assert.equal(releaseTag(NEW), "index-bbbbbbb");
});

test("ADR 0009: the release description names the revision and the contract check commit", () => {
  assert.equal(
    releaseBody(NEW, CHECK),
    `Catalog revision: ${NEW}\n\nThe SemanticIndex and CatalogSnapshot of the architecture catalog at this revision, built by the publish-index workflow.\n\nContract check: pencils-down@${CHECK} (catalog-contract-v1)`,
  );
});

test("B5, Q6: the index, the snapshot and the release must name one commit", () => {
  assert.deepEqual(revisionProblems({ revision: NEW, index: { catalogRevision: NEW }, snapshot: { revision: NEW } }), []);
  assert.deepEqual(revisionProblems({ revision: NEW, index: { catalogRevision: OLD }, snapshot: { revision: NEW } }), [`semantic-index.json names catalogRevision ${OLD}, not ${NEW}`]);
  assert.deepEqual(revisionProblems({ revision: NEW, index: { catalogRevision: NEW }, snapshot: null }), [`catalog-snapshot.json names revision nothing, not ${NEW}`]);
});

test("B1, B12: a new release is created for the revision, not marked latest, and every file is uploaded", () => {
  const dir = distFolder();
  const { runner, calls } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": (args, options) => {
      const body = JSON.parse(options.input);
      assert.equal(body.tag_name, "index-bbbbbbb");
      assert.equal(body.target_commitish, NEW);
      assert.equal(body.make_latest, "false");
      assert.equal(body.body, releaseBody(NEW, CHECK));
      return release(7, NEW);
    },
    [`POST ${UPLOAD}?name=catalog-snapshot.json`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index-format.md`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index.json`]: "{}",
  });
  const result = createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK });
  assert.deepEqual(result, { tag: "index-bbbbbbb", id: 7, uploaded: ["catalog-snapshot.json", "semantic-index-format.md", "semantic-index.json"] });
  const upload = calls.find((c) => c.args[3] === `${UPLOAD}?name=semantic-index.json`);
  assert.deepEqual(upload.args.slice(4), ["-H", "Content-Type: application/json", "--input", join(dir, "semantic-index.json")]);
});

test("a re-run for a release that is not latest replaces assets of the same name and the description", () => {
  const dir = distFolder();
  const deleted = [];
  const patched = [];
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: [{ id: 99, name: "semantic-index.json" }] }),
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    "PATCH repos/{owner}/{repo}/releases/7": (args, options) => { patched.push(JSON.parse(options.input)); return "{}"; },
    "DELETE repos/{owner}/{repo}/releases/assets/99": () => { deleted.push(99); return ""; },
    [`POST ${UPLOAD}?name=semantic-index.json`]: "{}",
  });
  createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: [join(dir, "semantic-index.json")], contractCommit: CHECK });
  assert.deepEqual(deleted, [99]);
  assert.deepEqual(patched, [{ body: releaseBody(NEW, CHECK) }]);
});

test("ADR 0009: the latest release is never refreshed, so a re-run cannot strip a file from it", () => {
  const dir = distFolder();
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(7, NEW, { assets: BOTH }),
  });
  assert.throws(() => createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK }), /index-bbbbbbb is already the latest release, so it is not refreshed/);
  assert.ok(!calls.some((c) => ["POST", "PATCH", "DELETE"].includes(c.args[2])));
});

test("B1, Q6, ADR 0009: a failed upload deletes the release and its tag, then fails", () => {
  const dir = distFolder();
  const deleted = [];
  let lookups = 0;
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": release(7, NEW),
    [`POST ${UPLOAD}?name=catalog-snapshot.json`]: "{}",
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": () => {
      lookups += 1;
      if (lookups === 1) throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { stderr: "gh: Not Found (HTTP 404)" });
      return release(7, NEW);
    },
    "DELETE repos/{owner}/{repo}/releases/7": () => { deleted.push("release"); return ""; },
    "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": () => { deleted.push("tag"); return ""; },
  });
  assert.throws(
    () => createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK }),
    /index-bbbbbbb could not be completed, so the release and its tag were deleted: .*semantic-index-format\.md/,
  );
  assert.deepEqual(deleted, ["release", "tag"]);
});

test("ADR 0009: a failed creation still deletes a tag it may have left", () => {
  const dir = distFolder();
  const deleted = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": () => { throw Object.assign(new Error("boom"), { stderr: "HTTP 502" }); },
    "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": () => { deleted.push("tag"); return ""; },
  });
  assert.throws(() => createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK }), /could not be completed/);
  assert.deepEqual(deleted, ["tag"]);
});

test("ADR 0009: discarding never touches the latest release", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(7, NEW, { assets: BOTH }),
  });
  assert.deepEqual(discardRelease(makeGitHub(runner), NEW), { removed: false, message: "index-bbbbbbb is the latest release, so it was kept" });
  assert.ok(!calls.some((c) => c.args[2] === "DELETE"));
});

test("promotion marks the release latest when there is no latest release", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "PATCH repos/{owner}/{repo}/releases/7": "{}",
  });
  assert.equal(promoteRelease(makeGitHub(runner), NEW).promoted, true);
  const patch = calls.find((c) => c.args[2] === "PATCH");
  assert.deepEqual(JSON.parse(patch.options.input), { make_latest: "true" });
});

test("promotion marks the release latest when the latest is from an older commit", () => {
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    [`GET repos/{owner}/{repo}/compare/${OLD}...${NEW}`]: { status: "ahead" },
    "PATCH repos/{owner}/{repo}/releases/7": "{}",
  });
  assert.equal(promoteRelease(makeGitHub(runner), NEW).promoted, true);
});

test("B13: promotion never replaces a newer commit's release", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-aaaaaaa": release(6, OLD, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(7, NEW),
    [`GET repos/{owner}/{repo}/compare/${NEW}...${OLD}`]: { status: "behind" },
  });
  const result = promoteRelease(makeGitHub(runner), OLD);
  assert.equal(result.promoted, false);
  assert.match(result.message, /index-bbbbbbb .*stays latest/);
  assert.ok(!calls.some((c) => c.args[2] === "PATCH"));
});

test("promotion of a revision that has diverged from the latest's fails and changes nothing", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    [`GET repos/{owner}/{repo}/compare/${OLD}...${NEW}`]: { status: "diverged" },
  });
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /diverged/);
  assert.ok(!calls.some((c) => c.args[2] === "PATCH"));
});

test("promotion without a release for the revision fails", () => {
  const { runner } = fakeRunner({});
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /no release index-bbbbbbb/);
});

test("pruning keeps the newest ten index releases and the latest, and deletes the rest with their tags", () => {
  const releases = Array.from({ length: 12 }, (_, i) =>
    release(100 + i, `${String(i).padStart(2, "0")}${"c".repeat(38)}`, { created_at: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z` }),
  );
  releases.push({ id: 1, tag_name: "v1.0.0", created_at: "2026-01-01T00:00:00Z" });
  const deleted = [];
  const responses = {
    "GET repos/{owner}/{repo}/releases?per_page=100&page=1": releases,
    "GET repos/{owner}/{repo}/releases/latest": releases[0],
  };
  for (const r of releases) {
    responses[`DELETE repos/{owner}/{repo}/releases/${r.id}`] = () => { deleted.push(r.tag_name); return ""; };
    responses[`DELETE repos/{owner}/{repo}/git/refs/tags/${r.tag_name}`] = "";
  }
  const { runner } = fakeRunner(responses);
  const removed = pruneReleases(makeGitHub(runner), 10);
  assert.deepEqual(removed, [releases[1].tag_name]);
  assert.deepEqual(deleted, [releases[1].tag_name]);
});

test("the publish subcommand creates a release from a folder, with the contract check commit", async () => {
  const dir = distFolder();
  const { runner, calls } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": release(7, NEW),
    [`POST ${UPLOAD}?name=catalog-snapshot.json`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index-format.md`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index.json`]: "{}",
  });
  const c = captureIo({ cwd: dir, runner });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", ".", "--contract-commit", CHECK], c.io), EXIT.OK);
  assert.match(c.stdout(), /index-bbbbbbb: uploaded catalog-snapshot\.json, semantic-index-format\.md, semantic-index\.json/);
  for (const call of calls) {
    assert.equal(call.args[0], "api");
    assert.ok(!call.args.includes("graphql"));
  }
});

test("B5, Q6: publish create refuses files that name another commit, before calling GitHub", async () => {
  const { runner, calls } = fakeRunner({});
  const c = captureIo({ cwd: distFolder({ snapshotRevision: OLD }), runner });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", ".", "--contract-commit", CHECK], c.io), EXIT.FAILED);
  assert.match(c.stderr(), new RegExp(`catalog-snapshot\\.json names revision ${OLD}, not ${NEW}`));
  assert.deepEqual(calls, []);
});

test("B1: publish create refuses a folder without the snapshot", async () => {
  const dir = distFolder();
  writeFiles(dir, { "catalog-snapshot.json": null });
  const c = captureIo({ cwd: dir, runner: fakeRunner({}).runner });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", ".", "--contract-commit", CHECK], c.io), EXIT.FAILED);
  assert.match(c.stderr(), /has no catalog-snapshot\.json/);
});

test("publish create needs the contract check commit", async () => {
  const c = captureIo({ cwd: distFolder() });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", "."], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--contract-commit must be a full 40-character commit/);
});

test("the publish subcommand needs a known action", async () => {
  const c = captureIo();
  assert.equal(await main(["publish", "upload"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /create, discard, promote or prune/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/publish.test.mjs`
Expected: FAIL: `releaseBody`, `revisionProblems` and `discardRelease` are not exported.

- [ ] **Step 3: Rewrite the release operations**

In `scripts/catalog/publish.mjs`, replace the header comment with:

```js
// Release operations for index publication (C14, ADR 0004, ADR 0009): every merge gets its own
// release index-<short commit>, carrying the SemanticIndex and the CatalogSnapshot at one revision
// or nothing: a release that cannot be completed is deleted with its tag. Only promotion marks one
// latest, only when it carries both files, and it never replaces a newer commit's release (B13).
// The latest release is never refreshed or deleted. Only the newest ten are kept.
```

Add after `const TAG_PREFIX = "index-";`:

```js
/** The index's asset name. */
export const INDEX_ASSET = "semantic-index.json";

/** The snapshot's asset name. */
export const SNAPSHOT_ASSET = "catalog-snapshot.json";

/** The assets every index release must carry (B1, Q6). */
export const REQUIRED_ASSETS = Object.freeze([INDEX_ASSET, SNAPSHOT_ASSET]);
```

Add `import { CONTRACT_TAG } from "./contract.mjs";` to the imports.

Replace the whole `createOrRefreshRelease` function, with its doc comment, with:

```js
/**
 * @param {string} revision        Full commit.
 * @param {string} contractCommit  The commit of the contract check that passed.
 * @returns {string} The release description.
 */
export function releaseBody(revision, contractCommit) {
  return [
    `Catalog revision: ${revision}`,
    "",
    "The SemanticIndex and CatalogSnapshot of the architecture catalog at this revision, built by the publish-index workflow.",
    "",
    `Contract check: pencils-down@${contractCommit} (${CONTRACT_TAG})`,
  ].join("\n");
}

/**
 * Checks that the index, the snapshot and the release name one commit (B5, Q6).
 * @param {{revision: string, index: any, snapshot: any}} input
 * @returns {string[]} One message per disagreement; [] when all three agree.
 */
export function revisionProblems({ revision, index, snapshot }) {
  const problems = [];
  if (index?.catalogRevision !== revision) problems.push(`${INDEX_ASSET} names catalogRevision ${index?.catalogRevision ?? "nothing"}, not ${revision}`);
  if (snapshot?.revision !== revision) problems.push(`${SNAPSHOT_ASSET} names revision ${snapshot?.revision ?? "nothing"}, not ${revision}`);
  return problems;
}

/**
 * Deletes a tag, treating one that is already gone as deleted.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} tag
 * @returns {boolean} Whether a tag was deleted.
 */
function deleteTag(github, tag) {
  try {
    github.api(`repos/{owner}/{repo}/git/refs/tags/${tag}`, { method: "DELETE" });
    return true;
  } catch (error) {
    if (error.httpStatus === 404 || error.httpStatus === 422) return false;
    throw error;
  }
}

/**
 * Deletes a revision's release and its tag, unless that release is the latest (ADR 0009).
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} revision  Full commit.
 * @returns {{removed: boolean, message: string}}
 */
export function discardRelease(github, revision) {
  const tag = releaseTag(revision);
  const latest = getLatestRelease(github);
  if (latest && latest.tag_name === tag) return { removed: false, message: `${tag} is the latest release, so it was kept` };
  const release = getReleaseByTag(github, tag);
  if (release) github.api(`repos/{owner}/{repo}/releases/${release.id}`, { method: "DELETE" });
  const tagDeleted = deleteTag(github, tag);
  if (!release && !tagDeleted) return { removed: false, message: `${tag}: nothing to discard` };
  return { removed: true, message: `${tag}: deleted ${release ? "the release and its tag" : "the tag; there was no release"}` };
}

/**
 * Deletes what a failed run made, and says what happened, without throwing.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} revision
 * @returns {string} For the error message.
 */
function cleanUp(github, revision) {
  try {
    discardRelease(github, revision);
    return "the release and its tag were deleted";
  } catch (error) {
    return `deleting the release and its tag failed too (${error.message}); the cleanup step tries again`;
  }
}

/**
 * Creates the release for a revision, never marked latest, or refreshes one that is not latest,
 * and uploads every file. If any step fails, the release and its tag are deleted first.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {{revision: string, files: string[], contractCommit: string}} input
 * @returns {{tag: string, id: number, uploaded: string[]}}
 * @throws {Error} When the release is already the latest, or when creating or uploading failed
 *   (after deleting what was made).
 */
export function createOrRefreshRelease(github, { revision, files, contractCommit }) {
  const tag = releaseTag(revision);
  const existing = getReleaseByTag(github, tag);
  if (existing) {
    const latest = getLatestRelease(github);
    if (latest && latest.id === existing.id) {
      throw new Error(`${tag} is already the latest release, so it is not refreshed; publish a new commit to change it`);
    }
  }
  const body = releaseBody(revision, contractCommit);
  try {
    const release =
      existing ??
      github.json("repos/{owner}/{repo}/releases", {
        method: "POST",
        body: { tag_name: tag, target_commitish: revision, name: `Catalog index ${revision.slice(0, 7)}`, body, draft: false, prerelease: false, make_latest: "false" },
      });
    if (existing) github.json(`repos/{owner}/{repo}/releases/${existing.id}`, { method: "PATCH", body: { body } });
    const uploadBase = release.upload_url.replace(/\{.*\}$/, "");
    const uploaded = [];
    for (const file of files) {
      const name = basename(file);
      const asset = (release.assets ?? []).find((item) => item.name === name);
      if (asset) github.api(`repos/{owner}/{repo}/releases/assets/${asset.id}`, { method: "DELETE" });
      github.api(`${uploadBase}?name=${encodeURIComponent(name)}`, { method: "POST", headers: { "Content-Type": contentType(name) }, inputFile: file });
      uploaded.push(name);
    }
    return { tag, id: release.id, uploaded };
  } catch (error) {
    throw new Error(`${tag} could not be completed, so ${cleanUp(github, revision)}: ${error.message}`);
  }
}
```

- [ ] **Step 4: Check the folder before creating the release**

In `scripts/catalog/commands/publish.mjs`:

Replace
```js
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { createOrRefreshRelease, KEEP_RELEASES, promoteRelease, pruneReleases } from "../publish.mjs";
```
with
```js
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { createOrRefreshRelease, KEEP_RELEASES, promoteRelease, pruneReleases, REQUIRED_ASSETS, revisionProblems } from "../publish.mjs";
```

Add after `revisionFrom`:

```js
/**
 * Reads the index and the snapshot a release must carry from the folder.
 * @param {string} dir  Absolute folder.
 * @returns {{problems: string[], index: any, snapshot: any}} problems names each missing file.
 */
function readRequired(dir) {
  const problems = [];
  const [index, snapshot] = REQUIRED_ASSETS.map((name) => {
    const path = join(dir, name);
    if (!existsSync(path)) {
      problems.push(`${dir} has no ${name}`);
      return null;
    }
    return JSON.parse(readFileSync(path, "utf8"));
  });
  return { problems, index, snapshot };
}
```

In `run`, add the option `"contract-commit": { type: "string" },` to the `parseOptions` call, and
replace the whole `if (action === "create") { … }` block with:

```js
  if (action === "create") {
    const revision = revisionFrom(values, io);
    const contractCommit = values["contract-commit"];
    if (!/^[0-9a-f]{40}$/.test(contractCommit ?? "")) throw new UsageError("--contract-commit must be a full 40-character commit");
    const dir = resolve(io.cwd, values.dir);
    const required = readRequired(dir);
    const problems = required.problems.length > 0 ? required.problems : revisionProblems({ revision, index: required.index, snapshot: required.snapshot });
    if (problems.length > 0) {
      io.stderr(`No release was created for ${revision}:\n${problems.map((problem) => `  ${problem}`).join("\n")}\n`);
      return EXIT.FAILED;
    }
    const files = readdirSync(dir)
      .sort()
      .map((name) => join(dir, name))
      .filter((path) => statSync(path).isFile());
    const result = createOrRefreshRelease(io.github, { revision, files, contractCommit });
    io.stdout(`${result.tag}: uploaded ${result.uploaded.join(", ")}\n`);
    return EXIT.OK;
  }
```

Replace
```js
  throw new UsageError("the action must be create, promote or prune");
```
with
```js
  throw new UsageError("the action must be create, discard, promote or prune");
```

Update the `run` doc comment's argv line to:
```js
 * @param {string[]} argv  "create --revision <sha> --dir <folder> --contract-commit <sha>",
 *   "discard --revision <sha>", "promote --revision <sha>" or "prune --keep <n>".
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/publish.test.mjs`
Expected: PASS.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): publish create releases the index and snapshot together"
git push
```

### Task 9: `publish discard` and the promote guard

**Files:**
- Modify: `scripts/catalog/publish.mjs`
- Modify: `scripts/catalog/commands/publish.mjs`
- Modify: `scripts/acceptance/outcome2-find-and-reuse.acceptance.mjs`
- Test: `scripts/catalog/publish-discard.test.mjs`

**Interfaces:**

Consumes `discardRelease` and `REQUIRED_ASSETS` (Task 8). Produces the `discard` action and
promote's two-file guard:

```js
/**
 * Marks the revision's release latest, unless the latest release is from a newer commit (B13),
 * and only when it carries semantic-index.json and catalog-snapshot.json (ADR 0009).
 * @throws {Error} When the revision has no release, lacks a required file, or has diverged.
 */
export function promoteRelease(github, revision) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/publish-discard.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { makeGitHub } from "./github.mjs";
import { promoteRelease, releaseTag } from "./publish.mjs";
import { captureIo, fakeRunner } from "./test-support.mjs";

const NEW = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const OLD = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

const release = (id, revision, assets = []) => ({ id, tag_name: releaseTag(revision), target_commitish: revision, assets });

test("ADR 0009: discard deletes a release that is not latest, and its tag", async () => {
  const deleted = [];
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW),
    "DELETE repos/{owner}/{repo}/releases/7": () => { deleted.push("release"); return ""; },
    "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": () => { deleted.push("tag"); return ""; },
  });
  const c = captureIo({ runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.deepEqual(deleted, ["release", "tag"]);
  assert.equal(c.stdout(), "index-bbbbbbb: deleted the release and its tag\n");
});

test("ADR 0009: discard deletes a tag left without a release", async () => {
  const { runner } = fakeRunner({ "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": "" });
  const c = captureIo({ runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.equal(c.stdout(), "index-bbbbbbb: deleted the tag; there was no release\n");
});

test("discard with nothing to discard says so and succeeds", async () => {
  const c = captureIo({ runner: fakeRunner({}).runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.equal(c.stdout(), "index-bbbbbbb: nothing to discard\n");
});

test("ADR 0009: discard keeps the latest release", async () => {
  const { runner, calls } = fakeRunner({ "GET repos/{owner}/{repo}/releases/latest": release(7, NEW) });
  const c = captureIo({ runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.equal(c.stdout(), "index-bbbbbbb is the latest release, so it was kept\n");
  assert.ok(!calls.some((call) => call.args[2] === "DELETE"));
});

test("B1, Q6: promote refuses a release without the snapshot, naming it", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, [{ id: 1, name: "semantic-index.json" }]),
  });
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /index-bbbbbbb does not carry catalog-snapshot\.json, so it is not marked latest/);
  assert.ok(!calls.some((call) => call.args[2] === "PATCH"));
});

test("B1, Q6: promote refuses a release with neither file, naming both", () => {
  const { runner } = fakeRunner({ "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW) });
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /does not carry semantic-index\.json and catalog-snapshot\.json/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/publish-discard.test.mjs`
Expected: FAIL: `discard` is not an action, and promote does not check the files.

- [ ] **Step 3: Guard promotion**

In `scripts/catalog/publish.mjs`, in `promoteRelease`, replace
```js
  if (latest && latest.id === release.id) return { promoted: true, message: `${tag} is already the latest release` };
```
with
```js
  if (latest && latest.id === release.id) return { promoted: true, message: `${tag} is already the latest release` };
  const names = (release.assets ?? []).map((asset) => asset.name);
  const missing = REQUIRED_ASSETS.filter((name) => !names.includes(name));
  if (missing.length > 0) throw new Error(`${tag} does not carry ${missing.join(" and ")}, so it is not marked latest`);
```
and change its doc comment's first lines to:
```js
/**
 * Marks the revision's release latest, unless the latest release is from a newer commit (B13),
 * and only when it carries semantic-index.json and catalog-snapshot.json (ADR 0009).
```
and its `@throws` line to:
```js
 * @throws {Error} When the revision has no release, lacks a required file, or has diverged.
```

- [ ] **Step 4: Add the discard action**

In `scripts/catalog/commands/publish.mjs`, add `discardRelease` to the import from
`../publish.mjs`, and add before `if (action === "promote") {`:

```js
  if (action === "discard") {
    const result = discardRelease(io.github, revisionFrom(values, io));
    io.stdout(`${result.message}\n`);
    return EXIT.OK;
  }
```

- [ ] **Step 5: Give the acceptance fixture's release both files**

The local acceptance run promotes a fake release with no assets, which the guard now refuses. In
`scripts/acceptance/outcome2-find-and-reuse.acceptance.mjs`, replace
```js
  const release = (id, revision) => ({ id, tag_name: `index-${revision.slice(0, 7)}`, target_commitish: revision, assets: [] });
```
with
```js
  const assets = [{ id: 1, name: "semantic-index.json" }, { id: 2, name: "catalog-snapshot.json" }];
  const release = (id, revision) => ({ id, tag_name: `index-${revision.slice(0, 7)}`, target_commitish: revision, assets });
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/publish-discard.test.mjs scripts/catalog/publish.test.mjs`
Expected: PASS.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): discard incomplete releases and guard promotion"
git push
```

### Task 10: The publication workflow

**Files:**
- Modify: `.github/workflows/publish-index.yml`
- Modify: `scripts/catalog/publish-workflow.test.mjs`
- Test: `scripts/catalog/snapshot-publication.test.mjs`

**Interfaces:**

Consumes the `snapshot` (Task 5), `contract-check` (Task 7) and `publish create`/`discard` (Tasks
8, 9) subcommands. Produces nothing new for later tasks; Task 12 adds `--without-contract-check` to
the validate step.

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/snapshot-publication.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { captureIo, fakeRunner, gitRepoWith, searchCatalogFiles } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CHECK = "4f711add33108434004a6a8fe0068a5b89d6716d";

/**
 * Builds dist/ as the publication's build job does, with no model.
 * @param {ReturnType<typeof gitRepoWith>} repo
 * @param {string} revision
 * @returns {Promise<void>}
 */
async function buildDist(repo, revision) {
  const io = () => captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } }).io;
  assert.equal(await main(["index", "--revision", revision, "--out", "dist/semantic-index.json"], io()), EXIT.OK);
  assert.equal(await main(["snapshot", "--index", "dist/semantic-index.json", "--out", "dist/catalog-snapshot.json"], io()), EXIT.OK);
  assert.equal(await main(["contract-check", "dist/catalog-snapshot.json"], io()), EXIT.OK);
}

test("Q6, B5: the release, the index and the snapshot name the same commit", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  await buildDist(repo, repo.first);
  const index = JSON.parse(readFileSync(join(repo.root, "dist/semantic-index.json"), "utf8"));
  const snapshot = JSON.parse(readFileSync(join(repo.root, "dist/catalog-snapshot.json"), "utf8"));
  let created;
  const upload = "https://uploads.github.com/repos/o/r/releases/7/assets";
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": (args, options) => {
      created = JSON.parse(options.input);
      return { id: 7, tag_name: created.tag_name, upload_url: `${upload}{?name,label}`, assets: [] };
    },
    [`POST ${upload}?name=catalog-snapshot.json`]: "{}",
    [`POST ${upload}?name=semantic-index.json`]: "{}",
  });
  const c = captureIo({ cwd: repo.root, runner });
  assert.equal(await main(["publish", "create", "--revision", repo.first, "--dir", "dist", "--contract-commit", CHECK], c.io), EXIT.OK, c.stderr());
  assert.equal(index.catalogRevision, repo.first);
  assert.equal(snapshot.revision, repo.first);
  assert.equal(created.target_commitish, repo.first);
  assert.equal(created.tag_name, `index-${repo.first.slice(0, 7)}`);
  for (const entry of snapshot.entries) {
    assert.equal(entry.link, index.records.find((record) => record.key === `entry:${entry.id}`).link);
  }
});

test("Q6: a snapshot from another commit is never released", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const second = repo.commit({}, "second");
  await buildDist(repo, repo.first);
  const { runner, calls } = fakeRunner({});
  const c = captureIo({ cwd: repo.root, runner });
  assert.equal(await main(["publish", "create", "--revision", second, "--dir", "dist", "--contract-commit", CHECK], c.io), EXIT.FAILED);
  assert.deepEqual(calls, []);
});
```

File: scripts/catalog/publish-workflow.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const workflow = () => parse(readFileSync(`${ROOT}.github/workflows/publish-index.yml`, "utf8"));
const runs = (job) => job.steps.map((s) => s.run ?? "").join("\n");

test("B2: publication runs only for pushes to the default branch, or by hand", () => {
  const { on } = workflow();
  assert.deepEqual(Object.keys(on).sort(), ["push", "workflow_dispatch"]);
  assert.deepEqual(on.push.branches, ["main"]);
});

test("publication runs when anything the index is built from changes", () => {
  assert.deepEqual(workflow().on.push.paths, [
    "catalog/**",
    "scripts/catalog/**",
    "scripts/catalog.mjs",
    "package.json",
    "package-lock.json",
    "docs/semantic-index-format.md",
    "schemas/**",
    ".github/workflows/publish-index.yml",
    ".github/actions/install-gitleaks/**",
  ]);
});

test("Q2: the build is never cancelled; only promotion runs one at a time", () => {
  const wf = workflow();
  assert.equal(wf.concurrency, undefined);
  assert.equal(wf.jobs.build.concurrency, undefined);
  assert.deepEqual(wf.jobs.promote.concurrency, { group: "publish-index-promote", "cancel-in-progress": false });
  assert.deepEqual(wf.jobs.promote.needs, "build");
});

test("least permission: read by default, write only where releases are made", () => {
  const wf = workflow();
  assert.deepEqual(wf.permissions, { contents: "read" });
  assert.deepEqual(wf.jobs.build.permissions, { contents: "write" });
  assert.deepEqual(wf.jobs.promote.permissions, { contents: "write" });
});

test("B6, Q4, ADR 0009: the build checks the snapshot before the secret scan, and creates the release last", () => {
  const script = runs(workflow().jobs.build);
  const order = [
    "validate --only rules",
    "model-fetch --dir .cache/model\n",
    "index --revision \"$GITHUB_SHA\"",
    "node --test scripts/catalog/search.model.test.mjs",
    "quality --index dist/semantic-index.json --model-dir .cache/model --out dist/quality-report.md",
    "snapshot --index dist/semantic-index.json --out dist/catalog-snapshot.json",
    "contract-check dist/catalog-snapshot.json --format github",
    "cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/",
    "gitleaks dir",
    "model-fetch --dir .cache/model --export dist",
    "publish create --revision \"$GITHUB_SHA\" --dir dist --contract-commit \"${{ steps.contract.outputs.commit }}\"",
  ].map((fragment) => script.indexOf(fragment));
  assert.ok(order.every((at) => at >= 0), script);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("B6: the contract check step has the id the create step reads, and nothing lets a failure through", () => {
  const steps = workflow().jobs.build.steps;
  const check = steps.find((s) => (s.run ?? "").includes("scripts/catalog.mjs contract-check"));
  assert.equal(check.id, "contract");
  for (const step of steps) assert.equal(step["continue-on-error"], undefined, step.name);
});

test("ADR 0009: a failed or cancelled build discards its release, as the last step", () => {
  const steps = workflow().jobs.build.steps;
  const last = steps[steps.length - 1];
  assert.equal(last.if, "failure() || cancelled()");
  assert.equal(last.run, 'node scripts/catalog.mjs publish discard --revision "$GITHUB_SHA"');
});

test("the index carries one vector set, made with the pinned model", () => {
  assert.match(runs(workflow().jobs.build), /index --revision "\$GITHUB_SHA" --repository "\$GITHUB_REPOSITORY" --embedder bge-small-en-v1\.5-q8 --model-dir \.cache\/model --out dist\/semantic-index\.json/);
});

test("Q2: the model is kept in the Actions cache, keyed by its pin file, and restored before it is fetched", () => {
  const steps = workflow().jobs.build.steps;
  const cache = steps.findIndex((s) => String(s.uses).startsWith("actions/cache"));
  const fetch = steps.findIndex((s) => (s.run ?? "").includes("model-fetch --dir .cache/model") && !s.run.includes("--export"));
  assert.ok(cache >= 0 && cache < fetch);
  assert.equal(steps[cache].with.path, ".cache/model");
  assert.equal(steps[cache].with.key, "catalog-model-${{ hashFiles('scripts/catalog/embedders/bge-small-en-v1.5-q8.json') }}");
});

test("B14, B42: the real-model search test runs against the index just built", () => {
  const step = workflow().jobs.build.steps.find((s) => (s.run ?? "").includes("search.model.test.mjs"));
  assert.deepEqual(step.env, { CATALOG_MODEL_DIR: ".cache/model", CATALOG_INDEX: "dist/semantic-index.json" });
});

test("B1, B13: promotion marks latest only through publish promote, then prunes to ten", () => {
  const script = runs(workflow().jobs.promote);
  assert.match(script, /publish promote --revision "\$GITHUB_SHA"/);
  assert.match(script, /publish prune --keep 10/);
});

test("every job runs Node.js 24 and names the repository for gh", () => {
  for (const job of Object.values(workflow().jobs)) {
    const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
    assert.equal(node.with["node-version"], 24);
    assert.equal(job.env.GH_REPO, "${{ github.repository }}");
    assert.equal(job.env.GH_TOKEN, "${{ github.token }}");
  }
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/publish-workflow.test.mjs scripts/catalog/snapshot-publication.test.mjs`
Expected: the workflow tests FAIL (no snapshot step, no discard step); the publication tests PASS
already, because Tasks 5 to 8 built what they use. That is fine: they guard Q6 from here on.

- [ ] **Step 3: Change the build job**

In `.github/workflows/publish-index.yml`, replace the header comment's last sentence
```yaml
# at a time, and it never replaces a newer commit's release. A failure fails the run on that
# commit and leaves the previous release as latest (B13).
```
with
```yaml
# at a time, and it never replaces a newer commit's release. A failure fails the run on that
# commit and leaves the previous release as latest (B13). The release also carries the
# CatalogSnapshot, built from the index it is released with and checked by the CatalogContract's
# check before anything is created; a release that cannot carry both files is deleted (ADR 0009).
```

Replace
```yaml
      - name: Add the format specification
        run: cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/
```
with
```yaml
      - name: Build the catalog snapshot from the index
        run: node scripts/catalog.mjs snapshot --index dist/semantic-index.json --out dist/catalog-snapshot.json
      - name: Run the catalog contract check on the snapshot
        id: contract
        run: node scripts/catalog.mjs contract-check dist/catalog-snapshot.json --format github
      - name: Add the format specification
        run: cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/
```

Replace
```yaml
      - name: Create the release
        run: node scripts/catalog.mjs publish create --revision "$GITHUB_SHA" --dir dist
```
with
```yaml
      - name: Create the release
        run: node scripts/catalog.mjs publish create --revision "$GITHUB_SHA" --dir dist --contract-commit "${{ steps.contract.outputs.commit }}"
      - name: Delete this commit's release if the run did not complete it
        if: failure() || cancelled()
        run: node scripts/catalog.mjs publish discard --revision "$GITHUB_SHA"
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/publish-workflow.test.mjs scripts/catalog/snapshot-publication.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "ci(publish-index): build, check and release the catalog snapshot"
git push
```

- [ ] **Step 7: Open the increment's pull request and hand off**

Open a pull request from `feature/catalog-contract-snapshot/dev-build` to `main`, with the
Narrative sections and the AI-Fingerprint footer as AGENTS.md describes. When CI is green, post
the handoff on issue #54: increment 1 done (B1, B2, B4, B5, B6, B11, B15, B16); next increment 2,
[02-pull-request-check.md](02-pull-request-check.md). After the merge, the first publication's run
log shows the contract check commit and warnings for the missing SHOULD fields, which is expected
until increment 4. Then stop.
