# 01 — Walking skeleton: an extract record from fetch to pull request (Tasks 1–4)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B1, B2, B7, B8 and B11, and respects Q1, Q2 and Q4. It depends on nothing in this feature; it builds on feature #44's extract reader and import-fetch. When it is done, a maintainer can record a group's `ExtractRecord` from a fetch, record a `FactReview`, and propose a record refreshed with the drafts that cite it, and validation refuses a malformed record. Nothing nudges yet, and existing catalogs, which hold no record, validate, build and publish exactly as before.

### Task 1: Read extract records in catalog/evidence/

The catalog gains a folder for `ExtractRecord` files: `catalog/evidence/<key>.yml`, one per group repository ([ADR 0015](../../adr/0015-extract-records-in-the-catalog-feed-the-review-nudge.md)). `classifyPath` gives such a file the type `record`, and `loadCatalog` parses each one into `catalog.extractRecords`, reporting a file that is not valid YAML, or not a mapping, as it does for the fixed files (B1, B11). Any other file in the folder stays an unknown location, whose message now names the record folder. A catalog with no record loads exactly as before (B20).

**Files:**

- Test: `scripts/catalog/extract-record-files.test.mjs`
- Modify: `scripts/catalog/model.mjs`
- Modify: `scripts/catalog/paths.mjs`
- Modify: `scripts/catalog/types.mjs`

**Interfaces:**

Consumes: Nothing from this feature. It extends `scripts/catalog/paths.mjs`, `scripts/catalog/model.mjs` and the catalog typedef in `scripts/catalog/types.mjs`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/paths.mjs`:

```js
/** The folder of the catalog that holds one ExtractRecord per recorded GroupRepository (ADR 0015). */
export const EVIDENCE_FOLDER = "evidence";

/**
 * Says what a path under catalog/ is.
 * @param {string} path  Repository-relative path with forward slashes.
 * @returns {{type: "entry", kind: string, id: string}|{type: "domain", id: string}|{type: "record", key: string}|{type: "known"}|{type: "template"}|{type: "unknown"}}
 *   "known" is a fixed file or catalog/README.md; "record" is an ExtractRecord,
 *   catalog/evidence/<key>.yml; "unknown" is anything the catalog does not read.
 */
export function classifyPath(path) { … }

/**
 * @param {string} key  A record key, as recordKey gives it.
 * @returns {string} The ExtractRecord's path, catalog/evidence/<key>.yml.
 */
export function recordPath(key) { … }
```

`scripts/catalog/types.mjs`:

```js
/**
 * One ExtractRecord file under catalog/evidence/ (ADR 0015).
 * @typedef {object} RecordFile
 * @property {string} path  Repository-relative path, catalog/evidence/<key>.yml.
 * @property {string} key   The file name without .yml.
 * @property {Record<string, any>|null} data  The parsed mapping, or null when it is not valid YAML
 *   or not a mapping (the problem is in Catalog.problems).
 */

/**
 * The whole catalog at one point: a working tree or a Git revision.
 * @typedef {object} Catalog
 * @property {EntryFile[]} entries   Every entry, sorted by path.
 * @property {DomainFile[]} domains  Every domain, sorted by path.
 * @property {RecordFile[]} extractRecords  Every ExtractRecord file, sorted by path (ADR 0015).
 * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
 * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}}} settings
 *   catalog/catalog.yml; import.unreadableMarkers is optional (B58).
 * @property {Record<string, any>|null} search
 * @property {string[]} files        Every path under catalog/, sorted.
 * @property {Finding[]} problems    Files that could not be read or are out of place.
 */
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/extract-record-files.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyPath, recordPath } from "./paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const RECORD = [
  "schemaVersion: 1",
  'repository: "example-org/fare-engine-knowledge"',
  'revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f"',
  "source:",
  '  repository: "https://github.com/example-org/fare-engine"',
  '  commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"',
  'exportedOn: "2026-12-01"',
  "facts:",
  '  - {id: "F1", topic: "storage"}',
  "reviews: []",
  "",
].join("\n");

test("B1: a file under catalog/evidence/ named <key>.yml is an ExtractRecord, and anything else there is not read", () => {
  assert.deepEqual(classifyPath("catalog/evidence/example-org-fare-engine-knowledge.yml"), { type: "record", key: "example-org-fare-engine-knowledge" });
  assert.deepEqual(classifyPath("catalog/evidence/notes.md"), { type: "unknown" });
  assert.deepEqual(classifyPath("catalog/evidence/deep/x.yml"), { type: "unknown" });
  assert.equal(recordPath("example-org-fare-engine-knowledge"), "catalog/evidence/example-org-fare-engine-knowledge.yml");
});

test("B1: the catalog loads each ExtractRecord, and a catalog with none loads as before", () => {
  const path = recordPath("example-org-fare-engine-knowledge");
  const catalog = catalogFrom({ ...minimalCatalogFiles(), [path]: RECORD });
  assert.equal(catalog.extractRecords.length, 1);
  assert.equal(catalog.extractRecords[0].path, path);
  assert.equal(catalog.extractRecords[0].key, "example-org-fare-engine-knowledge");
  assert.equal(catalog.extractRecords[0].data.facts[0].id, "F1");
  assert.deepEqual(catalog.problems, []);
  assert.deepEqual(catalogFrom(minimalCatalogFiles()).extractRecords, []);
});

test("B11: a record that is not valid YAML, or not a mapping, is reported and not used", () => {
  const broken = catalogFrom({ ...minimalCatalogFiles(), [recordPath("a")]: "facts: [\n", [recordPath("b")]: "- just a list\n" });
  assert.deepEqual(broken.extractRecords.map((record) => record.data), [null, null]);
  const { errors } = validateCatalog({ head: broken });
  assert.deepEqual(errors.map((e) => [e.rule, e.file]), [["catalog-files", recordPath("a")], ["catalog-files", recordPath("b")]]);
});

test("B11: a file elsewhere in catalog/evidence/ is still out of place", () => {
  const { errors } = validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), "catalog/evidence/notes.md": "# notes\n" }) });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].item, "location");
  assert.match(errors[0].message, /extract records in catalog\/evidence\/, as <key>\.yml/);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/extract-record-files.test.mjs`. Expected: the file fails to load, because `recordPath` is not exported yet (`# fail 1`).

- [ ] **Step 3: Change `model.mjs`** **Edit** `scripts/catalog/model.mjs`.

   Edit 1. Replace:

   ```js
     const entries = [];
     /** @type {import("./types.mjs").DomainFile[]} */
     const domains = [];
     /** @type {import("./types.mjs").Finding[]} */
     const problems = [];
     for (const path of files) {
   ```

   With:

   ```js
     const entries = [];
     /** @type {import("./types.mjs").DomainFile[]} */
     const domains = [];
     /** @type {import("./types.mjs").RecordFile[]} */
     const extractRecords = [];
     /** @type {import("./types.mjs").Finding[]} */
     const problems = [];
     for (const path of files) {
   ```


   Edit 2. Replace:

   ```js
         if (doc.error) problems.push(finding("catalog-files", path, "document", doc.error));
         if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
         else domains.push({ path, id: place.id, doc });
       } else if (place.type === "unknown") {
         problems.push(
           finding(
             "catalog-files",
             path,
             "location",
             "the catalog does not read this file: entries go in catalog/patterns/ or catalog/technologies/, domains in catalog/domains/, as <id>.md",
           ),
         );
       }
   ```

   With:

   ```js
         if (doc.error) problems.push(finding("catalog-files", path, "document", doc.error));
         if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
         else domains.push({ path, id: place.id, doc });
       } else if (place.type === "record") {
         extractRecords.push({ path, key: place.key, data: readYamlFile(source, files, path, problems) });
       } else if (place.type === "unknown") {
         problems.push(
           finding(
             "catalog-files",
             path,
             "location",
             "the catalog does not read this file: entries go in catalog/patterns/ or catalog/technologies/, domains in catalog/domains/, as <id>.md, and extract records in catalog/evidence/, as <key>.yml",
           ),
         );
       }
   ```


   Edit 3. Replace:

   ```js
     const vocabulary = readYamlFile(source, files, FILES.vocabulary, problems);
     const settings = readYamlFile(source, files, FILES.settings, problems) ?? {};
     const search = readYamlFile(source, files, FILES.search, problems);
     return { entries, domains, vocabulary, settings, search, files, problems };
   }

   /**
   ```

   With:

   ```js
     const vocabulary = readYamlFile(source, files, FILES.vocabulary, problems);
     const settings = readYamlFile(source, files, FILES.settings, problems) ?? {};
     const search = readYamlFile(source, files, FILES.search, problems);
     return { entries, domains, extractRecords, vocabulary, settings, search, files, problems };
   }

   /**
   ```

- [ ] **Step 4: Change `paths.mjs`** **Edit** `scripts/catalog/paths.mjs`.

   Edit 1. Replace:

   ```js
   /** An id: lowercase letters, digits and hyphens, starting with a letter. */
   export const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

   /** The catalog's fixed files. */
   export const FILES = Object.freeze({
     settings: "catalog/catalog.yml",
   ```

   With:

   ```js
   /** An id: lowercase letters, digits and hyphens, starting with a letter. */
   export const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

   /** The folder of the catalog that holds one ExtractRecord per recorded GroupRepository (ADR 0015). */
   export const EVIDENCE_FOLDER = "evidence";

   /** The catalog's fixed files. */
   export const FILES = Object.freeze({
     settings: "catalog/catalog.yml",
   ```


   Edit 2. Replace:

   ```js
   /**
    * Says what a path under catalog/ is.
    * @param {string} path  Repository-relative path with forward slashes.
    * @returns {{type: "entry", kind: string, id: string}|{type: "domain", id: string}|{type: "known"}|{type: "template"}|{type: "unknown"}}
    *   "known" is a fixed file or catalog/README.md; "unknown" is anything the catalog does not read.
    */
   export function classifyPath(path) {
     if (Object.values(FILES).includes(path) || path === `${CATALOG_DIR}/README.md`) return { type: "known" };
     const parts = path.split("/");
     if (parts[0] !== CATALOG_DIR || parts.length !== 3) return { type: "unknown" };
     if (parts[1] === "templates") return { type: "template" };
     if (!parts[2].endsWith(".md")) return { type: "unknown" };
     const id = parts[2].slice(0, -".md".length);
     if (parts[1] === "domains") return { type: "domain", id };
   ```

   With:

   ```js
   /**
    * Says what a path under catalog/ is.
    * @param {string} path  Repository-relative path with forward slashes.
    * @returns {{type: "entry", kind: string, id: string}|{type: "domain", id: string}|{type: "record", key: string}|{type: "known"}|{type: "template"}|{type: "unknown"}}
    *   "known" is a fixed file or catalog/README.md; "record" is an ExtractRecord,
    *   catalog/evidence/<key>.yml; "unknown" is anything the catalog does not read.
    */
   export function classifyPath(path) {
     if (Object.values(FILES).includes(path) || path === `${CATALOG_DIR}/README.md`) return { type: "known" };
     const parts = path.split("/");
     if (parts[0] !== CATALOG_DIR || parts.length !== 3) return { type: "unknown" };
     if (parts[1] === "templates") return { type: "template" };
     if (parts[1] === EVIDENCE_FOLDER) return parts[2].endsWith(".yml") ? { type: "record", key: parts[2].slice(0, -".yml".length) } : { type: "unknown" };
     if (!parts[2].endsWith(".md")) return { type: "unknown" };
     const id = parts[2].slice(0, -".md".length);
     if (parts[1] === "domains") return { type: "domain", id };
   ```


   Edit 3. Replace:

   ```js
   export function domainPath(id) {
     return `${CATALOG_DIR}/domains/${id}.md`;
   }
   ```

   With:

   ```js
   export function domainPath(id) {
     return `${CATALOG_DIR}/domains/${id}.md`;
   }

   /**
    * @param {string} key  A record key, as recordKey gives it.
    * @returns {string} The ExtractRecord's path, catalog/evidence/<key>.yml.
    */
   export function recordPath(key) {
     return `${CATALOG_DIR}/${EVIDENCE_FOLDER}/${key}.yml`;
   }
   ```

- [ ] **Step 5: Change `types.mjs`** **Edit** `scripts/catalog/types.mjs`.

   Edit 1. Replace:

   ```js
    * @property {ParsedDocument} doc
    */

   /**
    * The whole catalog at one point: a working tree or a Git revision.
    * @typedef {object} Catalog
    * @property {EntryFile[]} entries   Every entry, sorted by path.
    * @property {DomainFile[]} domains  Every domain, sorted by path.
    * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
    * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}}} settings
    *   catalog/catalog.yml; import.unreadableMarkers is optional (B58).
   ```

   With:

   ```js
    * @property {ParsedDocument} doc
    */

   /**
    * One ExtractRecord file under catalog/evidence/ (ADR 0015).
    * @typedef {object} RecordFile
    * @property {string} path  Repository-relative path, catalog/evidence/<key>.yml.
    * @property {string} key   The file name without .yml.
    * @property {Record<string, any>|null} data  The parsed mapping, or null when it is not valid YAML
    *   or not a mapping (the problem is in Catalog.problems).
    */

   /**
    * The whole catalog at one point: a working tree or a Git revision.
    * @typedef {object} Catalog
    * @property {EntryFile[]} entries   Every entry, sorted by path.
    * @property {DomainFile[]} domains  Every domain, sorted by path.
    * @property {RecordFile[]} extractRecords  Every ExtractRecord file, sorted by path (ADR 0015).
    * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
    * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}}} settings
    *   catalog/catalog.yml; import.unreadableMarkers is optional (B58).
   ```

- [ ] **Step 6: Run the tests and see them pass**

   Run `node --test scripts/catalog/extract-record-files.test.mjs`, expecting `# pass 4`, `# fail 0`.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): read extract records in catalog/evidence"
   git push
   ```

### Task 2: Check the shape of extract records

A new module, `scripts/catalog/evidence.mjs`, holds the record format's constants, the key a repository's record is filed under (`recordKey`), and later every piece of counting logic, so the nudge, the notice, the index and the evidence block never disagree. A new validation rule, `extract-records`, refuses a record whose shape is not ADR 0015's: an unknown or missing field, another schema version, a file name that is not the repository's key, a commit that is not full, a date that is not real, a fact id that is not F and a number, a repeated id, a topic or cause the extract format does not know, or a `FactReview` without a reason or reviewer, or of a fact the record does not hold in force (B11). Every finding is an error, because a record is written by import-record and a broken one is a mistake to fix, not evidence to review.

**Files:**

- Test: `scripts/catalog/rules/extract-records.test.mjs`
- Create: `scripts/catalog/evidence.mjs`
- Create: `scripts/catalog/rules/extract-records.mjs`
- Modify: `scripts/catalog/rules/index.mjs`

**Interfaces:**

Consumes: From Task 1: `catalog.extractRecords`, each `{path, key, data}`. From the extract reader of feature #44: `TOPICS` and `SUPERSEDING_CAUSES` in `scripts/catalog/extract.mjs`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/evidence.mjs`:

```js
/** The record schemaVersion this toolkit writes and reads. */
export const RECORD_VERSION = 1;

/** The top-level fields of a record, in the order they are written; division is optional. */
export const RECORD_FIELDS = Object.freeze(["schemaVersion", "repository", "revision", "source", "exportedOn", "division", "facts", "reviews"]);

/** The fields of a record's source and division, in the order they are written. */
export const PINNED_FIELDS = Object.freeze(["repository", "commit"]);

/** The fields of one fact in a record; superseded is present only for a superseded fact. */
export const RECORD_FACT_FIELDS = Object.freeze(["id", "topic", "superseded"]);

/** The fields of a fact's superseded record. */
export const SUPERSEDED_FIELDS = Object.freeze(["cause", "replacedBy"]);

/** The fields of one FactReview, in the order they are written. */
export const REVIEW_FIELDS = Object.freeze(["fact", "reason", "reviewer", "date"]);

/** A fact id: F followed by a number that does not start with 0. */
export const FACT_ID = /^F[1-9]\d*$/;

/** A full commit: 40 or 64 lowercase hexadecimal characters. */
export const FULL_COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * The key a GroupRepository's record is filed under: the repository in lowercase, with every run of
 * characters other than letters, digits, dots and hyphens replaced by one hyphen, and no hyphen at
 * either end.
 * @param {string} repository  The GroupRepository as citations name it.
 * @returns {string} Such as "example-org-payments-group" for "example-org/payments-group".
 * @throws {Error} When nothing is left of the repository.
 */
export function recordKey(repository) { … }

/**
 * @param {string} id  A fact id such as F12.
 * @returns {number} Its number, 12.
 */
export function factNumber(id) { … }
```

`scripts/catalog/rules/extract-records.mjs`:

```js
/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a YYYY-MM-DD string naming a real calendar date.
 */
export function isRealDate(value) { … }

/** B11: an ExtractRecord has the closed shape of ADR 0015. */
export const extractRecordsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Errors only; a record that did not parse is
   *   already reported by the catalog loader.
   */
  check({ head }) { … },
};
```

`scripts/catalog/rules/index.mjs`:

```js
/** Every rule, in the order they run. */
export const RULES = [
  identityRule,
  requiredContentRule,
  controlledValuesRule,
  vocabularyRule,
  idsRule,
  referencesRule,
  domainsRule,
  guidanceTextRule,
  citationsRule,
  extractRecordsRule,
  deletionRule,
  staleAuthorityRule,
];
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/rules/extract-records.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { recordPath } from "../paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { extractRecordsRule, isRealDate } from "./extract-records.mjs";

const KEY = "example-org-fare-engine-knowledge";
const GOOD = {
  schemaVersion: 1,
  repository: "example-org/fare-engine-knowledge",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
  ],
  reviews: [{ fact: "F1", reason: "Describes a test double, not production use.", reviewer: "a-maintainer", date: "2026-12-20" }],
};

/**
 * Runs the rule over one record.
 * @param {object} data  The record's content.
 * @param {string} [key]  Its file name without .yml.
 * @returns {{item: string, message: string}[]}
 */
function check(data, key = KEY) {
  const head = catalogFrom({ ...minimalCatalogFiles(), [recordPath(key)]: JSON.stringify(data) });
  return extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false }).map(({ item, message }) => ({ item, message }));
}

/**
 * @param {object} changes  Fields to replace in GOOD; a value of undefined removes the field.
 * @returns {object} A copy of GOOD with the changes.
 */
function withChanges(changes) {
  const data = structuredClone(GOOD);
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete data[key];
    else data[key] = value;
  }
  return data;
}

test("B11: a well-formed record raises nothing, with or without a division", () => {
  assert.deepEqual(check(GOOD), []);
  assert.deepEqual(check(withChanges({ division: { repository: "example-org/division", commit: "a".repeat(40) } })), []);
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
  assert.deepEqual(check(withChanges({ revision: "3f2a9c1" })).map((f) => f.item), ["revision"]);
  assert.deepEqual(check(withChanges({ source: { repository: "x", commit: "abc" } })).map((f) => f.item), ["source.commit"]);
  assert.deepEqual(check(withChanges({ exportedOn: "2026-02-30" })).map((f) => f.item), ["exportedOn"]);
  assert.equal(isRealDate("2026-12-01"), true);
  assert.equal(isRealDate("2026-13-01"), false);
});

test("B11: a fact id that is not F and a number, a repeated id, an unknown topic or cause is refused", () => {
  const facts = [
    { id: "12", topic: "storage" },
    { id: "F3", topic: "storage" },
    { id: "F3", topic: "plumbing" },
    { id: "F4", topic: "system", superseded: { cause: "renamed", replacedBy: [] } },
  ];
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

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/rules/extract-records.test.mjs`. Expected: the file fails to load, because `scripts/catalog/evidence.mjs` does not exist yet (`# fail 1`).

- [ ] **Step 3: Write `evidence.mjs`** **File:** `scripts/catalog/evidence.mjs`

```js
// The evidence logic (ADR 0015, 0016): the one place that knows what an ExtractRecord holds and
// what follows from it, so the review nudge, the reviewer notice, the index and the evidence block
// never disagree. An ExtractRecord is the catalog's own record of one GroupRepository's extract as
// a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
// that the caller passes the time in.

/** The record schemaVersion this toolkit writes and reads. */
export const RECORD_VERSION = 1;

/** The top-level fields of a record, in the order they are written; division is optional. */
export const RECORD_FIELDS = Object.freeze(["schemaVersion", "repository", "revision", "source", "exportedOn", "division", "facts", "reviews"]);

/** The fields of a record's source and division, in the order they are written. */
export const PINNED_FIELDS = Object.freeze(["repository", "commit"]);

/** The fields of one fact in a record; superseded is present only for a superseded fact. */
export const RECORD_FACT_FIELDS = Object.freeze(["id", "topic", "superseded"]);

/** The fields of a fact's superseded record. */
export const SUPERSEDED_FIELDS = Object.freeze(["cause", "replacedBy"]);

/** The fields of one FactReview, in the order they are written. */
export const REVIEW_FIELDS = Object.freeze(["fact", "reason", "reviewer", "date"]);

/** A fact id: F followed by a number that does not start with 0. */
export const FACT_ID = /^F[1-9]\d*$/;

/** A full commit: 40 or 64 lowercase hexadecimal characters. */
export const FULL_COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * The key a GroupRepository's record is filed under: the repository in lowercase, with every run of
 * characters other than letters, digits, dots and hyphens replaced by one hyphen, and no hyphen at
 * either end.
 * @param {string} repository  The GroupRepository as citations name it.
 * @returns {string} Such as "example-org-payments-group" for "example-org/payments-group".
 * @throws {Error} When nothing is left of the repository.
 */
export function recordKey(repository) {
  const key = String(repository).toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "");
  if (key === "" || /^\.+$/.test(key)) throw new Error(`"${repository}" gives no usable record name`);
  return key;
}

/**
 * @param {string} id  A fact id such as F12.
 * @returns {number} Its number, 12.
 */
export function factNumber(id) {
  return Number(String(id).slice(1));
}
```

- [ ] **Step 4: Write `extract-records.mjs`** **File:** `scripts/catalog/rules/extract-records.mjs`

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
 */
export function isRealDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a mapping: an object that is not an array.
 */
function isMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a string with something other than spaces in it.
 */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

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
  for (const field of ["source", "division"]) {
    if (!Object.hasOwn(data, field)) continue;
    const pinned = data[field];
    if (!isMapping(pinned)) {
      fail(field, `expected repository and commit; found ${describeValue(pinned)}`);
      continue;
    }
    for (const key of Object.keys(pinned)) if (!PINNED_FIELDS.includes(key)) fail(`${field}.${key}`, `${field} holds only repository and commit`);
    if (!isText(pinned.repository)) fail(`${field}.repository`, `expected a repository; found ${describeValue(pinned.repository)}`);
    if (!(typeof pinned.commit === "string" && FULL_COMMIT.test(pinned.commit))) fail(`${field}.commit`, `expected a full commit; found ${describeValue(pinned.commit)}`);
  }
  if (Object.hasOwn(data, "exportedOn") && !isRealDate(data.exportedOn)) {
    fail("exportedOn", `expected a real date as YYYY-MM-DD; found ${describeValue(data.exportedOn)}`);
  }
  const inForce = new Set();
  const seen = new Set();
  if (Object.hasOwn(data, "facts")) {
    if (!Array.isArray(data.facts)) fail("facts", `expected a list; found ${describeValue(data.facts)}`);
    else data.facts.forEach((fact, i) => {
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
      if (!SUPERSEDING_CAUSES.includes(sup.cause)) fail(`${item}.superseded.cause`, `expected one of ${SUPERSEDING_CAUSES.join(", ")}; found ${describeValue(sup.cause)}`);
      if (!Array.isArray(sup.replacedBy) || sup.replacedBy.some((id) => !(typeof id === "string" && FACT_ID.test(id)))) {
        fail(`${item}.superseded.replacedBy`, `expected a list of fact ids, empty when nothing replaces it; found ${describeValue(sup.replacedBy)}`);
      }
    });
  }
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

- [ ] **Step 5: Change `index.mjs`** **Edit** `scripts/catalog/rules/index.mjs`.

   Edit 1. Replace:

   ```js
   import { controlledValuesRule } from "./controlled-values.mjs";
   import { deletionRule } from "./deletion.mjs";
   import { domainsRule } from "./domains.mjs";
   import { guidanceTextRule } from "./guidance-text.mjs";
   import { identityRule } from "./identity.mjs";
   import { idsRule } from "./ids.mjs";
   ```

   With:

   ```js
   import { controlledValuesRule } from "./controlled-values.mjs";
   import { deletionRule } from "./deletion.mjs";
   import { domainsRule } from "./domains.mjs";
   import { extractRecordsRule } from "./extract-records.mjs";
   import { guidanceTextRule } from "./guidance-text.mjs";
   import { identityRule } from "./identity.mjs";
   import { idsRule } from "./ids.mjs";
   ```


   Edit 2. Replace:

   ```js
     domainsRule,
     guidanceTextRule,
     citationsRule,
     deletionRule,
     staleAuthorityRule,
   ];
   ```

   With:

   ```js
     domainsRule,
     guidanceTextRule,
     citationsRule,
     extractRecordsRule,
     deletionRule,
     staleAuthorityRule,
   ];
   ```

- [ ] **Step 6: Run the tests and see them pass**

   Run `node --test scripts/catalog/rules/extract-records.test.mjs`, expecting `# pass 6`, `# fail 0`.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): check the shape of extract records"
   git push
   ```

### Task 3: import-record writes a group's extract record and fact reviews

A new subcommand, `import-record`, has two forms. `--fetched <folder>` reads the extract in a folder import-fetch made, with #44's reader, and writes the group's `ExtractRecord`: the revision fetched, the `SourceRepository` and commit, the date the extract last changed at that revision, and every fact with its topic and, when superseded, its cause and replacements (B1). It keeps each `FactReview` of a fact still in force and drops a review of a fact now superseded, so each replacement awaits review (B8). The same fetch gives the same bytes (Q2). `--repository <group> --review <fact id> --reason <text> --reviewer <login> [--date <YYYY-MM-DD>]` adds a maintainer's `FactReview` of a fact they decided supports no entry (B7). It reads only the fetched clone and never the network (Q1). The record names no division yet: Task 17 reads it.

**Files:**

- Test: `scripts/catalog/import-record.test.mjs`
- Create: `scripts/catalog/commands/import-record.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Modify: `scripts/catalog/evidence.mjs`

**Interfaces:**

Consumes: From Tasks 1 and 2: `recordPath`, `recordKey`, `FACT_ID`, `isRealDate`. From feature #44: `readExtract` and `EXTRACT_DIR` in `scripts/catalog/extract.mjs`, `readManifest` in `scripts/catalog/import-fetch.mjs` and the `extractFiles` test fixtures.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/import-record.mjs`:

```js
/** One line for the help text. */
export const summary = "Record what a fetched group repository's extract holds, or a maintainer's review of one fact, in catalog/evidence/.";

/**
 * The date of the last commit at the revision that changed the extract.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {string} YYYY-MM-DD, the committer date.
 */
export function extractChangedOn(dir, revision) { … }

/**
 * The division a group's own configuration names. confluence-ontology-import#112 has not fixed that
 * section's format yet, so until a later task reads it, there is none (B9).
 * @param {string} _dir  The fetched clone.
 * @returns {{repository: string, commit: string}|null}
 */
export function groupDivision(_dir) { … }

/**
 * Writes the record of a fetch into the catalog's working tree, keeping the reviews of facts still
 * in force (B1, B8).
 * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
 * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
 * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
 */
export function writeRecordFromFetch({ dir, cwd }) { … }

/**
 * Adds one FactReview to a group's record (B7).
 * @param {{cwd: string, repository: string, fact: string, reason: string, reviewer: string, date: string}} input
 * @returns {string} The record's repository-relative path.
 * @throws {Error} When the group has no record, or the record does not hold the fact in force.
 */
export function addReview({ cwd, repository, fact, reason, reviewer, date }) { … }

/**
 * Records a fetch, or a review of one fact.
 * @param {string[]} argv  Either --fetched <folder>; or --repository <group> --review <fact id>
 *   --reason <text> --reviewer <login>, with --date <YYYY-MM-DD> defaulting to today in UTC.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the record's path on stdout; EXIT.FAILED with why on
 *   stderr and nothing written.
 * @throws {UsageError} When the options do not make one of the two forms, or a value is malformed.
 */
export async function run(argv, io) { … }
```

`scripts/catalog/commands/registry.mjs`:

```js
/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  "contract-check": () => import("./contract-check.mjs"),
  "import-cite": () => import("./import-cite.mjs"),
  "import-compare": () => import("./import-compare.mjs"),
  "import-fetch": () => import("./import-fetch.mjs"),
  "import-record": () => import("./import-record.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  notice: () => import("./notice.mjs"),
  propose: () => import("./propose.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  snapshot: () => import("./snapshot.mjs"),
  validate: () => import("./validate.mjs"),
};
```

`scripts/catalog/evidence.mjs`:

```js
/** The comment that opens every record file. */
export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record; run it again rather than editing this file.";

/**
 * Builds a group's record from a fetch of its extract (B1). Reviews of the record it replaces are
 * kept for facts still in force and dropped for the rest (B8).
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

/**
 * Writes a record as its file's text: fixed field order, one fact or review per line, every string
 * JSON-quoted, so the same record always gives the same bytes (Q2).
 * @param {Record<string, any>} record  As recordFromExtract builds it.
 * @returns {string} The file's text, ending in a newline.
 */
export function renderRecord(record) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-record.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { RECORD_HEADER, recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const V2 = "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a";

/**
 * A catalog clone and a group repository holding the v1 extract fixture.
 * @returns {{catalog: ReturnType<typeof gitRepoWith>, group: ReturnType<typeof gitRepoWith>, fetch: () => string, path: string}}
 *   fetch fetches the group's current revision and returns the folder; path is the record's path.
 */
function setup() {
  const group = gitRepoWith(extractFiles("v1"));
  const catalog = gitRepoWith(minimalCatalogFiles());
  const fetch = () => fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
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

test("B1, Q2: import-record writes the group's ExtractRecord with every fact, its topic and whether it is in force, and a second run gives the same bytes", async () => {
  const { catalog, group, fetch, path } = setup();
  const dir = fetch();
  const result = await importRecord(catalog.root, ["--fetched", dir]);
  assert.equal(result.code, EXIT.OK);
  const changed = group.run("log", "-1", "--format=%cs");
  assert.equal(result.stdout, `${path}: 5 facts, 3 in force, 0 reviews kept, extract last changed ${changed}\n`);
  const text = readFileSync(join(catalog.root, path), "utf8");
  assert.equal(text, [
    RECORD_HEADER,
    "schemaVersion: 1",
    `repository: ${JSON.stringify(group.root)}`,
    `revision: "${group.first}"`,
    "source:",
    '  repository: "https://github.com/example-org/fare-engine"',
    `  commit: "${V1}"`,
    `exportedOn: "${changed}"`,
    "facts:",
    '  - {id: "F1", topic: "storage"}',
    '  - {id: "F2", topic: "storage", superseded: {cause: "corrected", replacedBy: ["F3"]}}',
    '  - {id: "F3", topic: "storage"}',
    '  - {id: "F4", topic: "storage", superseded: {cause: "path-left", replacedBy: []}}',
    '  - {id: "F5", topic: "messaging"}',
    "reviews: []",
    "",
  ].join("\n"));
  await importRecord(catalog.root, ["--fetched", dir]);
  assert.equal(readFileSync(join(catalog.root, path), "utf8"), text);
  assert.deepEqual(validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)) }).errors, []);
});

test("B7: --review records a FactReview with the reason, the reviewer and the date", async () => {
  const { catalog, fetch, group, path } = setup();
  await importRecord(catalog.root, ["--fetched", fetch()]);
  const result = await importRecord(catalog.root, ["--repository", group.root, "--review", "F5", "--reason", "Describes a test harness, not production use.", "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
  assert.equal(result.code, EXIT.OK);
  assert.equal(result.stdout, `${path}: F5 reviewed by a-maintainer on 2026-12-20\n`);
  const text = readFileSync(join(catalog.root, path), "utf8");
  assert.match(text, /\nreviews:\n  - \{fact: "F5", reason: "Describes a test harness, not production use\.", reviewer: "a-maintainer", date: "2026-12-20"\}\n$/);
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
    await importRecord(catalog.root, ["--repository", group.root, "--review", fact, "--reason", `Reviewed ${fact}.`, "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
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
  const catalog = gitRepoWith(minimalCatalogFiles());
  const plain = gitRepoWith({ "README.md": "# Confluence pages only\n" });
  const dir = fetchRepository({ repository: plain.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const none = await importRecord(catalog.root, ["--fetched", dir]);
  assert.equal(none.code, EXIT.FAILED);
  assert.match(none.stderr, /holds no code extract this toolkit can read, so there is nothing to record\.\n$/);
  const files = extractFiles("v1");
  files["content/_repository/storage-01.md"] += "- Strength: Preferred\n";
  const bad = gitRepoWith(files);
  const badDir = fetchRepository({ repository: bad.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const refused = await importRecord(catalog.root, ["--fetched", badDir]);
  assert.equal(refused.code, EXIT.FAILED);
  assert.match(refused.stderr, /^Part of the extract of .* could not be read, so nothing was recorded: content\/_repository\/storage-01\.md: /);
  assert.equal(existsSync(join(catalog.root, "catalog/evidence")), false);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/import-record.test.mjs`. Expected: the file fails to load, because `RECORD_HEADER` is not exported yet (`# fail 1`).

- [ ] **Step 3: Write `import-record.mjs`** **File:** `scripts/catalog/commands/import-record.mjs`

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
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {string} YYYY-MM-DD, the committer date.
 */
export function extractChangedOn(dir, revision) {
  return git(["log", "-1", "--format=%cs", revision, "--", EXTRACT_DIR], { cwd: dir }).trim();
}

/**
 * The division a group's own configuration names. confluence-ontology-import#112 has not fixed that
 * section's format yet, so until a later task reads it, there is none (B9).
 * @param {string} _dir  The fetched clone.
 * @returns {{repository: string, commit: string}|null}
 */
export function groupDivision(_dir) {
  return null;
}

/**
 * @param {string} path
 * @returns {Record<string, any>|null} The record at path, parsed, or null when there is none or it
 *   cannot be parsed.
 */
function readRecord(path) {
  if (!existsSync(path)) return null;
  try {
    const data = parseYaml(readFileSync(path, "utf8"));
    return data !== null && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Writes the record of a fetch into the catalog's working tree, keeping the reviews of facts still
 * in force (B1, B8).
 * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
 * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
 * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
 */
export function writeRecordFromFetch({ dir, cwd }) {
  const manifest = readManifest(dir);
  const extract = readExtract(dir);
  if (!extract.present || extract.source === null) throw new Error(`${manifest.repository} at ${manifest.revision} holds no code extract this toolkit can read, so there is nothing to record.`);
  if (extract.problems.length > 0) {
    const listed = extract.problems.map((problem) => `${problem.path}: ${problem.reason}`).join("; ");
    throw new Error(`Part of the extract of ${manifest.repository} could not be read, so nothing was recorded: ${listed}`);
  }
  const path = recordPath(recordKey(manifest.repository));
  const file = join(cwd, path);
  const record = recordFromExtract({
    repository: manifest.repository,
    revision: manifest.revision,
    extract,
    exportedOn: extractChangedOn(dir, manifest.revision),
    division: groupDivision(dir),
    previous: readRecord(file),
  });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderRecord(record));
  return { path, record };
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
 * @throws {UsageError} When the options do not make one of the two forms, or a value is malformed.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    fetched: { type: "string" },
    repository: { type: "string" },
    review: { type: "string" },
    reason: { type: "string" },
    reviewer: { type: "string" },
    date: { type: "string" },
  });
  const reviewing = values.review !== undefined;
  if (!reviewing) {
    if (values.fetched === undefined) throw new UsageError("--fetched <folder> is required, or --repository with --review, --reason and --reviewer");
    try {
      const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
      const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
      io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}\n`);
      return EXIT.OK;
    } catch (error) {
      io.stderr(`${error.message}\n`);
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
    return EXIT.FAILED;
  }
}
```

- [ ] **Step 4: Change `registry.mjs`** **Edit** `scripts/catalog/commands/registry.mjs`.

   Edit 1. Replace:

   ```js
     "import-cite": () => import("./import-cite.mjs"),
     "import-compare": () => import("./import-compare.mjs"),
     "import-fetch": () => import("./import-fetch.mjs"),
     index: () => import("./index.mjs"),
     "model-fetch": () => import("./model-fetch.mjs"),
     new: () => import("./new.mjs"),
   ```

   With:

   ```js
     "import-cite": () => import("./import-cite.mjs"),
     "import-compare": () => import("./import-compare.mjs"),
     "import-fetch": () => import("./import-fetch.mjs"),
     "import-record": () => import("./import-record.mjs"),
     index: () => import("./index.mjs"),
     "model-fetch": () => import("./model-fetch.mjs"),
     new: () => import("./new.mjs"),
   ```

- [ ] **Step 5: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
   export function factNumber(id) {
     return Number(String(id).slice(1));
   }
   ```

   With:

   ```js
   export function factNumber(id) {
     return Number(String(id).slice(1));
   }

   /** The comment that opens every record file. */
   export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record; run it again rather than editing this file.";

   /**
    * Builds a group's record from a fetch of its extract (B1). Reviews of the record it replaces are
    * kept for facts still in force and dropped for the rest (B8).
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
   export function recordFromExtract({ repository, revision, extract, exportedOn, division = null, previous = null }) {
     const facts = extract.pages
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
       revision,
       source: { repository: extract.source.repository, commit: extract.source.commit },
       exportedOn,
       ...(division === null ? {} : { division: { repository: division.repository, commit: division.commit } }),
       facts,
       reviews,
     };
   }

   /**
    * Writes a record as its file's text: fixed field order, one fact or review per line, every string
    * JSON-quoted, so the same record always gives the same bytes (Q2).
    * @param {Record<string, any>} record  As recordFromExtract builds it.
    * @returns {string} The file's text, ending in a newline.
    */
   export function renderRecord(record) {
     const q = (value) => JSON.stringify(value);
     const pinned = (name, value) => [`${name}:`, `  repository: ${q(value.repository)}`, `  commit: ${q(value.commit)}`];
     const fact = ({ id, topic, superseded }) => {
       const sup = superseded === undefined ? "" : `, superseded: {cause: ${q(superseded.cause)}, replacedBy: [${superseded.replacedBy.map(q).join(", ")}]}`;
       return `  - {id: ${q(id)}, topic: ${q(topic)}${sup}}`;
     };
     const review = ({ fact: id, reason, reviewer, date }) => `  - {fact: ${q(id)}, reason: ${q(reason)}, reviewer: ${q(reviewer)}, date: ${q(date)}}`;
     return [
       RECORD_HEADER,
       `schemaVersion: ${record.schemaVersion}`,
       `repository: ${q(record.repository)}`,
       `revision: ${q(record.revision)}`,
       ...pinned("source", record.source),
       `exportedOn: ${q(record.exportedOn)}`,
       ...(record.division === undefined ? [] : pinned("division", record.division)),
       ...(record.facts.length === 0 ? ["facts: []"] : ["facts:", ...record.facts.map(fact)]),
       ...(record.reviews.length === 0 ? ["reviews: []"] : ["reviews:", ...record.reviews.map(review)]),
       "",
     ].join("\n");
   }
   ```

- [ ] **Step 6: Run the tests and see them pass**

   Run `node --test scripts/catalog/import-record.test.mjs`, expecting `# pass 5`, `# fail 0`.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): import-record writes a group's extract record and fact reviews"
   git push
   ```

### Task 4: propose refreshes the extract record from the fetch

When propose is given `--fetched <folder>`, it refreshes the group's `ExtractRecord` from that fetch, on the new branch and before it builds and validates, so the pull request carries a record never older than the citations proposed with it (B2). A fetch with no extract, or a record that cannot be written, is reported in one line and does not stop the proposal; without `--fetched`, propose writes no record.

**Files:**

- Test: `scripts/catalog/propose-record.test.mjs`
- Modify: `scripts/catalog/commands/propose.mjs`

**Interfaces:**

Consumes: From Task 3: `writeRecordFromFetch`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/propose.mjs`:

```js
/**
 * Refreshes the ExtractRecord of the group a fetch holds, so it is committed with the drafts that
 * cite it (B2). A group with no extract, or one the reader refused in part, keeps its record as it
 * is, and the line says why.
 * @param {string} dir  The fetched folder.
 * @param {string} cwd  The catalog's clone.
 * @returns {string} One line for the maintainer.
 */
export function refreshRecord(dir, cwd) { … }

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
 *   and the group's ExtractRecord is refreshed (B2);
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

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/propose-record.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { recordPath } from "./paths.mjs";
import { captureIo, entryMarkdown, extractFiles, fakeRunner, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const BRANCH = "catalog/import-fare-engine";

/**
 * A catalog clone with its generated text in step, a group repository holding the v1 extract, a
 * fetch of it, and a draft citing F5.
 * @returns {Promise<{repo: ReturnType<typeof gitRepoWithOrigin>, group: ReturnType<typeof gitRepoWith>, dir: string}>}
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
  return { repo, group, dir };
}

test("B2: propose --fetched commits the group's refreshed ExtractRecord with the drafts that cite it", async () => {
  const { repo, group, dir } = await drafted();
  const { runner } = fakeRunner({ "POST repos/{owner}/{repo}/pulls": () => ({ number: 7, html_url: "https://github.com/o/r/pull/7" }) });
  const c = captureIo({ cwd: repo.root, runner });
  const code = await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--fetched", dir], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  const path = recordPath(recordKey(group.root));
  assert.match(c.stdout(), new RegExp(`Refreshed ${path.replace(/\./g, "\\.")} from the fetch\\.\\n`));
  const committed = repo.run("show", "--name-only", "--format=", "HEAD").split("\n");
  assert.ok(committed.includes(path), committed.join(", "));
  assert.ok(committed.includes("catalog/technologies/fare-events.md"));
});

test("B2: without --fetched, or with a fetch holding no extract, propose writes no record", async () => {
  const { repo } = await drafted();
  const plain = gitRepoWith({ "README.md": "# Confluence pages only\n" });
  const { dir } = fetchRepository({ repository: plain.root, cwd: repo.root, tmpRoot: tempDir("catalog-tmp-") });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--fetched", dir, "--dry-run"], c.io), EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), /The extract record was not refreshed: .* holds no code extract this toolkit can read, so there is nothing to record\.\n/);
  assert.equal(repo.run("status", "--porcelain", "--", "catalog/evidence"), "");
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/propose-record.test.mjs`. Expected: propose does not refresh the record yet, so both tests fail (`# fail 2`).

- [ ] **Step 3: Change `propose.mjs`** **Edit** `scripts/catalog/commands/propose.mjs`.

   Edit 1. Replace:

   ```js
   import { gitSource, workingTreeSource } from "../sources.mjs";
   import { validateCatalog } from "../validate.mjs";
   import { run as build } from "./build.mjs";

   /** One line for the help text. */
   export const summary = "Save an accepted draft: new branch, generated text and validation, then commit, push and open the pull request.";

   /** What propose says when validation fails. */
   export const NOTHING_SAVED = "Nothing was committed or pushed. Fix the findings and run propose again.";
   ```

   With:

   ```js
   import { gitSource, workingTreeSource } from "../sources.mjs";
   import { validateCatalog } from "../validate.mjs";
   import { run as build } from "./build.mjs";
   import { writeRecordFromFetch } from "./import-record.mjs";

   /** One line for the help text. */
   export const summary = "Save an accepted draft: new branch, generated text and validation, then commit, push and open the pull request.";

   /**
    * Refreshes the ExtractRecord of the group a fetch holds, so it is committed with the drafts that
    * cite it (B2). A group with no extract, or one the reader refused in part, keeps its record as it
    * is, and the line says why.
    * @param {string} dir  The fetched folder.
    * @param {string} cwd  The catalog's clone.
    * @returns {string} One line for the maintainer.
    */
   export function refreshRecord(dir, cwd) {
     try {
       const { path } = writeRecordFromFetch({ dir, cwd });
       return `Refreshed ${path} from the fetch.\n`;
     } catch (error) {
       return `The extract record was not refreshed: ${error.message}\n`;
     }
   }

   /** What propose says when validation fails. */
   export const NOTHING_SAVED = "Nothing was committed or pushed. Fix the findings and run propose again.";
   ```


   Edit 2. Replace:

   ```js
    *   each draft entry's id the content the import could not read, as parseUnreadable describes;
    *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
    *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
    *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17);
    *   --dry-run, which stops after validation, on the current branch, and prints the description.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
   ```

   With:

   ```js
    *   each draft entry's id the content the import could not read, as parseUnreadable describes;
    *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
    *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
    *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17)
    *   and the group's ExtractRecord is refreshed (B2);
    *   --dry-run, which stops after validation, on the current branch, and prints the description.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
   ```


   Edit 3. Replace:

   ```js
     }

     if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
     await build([], io);
     const changes = changesBetween(mergeBase, null, cwd);
     const head = loadCatalog(workingTreeSource(cwd));
   ```

   With:

   ```js
     }

     if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
     if (values.fetched !== undefined) io.stdout(refreshRecord(resolve(cwd, values.fetched), cwd));
     await build([], io);
     const changes = changesBetween(mergeBase, null, cwd);
     const head = loadCatalog(workingTreeSource(cwd));
   ```

- [ ] **Step 4: Run the tests and see them pass**

   Run `node --test scripts/catalog/propose-record.test.mjs scripts/catalog/pr-description-evidence.test.mjs`, expecting `# pass 5`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): propose refreshes the extract record from the fetch"
   git push
   ```

## Increment handoff

When Task 4 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then post the handoff on feature #60:

```bash
cat > .git/handoff.md <<'END'
Increment 01 (walking skeleton) is built: B1, B2, B7, B8, B11. Next: increment 02, the review nudge (Tasks 5-6).
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop. The next session starts at [02](02-nudge.md).
