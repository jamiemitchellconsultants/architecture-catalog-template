# 04 — Enable, not restrict (Tasks 10–14)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers the amended B2, B7, B8, B11 and B14 and the new B22 and B23, and respects Q2, Q3 and Q4. It depends on increments 01 to 03, which it changes after Jamie's review of the decisions (the catalog's maintainers are skilled, trusted users, so nothing may block them where a warning, a default or a setting will do). When it is done, no `ExtractRecord` can fail a check, records may be written by hand, the old-extract age and the listed-id count are catalog settings, reviews need no reason, cover many facts and survive a refresh, repository names compare without case, and propose can leave the record as it is.

### Task 10: Record problems are warnings, never errors

Nothing about an `ExtractRecord` can fail a check any more (B11, amended), and a maintainer may write or correct a record by hand (B23). The rule `extract-records` reports every problem as a warning naming the file and field. A field the toolkit does not know is ignored, a fact with a malformed id is skipped, a review needs only a fact the record holds (its reason and reviewer are optional), and a file name that is not the repository's key is used as it is. A record that cannot be counted at all (not valid YAML, not a mapping, another `schemaVersion`, no repository, or a second record for the same repository, compared without regard to case) is left out of every count by the new `usableRecords`, which replaces `readableRecords`, and the warning says so. The loader no longer reports an unreadable record as a `catalog-files` error: it keeps the reason on the record for the rule. The record header now says a record may be edited by hand.

**Files:**

- Test: `scripts/catalog/rules/extract-records-warnings.test.mjs`
- Modify: `scripts/catalog/evidence-cited-by.test.mjs`
- Modify: `scripts/catalog/extract-record-files.test.mjs`
- Modify: `scripts/catalog/rules/extract-records.test.mjs`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/generate.mjs`
- Modify: `scripts/catalog/index-builder.mjs`
- Modify: `scripts/catalog/model.mjs`
- Modify: `scripts/catalog/rules/extract-records.mjs`
- Modify: `scripts/catalog/types.mjs`

**Interfaces:**

Consumes: From increments 01 to 03: `catalog.extractRecords`, the rule `extract-records`, `readableRecords` and its callers in `index-builder.mjs` and `generate.mjs`, and `RECORD_HEADER`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/evidence.mjs`:

```js
/** The comment that opens every record file. */
export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record, which keeps every review on a refresh; it may also be edited by hand.";

/**
 * @param {import("./types.mjs").RecordFile} record
 * @returns {boolean} Whether the record can be counted at all: it parsed as a mapping, has this
 *   toolkit's schemaVersion and names a repository.
 */
export function isReadableRecord(record) { … }

/**
 * The records every count reads (B11, ADR 0015). A record that cannot be counted, or that names the
 * same repository as another record (compared without regard to case), is left out, as if its group
 * were unrecorded; the record shape rule warns about each one. Nothing about a record ever fails a
 * check.
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").RecordFile[]} The usable records, in path order.
 */
export function usableRecords(catalog) { … }

/**
 * Says what the catalog's records know of one fact citation.
 * @param {object} citation  A citation that names a fact.
 * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
 * @returns {{state: "in-force"|"superseded"|"unrecorded", record?: import("./types.mjs").RecordFile, cause?: string, replacedBy?: string[]}}
 *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
 */
export function citationState(citation, records) { … }

/**
 * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
 * values, compared exactly as written, its fact citations name, leaving out every citation of a fact
 * that its group's record shows superseded. A citation of a group with no record counts, as it was in
 * force when cited.
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
 * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
 */
export function rollup(entry, records) { … }
```

`scripts/catalog/generate.mjs`:

```js
/**
 * Renders the content of an entry's "Evidence of practice" block: a line saying how many source
 * repositories cite a fact still in force (B17), then one line for each source that cites an
 * ExtractedFact, in the entry's order (B14).
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").RecordFile[]} [records]  From usableRecords; [] when the catalog
 *   holds no ExtractRecord, so every citation counts.
 * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
 *   the entry cites no fact.
 */
export function renderEvidence(entry, records = []) { … }
```

`scripts/catalog/rules/extract-records.mjs`:

```js
/** B11, B23: an ExtractRecord has the shape of ADR 0015, and every problem is a warning. */
export const extractRecordsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only, never an error.
   */
  check({ head }) { … },
};
```

`scripts/catalog/types.mjs`:

```js
/**
 * One ExtractRecord file under catalog/evidence/ (ADR 0015).
 * @typedef {object} RecordFile
 * @property {string} path  Repository-relative path, catalog/evidence/<key>.yml.
 * @property {string} key   The file name without .yml.
 * @property {Record<string, any>|null} data  The parsed mapping, or null when it is not valid YAML
 *   or not a mapping.
 * @property {string} [problem]  Why data is null; the record shape rule reports it as a warning
 *   (B11), never as a file error.
 */
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/rules/extract-records-warnings.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { usableRecords } from "../evidence.mjs";
import { recordPath } from "../paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { extractRecordsRule } from "./extract-records.mjs";

const GOOD = {
  schemaVersion: 1,
  repository: "example-org/fare-engine-knowledge",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [{ id: "F1", topic: "storage" }],
  reviews: [],
};

/**
 * @param {Record<string, string>} records  Record file contents by key.
 * @returns {import("../types.mjs").Catalog} The minimal catalog with those records.
 */
function catalogWith(records) {
  const files = minimalCatalogFiles();
  for (const [key, text] of Object.entries(records)) files[recordPath(key)] = text;
  return catalogFrom(files);
}

test("B11: no record ever fails validation; every problem is a warning naming the file and field", () => {
  const head = catalogWith({
    "example-org-fare-engine-knowledge": JSON.stringify({ ...GOOD, strength: "Preferred", exportedOn: "someday" }),
    broken: "facts: [\n",
    list: "- just a list\n",
  });
  const { errors, warnings } = validateCatalog({ head });
  assert.deepEqual(errors, []);
  assert.deepEqual(
    warnings.filter((w) => w.rule === "extract-records").map((w) => [w.file, w.item]),
    [
      [recordPath("broken"), "file"],
      [recordPath("example-org-fare-engine-knowledge"), "exportedOn"],
      [recordPath("example-org-fare-engine-knowledge"), "strength"],
      [recordPath("list"), "file"],
    ],
  );
  assert.ok(extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false }).every((f) => f.severity === "warning"));
});

test("B11: a record with an unknown field or a bad item is still used; only the item at fault is skipped", () => {
  const data = { ...GOOD, notes: "kept by hand", facts: [{ id: "F1", topic: "storage" }, { id: "12", topic: "storage" }] };
  const head = catalogWith({ "example-org-fare-engine-knowledge": JSON.stringify(data) });
  assert.deepEqual(usableRecords(head).map((r) => r.key), ["example-org-fare-engine-knowledge"]);
});

test("B11: an unreadable record, another schemaVersion, no repository, or two records for one repository are left out of every count, and the warning says so", () => {
  const head = catalogWith({
    broken: "facts: [\n",
    "v2": JSON.stringify({ ...GOOD, schemaVersion: 2, repository: "example-org/v2" }),
    nameless: JSON.stringify({ ...GOOD, repository: undefined }),
    "example-org-twin": JSON.stringify({ ...GOOD, repository: "example-org/twin" }),
    "example-org-twin-again": JSON.stringify({ ...GOOD, repository: "Example-Org/Twin" }),
    "example-org-fare-engine-knowledge": JSON.stringify(GOOD),
  });
  assert.deepEqual(usableRecords(head).map((r) => r.key), ["example-org-fare-engine-knowledge"]);
  const messages = extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false });
  for (const key of ["broken", "v2", "nameless", "example-org-twin", "example-org-twin-again"]) {
    assert.ok(messages.some((f) => f.file === recordPath(key) && /left out of every count/.test(f.message)), key);
  }
  assert.ok(!messages.some((f) => f.file === recordPath("example-org-fare-engine-knowledge")));
});

test("B23: a hand-written record in any YAML layout, with a review that gives no reason or reviewer, raises nothing", () => {
  const text = [
    "# Written by hand.",
    "schemaVersion: 1",
    "repository: example-org/fare-engine-knowledge",
    "revision: 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
    "source:",
    "  repository: https://github.com/example-org/fare-engine",
    "  commit: 07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
    "exportedOn: '2026-12-01'",
    "facts:",
    "  - id: F1",
    "    topic: storage",
    "  - id: F2",
    "    topic: storage",
    "    superseded: {cause: corrected, replacedBy: [F3]}",
    "  - {id: F3, topic: storage}",
    "reviews:",
    "  - {fact: F1, date: '2026-12-20'}",
    "  - {fact: F2, reviewer: A Maintainer, date: '2026-12-20'}",
    "",
  ].join("\n");
  const head = catalogWith({ "example-org-fare-engine-knowledge": text });
  assert.deepEqual(extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false }), []);
  assert.equal(usableRecords(head).length, 1);
});
```

- [ ] **Step 2: Update the existing tests**

   These tests change from errors to warnings (B11, amended): make these edits, in order. `evidence-cited-by.test.mjs` only follows the rename of `readableRecords` to `usableRecords`.

   **Edit** `scripts/catalog/evidence-cited-by.test.mjs`.

   Edit 1. Replace:

   ```js
   import { buildIndex } from "./index-builder.mjs";
   import { readGeneratedBlock } from "./markdown.mjs";
   import { entryMap, loadCatalog } from "./model.mjs";
   import { readableRecords } from "./evidence.mjs";
   import { recordPath } from "./paths.mjs";
   import { workingTreeSource } from "./sources.mjs";
   import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";
   ```

   With:

   ```js
   import { buildIndex } from "./index-builder.mjs";
   import { readGeneratedBlock } from "./markdown.mjs";
   import { entryMap, loadCatalog } from "./model.mjs";
   import { usableRecords } from "./evidence.mjs";
   import { recordPath } from "./paths.mjs";
   import { workingTreeSource } from "./sources.mjs";
   import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";
   ```


   Edit 2. Replace:

   ```js
     const index = await buildIndex({ catalog: built.catalog, revision: "0123456789abcdef0123456789abcdef01234567", repository: "example-org/architecture-catalog", generatedAt: "2026-12-20T10:00:00.000Z" });
     const count = index.records.find((item) => item.id === "fare-cache").citedBySourceRepositories;
     assert.equal(blockLines(built)[2], citedByLine(count));
     assert.equal(renderEvidence(entryMap(built.catalog).get("fare-cache"), readableRecords(built.catalog)).split("\n")[2], citedByLine(count));
   });

   test("B16: an entry that cites no ExtractedFact still gets no evidence block", () => {
   ```

   With:

   ```js
     const index = await buildIndex({ catalog: built.catalog, revision: "0123456789abcdef0123456789abcdef01234567", repository: "example-org/architecture-catalog", generatedAt: "2026-12-20T10:00:00.000Z" });
     const count = index.records.find((item) => item.id === "fare-cache").citedBySourceRepositories;
     assert.equal(blockLines(built)[2], citedByLine(count));
     assert.equal(renderEvidence(entryMap(built.catalog).get("fare-cache"), usableRecords(built.catalog)).split("\n")[2], citedByLine(count));
   });

   test("B16: an entry that cites no ExtractedFact still gets no evidence block", () => {
   ```

   **Edit** `scripts/catalog/extract-record-files.test.mjs`.

   Edit 1. Replace:

   ```js
     assert.deepEqual(catalogFrom(minimalCatalogFiles()).extractRecords, []);
   });

   test("B11: a record that is not valid YAML, or not a mapping, is reported and not used", () => {
     const broken = catalogFrom({ ...minimalCatalogFiles(), [recordPath("a")]: "facts: [\n", [recordPath("b")]: "- just a list\n" });
     assert.deepEqual(broken.extractRecords.map((record) => record.data), [null, null]);
     const { errors } = validateCatalog({ head: broken });
     assert.deepEqual(errors.map((e) => [e.rule, e.file]), [["catalog-files", recordPath("a")], ["catalog-files", recordPath("b")]]);
   });

   test("B11: a file elsewhere in catalog/evidence/ is still out of place", () => {
   ```

   With:

   ```js
     assert.deepEqual(catalogFrom(minimalCatalogFiles()).extractRecords, []);
   });

   test("B11: a record that is not valid YAML, or not a mapping, is reported as a warning and not used", () => {
     const broken = catalogFrom({ ...minimalCatalogFiles(), [recordPath("a")]: "facts: [\n", [recordPath("b")]: "- just a list\n" });
     assert.deepEqual(broken.extractRecords.map((record) => record.data), [null, null]);
     assert.deepEqual(broken.problems, []);
     const { errors, warnings } = validateCatalog({ head: broken });
     assert.deepEqual(errors, []);
     assert.deepEqual(warnings.map((w) => [w.rule, w.file]), [["extract-records", recordPath("a")], ["extract-records", recordPath("b")]]);
   });

   test("B11: a file elsewhere in catalog/evidence/ is still out of place", () => {
   ```

   **Edit** `scripts/catalog/rules/extract-records.test.mjs`.

   Edit 1. Replace:

   ```js
     assert.deepEqual(validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), [recordPath(KEY)]: JSON.stringify(GOOD) }) }).errors, []);
   });

   test("B11: an unknown field, a missing field or another schema version is refused, naming the field", () => {
     assert.deepEqual(check(withChanges({ strength: "Preferred" })).map((f) => f.item), ["strength"]);
     assert.deepEqual(check(withChanges({ exportedOn: undefined })).map((f) => f.item), ["exportedOn"]);
     assert.deepEqual(check(withChanges({ schemaVersion: 2 })), [{ item: "schemaVersion", message: "this toolkit reads ExtractRecord version 1; found 2" }]);
   });

   test("B11: the file name must be the repository's key", () => {
     assert.deepEqual(check(GOOD, "fare-engine"), [{ item: "repository", message: `the record of example-org/fare-engine-knowledge must be named ${KEY}.yml` }]);
   });

   test("B11: commits must be full, and dates real", () => {
   ```

   With:

   ```js
     assert.deepEqual(validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), [recordPath(KEY)]: JSON.stringify(GOOD) }) }).errors, []);
   });

   test("B11: an unknown field, a missing field or another schema version is reported, naming the field", () => {
     assert.deepEqual(check(withChanges({ strength: "Preferred" })).map((f) => f.item), ["strength"]);
     assert.deepEqual(check(withChanges({ exportedOn: undefined })).map((f) => f.item), ["exportedOn"]);
     assert.deepEqual(check(withChanges({ schemaVersion: 2 })), [
       { item: "schemaVersion", message: "this toolkit reads ExtractRecord version 1; found 2, so the record is left out of every count, as if its group were unrecorded" },
     ]);
   });

   test("B11: a file name that is not the repository's key is reported, and the record is used as it is", () => {
     assert.deepEqual(check(GOOD, "fare-engine"), [
       { item: "repository", message: `the record of example-org/fare-engine-knowledge would be found more easily as ${KEY}.yml; it is used as it is` },
     ]);
   });

   test("B11: commits must be full, and dates real", () => {
   ```


   Edit 2. Replace:

   ```js
     assert.equal(isRealDate("2026-13-01"), false);
   });

   test("B11: a fact id that is not F and a number, a repeated id, an unknown topic or cause is refused", () => {
     const facts = [
       { id: "12", topic: "storage" },
       { id: "F3", topic: "storage" },
   ```

   With:

   ```js
     assert.equal(isRealDate("2026-13-01"), false);
   });

   test("B11: a fact id that is not F and a number, a repeated id, an unknown topic or cause is reported", () => {
     const facts = [
       { id: "12", topic: "storage" },
       { id: "F3", topic: "storage" },
   ```


   Edit 3. Replace:

   ```js
     assert.deepEqual(check(withChanges({ facts, reviews: [] })).map((f) => f.item), ["facts[0].id", "facts[2].id", "facts[2].topic", "facts[3].superseded.cause"]);
   });

   test("B11: a FactReview needs a reason, a reviewer, a real date and a fact the record holds in force", () => {
     const reviews = [
       { fact: "F1", reason: " ", reviewer: "a-maintainer", date: "2026-12-20" },
       { fact: "F2", reason: "Superseded already.", reviewer: "a-maintainer", date: "2026-12-20" },
       { fact: "F3", reason: "Not relevant.", reviewer: "", date: "20 Dec" },
     ];
     assert.deepEqual(check(withChanges({ reviews })).map((f) => f.item), ["reviews[0].reason", "reviews[1].fact", "reviews[2].reviewer", "reviews[2].date"]);
   });
   ```

   With:

   ```js
     assert.deepEqual(check(withChanges({ facts, reviews: [] })).map((f) => f.item), ["facts[0].id", "facts[2].id", "facts[2].topic", "facts[3].superseded.cause"]);
   });

   test("B11: a FactReview names a fact the record holds; a reason and reviewer are optional, but must be text when given", () => {
     const reviews = [
       { fact: "F1", reason: " ", reviewer: "a-maintainer", date: "2026-12-20" },
       { fact: "F2", reason: "Superseded already.", reviewer: "a-maintainer", date: "2026-12-20" },
       { fact: "F3", reviewer: "", date: "20 Dec" },
       { fact: "F9", date: "2026-12-20" },
       { fact: "F3", date: "2026-12-20" },
     ];
     assert.deepEqual(check(withChanges({ reviews })).map((f) => f.item), ["reviews[0].reason", "reviews[2].reviewer", "reviews[2].date", "reviews[3].fact"]);
   });
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/catalog/rules/extract-records-warnings.test.mjs`. Expected: the file fails to load, because `usableRecords` is not exported yet (`# fail 1`).

- [ ] **Step 4: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
   }

   /** The comment that opens every record file. */
   export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record; run it again rather than editing this file.";

   /**
    * Builds a group's record from a fetch of its extract (B1). Reviews of the record it replaces are
   ```

   With:

   ```js
   }

   /** The comment that opens every record file. */
   export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record, which keeps every review on a refresh; it may also be edited by hand.";

   /**
    * Builds a group's record from a fetch of its extract (B1). Reviews of the record it replaces are
   ```


   Edit 2. Replace:

   ```js
   export const AWAITING_LISTED = 10;

   /**
    * @param {import("./types.mjs").Catalog} catalog
    * @returns {import("./types.mjs").RecordFile[]} The records whose content parsed and names a
    *   repository, in path order; the shape rule reports the rest.
    */
   export function readableRecords(catalog) {
     return (catalog.extractRecords ?? []).filter((record) => record.data !== null && typeof record.data.repository === "string");
   }

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @returns {{id: string, topic?: string, superseded?: {cause?: string, replacedBy?: string[]}}[]}
    *   Its facts that have a string id, in file order.
    */
   function recordFacts(record) {
     return (Array.isArray(record.data.facts) ? record.data.facts : []).filter((fact) => fact !== null && typeof fact === "object" && typeof fact.id === "string");
   }

   /**
   ```

   With:

   ```js
   export const AWAITING_LISTED = 10;

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @returns {boolean} Whether the record can be counted at all: it parsed as a mapping, has this
    *   toolkit's schemaVersion and names a repository.
    */
   export function isReadableRecord(record) {
     const data = record.data;
     return data !== null && data.schemaVersion === RECORD_VERSION && typeof data.repository === "string" && data.repository.trim() !== "";
   }

   /**
    * The records every count reads (B11, ADR 0015). A record that cannot be counted, or that names the
    * same repository as another record (compared without regard to case), is left out, as if its group
    * were unrecorded; the record shape rule warns about each one. Nothing about a record ever fails a
    * check.
    * @param {import("./types.mjs").Catalog} catalog
    * @returns {import("./types.mjs").RecordFile[]} The usable records, in path order.
    */
   export function usableRecords(catalog) {
     const readable = (catalog.extractRecords ?? []).filter(isReadableRecord);
     const named = new Map();
     for (const record of readable) {
       const name = record.data.repository.toLowerCase();
       named.set(name, (named.get(name) ?? 0) + 1);
     }
     return readable.filter((record) => named.get(record.data.repository.toLowerCase()) === 1);
   }

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @returns {{id: string, topic?: string, superseded?: {cause?: string, replacedBy?: string[]}}[]}
    *   Its facts whose id is F and a number, in file order; any other fact is skipped (B11).
    */
   function recordFacts(record) {
     return (Array.isArray(record.data.facts) ? record.data.facts : []).filter((fact) => fact !== null && typeof fact === "object" && typeof fact.id === "string" && FACT_ID.test(fact.id));
   }

   /**
   ```


   Edit 3. Replace:

   ```js
   /**
    * Says what the catalog's records know of one fact citation.
    * @param {object} citation  A citation that names a fact.
    * @param {import("./types.mjs").RecordFile[]} records  From readableRecords.
    * @returns {{state: "in-force"|"superseded"|"unrecorded", record?: import("./types.mjs").RecordFile, cause?: string, replacedBy?: string[]}}
    *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
    */
   ```

   With:

   ```js
   /**
    * Says what the catalog's records know of one fact citation.
    * @param {object} citation  A citation that names a fact.
    * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
    * @returns {{state: "in-force"|"superseded"|"unrecorded", record?: import("./types.mjs").RecordFile, cause?: string, replacedBy?: string[]}}
    *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
    */
   ```


   Edit 4. Replace:

   ```js
    *   once; unrecorded is the cited group repositories that have no record, sorted.
    */
   export function evidenceSummary(catalog, now) {
     const records = readableRecords(catalog);
     const entries = catalog.entries ?? [];
     const awaiting = records.map((record) => ({ record, facts: awaitingReview(record, entries) })).filter((item) => item.facts.length > 0);
     const old = records.map((record) => ({ record, days: oldAge(record, now) })).filter((item) => item.days !== null);
   ```

   With:

   ```js
    *   once; unrecorded is the cited group repositories that have no record, sorted.
    */
   export function evidenceSummary(catalog, now) {
     const records = usableRecords(catalog);
     const entries = catalog.entries ?? [];
     const awaiting = records.map((record) => ({ record, facts: awaitingReview(record, entries) })).filter((item) => item.facts.length > 0);
     const old = records.map((record) => ({ record, days: oldAge(record, now) })).filter((item) => item.days !== null);
   ```


   Edit 5. Replace:

   ```js
    * that its group's record shows superseded. A citation of a group with no record counts, as it was in
    * force when cited.
    * @param {import("./types.mjs").EntryFile} entry
    * @param {import("./types.mjs").RecordFile[]} records  From readableRecords.
    * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
    */
   export function rollup(entry, records) {
   ```

   With:

   ```js
    * that its group's record shows superseded. A citation of a group with no record counts, as it was in
    * force when cited.
    * @param {import("./types.mjs").EntryFile} entry
    * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
    * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
    */
   export function rollup(entry, records) {
   ```

- [ ] **Step 5: Change `generate.mjs`** **Edit** `scripts/catalog/generate.mjs`.

   Edit 1. Replace:

   ```js

   import { generatedMarkers, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
   import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { readableRecords, rollup } from "./evidence.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey, compareOrdinal } from "./order.mjs";
   ```

   With:

   ```js

   import { generatedMarkers, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
   import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { rollup, usableRecords } from "./evidence.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey, compareOrdinal } from "./order.mjs";
   ```


   Edit 2. Replace:

   ```js
    * repositories cite a fact still in force (B17), then one line for each source that cites an
    * ExtractedFact, in the entry's order (B14).
    * @param {import("./types.mjs").EntryFile} entry
    * @param {import("./types.mjs").RecordFile[]} [records]  From readableRecords; [] when the catalog
    *   holds no ExtractRecord, so every citation counts.
    * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
    *   the entry cites no fact.
   ```

   With:

   ```js
    * repositories cite a fact still in force (B17), then one line for each source that cites an
    * ExtractedFact, in the entry's order (B14).
    * @param {import("./types.mjs").EntryFile} entry
    * @param {import("./types.mjs").RecordFile[]} [records]  From usableRecords; [] when the catalog
    *   holds no ExtractRecord, so every citation counts.
    * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
    *   the entry cites no fact.
   ```


   Edit 3. Replace:

   ```js
    */
   export function generatedFiles(catalog, source) {
     const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
     const records = readableRecords(catalog);
     for (const entry of readableEntries(catalog)) {
       try {
         const withWho = replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog));
   ```

   With:

   ```js
    */
   export function generatedFiles(catalog, source) {
     const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
     const records = usableRecords(catalog);
     for (const entry of readableEntries(catalog)) {
       try {
         const withWho = replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog));
   ```

- [ ] **Step 6: Change `index-builder.mjs`** **Edit** `scripts/catalog/index-builder.mjs`.

   Edit 1. Replace:

   ```js
   // carries its cited-by rollup, citedBySourceRepositories, from format 1.3.0 (ADR 0016).

   import { encodeVector } from "./embedders/vectors.mjs";
   import { readableRecords, rollup } from "./evidence.mjs";
   import { findSection, sectionText } from "./markdown.mjs";
   import { deriveRelationships, domainAuthority, domainConcerns, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   ```

   With:

   ```js
   // carries its cited-by rollup, citedBySourceRepositories, from format 1.3.0 (ADR 0016).

   import { encodeVector } from "./embedders/vectors.mjs";
   import { rollup, usableRecords } from "./evidence.mjs";
   import { findSection, sectionText } from "./markdown.mjs";
   import { deriveRelationships, domainAuthority, domainConcerns, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   ```


   Edit 2. Replace:

   ```js
     const relationships = deriveRelationships(catalog);
     const entries = [...readableEntries(catalog)].sort(byKey((entry) => entry.id));
     const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
     const extractRecords = readableRecords(catalog);
     const entryRecords = entries.map((entry) => {
       const { frontmatter } = entry.doc;
       const isPattern = entry.kind === "ArchitecturePattern";
   ```

   With:

   ```js
     const relationships = deriveRelationships(catalog);
     const entries = [...readableEntries(catalog)].sort(byKey((entry) => entry.id));
     const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
     const extractRecords = usableRecords(catalog);
     const entryRecords = entries.map((entry) => {
       const { frontmatter } = entry.doc;
       const isPattern = entry.kind === "ArchitecturePattern";
   ```

- [ ] **Step 7: Change `model.mjs`** **Edit** `scripts/catalog/model.mjs`.

   Edit 1. Replace:

   ```js
         if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
         else domains.push({ path, id: place.id, doc });
       } else if (place.type === "record") {
         extractRecords.push({ path, key: place.key, data: readYamlFile(source, files, path, problems, parseRecordText) });
       } else if (place.type === "unknown") {
         problems.push(
           finding(
   ```

   With:

   ```js
         if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
         else domains.push({ path, id: place.id, doc });
       } else if (place.type === "record") {
         // A record that cannot be read is a warning from the record shape rule, never a file error (B11).
         /** @type {import("./types.mjs").Finding[]} */
         const unreadable = [];
         const data = readYamlFile(source, files, path, unreadable, parseRecordText);
         extractRecords.push(unreadable.length === 0 ? { path, key: place.key, data } : { path, key: place.key, data, problem: unreadable[0].message });
       } else if (place.type === "unknown") {
         problems.push(
           finding(
   ```

- [ ] **Step 8: Change `extract-records.mjs`** **Edit** `scripts/catalog/rules/extract-records.mjs`.

   Edit 1. Replace:

   ```js
   // The shape of an ExtractRecord (B11, ADR 0015). A record is catalog content written by
   // import-record, so a broken hand edit fails validation like any other broken catalog file. These
   // are the only errors a record can raise: what the evidence it records means is reported by the
   // evidence-review rule, as warnings only.

   import { finding, describeValue } from "../findings.mjs";
   import { SUPERSEDING_CAUSES, TOPICS } from "../extract.mjs";
   import { FACT_ID, FULL_COMMIT, PINNED_FIELDS, RECORD_FACT_FIELDS, RECORD_FIELDS, RECORD_VERSION, recordKey, REVIEW_FIELDS, SUPERSEDED_FIELDS } from "../evidence.mjs";

   const RULE = "extract-records";
   const DATE = /^\d{4}-\d{2}-\d{2}$/;
   const TOPIC_IDS = TOPICS.map((topic) => topic.id);

   /**
    * @param {unknown} value
    * @returns {boolean} Whether it is a YYYY-MM-DD string naming a real calendar date.
   ```

   With:

   ```js
   // The shape of an ExtractRecord (B11, B23, ADR 0015). import-record writes records and a maintainer
   // may write or correct one by hand, so every problem is a warning, never an error: the item at
   // fault is skipped, and a record that cannot be counted at all is left out of every count, as if its
   // group were unrecorded. What the evidence a record holds means is reported by the evidence-review
   // rule, also as warnings.

   import { finding, describeValue } from "../findings.mjs";
   import { SUPERSEDING_CAUSES, TOPICS } from "../extract.mjs";
   import { FACT_ID, FULL_COMMIT, isReadableRecord, PINNED_FIELDS, RECORD_FACT_FIELDS, RECORD_FIELDS, RECORD_VERSION, recordKey, REVIEW_FIELDS, SUPERSEDED_FIELDS } from "../evidence.mjs";

   const RULE = "extract-records";
   const DATE = /^\d{4}-\d{2}-\d{2}$/;
   const TOPIC_IDS = TOPICS.map((topic) => topic.id);

   /** Ends the message of a problem that leaves a whole record out of every count. */
   const LEFT_OUT = "so the record is left out of every count, as if its group were unrecorded";

   /**
    * @param {unknown} value
    * @returns {boolean} Whether it is a YYYY-MM-DD string naming a real calendar date.
   ```


   Edit 2. Replace:

   ```js
   /**
    * Checks one record's shape.
    * @param {import("../types.mjs").RecordFile} record  A record whose data parsed as a mapping.
    * @returns {import("../types.mjs").Finding[]} Errors, each naming the field.
    */
   function checkRecord(record) {
     const { path, data } = record;
     const out = [];
     const fail = (item, message) => out.push(finding(RULE, path, item, message));
     for (const field of Object.keys(data)) {
       if (!RECORD_FIELDS.includes(field)) fail(field, `an ExtractRecord has no field "${field}"; it holds only ${RECORD_FIELDS.join(", ")}`);
     }
     for (const field of RECORD_FIELDS.filter((name) => name !== "division")) {
       if (!Object.hasOwn(data, field)) fail(field, "required, and missing");
     }
     if (Object.hasOwn(data, "schemaVersion") && data.schemaVersion !== RECORD_VERSION) {
       fail("schemaVersion", `this toolkit reads ExtractRecord version ${RECORD_VERSION}; found ${describeValue(data.schemaVersion)}`);
     }
     if (Object.hasOwn(data, "repository")) {
       if (!isText(data.repository)) fail("repository", `expected the GroupRepository as citations name it; found ${describeValue(data.repository)}`);
       else if (record.key !== recordKey(data.repository)) fail("repository", `the record of ${data.repository} must be named ${recordKey(data.repository)}.yml`);
     }
     if (Object.hasOwn(data, "revision") && !(typeof data.revision === "string" && FULL_COMMIT.test(data.revision))) {
       fail("revision", `expected a full commit of 40 or 64 lowercase hexadecimal characters; found ${describeValue(data.revision)}`);
     }
   ```

   With:

   ```js
   /**
    * Checks one record's shape.
    * @param {import("../types.mjs").RecordFile} record  A record whose data parsed as a mapping.
    * @returns {import("../types.mjs").Finding[]} Warnings, each naming the field.
    */
   function checkRecord(record) {
     const { path, data } = record;
     const out = [];
     const fail = (item, message) => out.push(finding(RULE, path, item, message, "warning"));
     for (const field of Object.keys(data)) {
       if (!RECORD_FIELDS.includes(field)) fail(field, `an ExtractRecord has no field "${field}", so the toolkit ignores it; it reads ${RECORD_FIELDS.join(", ")}`);
     }
     for (const field of RECORD_FIELDS.filter((name) => !["division", "schemaVersion", "repository"].includes(name))) {
       if (!Object.hasOwn(data, field)) fail(field, "missing");
     }
     if (data.schemaVersion !== RECORD_VERSION) {
       fail("schemaVersion", `this toolkit reads ExtractRecord version ${RECORD_VERSION}; found ${describeValue(data.schemaVersion)}, ${LEFT_OUT}`);
     }
     if (!isText(data.repository)) fail("repository", `expected the GroupRepository as citations name it; found ${describeValue(data.repository)}, ${LEFT_OUT}`);
     else if (record.key !== recordKey(data.repository)) fail("repository", `the record of ${data.repository} would be found more easily as ${recordKey(data.repository)}.yml; it is used as it is`);
     if (Object.hasOwn(data, "revision") && !(typeof data.revision === "string" && FULL_COMMIT.test(data.revision))) {
       fail("revision", `expected a full commit of 40 or 64 lowercase hexadecimal characters; found ${describeValue(data.revision)}`);
     }
   ```


   Edit 3. Replace:

   ```js
     if (Object.hasOwn(data, "exportedOn") && !isRealDate(data.exportedOn)) {
       fail("exportedOn", `expected a real date as YYYY-MM-DD; found ${describeValue(data.exportedOn)}`);
     }
     const inForce = new Set();
     const seen = new Set();
     if (Object.hasOwn(data, "facts")) {
       if (!Array.isArray(data.facts)) fail("facts", `expected a list; found ${describeValue(data.facts)}`);
   ```

   With:

   ```js
     if (Object.hasOwn(data, "exportedOn") && !isRealDate(data.exportedOn)) {
       fail("exportedOn", `expected a real date as YYYY-MM-DD; found ${describeValue(data.exportedOn)}`);
     }
     const held = new Set();
     const seen = new Set();
     if (Object.hasOwn(data, "facts")) {
       if (!Array.isArray(data.facts)) fail("facts", `expected a list; found ${describeValue(data.facts)}`);
   ```


   Edit 4. Replace:

   ```js
         const item = `facts[${i}]`;
         if (!isMapping(fact)) return fail(item, `expected id and topic; found ${describeValue(fact)}`);
         for (const key of Object.keys(fact)) if (!RECORD_FACT_FIELDS.includes(key)) fail(`${item}.${key}`, `a fact holds only ${RECORD_FACT_FIELDS.join(", ")}`);
         if (!(typeof fact.id === "string" && FACT_ID.test(fact.id))) fail(`${item}.id`, `expected a fact id such as F12; found ${describeValue(fact.id)}`);
         else if (seen.has(fact.id)) fail(`${item}.id`, `${fact.id} is listed more than once`);
         else seen.add(fact.id);
         if (!TOPIC_IDS.includes(fact.topic)) fail(`${item}.topic`, `expected one of ${TOPIC_IDS.join(", ")}; found ${describeValue(fact.topic)}`);
         if (!Object.hasOwn(fact, "superseded")) {
           if (typeof fact.id === "string") inForce.add(fact.id);
           return;
         }
         const sup = fact.superseded;
         if (!isMapping(sup)) return fail(`${item}.superseded`, `expected cause and replacedBy; found ${describeValue(sup)}`);
         for (const key of Object.keys(sup)) if (!SUPERSEDED_FIELDS.includes(key)) fail(`${item}.superseded.${key}`, "superseded holds only cause and replacedBy");
   ```

   With:

   ```js
         const item = `facts[${i}]`;
         if (!isMapping(fact)) return fail(item, `expected id and topic; found ${describeValue(fact)}`);
         for (const key of Object.keys(fact)) if (!RECORD_FACT_FIELDS.includes(key)) fail(`${item}.${key}`, `a fact holds only ${RECORD_FACT_FIELDS.join(", ")}`);
         if (!(typeof fact.id === "string" && FACT_ID.test(fact.id))) fail(`${item}.id`, `expected a fact id such as F12; found ${describeValue(fact.id)}, so this fact is skipped`);
         else if (seen.has(fact.id)) fail(`${item}.id`, `${fact.id} is listed more than once`);
         else seen.add(fact.id);
         if (typeof fact.id === "string") held.add(fact.id);
         if (!TOPIC_IDS.includes(fact.topic)) fail(`${item}.topic`, `expected one of ${TOPIC_IDS.join(", ")}; found ${describeValue(fact.topic)}`);
         if (!Object.hasOwn(fact, "superseded")) return;
         const sup = fact.superseded;
         if (!isMapping(sup)) return fail(`${item}.superseded`, `expected cause and replacedBy; found ${describeValue(sup)}`);
         for (const key of Object.keys(sup)) if (!SUPERSEDED_FIELDS.includes(key)) fail(`${item}.superseded.${key}`, "superseded holds only cause and replacedBy");
   ```


   Edit 5. Replace:

   ```js
     if (Object.hasOwn(data, "reviews")) {
       if (!Array.isArray(data.reviews)) fail("reviews", `expected a list; found ${describeValue(data.reviews)}`);
       else {
         const reviewed = new Set();
         data.reviews.forEach((review, i) => {
           const item = `reviews[${i}]`;
           if (!isMapping(review)) return fail(item, `expected fact, reason, reviewer and date; found ${describeValue(review)}`);
           for (const key of Object.keys(review)) if (!REVIEW_FIELDS.includes(key)) fail(`${item}.${key}`, `a FactReview holds only ${REVIEW_FIELDS.join(", ")}`);
           if (!(typeof review.fact === "string" && inForce.has(review.fact))) fail(`${item}.fact`, `a FactReview names a fact the record holds in force; found ${describeValue(review.fact)}`);
           else if (reviewed.has(review.fact)) fail(`${item}.fact`, `${review.fact} is reviewed more than once`);
           else reviewed.add(review.fact);
           if (!isText(review.reason)) fail(`${item}.reason`, "a FactReview needs the maintainer's reason");
           if (!isText(review.reviewer)) fail(`${item}.reviewer`, "a FactReview needs who reviewed it");
           if (!isRealDate(review.date)) fail(`${item}.date`, `expected a real date as YYYY-MM-DD; found ${describeValue(review.date)}`);
         });
       }
     }
     return out;
   }

   /** B11: an ExtractRecord has the closed shape of ADR 0015. */
   export const extractRecordsRule = {
     id: RULE,
     /**
      * @param {import("../types.mjs").RuleContext} context
      * @returns {import("../types.mjs").Finding[]} Errors only; a record that did not parse is
      *   already reported by the catalog loader.
      */
     check({ head }) {
       return (head.extractRecords ?? []).filter((record) => record.data !== null).flatMap(checkRecord);
     },
   };
   ```

   With:

   ```js
     if (Object.hasOwn(data, "reviews")) {
       if (!Array.isArray(data.reviews)) fail("reviews", `expected a list; found ${describeValue(data.reviews)}`);
       else {
         data.reviews.forEach((review, i) => {
           const item = `reviews[${i}]`;
           if (!isMapping(review)) return fail(item, `expected fact, reviewer, date and an optional reason; found ${describeValue(review)}, so this review is skipped`);
           for (const key of Object.keys(review)) if (!REVIEW_FIELDS.includes(key)) fail(`${item}.${key}`, `a FactReview has no field "${key}", so the toolkit ignores it; it reads ${REVIEW_FIELDS.join(", ")}`);
           if (!(typeof review.fact === "string" && held.has(review.fact))) fail(`${item}.fact`, `a FactReview names a fact the record holds; found ${describeValue(review.fact)}, so this review is skipped`);
           if (Object.hasOwn(review, "reason") && !isText(review.reason)) fail(`${item}.reason`, `expected text, or no reason at all; found ${describeValue(review.reason)}`);
           if (Object.hasOwn(review, "reviewer") && !isText(review.reviewer)) fail(`${item}.reviewer`, `expected who reviewed it, or no reviewer at all; found ${describeValue(review.reviewer)}`);
           if (Object.hasOwn(review, "date") && !isRealDate(review.date)) fail(`${item}.date`, `expected a real date as YYYY-MM-DD; found ${describeValue(review.date)}`);
         });
       }
     }
     return out;
   }

   /**
    * @param {import("../types.mjs").RecordFile[]} records  Every record of the catalog.
    * @returns {import("../types.mjs").Finding[]} A warning on each readable record that names the
    *   same repository as another, compared without regard to case.
    */
   function sharedRepositories(records) {
     const readable = records.filter(isReadableRecord);
     return readable.flatMap((record) => {
       const others = readable.filter((other) => other !== record && other.data.repository.toLowerCase() === record.data.repository.toLowerCase());
       if (others.length === 0) return [];
       return [finding(RULE, record.path, "repository", `${others.map((other) => other.path).join(", ")} also records ${record.data.repository}, ${LEFT_OUT}; keep one record per group repository`, "warning")];
     });
   }

   /** B11, B23: an ExtractRecord has the shape of ADR 0015, and every problem is a warning. */
   export const extractRecordsRule = {
     id: RULE,
     /**
      * @param {import("../types.mjs").RuleContext} context
      * @returns {import("../types.mjs").Finding[]} Warnings only, never an error.
      */
     check({ head }) {
       const records = head.extractRecords ?? [];
       const unreadable = records
         .filter((record) => record.data === null)
         .map((record) => finding(RULE, record.path, "file", `${record.problem ?? "not readable"}, ${LEFT_OUT}`, "warning"));
       return [...unreadable, ...records.filter((record) => record.data !== null).flatMap(checkRecord), ...sharedRepositories(records)];
     },
   };
   ```

- [ ] **Step 9: Change `types.mjs`** **Edit** `scripts/catalog/types.mjs`.

   Edit 1. Replace:

   ```js
    * @property {string} path  Repository-relative path, catalog/evidence/<key>.yml.
    * @property {string} key   The file name without .yml.
    * @property {Record<string, any>|null} data  The parsed mapping, or null when it is not valid YAML
    *   or not a mapping (the problem is in Catalog.problems).
    */

   /**
   ```

   With:

   ```js
    * @property {string} path  Repository-relative path, catalog/evidence/<key>.yml.
    * @property {string} key   The file name without .yml.
    * @property {Record<string, any>|null} data  The parsed mapping, or null when it is not valid YAML
    *   or not a mapping.
    * @property {string} [problem]  Why data is null; the record shape rule reports it as a warning
    *   (B11), never as a file error.
    */

   /**
   ```

- [ ] **Step 10: Run the tests and see them pass**

   Run `node --test scripts/catalog/rules/extract-records-warnings.test.mjs scripts/catalog/rules/extract-records.test.mjs scripts/catalog/extract-record-files.test.mjs`, expecting `# pass 14`, `# fail 0`.

- [ ] **Step 11: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 12: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): record problems are warnings, never errors"
   git push
   ```

### Task 11: Compare repository names without regard to case

Every comparison of repository names in the evidence logic goes through the new `sameName`, which lowercases, as GitHub compares repository names (B14, amended). A citation finds its group's record whatever the case it is written in, so the nudge, the notice and the rollup agree; source repositories that differ only in case count once in `citedBySourceRepositories` and the evidence block; and cited groups with no record are counted once, in lowercase. Any other difference in spelling, such as a trailing slash, still counts as another repository. The index format document says so.

**Files:**

- Test: `scripts/catalog/evidence-case.test.mjs`
- Modify: `scripts/catalog/index-cited-by.test.mjs`
- Modify: `docs/semantic-index-format.md`
- Modify: `scripts/catalog/evidence.mjs`

**Interfaces:**

Consumes: From Task 10: `usableRecords`. From increments 02 and 03: `citationState`, `awaitingReview`, `evidenceSummary` and `rollup`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/evidence.mjs`:

```js
/**
 * A repository name as every comparison here sees it: in lowercase, as GitHub compares repository
 * names (B14).
 * @param {unknown} repository  A repository as a record or citation writes it.
 * @returns {string} The name in lowercase.
 */
export function sameName(repository) { … }

/**
 * Everything the nudge knows about a catalog, from one pass over its records and entries (B3–B6, B10).
 * @param {import("./types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {{
 *   awaiting: {record: import("./types.mjs").RecordFile, facts: string[]}[],
 *   superseded: {entry: import("./types.mjs").EntryFile, fact: string, record: import("./types.mjs").RecordFile, cause: string, replacedBy: string[]}[],
 *   old: {record: import("./types.mjs").RecordFile, days: number}[],
 *   unrecorded: string[],
 * }} awaiting and old in record path order; superseded in entry path order, each fact of an entry
 *   once; unrecorded is the cited group repositories that have no record, in lowercase and sorted.
 */
export function evidenceSummary(catalog, now) { … }

/**
 * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
 * values, compared without regard to case, its fact citations name, leaving out every citation of a fact
 * that its group's record shows superseded. A citation of a group with no record counts, as it was in
 * force when cited.
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
 * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
 */
export function rollup(entry, records) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/evidence-case.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { citationState, evidenceSummary, rollup, usableRecords } from "./evidence.mjs";
import { recordPath } from "./paths.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "./test-support.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const ENGINE = "https://github.com/example-org/fare-engine";
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: ENGINE, commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
  ],
  reviews: [],
};

/**
 * @param {string} fact
 * @param {string} repository  The group repository as the citation writes it.
 * @param {string} sourceRepository  The source repository as the citation writes it.
 * @returns {object} A fact citation.
 */
function cites(fact, repository, sourceRepository) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact, sourceRepository,
    sourceCommit: RECORD.source.commit, sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * @param {object[]} sources  The entry's citations.
 * @returns {import("./types.mjs").Catalog} A catalog with the record and one entry citing the sources.
 */
function catalogCiting(sources) {
  const entry = entryMarkdown(
    { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources },
    { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." },
  );
  return catalogFrom({ ...minimalCatalogFiles(), [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(RECORD), "catalog/technologies/fare-cache.md": entry });
}

test("B14: a citation finds its group's record whatever the case of the repository name", () => {
  const catalog = catalogCiting([cites("F1", "Example-Org/Fare-Engine-Knowledge", ENGINE), cites("F2", "EXAMPLE-ORG/fare-engine-knowledge", ENGINE)]);
  const records = usableRecords(catalog);
  assert.equal(citationState(cites("F2", "Example-Org/Fare-Engine-Knowledge", ENGINE), records).state, "superseded");
  const summary = evidenceSummary(catalog, NOW);
  assert.deepEqual(summary.unrecorded, []);
  assert.deepEqual(summary.awaiting.map((item) => item.facts), [["F3"]]);
  assert.deepEqual(summary.superseded.map((item) => item.fact), ["F2"]);
});

test("B14: source repositories that differ only in case count once", () => {
  const catalog = catalogCiting([cites("F1", GROUP, ENGINE), cites("F3", GROUP, ENGINE.toUpperCase())]);
  assert.equal(rollup(catalog.entries.find((entry) => entry.id === "fare-cache"), usableRecords(catalog)), 1);
});

test("B10: cited group repositories with no record are counted once whatever their case", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/fare-cache.md": entryMarkdown(
      { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources: [cites("F1", "example-org/other", ENGINE), cites("F2", "Example-Org/Other", ENGINE)] },
      { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." },
    ),
  });
  assert.deepEqual(evidenceSummary(catalog, NOW).unrecorded, ["example-org/other"]);
});
```

- [ ] **Step 2: Update the existing tests**

   The B14 test of the index now also shows that case is ignored.

   **Edit** `scripts/catalog/index-cited-by.test.mjs`.

   Edit 1. Replace:

   ```js
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });

   test("B14: source repositories are compared exactly as the citations write them", async () => {
     const index = await indexWith([cites("F1", ENGINE), cites("F3", `${ENGINE}/`)]);
     assert.equal(recordOf(index, "fare-cache").citedBySourceRepositories, 2);
   });

   test("B15: a citation of a fact the record shows superseded does not count, and an entry with none left counts 0", async () => {
   ```

   With:

   ```js
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });

   test("B14: source repositories are compared without regard to case, and otherwise as the citations write them", async () => {
     const index = await indexWith([cites("F1", ENGINE), cites("F3", `${ENGINE}/`)]);
     assert.equal(recordOf(index, "fare-cache").citedBySourceRepositories, 2);
     const cased = await indexWith([cites("F1", ENGINE), cites("F3", ENGINE.toUpperCase())]);
     assert.equal(recordOf(cased, "fare-cache").citedBySourceRepositories, 1);
   });

   test("B15: a citation of a fact the record shows superseded does not count, and an entry with none left counts 0", async () => {
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/catalog/evidence-case.test.mjs`. Expected: each test fails, because names are still compared exactly as written (`# fail 3`).

- [ ] **Step 4: Change `semantic-index-format.md`** **Edit** `docs/semantic-index-format.md`.

   Edit 1. Replace:

   ```markdown
   | `includedBy` | list of ids | Derived: the patterns that include this entry. |
   | `alternatives` | list | Derived: the entries recorded as alternatives to this one, each with its `id` and `strength`. |
   | `sources` | list | Every `SourceCitation` the entry gives, as described below. |
   | `citedBySourceRepositories` | number | From 1.3.0, and only on an entry that cites an `ExtractedFact`. How many distinct `sourceRepository` values its fact citations name, compared exactly as written, leaving out each citation of a fact that the catalog's `ExtractRecord` for its group shows superseded. It can be 0. It counts source repositories, not systems, and it is evidence of practice: it never sets, suggests or orders the entry's strength. The `CatalogSnapshot` does not carry it. |

   Each item of `sources` is either an external reference or a path in a group repository:
   ```

   With:

   ```markdown
   | `includedBy` | list of ids | Derived: the patterns that include this entry. |
   | `alternatives` | list | Derived: the entries recorded as alternatives to this one, each with its `id` and `strength`. |
   | `sources` | list | Every `SourceCitation` the entry gives, as described below. |
   | `citedBySourceRepositories` | number | From 1.3.0, and only on an entry that cites an `ExtractedFact`. How many distinct `sourceRepository` values its fact citations name, compared without regard to case, leaving out each citation of a fact that the catalog's `ExtractRecord` for its group shows superseded. It can be 0. It counts source repositories, not systems, and it is evidence of practice: it never sets, suggests or orders the entry's strength. The `CatalogSnapshot` does not carry it. |

   Each item of `sources` is either an external reference or a path in a group repository:
   ```

- [ ] **Step 5: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
     return data !== null && data.schemaVersion === RECORD_VERSION && typeof data.repository === "string" && data.repository.trim() !== "";
   }

   /**
    * The records every count reads (B11, ADR 0015). A record that cannot be counted, or that names the
    * same repository as another record (compared without regard to case), is left out, as if its group
   ```

   With:

   ```js
     return data !== null && data.schemaVersion === RECORD_VERSION && typeof data.repository === "string" && data.repository.trim() !== "";
   }

   /**
    * A repository name as every comparison here sees it: in lowercase, as GitHub compares repository
    * names (B14).
    * @param {unknown} repository  A repository as a record or citation writes it.
    * @returns {string} The name in lowercase.
    */
   export function sameName(repository) {
     return String(repository).toLowerCase();
   }

   /**
    * The records every count reads (B11, ADR 0015). A record that cannot be counted, or that names the
    * same repository as another record (compared without regard to case), is left out, as if its group
   ```


   Edit 2. Replace:

   ```js
     const readable = (catalog.extractRecords ?? []).filter(isReadableRecord);
     const named = new Map();
     for (const record of readable) {
       const name = record.data.repository.toLowerCase();
       named.set(name, (named.get(name) ?? 0) + 1);
     }
     return readable.filter((record) => named.get(record.data.repository.toLowerCase()) === 1);
   }

   /**
   ```

   With:

   ```js
     const readable = (catalog.extractRecords ?? []).filter(isReadableRecord);
     const named = new Map();
     for (const record of readable) {
       const name = sameName(record.data.repository);
       named.set(name, (named.get(name) ?? 0) + 1);
     }
     return readable.filter((record) => named.get(sameName(record.data.repository)) === 1);
   }

   /**
   ```


   Edit 3. Replace:

   ```js
    *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
    */
   export function citationState(citation, records) {
     const record = records.find((item) => item.data.repository === citation.repository);
     const fact = record === undefined ? undefined : recordFacts(record).find((item) => item.id === citation.fact);
     if (fact === undefined) return { state: "unrecorded" };
     if (fact.superseded === undefined) return { state: "in-force", record };
   ```

   With:

   ```js
    *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
    */
   export function citationState(citation, records) {
     const record = records.find((item) => sameName(item.data.repository) === sameName(citation.repository));
     const fact = record === undefined ? undefined : recordFacts(record).find((item) => item.id === citation.fact);
     if (fact === undefined) return { state: "unrecorded" };
     if (fact.superseded === undefined) return { state: "in-force", record };
   ```


   Edit 4. Replace:

   ```js
    * @returns {string[]} Fact ids, sorted by number.
    */
   export function awaitingReview(record, entries) {
     const { repository } = record.data;
     const cited = new Set(entries.flatMap(factCitations).filter((citation) => citation.repository === repository).map((citation) => String(citation.fact)));
     const reviewed = new Set((Array.isArray(record.data.reviews) ? record.data.reviews : []).map((review) => review?.fact));
     return recordFacts(record)
       .filter((fact) => fact.superseded === undefined && !cited.has(fact.id) && !reviewed.has(fact.id))
   ```

   With:

   ```js
    * @returns {string[]} Fact ids, sorted by number.
    */
   export function awaitingReview(record, entries) {
     const repository = sameName(record.data.repository);
     const cited = new Set(entries.flatMap(factCitations).filter((citation) => sameName(citation.repository) === repository).map((citation) => String(citation.fact)));
     const reviewed = new Set((Array.isArray(record.data.reviews) ? record.data.reviews : []).map((review) => review?.fact));
     return recordFacts(record)
       .filter((fact) => fact.superseded === undefined && !cited.has(fact.id) && !reviewed.has(fact.id))
   ```


   Edit 5. Replace:

   ```js
    *   old: {record: import("./types.mjs").RecordFile, days: number}[],
    *   unrecorded: string[],
    * }} awaiting and old in record path order; superseded in entry path order, each fact of an entry
    *   once; unrecorded is the cited group repositories that have no record, sorted.
    */
   export function evidenceSummary(catalog, now) {
     const records = usableRecords(catalog);
   ```

   With:

   ```js
    *   old: {record: import("./types.mjs").RecordFile, days: number}[],
    *   unrecorded: string[],
    * }} awaiting and old in record path order; superseded in entry path order, each fact of an entry
    *   once; unrecorded is the cited group repositories that have no record, in lowercase and sorted.
    */
   export function evidenceSummary(catalog, now) {
     const records = usableRecords(catalog);
   ```


   Edit 6. Replace:

   ```js
           seen.add(String(citation.fact));
           superseded.push({ entry, fact: String(citation.fact), record: known.record, cause: known.cause, replacedBy: known.replacedBy });
         }
         if (!records.some((record) => record.data.repository === citation.repository)) unrecorded.add(String(citation.repository));
       }
     }
     return { awaiting, superseded, old, unrecorded: [...unrecorded].sort() };
   ```

   With:

   ```js
           seen.add(String(citation.fact));
           superseded.push({ entry, fact: String(citation.fact), record: known.record, cause: known.cause, replacedBy: known.replacedBy });
         }
         if (!records.some((record) => sameName(record.data.repository) === sameName(citation.repository))) unrecorded.add(sameName(citation.repository));
       }
     }
     return { awaiting, superseded, old, unrecorded: [...unrecorded].sort() };
   ```


   Edit 7. Replace:

   ```js

   /**
    * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
    * values, compared exactly as written, its fact citations name, leaving out every citation of a fact
    * that its group's record shows superseded. A citation of a group with no record counts, as it was in
    * force when cited.
    * @param {import("./types.mjs").EntryFile} entry
   ```

   With:

   ```js

   /**
    * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
    * values, compared without regard to case, its fact citations name, leaving out every citation of a fact
    * that its group's record shows superseded. A citation of a group with no record counts, as it was in
    * force when cited.
    * @param {import("./types.mjs").EntryFile} entry
   ```


   Edit 8. Replace:

   ```js
     const citations = factCitations(entry);
     if (citations.length === 0) return null;
     const counted = citations.filter((citation) => citationState(citation, records).state !== "superseded");
     return new Set(counted.map((citation) => String(citation.sourceRepository))).size;
   }
   ```

   With:

   ```js
     const citations = factCitations(entry);
     if (citations.length === 0) return null;
     const counted = citations.filter((citation) => citationState(citation, records).state !== "superseded");
     return new Set(counted.map((citation) => sameName(citation.sourceRepository))).size;
   }
   ```

- [ ] **Step 6: Run the tests and see them pass**

   Run `node --test scripts/catalog/evidence-case.test.mjs scripts/catalog/index-cited-by.test.mjs`, expecting `# pass 9`, `# fail 0`.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): compare repository names without regard to case"
   git push
   ```

### Task 12: Evidence settings for the old-extract age and listed ids

`catalog/catalog.yml` may hold an `evidence` section with two settings (B22): `oldAfterDays`, how many days after the extract last changed a record counts as old (90 by default, 0 turns the old-extract warning off), and `listedFactIds`, how many fact ids an awaiting-review warning lists (10 by default, 0 lists them all). `evidenceSettings` reads them; a value that is not a whole number of 0 or more, an unknown setting, or a section that is not a mapping gives a warning from the rule `extract-records` and the default, so a setting never fails a check. The old-extract warning and a truncated awaiting-review warning name the setting that changes them, and the reviewer notice uses the same age, leaving the old-extract count out when the warning is off.

**Files:**

- Test: `scripts/catalog/rules/evidence-settings.test.mjs`
- Modify: `scripts/catalog/rules/evidence-review.test.mjs`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/notice.mjs`
- Modify: `scripts/catalog/rules/evidence-review.mjs`
- Modify: `scripts/catalog/rules/extract-records.mjs`
- Modify: `scripts/catalog/types.mjs`

**Interfaces:**

Consumes: From Task 10: the rule `extract-records`. From increment 02: `OLD_AFTER_DAYS`, `AWAITING_LISTED`, `oldAge`, `evidenceSummary`, the rule `evidence-review` and `evidenceLine`. From the toolkit: `FILES.settings` and `describeValue`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/evidence.mjs`:

```js
/** The default of evidence.oldAfterDays: how many days after the extract last changed a record counts as old (B5, B22). */
export const OLD_AFTER_DAYS = 90;

/** The default of evidence.listedFactIds: how many fact ids an awaiting-review warning lists before it says how many more there are (B3, B22). */
export const AWAITING_LISTED = 10;

/** The settings the evidence section of catalog/catalog.yml holds (B22). */
export const EVIDENCE_SETTINGS = Object.freeze(["oldAfterDays", "listedFactIds"]);

/**
 * Reads the evidence section of catalog/catalog.yml (B22). Each setting is a whole number of 0 or
 * more; a value that is not falls back to its default with a problem the record shape rule reports
 * as a warning, so a setting can never fail a check.
 * @param {Record<string, any>|null|undefined} settings  catalog/catalog.yml, as the catalog loaded it.
 * @returns {{oldAfterDays: number, listedFactIds: number, problems: {item: string, message: string}[]}}
 *   oldAfterDays 0 turns the old-extract warning off; listedFactIds 0 lists every id.
 */
export function evidenceSettings(settings) { … }

/**
 * @param {import("./types.mjs").RecordFile} record
 * @param {Date} now
 * @param {number} [oldAfterDays]  From evidenceSettings; 0 means no extract is ever old (B22).
 * @returns {number|null} How many days ago the extract last changed, when that is more than
 *   oldAfterDays; null otherwise, or when the date is not a real one (B5).
 */
export function oldAge(record, now, oldAfterDays = OLD_AFTER_DAYS) { … }
```

`scripts/catalog/rules/extract-records.mjs`:

```js
/** B11, B22, B23: an ExtractRecord has the shape of ADR 0015, the evidence settings are usable, and every problem is a warning. */
export const extractRecordsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only, never an error.
   */
  check({ head }) { … },
};
```

`scripts/catalog/types.mjs`:

```js
/**
 * The whole catalog at one point: a working tree or a Git revision.
 * @typedef {object} Catalog
 * @property {EntryFile[]} entries   Every entry, sorted by path.
 * @property {DomainFile[]} domains  Every domain, sorted by path.
 * @property {RecordFile[]} extractRecords  Every ExtractRecord file, sorted by path (ADR 0015).
 * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
 * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}, evidence?: {oldAfterDays?: number, listedFactIds?: number}}} settings
 *   catalog/catalog.yml; import.unreadableMarkers (B58) and the evidence section (B22) are optional.
 * @property {Record<string, any>|null} search
 * @property {string[]} files        Every path under catalog/, sorted.
 * @property {Finding[]} problems    Files that could not be read or are out of place.
 */
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/rules/evidence-settings.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { evidenceSettings } from "../evidence.mjs";
import { evidenceLine } from "../notice.mjs";
import { recordPath } from "../paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { nudgeFindings } from "./evidence-review.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-11-01",
  facts: Array.from({ length: 12 }, (_, i) => ({ id: `F${i + 1}`, topic: "system" })),
  reviews: [],
};

/**
 * @param {string|null} evidence  The evidence section's lines for catalog/catalog.yml, or null for none.
 * @param {object} [record]  The record's content.
 * @returns {import("../types.mjs").Catalog} The minimal catalog with the record and settings.
 */
function catalogWith(evidence, record = RECORD) {
  const files = minimalCatalogFiles();
  if (evidence !== null) files["catalog/catalog.yml"] = `${files["catalog/catalog.yml"].trimEnd()}\nevidence:\n${evidence}\n`;
  files[recordPath("example-org-fare-engine-knowledge")] = JSON.stringify(record);
  return catalogFrom(files);
}

test("B22: without settings, an extract is old after 90 days and a warning lists ten ids", () => {
  assert.deepEqual(evidenceSettings({}), { oldAfterDays: 90, listedFactIds: 10, problems: [] });
  const findings = nudgeFindings(catalogWith(null), NOW);
  assert.deepEqual(findings.map((f) => f.item), ["facts"]);
  assert.match(findings[0].message, /F10 and 2 more\. .* evidence\.listedFactIds in catalog\/catalog\.yml sets how many ids are listed, and 0 lists them all$/);
});

test("B22: evidence.oldAfterDays sets the age, and the warning names the setting", () => {
  const findings = nudgeFindings(catalogWith("  oldAfterDays: 30"), NOW).filter((f) => f.item === "exportedOn");
  assert.equal(findings.length, 1);
  assert.match(findings[0].message, /49 days ago, more than 30\. .*; evidence\.oldAfterDays in catalog\/catalog\.yml sets this age, and 0 turns this warning off$/);
  assert.match(evidenceLine(catalogWith("  oldAfterDays: 30"), NOW), /1 group repository whose extract last changed more than 30 days ago/);
});

test("B22: evidence.oldAfterDays 0 turns the old-extract warning off, and the notice leaves that count out", () => {
  const head = catalogWith("  oldAfterDays: 0", { ...RECORD, exportedOn: "2020-01-01" });
  assert.deepEqual(nudgeFindings(head, NOW).map((f) => f.item), ["facts"]);
  assert.doesNotMatch(evidenceLine(head, NOW), /extract last changed/);
});

test("B22: evidence.listedFactIds sets how many ids a warning lists, and 0 lists them all", () => {
  assert.match(nudgeFindings(catalogWith("  listedFactIds: 3"), NOW)[0].message, /: F1, F2, F3 and 9 more\. /);
  const all = nudgeFindings(catalogWith("  listedFactIds: 0"), NOW)[0].message;
  assert.match(all, /: F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12\. /);
  assert.doesNotMatch(all, /evidence\.listedFactIds/);
});

test("B22: a value that is not a whole number of 0 or more warns and uses the default; it never fails a check", () => {
  assert.deepEqual(evidenceSettings({ evidence: { oldAfterDays: -1, listedFactIds: "many", colour: "red" } }), {
    oldAfterDays: 90,
    listedFactIds: 10,
    problems: [
      { item: "evidence.oldAfterDays", message: "expected a whole number of days, 0 or more; found -1, so the default of 90 is used" },
      { item: "evidence.listedFactIds", message: 'expected a whole number of ids, 0 or more; found "many", so the default of 10 is used' },
      { item: "evidence.colour", message: "evidence holds only oldAfterDays and listedFactIds, so this setting is ignored" },
    ],
  });
  assert.deepEqual(evidenceSettings({ evidence: "yes" }).problems, [{ item: "evidence", message: 'expected oldAfterDays and listedFactIds; found "yes", so the defaults are used' }]);
  const { errors, warnings } = validateCatalog({ head: catalogWith("  oldAfterDays: soon"), now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.filter((w) => w.file === "catalog/catalog.yml").map((w) => [w.rule, w.item]), [["extract-records", "evidence.oldAfterDays"]]);
});
```

- [ ] **Step 2: Update the existing tests**

   The B5 warning now ends by naming its setting.

   **Edit** `scripts/catalog/rules/evidence-review.test.mjs`.

   Edit 1. Replace:

   ```js
   test("B5: an extract that last changed more than 90 days ago gives one warning for the group, with the date and the age", () => {
     const head = catalog({ ...RECORD, exportedOn: "2026-09-01" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) });
     assert.deepEqual(nudgeFindings(head, NOW).map(({ item, message }) => ({ item, message })), [
       { item: "exportedOn", message: `the extract of ${GROUP} last changed on 2026-09-01, 110 days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again` },
     ]);
     assert.deepEqual(nudgeFindings(catalog({ ...RECORD, exportedOn: "2026-09-21" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) }), NOW), []);
   });
   ```

   With:

   ```js
   test("B5: an extract that last changed more than 90 days ago gives one warning for the group, with the date and the age", () => {
     const head = catalog({ ...RECORD, exportedOn: "2026-09-01" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) });
     assert.deepEqual(nudgeFindings(head, NOW).map(({ item, message }) => ({ item, message })), [
       { item: "exportedOn", message: `the extract of ${GROUP} last changed on 2026-09-01, 110 days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again; evidence.oldAfterDays in catalog/catalog.yml sets this age, and 0 turns this warning off` },
     ]);
     assert.deepEqual(nudgeFindings(catalog({ ...RECORD, exportedOn: "2026-09-21" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) }), NOW), []);
   });
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/catalog/rules/evidence-settings.test.mjs`. Expected: the file fails to load, because `evidenceSettings` is not exported yet (`# fail 1`).

- [ ] **Step 4: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
   // a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
   // that the caller passes the time in.

   import { daysSince } from "./rules/stale-authority.mjs";

   /** The record schemaVersion this toolkit writes and reads. */
   ```

   With:

   ```js
   // a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
   // that the caller passes the time in.

   import { describeValue } from "./findings.mjs";
   import { daysSince } from "./rules/stale-authority.mjs";

   /** The record schemaVersion this toolkit writes and reads. */
   ```


   Edit 2. Replace:

   ```js
     ].join("\n");
   }

   /** How many days after the extract last changed a record counts as old (B5). */
   export const OLD_AFTER_DAYS = 90;

   /** How many fact ids an awaiting-review warning lists before it says how many more there are (B3). */
   export const AWAITING_LISTED = 10;

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @returns {boolean} Whether the record can be counted at all: it parsed as a mapping, has this
   ```

   With:

   ```js
     ].join("\n");
   }

   /** The default of evidence.oldAfterDays: how many days after the extract last changed a record counts as old (B5, B22). */
   export const OLD_AFTER_DAYS = 90;

   /** The default of evidence.listedFactIds: how many fact ids an awaiting-review warning lists before it says how many more there are (B3, B22). */
   export const AWAITING_LISTED = 10;

   /** The settings the evidence section of catalog/catalog.yml holds (B22). */
   export const EVIDENCE_SETTINGS = Object.freeze(["oldAfterDays", "listedFactIds"]);

   /**
    * Reads the evidence section of catalog/catalog.yml (B22). Each setting is a whole number of 0 or
    * more; a value that is not falls back to its default with a problem the record shape rule reports
    * as a warning, so a setting can never fail a check.
    * @param {Record<string, any>|null|undefined} settings  catalog/catalog.yml, as the catalog loaded it.
    * @returns {{oldAfterDays: number, listedFactIds: number, problems: {item: string, message: string}[]}}
    *   oldAfterDays 0 turns the old-extract warning off; listedFactIds 0 lists every id.
    */
   export function evidenceSettings(settings) {
     const section = settings?.evidence;
     const result = { oldAfterDays: OLD_AFTER_DAYS, listedFactIds: AWAITING_LISTED, problems: [] };
     if (section === undefined || section === null) return result;
     if (typeof section !== "object" || Array.isArray(section)) {
       result.problems.push({ item: "evidence", message: `expected ${EVIDENCE_SETTINGS.join(" and ")}; found ${describeValue(section)}, so the defaults are used` });
       return result;
     }
     const read = (name, unit, fallback) => {
       if (!Object.hasOwn(section, name)) return fallback;
       const value = section[name];
       if (Number.isInteger(value) && value >= 0) return value;
       result.problems.push({ item: `evidence.${name}`, message: `expected a whole number of ${unit}, 0 or more; found ${describeValue(value)}, so the default of ${fallback} is used` });
       return fallback;
     };
     result.oldAfterDays = read("oldAfterDays", "days", OLD_AFTER_DAYS);
     result.listedFactIds = read("listedFactIds", "ids", AWAITING_LISTED);
     for (const name of Object.keys(section)) {
       if (!EVIDENCE_SETTINGS.includes(name)) result.problems.push({ item: `evidence.${name}`, message: `evidence holds only ${EVIDENCE_SETTINGS.join(" and ")}, so this setting is ignored` });
     }
     return result;
   }

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @returns {boolean} Whether the record can be counted at all: it parsed as a mapping, has this
   ```


   Edit 3. Replace:

   ```js
   /**
    * @param {import("./types.mjs").RecordFile} record
    * @param {Date} now
    * @returns {number|null} How many days ago the extract last changed, when that is more than
    *   OLD_AFTER_DAYS; null otherwise, or when the date is not a real one (B5).
    */
   export function oldAge(record, now) {
     const days = daysSince(record.data.exportedOn, now);
     return days !== null && days > OLD_AFTER_DAYS ? days : null;
   }

   /**
   ```

   With:

   ```js
   /**
    * @param {import("./types.mjs").RecordFile} record
    * @param {Date} now
    * @param {number} [oldAfterDays]  From evidenceSettings; 0 means no extract is ever old (B22).
    * @returns {number|null} How many days ago the extract last changed, when that is more than
    *   oldAfterDays; null otherwise, or when the date is not a real one (B5).
    */
   export function oldAge(record, now, oldAfterDays = OLD_AFTER_DAYS) {
     if (oldAfterDays === 0) return null;
     const days = daysSince(record.data.exportedOn, now);
     return days !== null && days > oldAfterDays ? days : null;
   }

   /**
   ```


   Edit 4. Replace:

   ```js
   export function evidenceSummary(catalog, now) {
     const records = usableRecords(catalog);
     const entries = catalog.entries ?? [];
     const awaiting = records.map((record) => ({ record, facts: awaitingReview(record, entries) })).filter((item) => item.facts.length > 0);
     const old = records.map((record) => ({ record, days: oldAge(record, now) })).filter((item) => item.days !== null);
     const superseded = [];
     const unrecorded = new Set();
     for (const entry of entries) {
   ```

   With:

   ```js
   export function evidenceSummary(catalog, now) {
     const records = usableRecords(catalog);
     const entries = catalog.entries ?? [];
     const { oldAfterDays } = evidenceSettings(catalog.settings);
     const awaiting = records.map((record) => ({ record, facts: awaitingReview(record, entries) })).filter((item) => item.facts.length > 0);
     const old = records.map((record) => ({ record, days: oldAge(record, now, oldAfterDays) })).filter((item) => item.days !== null);
     const superseded = [];
     const unrecorded = new Set();
     for (const entry of entries) {
   ```

- [ ] **Step 5: Change `notice.mjs`** **Edit** `scripts/catalog/notice.mjs`.

   Edit 1. Replace:

   ```js
   const POSITIVE = strengthList(POSITIVE_STRENGTHS);
   import { PUBLICATION_STATEMENT, recordsConfirmation } from "./pr-description.mjs";
   import { isRepositoryCitation } from "./rules/citations.mjs";
   import { evidenceSummary, OLD_AFTER_DAYS } from "./evidence.mjs";

   /** The hidden line that marks the reviewer notice comment. */
   export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";
   ```

   With:

   ```js
   const POSITIVE = strengthList(POSITIVE_STRENGTHS);
   import { PUBLICATION_STATEMENT, recordsConfirmation } from "./pr-description.mjs";
   import { isRepositoryCitation } from "./rules/citations.mjs";
   import { evidenceSettings, evidenceSummary } from "./evidence.mjs";

   /** The hidden line that marks the reviewer notice comment. */
   export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";
   ```


   Edit 2. Replace:

   ```js
    */
   export function evidenceLine(head, now) {
     const { awaiting, superseded, old, unrecorded } = evidenceSummary(head, now);
     const facts = awaiting.reduce((sum, item) => sum + item.facts.length, 0);
     if (facts + superseded.length + old.length + unrecorded.length === 0) return null;
     const parts = [
       counted(facts, "fact awaiting review", "facts awaiting review"),
       counted(superseded.length, "citation of a superseded fact", "citations of superseded facts"),
       counted(old.length, `group repository whose extract last changed more than ${OLD_AFTER_DAYS} days ago`, `group repositories whose extract last changed more than ${OLD_AFTER_DAYS} days ago`),
       counted(unrecorded.length, "cited group repository with no extract record", "cited group repositories with no extract record"),
     ];
     return `**Evidence awaiting review.** ${parts.join(", ")}. The catalog-check warnings name each one, and recording a group with import-record lets the catalog nudge about it. None of this blocks the merge.`;
   ```

   With:

   ```js
    */
   export function evidenceLine(head, now) {
     const { awaiting, superseded, old, unrecorded } = evidenceSummary(head, now);
     const { oldAfterDays } = evidenceSettings(head.settings);
     const facts = awaiting.reduce((sum, item) => sum + item.facts.length, 0);
     if (facts + superseded.length + old.length + unrecorded.length === 0) return null;
     const parts = [
       counted(facts, "fact awaiting review", "facts awaiting review"),
       counted(superseded.length, "citation of a superseded fact", "citations of superseded facts"),
       // With evidence.oldAfterDays 0 no extract is ever old, so the count is left out (B22).
       ...(oldAfterDays === 0 ? [] : [counted(old.length, `group repository whose extract last changed more than ${oldAfterDays} days ago`, `group repositories whose extract last changed more than ${oldAfterDays} days ago`)]),
       counted(unrecorded.length, "cited group repository with no extract record", "cited group repositories with no extract record"),
     ];
     return `**Evidence awaiting review.** ${parts.join(", ")}. The catalog-check warnings name each one, and recording a group with import-record lets the catalog nudge about it. None of this blocks the merge.`;
   ```

- [ ] **Step 6: Change `evidence-review.mjs`** **Edit** `scripts/catalog/rules/evidence-review.mjs`.

   Edit 1. Replace:

   ```js
   // The review nudge (B3, B4, B5, ADR 0015). From the catalog's ExtractRecord files, it warns about
   // facts in force that no entry cites and no maintainer has reviewed, about entries citing facts
   // their record shows superseded, and about extracts that last changed more than OLD_AFTER_DAYS ago.
   // Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
   // blocks. It reports at most one finding per group for each of the first and last, and one per
   // entry and fact for the second, whatever the number of facts (Q3).

   import { finding } from "../findings.mjs";
   import { AWAITING_LISTED, evidenceSummary, OLD_AFTER_DAYS } from "../evidence.mjs";

   const RULE = "evidence-review";

   /**
    * @param {string[]} ids  Fact ids awaiting review.
    * @returns {string} The first AWAITING_LISTED of them, and how many more there are.
    */
   function listed(ids) {
     const shown = ids.slice(0, AWAITING_LISTED).join(", ");
     return ids.length > AWAITING_LISTED ? `${shown} and ${ids.length - AWAITING_LISTED} more` : shown;
   }

   /**
   ```

   With:

   ```js
   // The review nudge (B3, B4, B5, ADR 0015). From the catalog's ExtractRecord files, it warns about
   // facts in force that no entry cites and no maintainer has reviewed, about entries citing facts
   // their record shows superseded, and about extracts that last changed more than the catalog's
   // evidence.oldAfterDays ago (90 by default, 0 for never; B22).
   // Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
   // blocks. It reports at most one finding per group for each of the first and last, and one per
   // entry and fact for the second, whatever the number of facts (Q3).

   import { finding } from "../findings.mjs";
   import { evidenceSettings, evidenceSummary } from "../evidence.mjs";

   const RULE = "evidence-review";

   /**
    * @param {string[]} ids  Fact ids awaiting review.
    * @param {number} limit  From evidenceSettings: how many to list, or 0 for all (B22).
    * @returns {string} The first limit of them, and how many more there are.
    */
   function listed(ids, limit) {
     if (limit === 0 || ids.length <= limit) return ids.join(", ");
     return `${ids.slice(0, limit).join(", ")} and ${ids.length - limit} more`;
   }

   /**
   ```


   Edit 2. Replace:

   ```js
    */
   export function nudgeFindings(catalog, now) {
     const { awaiting, superseded, old } = evidenceSummary(catalog, now);
     const out = [];
     for (const { record, facts } of awaiting) {
       const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
       out.push(finding(RULE, record.path, "facts", `${count} of ${record.data.repository} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none`, "warning"));
     }
     for (const { entry, fact, record, cause, replacedBy } of superseded) {
       const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
       out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${record.data.repository}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
     }
     for (const { record, days } of old) {
       out.push(finding(RULE, record.path, "exportedOn", `the extract of ${record.data.repository} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again`, "warning"));
     }
     return out;
   }
   ```

   With:

   ```js
    */
   export function nudgeFindings(catalog, now) {
     const { awaiting, superseded, old } = evidenceSummary(catalog, now);
     const { oldAfterDays, listedFactIds } = evidenceSettings(catalog.settings);
     const out = [];
     for (const { record, facts } of awaiting) {
       const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
       const more = listedFactIds !== 0 && facts.length > listedFactIds ? ". evidence.listedFactIds in catalog/catalog.yml sets how many ids are listed, and 0 lists them all" : "";
       out.push(finding(RULE, record.path, "facts", `${count} of ${record.data.repository} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts, listedFactIds)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none${more}`, "warning"));
     }
     for (const { entry, fact, record, cause, replacedBy } of superseded) {
       const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
       out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${record.data.repository}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
     }
     for (const { record, days } of old) {
       out.push(finding(RULE, record.path, "exportedOn", `the extract of ${record.data.repository} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${oldAfterDays}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again; evidence.oldAfterDays in catalog/catalog.yml sets this age, and 0 turns this warning off`, "warning"));
     }
     return out;
   }
   ```

- [ ] **Step 7: Change `extract-records.mjs`** **Edit** `scripts/catalog/rules/extract-records.mjs`.

   Edit 1. Replace:

   ```js

   import { finding, describeValue } from "../findings.mjs";
   import { SUPERSEDING_CAUSES, TOPICS } from "../extract.mjs";
   import { FACT_ID, FULL_COMMIT, isReadableRecord, PINNED_FIELDS, RECORD_FACT_FIELDS, RECORD_FIELDS, RECORD_VERSION, recordKey, REVIEW_FIELDS, SUPERSEDED_FIELDS } from "../evidence.mjs";

   const RULE = "extract-records";
   const DATE = /^\d{4}-\d{2}-\d{2}$/;
   ```

   With:

   ```js

   import { finding, describeValue } from "../findings.mjs";
   import { SUPERSEDING_CAUSES, TOPICS } from "../extract.mjs";
   import { FILES } from "../paths.mjs";
   import { evidenceSettings, FACT_ID, FULL_COMMIT, isReadableRecord, PINNED_FIELDS, RECORD_FACT_FIELDS, RECORD_FIELDS, RECORD_VERSION, recordKey, REVIEW_FIELDS, SUPERSEDED_FIELDS } from "../evidence.mjs";

   const RULE = "extract-records";
   const DATE = /^\d{4}-\d{2}-\d{2}$/;
   ```


   Edit 2. Replace:

   ```js
     });
   }

   /** B11, B23: an ExtractRecord has the shape of ADR 0015, and every problem is a warning. */
   export const extractRecordsRule = {
     id: RULE,
     /**
   ```

   With:

   ```js
     });
   }

   /** B11, B22, B23: an ExtractRecord has the shape of ADR 0015, the evidence settings are usable, and every problem is a warning. */
   export const extractRecordsRule = {
     id: RULE,
     /**
   ```


   Edit 3. Replace:

   ```js
       const unreadable = records
         .filter((record) => record.data === null)
         .map((record) => finding(RULE, record.path, "file", `${record.problem ?? "not readable"}, ${LEFT_OUT}`, "warning"));
       return [...unreadable, ...records.filter((record) => record.data !== null).flatMap(checkRecord), ...sharedRepositories(records)];
     },
   };
   ```

   With:

   ```js
       const unreadable = records
         .filter((record) => record.data === null)
         .map((record) => finding(RULE, record.path, "file", `${record.problem ?? "not readable"}, ${LEFT_OUT}`, "warning"));
       const settings = evidenceSettings(head.settings).problems.map(({ item, message }) => finding(RULE, FILES.settings, item, message, "warning"));
       return [...unreadable, ...records.filter((record) => record.data !== null).flatMap(checkRecord), ...sharedRepositories(records), ...settings];
     },
   };
   ```

- [ ] **Step 8: Change `types.mjs`** **Edit** `scripts/catalog/types.mjs`.

   Edit 1. Replace:

   ```js
    * @property {DomainFile[]} domains  Every domain, sorted by path.
    * @property {RecordFile[]} extractRecords  Every ExtractRecord file, sorted by path (ADR 0015).
    * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
    * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}}} settings
    *   catalog/catalog.yml; import.unreadableMarkers is optional (B58).
    * @property {Record<string, any>|null} search
    * @property {string[]} files        Every path under catalog/, sorted.
    * @property {Finding[]} problems    Files that could not be read or are out of place.
   ```

   With:

   ```js
    * @property {DomainFile[]} domains  Every domain, sorted by path.
    * @property {RecordFile[]} extractRecords  Every ExtractRecord file, sorted by path (ADR 0015).
    * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
    * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}, evidence?: {oldAfterDays?: number, listedFactIds?: number}}} settings
    *   catalog/catalog.yml; import.unreadableMarkers (B58) and the evidence section (B22) are optional.
    * @property {Record<string, any>|null} search
    * @property {string[]} files        Every path under catalog/, sorted.
    * @property {Finding[]} problems    Files that could not be read or are out of place.
   ```

- [ ] **Step 9: Run the tests and see them pass**

   Run `node --test scripts/catalog/rules/evidence-settings.test.mjs scripts/catalog/rules/evidence-review.test.mjs scripts/catalog/notice-evidence.test.mjs`, expecting `# pass 16`, `# fail 0`.

- [ ] **Step 10: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 11: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): evidence settings for the old-extract age and listed ids"
   git push
   ```

### Task 13: Review several facts at once, and keep every review

`import-record --review` takes one fact id, several separated by commas, or `awaiting` for every fact the catalog's checks count as awaiting review (B7, amended). `--reason` is optional, `--reviewer` defaults to the Git user name of the catalog's clone, and `--date` still defaults to today in UTC. Only an id the record does not hold is refused, and then nothing is written; a superseded fact can be reviewed, and the output notes that its review is kept as history. A refresh keeps every review of the record it replaces, whatever has happened to its fact and whichever optional fields it has (B8, amended, and B23). A review is written with only the fields it has, in the order fact, reason, reviewer, date, and the fast record reader reads such lines.

**Files:**

- Test: `scripts/catalog/import-record-reviews.test.mjs`
- Modify: `scripts/catalog/import-record.test.mjs`
- Modify: `scripts/catalog/commands/import-record.mjs`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/record-text.mjs`

**Interfaces:**

Consumes: From increment 01: `addReview`, `recordFromExtract`, `renderRecord` and `readLayout` in `record-text.mjs`. From increment 02: `awaitingReview`. From the toolkit: `loadCatalog`, `workingTreeSource` and `git`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/import-record.mjs`:

```js
/** One line for the help text. */
export const summary = "Record what a fetched group repository's extract holds, or a maintainer's review of facts, in catalog/evidence/.";

/**
 * Writes the record of a fetch into the catalog's working tree, keeping every review of the record
 * it replaces (B1, B8).
 * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
 * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
 * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
 */
export function writeRecordFromFetch({ dir, cwd }) { … }

/**
 * The reviewer a review names when the maintainer gives none: their Git user name (B7).
 * @param {string} cwd  The catalog's clone.
 * @returns {string|null} The name, or null when Git has none configured.
 */
export function gitUserName(cwd) { … }

/**
 * Adds a FactReview of each named fact to a group's record, replacing any earlier review of the
 * same fact (B7). A superseded fact can be reviewed; its review is kept as history.
 * @param {{cwd: string, repository: string, facts: string[]|"awaiting", reason?: string, reviewer: string, date: string}} input
 *   facts is a list of fact ids, or "awaiting" for every fact now awaiting review; reason is optional.
 * @returns {{path: string, facts: string[], superseded: string[]}} The record's repository-relative
 *   path, the facts reviewed (none when nothing awaits review), and which of them are superseded.
 * @throws {Error} When the group has no record, or the record does not hold a named fact; nothing
 *   is written then.
 */
export function addReviews({ cwd, repository, facts, reason, reviewer, date }) { … }

/**
 * Records a fetch, or a review of facts.
 * @param {string[]} argv  Either --fetched <folder>; or --repository <group> --review <fact ids or
 *   awaiting>, with an optional --reason <text>, --reviewer <name> defaulting to the Git user name,
 *   and --date <YYYY-MM-DD> defaulting to today in UTC.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the record's path on stdout; EXIT.FAILED with why on
 *   stderr and nothing written.
 * @throws {UsageError} When the options do not make one of the two forms, or a value is malformed.
 */
export async function run(argv, io) { … }
```

`scripts/catalog/evidence.mjs`:

```js
/**
 * Sorts reviews by fact number, keeping the written order among equals.
 * @param {Record<string, any>[]} reviews
 * @returns {Record<string, any>[]} A new sorted list.
 */
export function sortReviews(reviews) { … }

/**
 * Builds a group's record from a fetch of its extract (B1). Every review of the record it replaces
 * is kept, whatever has happened to its fact (B8); only an entry that is not a mapping with a fact
 * cannot be written back and is left out.
 * @param {object} input
 * @param {string} input.repository  The GroupRepository as citations name it.
 * @param {string} input.revision    The full commit fetched.
 * @param {import("./extract.mjs").Extract} input.extract  The extract read at that revision, with
 *   no problems.
 * @param {string} input.exportedOn  YYYY-MM-DD: the date of the last commit at the revision that
 *   changed the extract.
 * @param {{repository: string, commit: string}|null} [input.division]  The division the group's own
 *   configuration names, or null.
 * @param {Record<string, any>|null} [input.previous]  The record this one replaces, or null.
 * @returns {Record<string, any>} The record, with facts and reviews sorted by fact number.
 */
export function recordFromExtract({ repository, revision, extract, exportedOn, division = null, previous = null }) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-record-reviews.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { EXIT, main } from "./cli.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { parseRecordText } from "./record-text.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

/**
 * A catalog clone holding the record of a group repository's v1 extract.
 * @returns {Promise<{catalog: ReturnType<typeof gitRepoWith>, group: ReturnType<typeof gitRepoWith>, fetch: () => string, path: string}>}
 */
async function recorded() {
  const group = gitRepoWith(extractFiles("v1"));
  const catalog = gitRepoWith(minimalCatalogFiles());
  const fetch = () => fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  await importRecord(catalog.root, ["--fetched", fetch()]);
  return { catalog, group, fetch, path: recordPath(recordKey(group.root)) };
}

/**
 * Runs import-record.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function importRecord(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-record", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

/**
 * @param {string} text  A record file's text.
 * @returns {string[]} Its review lines.
 */
function reviewLines(text) {
  return text.slice(text.indexOf("\nreviews:\n") + "\nreviews:\n".length).trimEnd().split("\n");
}

test("B7: --review takes several ids, needs no reason, and names the Git user as reviewer unless told otherwise", async () => {
  const { catalog, group, path } = await recorded();
  const result = await importRecord(catalog.root, ["--repository", group.root, "--review", "F1,F3", "--date", "2026-12-20"]);
  assert.equal(result.code, EXIT.OK, result.stderr);
  assert.equal(result.stdout, `${path}: F1, F3 reviewed by Catalog Test on 2026-12-20\n`);
  assert.deepEqual(reviewLines(readFileSync(join(catalog.root, path), "utf8")), [
    '  - {fact: "F1", reviewer: "Catalog Test", date: "2026-12-20"}',
    '  - {fact: "F3", reviewer: "Catalog Test", date: "2026-12-20"}',
  ]);
  await importRecord(catalog.root, ["--repository", group.root, "--review", "F3", "--reason", "A test harness.", "--reviewer", "Another Maintainer", "--date", "2026-12-21"]);
  assert.deepEqual(reviewLines(readFileSync(join(catalog.root, path), "utf8")), [
    '  - {fact: "F1", reviewer: "Catalog Test", date: "2026-12-20"}',
    '  - {fact: "F3", reason: "A test harness.", reviewer: "Another Maintainer", date: "2026-12-21"}',
  ]);
});

test("B7: --review awaiting reviews every fact now awaiting review, and then nothing awaits review", async () => {
  const { catalog, group, path } = await recorded();
  await importRecord(catalog.root, ["--repository", group.root, "--review", "F1", "--date", "2026-12-20"]);
  const result = await importRecord(catalog.root, ["--repository", group.root, "--review", "awaiting", "--reason", "None of these support an entry.", "--date", "2026-12-20"]);
  assert.equal(result.code, EXIT.OK, result.stderr);
  assert.equal(result.stdout, `${path}: F3, F5 reviewed by Catalog Test on 2026-12-20\n`);
  const { warnings } = validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)), now: new Date("2026-12-20T12:00:00Z") });
  assert.deepEqual(warnings.filter((w) => w.rule === "evidence-review" && w.item === "facts"), []);
  const again = await importRecord(catalog.root, ["--repository", group.root, "--review", "awaiting", "--date", "2026-12-20"]);
  assert.equal(again.code, EXIT.OK);
  assert.equal(again.stdout, `${path}: no fact of ${group.root} awaits review, so nothing was recorded\n`);
});

test("B7: only an id the record does not hold is refused; a superseded fact can be reviewed, with a note", async () => {
  const { catalog, group, path } = await recorded();
  const before = readFileSync(join(catalog.root, path), "utf8");
  const unknown = await importRecord(catalog.root, ["--repository", group.root, "--review", "F1,F40", "--date", "2026-12-20"]);
  assert.equal(unknown.code, EXIT.FAILED);
  assert.equal(unknown.stderr, `The record of ${group.root} holds no F40, so nothing was recorded.\n`);
  assert.equal(readFileSync(join(catalog.root, path), "utf8"), before);
  assert.equal((await importRecord(catalog.root, ["--repository", group.root, "--review", "F1;F2"])).code, EXIT.ERROR);
  const superseded = await importRecord(catalog.root, ["--repository", group.root, "--review", "F2", "--date", "2026-12-20"]);
  assert.equal(superseded.code, EXIT.OK, superseded.stderr);
  assert.equal(superseded.stdout, `${path}: F2 reviewed by Catalog Test on 2026-12-20 (F2 is already superseded, so its review is kept as history)\n`);
});

test("B8, B23: a refresh keeps every review, including one of a fact now superseded and one written by hand", async () => {
  const { catalog, group, fetch, path } = await recorded();
  await importRecord(catalog.root, ["--repository", group.root, "--review", "F3,F5", "--reason", "Reviewed.", "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
  const file = join(catalog.root, path);
  writeFileSync(file, readFileSync(file, "utf8").replace("reviews:\n", 'reviews:\n  - {fact: "F1", date: "2026-12-19"}\n'));
  group.commit(extractFiles("v2"), "re-export");
  const result = await importRecord(catalog.root, ["--fetched", fetch()]);
  assert.match(result.stdout, /: 6 facts, 3 in force, 3 reviews kept,/);
  assert.deepEqual(reviewLines(readFileSync(file, "utf8")), [
    '  - {fact: "F1", date: "2026-12-19"}',
    '  - {fact: "F3", reason: "Reviewed.", reviewer: "a-maintainer", date: "2026-12-20"}',
    '  - {fact: "F5", reason: "Reviewed.", reviewer: "a-maintainer", date: "2026-12-20"}',
  ]);
  assert.match(readFileSync(file, "utf8"), /  - \{id: "F3", topic: "storage", superseded: \{cause: "lines-changed", replacedBy: \["F6"\]\}\}\n/);
});

test("Q5: a review written without a reason, reviewer or date still reads through the fast reader exactly as YAML reads it", () => {
  const text = [
    "schemaVersion: 1",
    'repository: "example-org/fare-engine-knowledge"',
    'revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f"',
    "source:",
    '  repository: "https://github.com/example-org/fare-engine"',
    '  commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"',
    'exportedOn: "2026-12-01"',
    "facts:",
    '  - {id: "F1", topic: "storage"}',
    '  - {id: "F2", topic: "storage"}',
    "reviews:",
    '  - {fact: "F1", reviewer: "Catalog Test", date: "2026-12-20"}',
    '  - {fact: "F2"}',
    "",
  ].join("\n");
  assert.deepEqual(parseRecordText(text), parseYaml(text));
  assert.deepEqual(parseRecordText(text).reviews, [{ fact: "F1", reviewer: "Catalog Test", date: "2026-12-20" }, { fact: "F2" }]);
});
```

- [ ] **Step 2: Update the existing tests**

   Two existing tests change: a review no longer needs a reason or reviewer and may name a superseded fact, and a refresh keeps every review.

   **Edit** `scripts/catalog/import-record.test.mjs`.

   Edit 1. Replace:

   ```js
     assert.deepEqual(validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)) }).errors, []);
   });

   test("B7: a review needs a reason and a reviewer, and is refused for a superseded or unknown fact, or a group with no record", async () => {
     const { catalog, fetch, group, path } = setup();
     const review = (fact, reason = "Not relevant to any entry.") => importRecord(catalog.root, ["--repository", group.root, "--review", fact, "--reason", reason, "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
     assert.equal((await review("F5")).stderr, `The catalog holds no record of ${group.root}. Run import-record --fetched <folder> first.\n`);
     await importRecord(catalog.root, ["--fetched", fetch()]);
     const before = readFileSync(join(catalog.root, path), "utf8");
     assert.equal((await review("F5", "  ")).code, EXIT.ERROR);
     assert.equal((await importRecord(catalog.root, ["--repository", group.root, "--review", "F5", "--reason", "x"])).code, EXIT.ERROR);
     const superseded = await review("F2");
     assert.equal(superseded.code, EXIT.FAILED);
     assert.equal(superseded.stderr, `F2 is superseded in the record of ${group.root}; a superseded fact needs no review.\n`);
     assert.equal((await review("F40")).stderr, `The record of ${group.root} holds no F40, so it cannot be reviewed.\n`);
     assert.equal(readFileSync(join(catalog.root, path), "utf8"), before);
   });

   test("B8: refreshing the record keeps reviews of facts still in force and drops a review of a fact now superseded", async () => {
     const { catalog, fetch, group, path } = setup();
     await importRecord(catalog.root, ["--fetched", fetch()]);
     for (const fact of ["F3", "F5"]) {
   ```

   With:

   ```js
     assert.deepEqual(validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)) }).errors, []);
   });

   test("B7: a review is refused for an unknown fact, a malformed id, or a group with no record", async () => {
     const { catalog, fetch, group, path } = setup();
     const review = (fact, reason = "Not relevant to any entry.") => importRecord(catalog.root, ["--repository", group.root, "--review", fact, "--reason", reason, "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
     assert.equal((await review("F5")).stderr, `The catalog holds no record of ${group.root}. Run import-record --fetched <folder> first.\n`);
     await importRecord(catalog.root, ["--fetched", fetch()]);
     const before = readFileSync(join(catalog.root, path), "utf8");
     assert.equal((await review("5")).code, EXIT.ERROR);
     assert.equal((await importRecord(catalog.root, ["--review", "F5"])).code, EXIT.ERROR);
     assert.equal((await review("F40")).stderr, `The record of ${group.root} holds no F40, so nothing was recorded.\n`);
     assert.equal(readFileSync(join(catalog.root, path), "utf8"), before);
   });

   test("B8: refreshing the record keeps every review, including one of a fact now superseded", async () => {
     const { catalog, fetch, group, path } = setup();
     await importRecord(catalog.root, ["--fetched", fetch()]);
     for (const fact of ["F3", "F5"]) {
   ```


   Edit 2. Replace:

   ```js
     }
     group.commit(extractFiles("v2"), "re-export");
     const result = await importRecord(catalog.root, ["--fetched", fetch()]);
     assert.match(result.stdout, /: 6 facts, 3 in force, 1 reviews kept,/);
     const text = readFileSync(join(catalog.root, path), "utf8");
     assert.match(text, new RegExp(`  commit: "${V2}"`));
     assert.match(text, /  - \{id: "F3", topic: "storage", superseded: \{cause: "lines-changed", replacedBy: \["F6"\]\}\}\n/);
     assert.match(text, /  - \{id: "F6", topic: "storage"\}\n/);
     assert.match(text, /\nreviews:\n  - \{fact: "F5", reason: "Reviewed F5\.", reviewer: "a-maintainer", date: "2026-12-20"\}\n$/);
   });

   test("B1: a fetch with no extract, or with a page the reader refuses, records nothing", async () => {
   ```

   With:

   ```js
     }
     group.commit(extractFiles("v2"), "re-export");
     const result = await importRecord(catalog.root, ["--fetched", fetch()]);
     assert.match(result.stdout, /: 6 facts, 3 in force, 2 reviews kept,/);
     const text = readFileSync(join(catalog.root, path), "utf8");
     assert.match(text, new RegExp(`  commit: "${V2}"`));
     assert.match(text, /  - \{id: "F3", topic: "storage", superseded: \{cause: "lines-changed", replacedBy: \["F6"\]\}\}\n/);
     assert.match(text, /  - \{id: "F6", topic: "storage"\}\n/);
     assert.match(text, /\nreviews:\n  - \{fact: "F3", reason: "Reviewed F3\.", reviewer: "a-maintainer", date: "2026-12-20"\}\n  - \{fact: "F5", reason: "Reviewed F5\.", reviewer: "a-maintainer", date: "2026-12-20"\}\n$/);
   });

   test("B1: a fetch with no extract, or with a page the reader refuses, records nothing", async () => {
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/catalog/import-record-reviews.test.mjs`. Expected: the import-record tests fail, because `--review` takes one fact and needs a reason and a reviewer; the reader test already passes, because the YAML parser reads a hand-written review (`# pass 1`, `# fail 4`).

- [ ] **Step 4: Change `import-record.mjs`** **Edit** `scripts/catalog/commands/import-record.mjs`.

   Edit 1. Replace:

   ```js
   // import-record: writes the ExtractRecord of a fetched GroupRepository into the catalog's working
   // tree (B1, ADR 0015), so the catalog's own checks can nudge maintainers about evidence awaiting
   // review without any access to the group. With --review it records a maintainer's FactReview of a
   // fact they decided supports no entry (B7). It reads only the fetched clone and never uses the
   // network (Q1).

   import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
   import { dirname, join } from "node:path";
   import { parse as parseYaml } from "yaml";
   import { EXIT, parseOptions, UsageError } from "../cli.mjs";
   import { EXTRACT_DIR, readExtract } from "../extract.mjs";
   import { FACT_ID, recordFromExtract, recordKey, renderRecord, factNumber } from "../evidence.mjs";
   import { git } from "../git.mjs";
   import { readManifest } from "../import-fetch.mjs";
   import { recordPath } from "../paths.mjs";
   import { isRealDate } from "../rules/extract-records.mjs";

   /** One line for the help text. */
   export const summary = "Record what a fetched group repository's extract holds, or a maintainer's review of one fact, in catalog/evidence/.";

   /**
    * The date of the last commit at the revision that changed the extract.
   ```

   With:

   ```js
   // import-record: writes the ExtractRecord of a fetched GroupRepository into the catalog's working
   // tree (B1, ADR 0015), so the catalog's own checks can nudge maintainers about evidence awaiting
   // review without any access to the group. With --review it records a maintainer's FactReview of
   // one or more facts they decided support no entry, or of every fact awaiting review (B7). A refresh
   // keeps every review (B8). It reads only the fetched clone and never uses the network (Q1).

   import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
   import { dirname, join } from "node:path";
   import { parse as parseYaml } from "yaml";
   import { EXIT, parseOptions, UsageError } from "../cli.mjs";
   import { EXTRACT_DIR, readExtract } from "../extract.mjs";
   import { awaitingReview, FACT_ID, recordFromExtract, recordKey, renderRecord, sortReviews } from "../evidence.mjs";
   import { git } from "../git.mjs";
   import { readManifest } from "../import-fetch.mjs";
   import { loadCatalog } from "../model.mjs";
   import { recordPath } from "../paths.mjs";
   import { isRealDate } from "../rules/extract-records.mjs";
   import { workingTreeSource } from "../sources.mjs";

   /** One line for the help text. */
   export const summary = "Record what a fetched group repository's extract holds, or a maintainer's review of facts, in catalog/evidence/.";

   /**
    * The date of the last commit at the revision that changed the extract.
   ```


   Edit 2. Replace:

   ```js
   }

   /**
    * Writes the record of a fetch into the catalog's working tree, keeping the reviews of facts still
    * in force (B1, B8).
    * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
    * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
    * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
   ```

   With:

   ```js
   }

   /**
    * Writes the record of a fetch into the catalog's working tree, keeping every review of the record
    * it replaces (B1, B8).
    * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
    * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
    * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
   ```


   Edit 3. Replace:

   ```js
   }

   /**
    * Adds one FactReview to a group's record (B7).
    * @param {{cwd: string, repository: string, fact: string, reason: string, reviewer: string, date: string}} input
    * @returns {string} The record's repository-relative path.
    * @throws {Error} When the group has no record, or the record does not hold the fact in force.
    */
   export function addReview({ cwd, repository, fact, reason, reviewer, date }) {
     const path = recordPath(recordKey(repository));
     const record = readRecord(join(cwd, path));
     if (record === null) throw new Error(`The catalog holds no record of ${repository}. Run import-record --fetched <folder> first.`);
     const held = (Array.isArray(record.facts) ? record.facts : []).find((item) => item?.id === fact);
     if (held === undefined) throw new Error(`The record of ${repository} holds no ${fact}, so it cannot be reviewed.`);
     if (held.superseded !== undefined) throw new Error(`${fact} is superseded in the record of ${repository}; a superseded fact needs no review.`);
     const reviews = (Array.isArray(record.reviews) ? record.reviews : []).filter((review) => review?.fact !== fact);
     reviews.push({ fact, reason, reviewer, date });
     reviews.sort((a, b) => factNumber(a.fact) - factNumber(b.fact));
     writeFileSync(join(cwd, path), renderRecord({ ...record, reviews }));
     return path;
   }

   /**
    * Records a fetch, or a review of one fact.
    * @param {string[]} argv  Either --fetched <folder>; or --repository <group> --review <fact id>
    *   --reason <text> --reviewer <login>, with --date <YYYY-MM-DD> defaulting to today in UTC.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK with the record's path on stdout; EXIT.FAILED with why on
    *   stderr and nothing written.
   ```

   With:

   ```js
   }

   /**
    * The reviewer a review names when the maintainer gives none: their Git user name (B7).
    * @param {string} cwd  The catalog's clone.
    * @returns {string|null} The name, or null when Git has none configured.
    */
   export function gitUserName(cwd) {
     try {
       const name = git(["config", "user.name"], { cwd }).trim();
       return name === "" ? null : name;
     } catch {
       return null;
     }
   }

   /**
    * The facts of a group's record that await review, as the catalog's checks count them (B3, B7).
    * @param {string} cwd  The catalog's clone.
    * @param {string} path  The record's repository-relative path.
    * @returns {string[]} Fact ids, sorted by number.
    */
   function awaitingIn(cwd, path) {
     const catalog = loadCatalog(workingTreeSource(cwd));
     const record = (catalog.extractRecords ?? []).find((item) => item.path === path && item.data !== null);
     return record === undefined ? [] : awaitingReview(record, catalog.entries ?? []);
   }

   /**
    * Adds a FactReview of each named fact to a group's record, replacing any earlier review of the
    * same fact (B7). A superseded fact can be reviewed; its review is kept as history.
    * @param {{cwd: string, repository: string, facts: string[]|"awaiting", reason?: string, reviewer: string, date: string}} input
    *   facts is a list of fact ids, or "awaiting" for every fact now awaiting review; reason is optional.
    * @returns {{path: string, facts: string[], superseded: string[]}} The record's repository-relative
    *   path, the facts reviewed (none when nothing awaits review), and which of them are superseded.
    * @throws {Error} When the group has no record, or the record does not hold a named fact; nothing
    *   is written then.
    */
   export function addReviews({ cwd, repository, facts, reason, reviewer, date }) {
     const path = recordPath(recordKey(repository));
     const record = readRecord(join(cwd, path));
     if (record === null) throw new Error(`The catalog holds no record of ${repository}. Run import-record --fetched <folder> first.`);
     const held = new Map((Array.isArray(record.facts) ? record.facts : []).filter((item) => typeof item?.id === "string").map((item) => [item.id, item]));
     const chosen = facts === "awaiting" ? awaitingIn(cwd, path) : facts;
     const missing = chosen.filter((fact) => !held.has(fact));
     if (missing.length > 0) throw new Error(`The record of ${repository} holds no ${missing.join(", ")}, so nothing was recorded.`);
     if (chosen.length === 0) return { path, facts: [], superseded: [] };
     const named = new Set(chosen);
     const kept = (Array.isArray(record.reviews) ? record.reviews : []).filter((review) => !named.has(review?.fact));
     const added = chosen.map((fact) => (reason === undefined ? { fact, reviewer, date } : { fact, reason, reviewer, date }));
     writeFileSync(join(cwd, path), renderRecord({ ...record, reviews: sortReviews([...kept, ...added]) }));
     return { path, facts: chosen, superseded: chosen.filter((fact) => held.get(fact).superseded !== undefined) };
   }

   /**
    * @param {string} value  The --review value.
    * @returns {string[]|"awaiting"} The fact ids it names, or "awaiting".
    * @throws {UsageError} When it is neither awaiting nor fact ids separated by commas.
    */
   function reviewTargets(value) {
     if (value.trim() === "awaiting") return "awaiting";
     const ids = value.split(",").map((id) => id.trim());
     if (ids.some((id) => !FACT_ID.test(id))) throw new UsageError(`--review takes fact ids such as F12, separated by commas, or awaiting; found "${value}"`);
     return [...new Set(ids)];
   }

   /**
    * Records a fetch, or a review of facts.
    * @param {string[]} argv  Either --fetched <folder>; or --repository <group> --review <fact ids or
    *   awaiting>, with an optional --reason <text>, --reviewer <name> defaulting to the Git user name,
    *   and --date <YYYY-MM-DD> defaulting to today in UTC.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK with the record's path on stdout; EXIT.FAILED with why on
    *   stderr and nothing written.
   ```


   Edit 4. Replace:

   ```js
     });
     const reviewing = values.review !== undefined;
     if (!reviewing) {
       if (values.fetched === undefined) throw new UsageError("--fetched <folder> is required, or --repository with --review, --reason and --reviewer");
       try {
         const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
         const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
   ```

   With:

   ```js
     });
     const reviewing = values.review !== undefined;
     if (!reviewing) {
       if (values.fetched === undefined) throw new UsageError("--fetched <folder> is required, or --repository with --review");
       try {
         const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
         const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
   ```


   Edit 5. Replace:

   ```js
         return EXIT.FAILED;
       }
     }
     if (values.repository === undefined || values.reason === undefined || values.reviewer === undefined) {
       throw new UsageError("--review needs --repository <group>, --reason <text> and --reviewer <login>");
     }
     if (!FACT_ID.test(values.review)) throw new UsageError(`--review takes a fact id such as F12; found "${values.review}"`);
     if (values.reason.trim() === "") throw new UsageError("--reason must say why the fact supports no entry");
     if (values.reviewer.trim() === "") throw new UsageError("--reviewer must name who reviewed it");
     const date = values.date ?? new Date().toISOString().slice(0, 10);
     if (!isRealDate(date)) throw new UsageError(`--date takes a date as YYYY-MM-DD; found "${date}"`);
     try {
       const path = addReview({ cwd: io.cwd, repository: values.repository, fact: values.review, reason: values.reason.trim(), reviewer: values.reviewer.trim(), date });
       io.stdout(`${path}: ${values.review} reviewed by ${values.reviewer.trim()} on ${date}\n`);
       return EXIT.OK;
     } catch (error) {
       io.stderr(`${error.message}\n`);
   ```

   With:

   ```js
         return EXIT.FAILED;
       }
     }
     if (values.repository === undefined) throw new UsageError("--review needs --repository <group>");
     const facts = reviewTargets(values.review);
     const reason = values.reason === undefined || values.reason.trim() === "" ? undefined : values.reason.trim();
     const reviewer = values.reviewer === undefined || values.reviewer.trim() === "" ? gitUserName(io.cwd) : values.reviewer.trim();
     if (reviewer === null) throw new UsageError("--reviewer <name> is needed, because Git has no user.name to name you by");
     const date = values.date ?? new Date().toISOString().slice(0, 10);
     if (!isRealDate(date)) throw new UsageError(`--date takes a date as YYYY-MM-DD; found "${date}"`);
     try {
       const done = addReviews({ cwd: io.cwd, repository: values.repository, facts, reason, reviewer, date });
       if (done.facts.length === 0) {
         io.stdout(`${done.path}: no fact of ${values.repository} awaits review, so nothing was recorded\n`);
         return EXIT.OK;
       }
       const note = done.superseded.length === 0 ? "" : ` (${done.superseded.join(", ")} ${done.superseded.length === 1 ? "is" : "are"} already superseded, so ${done.superseded.length === 1 ? "its review is" : "their reviews are"} kept as history)`;
       io.stdout(`${done.path}: ${done.facts.join(", ")} reviewed by ${reviewer} on ${date}${note}\n`);
       return EXIT.OK;
     } catch (error) {
       io.stderr(`${error.message}\n`);
   ```

- [ ] **Step 5: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
   export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record, which keeps every review on a refresh; it may also be edited by hand.";

   /**
    * Builds a group's record from a fetch of its extract (B1). Reviews of the record it replaces are
    * kept for facts still in force and dropped for the rest (B8).
    * @param {object} input
    * @param {string} input.repository  The GroupRepository as citations name it.
    * @param {string} input.revision    The full commit fetched.
   ```

   With:

   ```js
   export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record, which keeps every review on a refresh; it may also be edited by hand.";

   /**
    * @param {string} id  A fact id, or anything a hand-written review gives as one.
    * @returns {number} Its number for sorting; Infinity when it is not a fact id, so such reviews sort
    *   last, in the order they were written.
    */
   function reviewOrder(id) {
     return typeof id === "string" && FACT_ID.test(id) ? factNumber(id) : Infinity;
   }

   /**
    * @param {Record<string, any>} review  A review as a record holds it.
    * @returns {Record<string, any>} Its fact and whichever of reason, reviewer and date it has, in
    *   the order they are written.
    */
   function reviewFields(review) {
     return Object.fromEntries(REVIEW_FIELDS.filter((field) => review[field] !== undefined && review[field] !== null).map((field) => [field, review[field]]));
   }

   /**
    * Sorts reviews by fact number, keeping the written order among equals.
    * @param {Record<string, any>[]} reviews
    * @returns {Record<string, any>[]} A new sorted list.
    */
   export function sortReviews(reviews) {
     return [...reviews].sort((a, b) => reviewOrder(a.fact) - reviewOrder(b.fact));
   }

   /**
    * Builds a group's record from a fetch of its extract (B1). Every review of the record it replaces
    * is kept, whatever has happened to its fact (B8); only an entry that is not a mapping with a fact
    * cannot be written back and is left out.
    * @param {object} input
    * @param {string} input.repository  The GroupRepository as citations name it.
    * @param {string} input.revision    The full commit fetched.
   ```


   Edit 2. Replace:

   ```js
       .flatMap((page) => page.facts.map((fact) => ({ id: fact.id, topic: page.topic, superseded: fact.superseded })))
       .sort((a, b) => factNumber(a.id) - factNumber(b.id))
       .map(({ id, topic, superseded }) => (superseded === null ? { id, topic } : { id, topic, superseded: { cause: superseded.cause, replacedBy: [...superseded.replacements] } }));
     const inForce = new Set(facts.filter((fact) => fact.superseded === undefined).map((fact) => fact.id));
     const reviews = (Array.isArray(previous?.reviews) ? previous.reviews : [])
       .filter((review) => inForce.has(review?.fact))
       .map(({ fact, reason, reviewer, date }) => ({ fact, reason, reviewer, date }))
       .sort((a, b) => factNumber(a.fact) - factNumber(b.fact));
     return {
       schemaVersion: RECORD_VERSION,
       repository,
   ```

   With:

   ```js
       .flatMap((page) => page.facts.map((fact) => ({ id: fact.id, topic: page.topic, superseded: fact.superseded })))
       .sort((a, b) => factNumber(a.id) - factNumber(b.id))
       .map(({ id, topic, superseded }) => (superseded === null ? { id, topic } : { id, topic, superseded: { cause: superseded.cause, replacedBy: [...superseded.replacements] } }));
     const reviews = sortReviews(
       (Array.isArray(previous?.reviews) ? previous.reviews : [])
         .filter((review) => review !== null && typeof review === "object" && !Array.isArray(review) && typeof review.fact === "string")
         .map(reviewFields),
     );
     return {
       schemaVersion: RECORD_VERSION,
       repository,
   ```


   Edit 3. Replace:

   ```js
       const sup = superseded === undefined ? "" : `, superseded: {cause: ${q(superseded.cause)}, replacedBy: [${superseded.replacedBy.map(q).join(", ")}]}`;
       return `  - {id: ${q(id)}, topic: ${q(topic)}${sup}}`;
     };
     const review = ({ fact: id, reason, reviewer, date }) => `  - {fact: ${q(id)}, reason: ${q(reason)}, reviewer: ${q(reviewer)}, date: ${q(date)}}`;
     return [
       RECORD_HEADER,
       `schemaVersion: ${record.schemaVersion}`,
   ```

   With:

   ```js
       const sup = superseded === undefined ? "" : `, superseded: {cause: ${q(superseded.cause)}, replacedBy: [${superseded.replacedBy.map(q).join(", ")}]}`;
       return `  - {id: ${q(id)}, topic: ${q(topic)}${sup}}`;
     };
     const review = (item) => `  - {${REVIEW_FIELDS.filter((field) => item[field] !== undefined).map((field) => `${field}: ${q(item[field])}`).join(", ")}}`;
     return [
       RECORD_HEADER,
       `schemaVersion: ${record.schemaVersion}`,
   ```

- [ ] **Step 6: Change `record-text.mjs`** **Edit** `scripts/catalog/record-text.mjs`.

   Edit 1. Replace:

   ```js
   /** A fact line. */
   const FACT_LINE = new RegExp(String.raw`^  - \{id: (${STRING}), topic: (${STRING})(?:, superseded: \{cause: (${STRING}), replacedBy: \[((?:${STRING}(?:, ${STRING})*)?)\]\})?\}$`);

   /** A review line. */
   const REVIEW_LINE = new RegExp(String.raw`^  - \{fact: (${STRING}), reason: (${STRING}), reviewer: (${STRING}), date: (${STRING})\}$`);

   /**
    * Reads a record in import-record's own layout.
   ```

   With:

   ```js
   /** A fact line. */
   const FACT_LINE = new RegExp(String.raw`^  - \{id: (${STRING}), topic: (${STRING})(?:, superseded: \{cause: (${STRING}), replacedBy: \[((?:${STRING}(?:, ${STRING})*)?)\]\})?\}$`);

   /** A review line; a review may leave out its reason, its reviewer and its date (B7, B23). */
   const REVIEW_LINE = new RegExp(String.raw`^  - \{fact: (${STRING})(?:, reason: (${STRING}))?(?:, reviewer: (${STRING}))?(?:, date: (${STRING}))?\}$`);

   /**
    * Reads a record in import-record's own layout.
   ```


   Edit 2. Replace:

   ```js
     else if (lines[at] === "reviews:") {
       at += 1;
       for (let match = REVIEW_LINE.exec(lines[at] ?? ""); match !== null; match = REVIEW_LINE.exec(lines[at] ?? "")) {
         record.reviews.push({ fact: JSON.parse(match[1]), reason: JSON.parse(match[2]), reviewer: JSON.parse(match[3]), date: JSON.parse(match[4]) });
         at += 1;
       }
       if (record.reviews.length === 0) return null;
   ```

   With:

   ```js
     else if (lines[at] === "reviews:") {
       at += 1;
       for (let match = REVIEW_LINE.exec(lines[at] ?? ""); match !== null; match = REVIEW_LINE.exec(lines[at] ?? "")) {
         const review = { fact: JSON.parse(match[1]) };
         ["reason", "reviewer", "date"].forEach((field, i) => {
           if (match[i + 2] !== undefined) review[field] = JSON.parse(match[i + 2]);
         });
         record.reviews.push(review);
         at += 1;
       }
       if (record.reviews.length === 0) return null;
   ```

- [ ] **Step 7: Run the tests and see them pass**

   Run `node --test scripts/catalog/import-record-reviews.test.mjs scripts/catalog/import-record.test.mjs scripts/catalog/record-text.test.mjs`, expecting `# pass 13`, `# fail 0`.

- [ ] **Step 8: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 9: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): review several facts at once, keep every review"
   git push
   ```

### Task 14: propose --no-record leaves the extract record as it is

propose gains `--no-record` (B2, amended). With `--fetched`, it then says that the group's `ExtractRecord` was left as it is and does not refresh it; without `--fetched` it changes nothing. Refreshing stays the default.

**Files:**

- Test: `scripts/catalog/propose-no-record.test.mjs`
- Modify: `scripts/catalog/commands/propose.mjs`

**Interfaces:**

Consumes: From increment 01: `refreshRecord` and propose's options.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/propose.mjs`:

```js
/**
 * Proposes the catalog changes in the working tree as a pull request.
 * @param {string[]} argv  Options: --branch <name> (required); --title <title> (default from the
 *   entries); --message <commit message> (default the title); --route DirectAuthoring|
 *   StructuredAuthoring|RepositoryImport (default DirectAuthoring); --base <branch> (default main),
 *   the branch the pull request merges into; --confirmation-file <file>, the maintainer's
 *   confirmation, in their own words, that the owner team of each GroupRepository the entries cite
 *   allows the catalog's readers to read what was taken; --unreadable-file <file>, JSON listing for
 *   each draft entry's id the content the import could not read, as parseUnreadable describes;
 *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
 *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
 *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17)
 *   and the group's ExtractRecord is refreshed (B2); --no-record, which leaves that record as it is (B2);
 *   --dry-run, which stops after validation, on the current branch, and prints the description.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
 *   EXIT.FAILED when validation fails, with nothing committed or pushed; EXIT.ERROR when propose
 *   refuses to start, or the pull request could not be opened after the push.
 * @throws {UsageError} When an option is missing or not allowed, the confirmation file is empty,
 *   or the unreadable-content file is not JSON of the expected shape.
 * @throws {import("../git.mjs").GitError} When fetching, committing or pushing fails.
 */
export async function run(argv, io) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/propose-no-record.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { captureIo, entryMarkdown, extractFiles, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const BRANCH = "catalog/import-fare-engine";

/**
 * A catalog clone with its generated text in step, a fetch of a group repository holding the v1
 * extract, and a draft citing F5.
 * @returns {Promise<{repo: ReturnType<typeof gitRepoWithOrigin>, dir: string}>}
 */
async function drafted() {
  const group = gitRepoWith(extractFiles("v1"));
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  const { dir } = fetchRepository({ repository: group.root, cwd: repo.root, tmpRoot: tempDir("catalog-tmp-") });
  writeFiles(repo.root, {
    "catalog/technologies/fare-events.md": entryMarkdown(
      {
        id: "fare-events", kind: "TechnologyChoice", title: "Fare change events", strength: "Permitted", domains: ["integration"],
        sources: [{
          repository: group.root, path: "content/_repository/messaging-01.md", revision: group.first, fact: "F5",
          sourceRepository: "https://github.com/example-org/fare-engine", sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
          sourceLocations: [{ path: "docs/adr/0003-publish-fare-changes.md", lines: [1, 30] }],
        }],
      },
      { Description: "Publishes fare changes as events.", "Agent considerations": "- Publish one event per fare change." },
    ),
  });
  return { repo, dir };
}

test("B2: propose --fetched --no-record leaves the extract record as it is and says so", async () => {
  const { repo, dir } = await drafted();
  const c = captureIo({ cwd: repo.root });
  const code = await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--fetched", dir, "--no-record", "--dry-run"], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), /The extract record was left as it is, as --no-record asks\.\n/);
  assert.doesNotMatch(c.stdout(), /Refreshed catalog\/evidence\//);
  assert.equal(repo.run("status", "--porcelain", "--", "catalog/evidence"), "");
});

test("B2: --no-record without --fetched changes nothing", async () => {
  const { repo } = await drafted();
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--no-record", "--dry-run"], c.io), EXIT.OK, c.stdout() + c.stderr());
  assert.doesNotMatch(c.stdout(), /extract record/);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/propose-no-record.test.mjs`. Expected: both tests fail, because propose does not know `--no-record` (`# fail 2`).

- [ ] **Step 3: Change `propose.mjs`** **Edit** `scripts/catalog/commands/propose.mjs`.

   Edit 1. Replace:

   ```js
    *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
    *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
    *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17)
    *   and the group's ExtractRecord is refreshed (B2);
    *   --dry-run, which stops after validation, on the current branch, and prints the description.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
   ```

   With:

   ```js
    *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
    *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
    *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17)
    *   and the group's ExtractRecord is refreshed (B2); --no-record, which leaves that record as it is (B2);
    *   --dry-run, which stops after validation, on the current branch, and prints the description.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
   ```


   Edit 2. Replace:

   ```js
       "mandate-file": { type: "string" },
       "unreadable-file": { type: "string" },
       fetched: { type: "string" },
       "dry-run": { type: "boolean", default: false },
     });
     if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
   ```

   With:

   ```js
       "mandate-file": { type: "string" },
       "unreadable-file": { type: "string" },
       fetched: { type: "string" },
       "no-record": { type: "boolean", default: false },
       "dry-run": { type: "boolean", default: false },
     });
     if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
   ```


   Edit 3. Replace:

   ```js
     }

     if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
     if (values.fetched !== undefined) io.stdout(refreshRecord(resolve(cwd, values.fetched), cwd));
     await build([], io);
     const changes = changesBetween(mergeBase, null, cwd);
     const head = loadCatalog(workingTreeSource(cwd));
   ```

   With:

   ```js
     }

     if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
     if (values.fetched !== undefined) {
       io.stdout(values["no-record"] ? "The extract record was left as it is, as --no-record asks.\n" : refreshRecord(resolve(cwd, values.fetched), cwd));
     }
     await build([], io);
     const changes = changesBetween(mergeBase, null, cwd);
     const head = loadCatalog(workingTreeSource(cwd));
   ```

- [ ] **Step 4: Run the tests and see them pass**

   Run `node --test scripts/catalog/propose-no-record.test.mjs scripts/catalog/propose-record.test.mjs`, expecting `# pass 4`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): propose --no-record leaves the extract record as it is"
   git push
   ```

## Increment handoff

When Task 14 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then post the handoff on feature #60:

```bash
cat > .git/handoff.md <<'END'
Increment 04 (enable, not restrict) is built: B2, B7, B8, B11 and B14 as amended, B22, B23. Next: increment 05, the skill and the sample (Tasks 15-16).
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop. The next session starts at [05](05-skill-and-sample.md).
