# 03 — The source repository rollup (Tasks 7–9)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B14, B15, B16, B17, B18 and B20, and respects Q2 and Q4. It depends on increments 01 and 02. When it is done, the `SemanticIndex` is at format 1.3.0 with each entry's count of source repositories, the evidence block opens with the same count, the `CatalogSnapshot` is unchanged, and search is proven blind to both.

### Task 7: Carry the cited-by count in the index at format 1.3.0

Each entry record in the `SemanticIndex` gains the optional integer `citedBySourceRepositories`: how many distinct `SourceRepository` values, compared exactly as the citations write them, the entry's fact citations name, leaving out citations its group's `ExtractRecord` shows superseded (B14, B15). An entry with fact citations of which none count carries 0; an entry with none carries no field (B16). Without a record, every citation counts, as it was in force when cited. The index format moves to 1.3.0, and the schema and `docs/semantic-index-format.md` gain the field. The `CatalogSnapshot` maps entry fields one by one and never copies it, so it is byte-identical ([ADR 0016](../../adr/0016-cited-by-rollup-in-the-index-not-the-snapshot.md), B20). The only existing expectations that change are the format version strings (Q4).

**Files:**

- Test: `scripts/catalog/index-cited-by.test.mjs`
- Modify: `scripts/acceptance/contract-snapshot.acceptance.mjs`
- Modify: `scripts/acceptance/contract-snapshot.deployed.acceptance.mjs`
- Modify: `scripts/acceptance/deployed.acceptance.mjs`
- Modify: `scripts/acceptance/repository-export-import.acceptance.mjs`
- Modify: `scripts/catalog/index-builder.test.mjs`
- Modify: `scripts/catalog/index-format-1-1.test.mjs`
- Modify: `scripts/catalog/index-sources-facts.test.mjs`
- Modify: `scripts/catalog/required-publication.test.mjs`
- Modify: `docs/semantic-index-format.md`
- Modify: `schemas/semantic-index.v1.schema.json`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/index-builder.mjs`

**Interfaces:**

Consumes: From Task 5: `readableRecords`, `factCitations`, `citationState`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/evidence.mjs`:

```js
/**
 * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
 * values, compared exactly as written, its fact citations name, leaving out every citation of a fact
 * that its group's record shows superseded. A citation of a group with no record counts, as it was in
 * force when cited.
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").RecordFile[]} records  From readableRecords.
 * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
 */
export function rollup(entry, records) { … }
```

`scripts/catalog/index-builder.mjs`:

```js
/** The format version this builder writes. */
export const FORMAT_VERSION = "1.3.0";
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/index-cited-by.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIndex, checkIndex, FORMAT_VERSION } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { renderSnapshot } from "./snapshot.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const ENGINE = "https://github.com/example-org/fare-engine";
const PRICING = "https://github.com/example-org/pricing";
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
 * @param {string} sourceRepository
 * @param {string} [repository]
 * @returns {object} A fact citation.
 */
function cites(fact, sourceRepository, repository = GROUP) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact, sourceRepository,
    sourceCommit: RECORD.source.commit, sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * Builds the index of a catalog whose fare cache entry has the given sources.
 * @param {object[]} sources
 * @param {object|null} [record]  The group's record, or null for none.
 * @returns {Promise<object>}
 */
async function indexWith(sources, record = RECORD) {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    ...(record === null ? {} : { [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record) }),
    "catalog/technologies/fare-cache.md": entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
  return buildIndex({ catalog: loadCatalog(workingTreeSource(root)), revision: "0123456789abcdef0123456789abcdef01234567", repository: "example-org/architecture-catalog", generatedAt: "2026-12-20T10:00:00.000Z" });
}

/**
 * @param {object} index
 * @param {string} id
 * @returns {object} The entry record.
 */
function recordOf(index, id) {
  return index.records.find((item) => item.id === id);
}

test("B14: an entry's record carries how many distinct source repositories its fact citations name, at format 1.3.0, and the index matches its schema", async () => {
  const index = await indexWith([cites("F1", ENGINE), cites("F3", ENGINE), cites("F7", PRICING, "example-org/pricing-knowledge")]);
  assert.equal(FORMAT_VERSION, "1.3.0");
  assert.equal(index.formatVersion, "1.3.0");
  assert.equal(recordOf(index, "fare-cache").citedBySourceRepositories, 2);
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("B14: source repositories are compared exactly as the citations write them", async () => {
  const index = await indexWith([cites("F1", ENGINE), cites("F3", `${ENGINE}/`)]);
  assert.equal(recordOf(index, "fare-cache").citedBySourceRepositories, 2);
});

test("B15: a citation of a fact the record shows superseded does not count, and an entry with none left counts 0", async () => {
  assert.equal(recordOf(await indexWith([cites("F2", PRICING), cites("F3", ENGINE)]), "fare-cache").citedBySourceRepositories, 1);
  const none = recordOf(await indexWith([cites("F2", ENGINE)]), "fare-cache");
  assert.equal(none.citedBySourceRepositories, 0);
});

test("B15: without a record, every fact citation counts, as it was in force when cited", async () => {
  assert.equal(recordOf(await indexWith([cites("F2", ENGINE)], null), "fare-cache").citedBySourceRepositories, 1);
});

test("B16: an entry that cites no fact carries no count", async () => {
  const index = await indexWith([{ title: "Caching guidance", url: "https://example.org/caching" }]);
  assert.equal(Object.hasOwn(recordOf(index, "fare-cache"), "citedBySourceRepositories"), false);
  assert.equal(Object.hasOwn(recordOf(index, "circuit-breaker"), "citedBySourceRepositories"), false);
});

test("B20: the CatalogSnapshot never carries the count, so it is the same bytes with or without it", async () => {
  const index = await indexWith([cites("F1", ENGINE), cites("F3", PRICING)]);
  const stripped = structuredClone(index);
  for (const record of stripped.records) delete record.citedBySourceRepositories;
  assert.equal(renderSnapshot(index).text, renderSnapshot(stripped).text);
  assert.doesNotMatch(renderSnapshot(index).text, /citedBySourceRepositories/);
});
```

- [ ] **Step 2: Update the existing tests**

   Only the format version changes in these files (Q4): each `1.2.0` becomes `1.3.0`.

   **Edit** `scripts/acceptance/contract-snapshot.acceptance.mjs`.

   Edit 1. Replace:

   ```js
     assert.match(notice.out, /Reject it if you judge its description or agent considerations too short/);
   });

   test("B23: the index records Required as format 1.2.0, valid against the v1 schema, and the format document says readers tolerate unknown strengths", async () => {
     const clone = acceptanceClone();
     clone.write(contractSamples());
     commitAll(clone);
     const { index } = await buildLocalIndex(clone.root);
     assert.equal(index.formatVersion, "1.2.0");
     assert.equal(entryRecord(index, "house-identity-provider").strength, "Required");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
   ```

   With:

   ```js
     assert.match(notice.out, /Reject it if you judge its description or agent considerations too short/);
   });

   test("B23: the index records Required as format 1.3.0, valid against the v1 schema, and the format document says readers tolerate unknown strengths", async () => {
     const clone = acceptanceClone();
     clone.write(contractSamples());
     commitAll(clone);
     const { index } = await buildLocalIndex(clone.root);
     assert.equal(index.formatVersion, "1.3.0");
     assert.equal(entryRecord(index, "house-identity-provider").strength, "Required");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
   ```

   **Edit** `scripts/acceptance/contract-snapshot.deployed.acceptance.mjs`.

   Edit 1. Replace:

   ```js
     assert.deepEqual(published, [...published].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
   });

   test("B23, Q5: the published index is format 1.2.0 and validates against the schema released with it", { skip }, () => {
     const { json } = latestRelease();
     const index = json("semantic-index.json");
     assert.equal(index.formatVersion, "1.2.0");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
     const validate = ajv.compile(json("semantic-index.v1.schema.json"));
   ```

   With:

   ```js
     assert.deepEqual(published, [...published].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
   });

   test("B23, Q5: the published index is format 1.3.0 and validates against the schema released with it", { skip }, () => {
     const { json } = latestRelease();
     const index = json("semantic-index.json");
     assert.equal(index.formatVersion, "1.3.0");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
     const validate = ajv.compile(json("semantic-index.v1.schema.json"));
   ```

   **Edit** `scripts/acceptance/deployed.acceptance.mjs`.

   Edit 1. Replace:

   ```js
   /** The SampleCatalog entry that cites an extract fact (feature #44, B23). */
   const FACT_ENTRY = "managed-postgresql";

   test("#44 B13, B22: the latest release's index is at format 1.2.0 and, with its snapshot, carries the sample's fact citation with every field", { skip }, () => {
     const { snapshot, index } = latestSnapshotAndIndex();
     assert.equal(index.formatVersion, "1.2.0");
     const record = index.records.find((item) => item.key === `entry:${FACT_ENTRY}`);
     assert.ok(record, `the index holds entry:${FACT_ENTRY}`);
     const citation = record.sources.find((source) => Object.hasOwn(source, "fact"));
   ```

   With:

   ```js
   /** The SampleCatalog entry that cites an extract fact (feature #44, B23). */
   const FACT_ENTRY = "managed-postgresql";

   test("#44 B13, B22: the latest release's index is at format 1.3.0 and, with its snapshot, carries the sample's fact citation with every field", { skip }, () => {
     const { snapshot, index } = latestSnapshotAndIndex();
     assert.equal(index.formatVersion, "1.3.0");
     const record = index.records.find((item) => item.key === `entry:${FACT_ENTRY}`);
     assert.ok(record, `the index holds entry:${FACT_ENTRY}`);
     const citation = record.sources.find((source) => Object.hasOwn(source, "fact"));
   ```

   **Edit** `scripts/acceptance/repository-export-import.acceptance.mjs`.

   Edit 1. Replace:

   ```js
     }
   });

   test("#44 B13, B14: an entry citing a fact is indexed at format 1.2.0 with every field, snapshotted, and shows its evidence of practice block", async () => {
     const clone = acceptanceClone();
     const group = groupRepository();
     const { dir } = await importFetch(clone.root, ["--repository", group.root]);
   ```

   With:

   ```js
     }
   });

   test("#44 B13, B14: an entry citing a fact is indexed at format 1.3.0 with every field, snapshotted, and shows its evidence of practice block", async () => {
     const clone = acceptanceClone();
     const group = groupRepository();
     const { dir } = await importFetch(clone.root, ["--repository", group.root]);
   ```


   Edit 2. Replace:

   ```js
       assert.match(text, /F3/);
       commitAll(clone, "add the fare cache");
       const { index } = await buildLocalIndex(clone.root);
       assert.equal(index.formatVersion, "1.2.0");
       assert.deepEqual(entryRecord(index, "fare-cache").sources.find((source) => source.fact === "F3"), citation);
       const snapshot = await catalog(clone.root, ["snapshot", "--index", "dist/semantic-index.json", "--repository", DEPLOYED_REPOSITORY, "--out", "dist/catalog-snapshot.json"]);
       assert.equal(snapshot.code, 0, snapshot.err);
   ```

   With:

   ```js
       assert.match(text, /F3/);
       commitAll(clone, "add the fare cache");
       const { index } = await buildLocalIndex(clone.root);
       assert.equal(index.formatVersion, "1.3.0");
       assert.deepEqual(entryRecord(index, "fare-cache").sources.find((source) => source.fact === "F3"), citation);
       const snapshot = await catalog(clone.root, ["snapshot", "--index", "dist/semantic-index.json", "--repository", DEPLOYED_REPOSITORY, "--out", "dist/catalog-snapshot.json"]);
       assert.equal(snapshot.code, 0, snapshot.err);
   ```

   **Edit** `scripts/catalog/index-builder.test.mjs`.

   Edit 1. Replace:

   ```js
     const repo = gitRepoWith(threeConsiderations());
     const index = await indexAt(repo, repo.first);
     assert.equal(index.catalogRevision, repo.first);
     assert.equal(index.formatVersion, "1.2.0");
     assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:integration"]);
     assert.deepEqual(index.vectorSets, []);
     assert.equal(index.catalog.contactRoute, "Raise an issue in the catalog repository");
   ```

   With:

   ```js
     const repo = gitRepoWith(threeConsiderations());
     const index = await indexAt(repo, repo.first);
     assert.equal(index.catalogRevision, repo.first);
     assert.equal(index.formatVersion, "1.3.0");
     assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:integration"]);
     assert.deepEqual(index.vectorSets, []);
     assert.equal(index.catalog.contactRoute, "Raise an issue in the catalog repository");
   ```

   **Edit** `scripts/catalog/index-format-1-1.test.mjs`.

   Edit 1. Replace:

   ```js
     };
   }

   test("U5: the index is format 1.2.0", async () => {
     assert.equal(FORMAT_VERSION, "1.2.0");
     assert.equal((await fakeIndex()).formatVersion, "1.2.0");
   });

   test("B4, ADR 0007: the index's catalog block carries the whole vocabulary, in file order", async () => {
   ```

   With:

   ```js
     };
   }

   test("U5: the index is format 1.3.0", async () => {
     assert.equal(FORMAT_VERSION, "1.3.0");
     assert.equal((await fakeIndex()).formatVersion, "1.3.0");
   });

   test("B4, ADR 0007: the index's catalog block carries the whole vocabulary, in file order", async () => {
   ```


   Edit 2. Replace:

   ```js
     assert.match(text, /Readers must tolerate a `strength` value they do not know/);
     assert.match(text, /\| `vocabulary` \| object \|/);
     assert.match(text, /\| `concerns` \| list \|/);
     assert.match(text, /"formatVersion": "1\.2\.0"/);
   });

   test("the built index for a revision still names it", async () => {
   ```

   With:

   ```js
     assert.match(text, /Readers must tolerate a `strength` value they do not know/);
     assert.match(text, /\| `vocabulary` \| object \|/);
     assert.match(text, /\| `concerns` \| list \|/);
     assert.match(text, /"formatVersion": "1\.3\.0"/);
   });

   test("the built index for a revision still names it", async () => {
   ```

   **Edit** `scripts/catalog/index-sources-facts.test.mjs`.

   Edit 1. Replace:

   ```js
     });
   }

   test("B13: a fact citation reaches the index record with every field, in order, and the index matches its schema at format 1.2.0", async () => {
     const index = await indexWithFact();
     const record = index.records.find((item) => item.id === "fare-cache");
     assert.deepEqual(record.sources, [FACT]);
     assert.deepEqual(Object.keys(record.sources[0]), ["repository", "path", "revision", "fact", "sourceRepository", "sourceCommit", "sourceLocations"]);
     assert.equal(index.formatVersion, "1.2.0");
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });
   ```

   With:

   ```js
     });
   }

   test("B13: a fact citation reaches the index record with every field, in order, and the index matches its schema at format 1.3.0", async () => {
     const index = await indexWithFact();
     const record = index.records.find((item) => item.id === "fare-cache");
     assert.deepEqual(record.sources, [FACT]);
     assert.deepEqual(Object.keys(record.sources[0]), ["repository", "path", "revision", "fact", "sourceRepository", "sourceCommit", "sourceLocations"]);
     assert.equal(index.formatVersion, "1.3.0");
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });
   ```

   **Edit** `scripts/catalog/required-publication.test.mjs`.

   Edit 1. Replace:

   ```js
     return files;
   }

   test("B23: a Required entry reaches the index as Required, at format 1.2.0, and the index matches its schema", async () => {
     const index = await fakeIndex(oneOfEach());
     assert.equal(index.formatVersion, "1.2.0");
     assert.equal(index.records.find((r) => r.key === "entry:at-required").strength, "Required");
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });
   ```

   With:

   ```js
     return files;
   }

   test("B23: a Required entry reaches the index as Required, at format 1.3.0, and the index matches its schema", async () => {
     const index = await fakeIndex(oneOfEach());
     assert.equal(index.formatVersion, "1.3.0");
     assert.equal(index.records.find((r) => r.key === "entry:at-required").strength, "Required");
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/catalog/index-cited-by.test.mjs`. Expected: the format version is still 1.2.0 and no record carries the count (`# fail 4`).

- [ ] **Step 4: Change `semantic-index-format.md`** **Edit** `docs/semantic-index-format.md`.

   Edit 1. Replace:

   ```markdown
   `fact`, `sourceRepository`, `sourceCommit` and `sourceLocations`. A 1.1.0 index has none of them,
   and is still valid against this schema.

   ## Top-level fields

   | Field | Type | Meaning |
   ```

   With:

   ```markdown
   `fact`, `sourceRepository`, `sourceCommit` and `sourceLocations`. A 1.1.0 index has none of them,
   and is still valid against this schema.

   Format 1.3.0 added the optional `citedBySourceRepositories` to an entry record that cites an
   `ExtractedFact`. A 1.2.0 index has none of them, and is still valid against this schema.

   ## Top-level fields

   | Field | Type | Meaning |
   ```


   Edit 2. Replace:

   ```markdown
   | `includedBy` | list of ids | Derived: the patterns that include this entry. |
   | `alternatives` | list | Derived: the entries recorded as alternatives to this one, each with its `id` and `strength`. |
   | `sources` | list | Every `SourceCitation` the entry gives, as described below. |

   Each item of `sources` is either an external reference or a path in a group repository:
   ```

   With:

   ```markdown
   | `includedBy` | list of ids | Derived: the patterns that include this entry. |
   | `alternatives` | list | Derived: the entries recorded as alternatives to this one, each with its `id` and `strength`. |
   | `sources` | list | Every `SourceCitation` the entry gives, as described below. |
   | `citedBySourceRepositories` | number | From 1.3.0, and only on an entry that cites an `ExtractedFact`. How many distinct `sourceRepository` values its fact citations name, compared exactly as written, leaving out each citation of a fact that the catalog's `ExtractRecord` for its group shows superseded. It can be 0. It counts source repositories, not systems, and it is evidence of practice: it never sets, suggests or orders the entry's strength. The `CatalogSnapshot` does not carry it. |

   Each item of `sources` is either an external reference or a path in a group repository:
   ```


   Edit 3. Replace:

   ````markdown

   ```json
   {
     "formatVersion": "1.2.0",
     "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
     "repository": "example-org/architecture-catalog",
     "generatedAt": "2026-12-05T10:00:00.000Z",
   ````

   With:

   ````markdown

   ```json
   {
     "formatVersion": "1.3.0",
     "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
     "repository": "example-org/architecture-catalog",
     "generatedAt": "2026-12-05T10:00:00.000Z",
   ````

- [ ] **Step 5: Change `semantic-index.v1.schema.json`** **Edit** `schemas/semantic-index.v1.schema.json`.

   Edit 1. Replace:

   ```json
               "properties": { "id": { "$ref": "#/$defs/id" }, "strength": { "$ref": "#/$defs/strength" } }
             }
           },
           "sources": { "type": "array", "items": { "$ref": "#/$defs/sourceCitation" } }
         }
       },
       "domainRecord": {
   ```

   With:

   ```json
               "properties": { "id": { "$ref": "#/$defs/id" }, "strength": { "$ref": "#/$defs/strength" } }
             }
           },
           "sources": { "type": "array", "items": { "$ref": "#/$defs/sourceCitation" } },
           "citedBySourceRepositories": { "type": "integer", "minimum": 0 }
         }
       },
       "domainRecord": {
   ```

- [ ] **Step 6: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
     }
     return { awaiting, superseded, old, unrecorded: [...unrecorded].sort() };
   }
   ```

   With:

   ```js
     }
     return { awaiting, superseded, old, unrecorded: [...unrecorded].sort() };
   }

   /**
    * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
    * values, compared exactly as written, its fact citations name, leaving out every citation of a fact
    * that its group's record shows superseded. A citation of a group with no record counts, as it was in
    * force when cited.
    * @param {import("./types.mjs").EntryFile} entry
    * @param {import("./types.mjs").RecordFile[]} records  From readableRecords.
    * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
    */
   export function rollup(entry, records) {
     const citations = factCitations(entry);
     if (citations.length === 0) return null;
     const counted = citations.filter((citation) => citationState(citation, records).state !== "superseded");
     return new Set(counted.map((citation) => String(citation.sourceRepository))).size;
   }
   ```

- [ ] **Step 7: Change `index-builder.mjs`** **Edit** `scripts/catalog/index-builder.mjs`.

   Edit 1. Replace:

   ```js
   // it can be published (B12, B19, B50, Q6, ADR 0004). Each entry's record carries its links both
   // ways and each of its domains with the authority and contact route (B21, B24, B38, B39, B46).
   // Each embedder adds one vector set, carrying its search thresholds from catalog/search.yml (C6).
   // Every SourceCitation reaches its entry's record in full (B59).

   import { encodeVector } from "./embedders/vectors.mjs";
   import { findSection, sectionText } from "./markdown.mjs";
   import { deriveRelationships, domainAuthority, domainConcerns, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   ```

   With:

   ```js
   // it can be published (B12, B19, B50, Q6, ADR 0004). Each entry's record carries its links both
   // ways and each of its domains with the authority and contact route (B21, B24, B38, B39, B46).
   // Each embedder adds one vector set, carrying its search thresholds from catalog/search.yml (C6).
   // Every SourceCitation reaches its entry's record in full (B59). An entry that cites facts also
   // carries its cited-by rollup, citedBySourceRepositories, from format 1.3.0 (ADR 0016).

   import { encodeVector } from "./embedders/vectors.mjs";
   import { readableRecords, rollup } from "./evidence.mjs";
   import { findSection, sectionText } from "./markdown.mjs";
   import { deriveRelationships, domainAuthority, domainConcerns, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   ```


   Edit 2. Replace:

   ```js
   import { byKey } from "./order.mjs";

   /** The format version this builder writes. */
   export const FORMAT_VERSION = "1.2.0";

   /**
    * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
   ```

   With:

   ```js
   import { byKey } from "./order.mjs";

   /** The format version this builder writes. */
   export const FORMAT_VERSION = "1.3.0";

   /**
    * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
   ```


   Edit 3. Replace:

   ```js
     const relationships = deriveRelationships(catalog);
     const entries = [...readableEntries(catalog)].sort(byKey((entry) => entry.id));
     const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
     const entryRecords = entries.map((entry) => {
       const { frontmatter } = entry.doc;
       const isPattern = entry.kind === "ArchitecturePattern";
       const derived = relationships.get(entry.id) ?? { includedBy: [], alternatives: [] };
       return {
         type: "entry",
         key: `entry:${entry.id}`,
   ```

   With:

   ```js
     const relationships = deriveRelationships(catalog);
     const entries = [...readableEntries(catalog)].sort(byKey((entry) => entry.id));
     const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
     const extractRecords = readableRecords(catalog);
     const entryRecords = entries.map((entry) => {
       const { frontmatter } = entry.doc;
       const isPattern = entry.kind === "ArchitecturePattern";
       const derived = relationships.get(entry.id) ?? { includedBy: [], alternatives: [] };
       const citedBy = rollup(entry, extractRecords);
       return {
         type: "entry",
         key: `entry:${entry.id}`,
   ```


   Edit 4. Replace:

   ```js
         includedBy: derived.includedBy,
         alternatives: derived.alternatives.map((id) => ({ id, strength: strengths.get(id) })),
         sources: sourceRecords(frontmatter.sources),
       };
     });
     const domainFiles = [...readableDomains(catalog)].sort(byKey((domain) => domain.id));
   ```

   With:

   ```js
         includedBy: derived.includedBy,
         alternatives: derived.alternatives.map((id) => ({ id, strength: strengths.get(id) })),
         sources: sourceRecords(frontmatter.sources),
         ...(citedBy === null ? {} : { citedBySourceRepositories: citedBy }),
       };
     });
     const domainFiles = [...readableDomains(catalog)].sort(byKey((domain) => domain.id));
   ```

- [ ] **Step 8: Run the tests and see them pass**

   Run `node --test scripts/catalog/index-cited-by.test.mjs scripts/catalog/index-builder.test.mjs scripts/catalog/index-format-1-1.test.mjs scripts/catalog/index-sources-facts.test.mjs scripts/catalog/required-publication.test.mjs`, expecting `# pass 31`, `# fail 0`.

- [ ] **Step 9: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 10: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): carry the cited-by count in the index at format 1.3.0"
   git push
   ```

### Task 8: Open the evidence block with the cited-by count

The "Evidence of practice" block that build writes now opens with a line saying how many source repositories cite a fact still in force: "Cited by N source repositories.", "Cited by 1 source repository.", or "Cited by no source repository with a fact in force." (B17). The number is the one the entry's index record carries, because both come from `rollup`. An entry with no fact citation still gets no block (B16). Because the block now depends on records, refreshing a record can change entry text; build brings it into step, and the existing generated-text check catches a record committed without it. The seeded sample entry that cites a fact is regenerated. #44's B14 test of the block's text gains the count line: besides the format version, it is the one existing expectation that changes, and it changes because of B17 itself.

**Files:**

- Test: `scripts/catalog/evidence-cited-by.test.mjs`
- Modify: `scripts/catalog/evidence-block.test.mjs`
- Modify: `catalog/technologies/managed-postgresql.md` (written by `node scripts/catalog.mjs build`, not by hand)
- Modify: `scripts/catalog/generate.mjs`

**Interfaces:**

Consumes: From Tasks 5 and 7: `readableRecords` and `rollup`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/generate.mjs`:

```js
/**
 * Renders the content of an entry's "Evidence of practice" block: a line saying how many source
 * repositories cite a fact still in force (B17), then one line for each source that cites an
 * ExtractedFact, in the entry's order (B14).
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").RecordFile[]} [records]  From readableRecords; [] when the catalog
 *   holds no ExtractRecord, so every citation counts.
 * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
 *   the entry cites no fact.
 */
export function renderEvidence(entry, records = []) { … }

/**
 * @param {number} count  From rollup: the source repositories citing a fact still in force.
 * @returns {string} The sentence that opens the evidence block's content (B17).
 */
export function citedByLine(count) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/evidence-cited-by.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { citedByLine, EVIDENCE, generatedFiles, renderEvidence } from "./generate.mjs";
import { buildIndex } from "./index-builder.mjs";
import { readGeneratedBlock } from "./markdown.mjs";
import { entryMap, loadCatalog } from "./model.mjs";
import { readableRecords } from "./evidence.mjs";
import { recordPath } from "./paths.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PATH = "catalog/technologies/fare-cache.md";
const GROUP = "example-org/fare-engine-knowledge";
const ENGINE = "https://github.com/example-org/fare-engine";
const PRICING = "https://github.com/example-org/pricing";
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
 * @param {string} sourceRepository
 * @param {string} [repository]
 * @returns {object} A fact citation.
 */
function cites(fact, sourceRepository, repository = GROUP) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact, sourceRepository,
    sourceCommit: RECORD.source.commit, sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * A catalog on disk holding the fare cache entry with the given sources and the group's record.
 * @param {object[]} sources
 * @param {object|null} [record]  The group's record, or null for none.
 * @returns {{source: ReturnType<typeof workingTreeSource>, catalog: import("./types.mjs").Catalog}}
 */
function catalogWith(sources, record = RECORD) {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    ...(record === null ? {} : { [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record) }),
    [PATH]: entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
  const source = workingTreeSource(root);
  return { source, catalog: loadCatalog(source) };
}

/**
 * @param {ReturnType<typeof catalogWith>} built
 * @returns {string[]} The lines of the entry's evidence block content after build.
 */
function blockLines({ source, catalog }) {
  return readGeneratedBlock(generatedFiles(catalog, source).get(PATH), EVIDENCE).trim().split("\n");
}

test("B17: the line reads 'source repositories' for several, '1 source repository' for one and 'no source repository with a fact in force' for none", () => {
  assert.equal(citedByLine(2), "Cited by 2 source repositories.");
  assert.equal(citedByLine(1), "Cited by 1 source repository.");
  assert.equal(citedByLine(0), "Cited by no source repository with a fact in force.");
});

test("B17: the evidence block opens with the count, right after its heading", () => {
  const lines = blockLines(catalogWith([cites("F1", ENGINE), cites("F7", PRICING, "example-org/pricing-knowledge")]));
  assert.deepEqual(lines.slice(0, 3), ["**Evidence of practice**", "", "Cited by 2 source repositories."]);
});

test("B15, B17: a citation of a superseded fact does not count, so an entry citing only that shows none in force", () => {
  const lines = blockLines(catalogWith([cites("F2", ENGINE)]));
  assert.equal(lines[2], "Cited by no source repository with a fact in force.");
  assert.match(lines.join("\n"), /\(fact F2\)/);
});

test("B17: the block's count is the count the entry's index record carries", async () => {
  const built = catalogWith([cites("F1", ENGINE), cites("F2", ENGINE), cites("F7", PRICING, "example-org/pricing-knowledge")]);
  const index = await buildIndex({ catalog: built.catalog, revision: "0123456789abcdef0123456789abcdef01234567", repository: "example-org/architecture-catalog", generatedAt: "2026-12-20T10:00:00.000Z" });
  const count = index.records.find((item) => item.id === "fare-cache").citedBySourceRepositories;
  assert.equal(blockLines(built)[2], citedByLine(count));
  assert.equal(renderEvidence(entryMap(built.catalog).get("fare-cache"), readableRecords(built.catalog)).split("\n")[2], citedByLine(count));
});

test("B16: an entry that cites no ExtractedFact still gets no evidence block", () => {
  const { source, catalog } = catalogWith([{ title: "Caching guidance", url: "https://example.org/caching" }]);
  assert.equal(readGeneratedBlock(generatedFiles(catalog, source).get(PATH), EVIDENCE), null);
});

test("B20: with no ExtractRecord every fact citation counts, as it was in force when cited", () => {
  const lines = blockLines(catalogWith([cites("F2", ENGINE)], null));
  assert.equal(lines[2], "Cited by 1 source repository.");
});
```

- [ ] **Step 2: Update the existing tests**

   The existing B14 test now expects the count line after the block's heading.

   **Edit** `scripts/catalog/evidence-block.test.mjs`.

   Edit 1. Replace:

   ```js
     assert.equal(renderEvidence(entryMap(catalog).get("fare-cache")), [
       "**Evidence of practice**",
       "",
       "- https://github.com/example-org/fare-engine: src/FareRules/Cache.cs lines 3-40; src/FareRules/CacheOptions.cs lines 1-12 at 07e5c3a (fact F3)",
       "",
       EVIDENCE_STATEMENT,
   ```

   With:

   ```js
     assert.equal(renderEvidence(entryMap(catalog).get("fare-cache")), [
       "**Evidence of practice**",
       "",
       "Cited by 1 source repository.",
       "",
       "- https://github.com/example-org/fare-engine: src/FareRules/Cache.cs lines 3-40; src/FareRules/CacheOptions.cs lines 1-12 at 07e5c3a (fact F3)",
       "",
       EVIDENCE_STATEMENT,
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/catalog/evidence-cited-by.test.mjs`. Expected: the file fails to load, because `citedByLine` is not exported yet (`# fail 1`).

- [ ] **Step 4: Change `generate.mjs`** **Edit** `scripts/catalog/generate.mjs`.

   Edit 1. Replace:

   ```js
   // domains with no authority yet with how many entries each holds, so the gaps are visible (B47).
   // An entry that cites ExtractedFact items also gets an "Evidence of practice" block after its "Who
   // to ask" block, listing what a SourceRepository contained, never as a recommendation (B14). An
   // entry with no such citation gets no block, so its text is unchanged (B22).

   import { generatedMarkers, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
   import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey, compareOrdinal } from "./order.mjs";
   ```

   With:

   ```js
   // domains with no authority yet with how many entries each holds, so the gaps are visible (B47).
   // An entry that cites ExtractedFact items also gets an "Evidence of practice" block after its "Who
   // to ask" block, listing what a SourceRepository contained, never as a recommendation (B14). An
   // entry with no such citation gets no block, so its text is unchanged (B22). The block opens with
   // how many source repositories cite a fact still in force, the same count the SemanticIndex
   // carries (B17, ADR 0016).

   import { generatedMarkers, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
   import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { readableRecords, rollup } from "./evidence.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey, compareOrdinal } from "./order.mjs";
   ```


   Edit 2. Replace:

   ```js
   }

   /**
    * Renders the content of an entry's "Evidence of practice" block: one line for each source that
    * cites an ExtractedFact, in the entry's order (B14).
    * @param {import("./types.mjs").EntryFile} entry
    * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
    *   the entry cites no fact.
    */
   export function renderEvidence(entry) {
     const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
     const facts = sources.filter((source) => source !== null && typeof source === "object" && Object.hasOwn(source, "fact"));
     if (facts.length === 0) return "";
   ```

   With:

   ```js
   }

   /**
    * Renders the content of an entry's "Evidence of practice" block: a line saying how many source
    * repositories cite a fact still in force (B17), then one line for each source that cites an
    * ExtractedFact, in the entry's order (B14).
    * @param {import("./types.mjs").EntryFile} entry
    * @param {import("./types.mjs").RecordFile[]} [records]  From readableRecords; [] when the catalog
    *   holds no ExtractRecord, so every citation counts.
    * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
    *   the entry cites no fact.
    */
   export function renderEvidence(entry, records = []) {
     const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
     const facts = sources.filter((source) => source !== null && typeof source === "object" && Object.hasOwn(source, "fact"));
     if (facts.length === 0) return "";
   ```


   Edit 3. Replace:

   ```js
       const commit = oneLine(source.sourceCommit).slice(0, 7);
       return `- ${oneLine(source.sourceRepository)}: ${where} at ${commit} (fact ${oneLine(source.fact)})`;
     });
     return ["**Evidence of practice**", "", ...lines, "", EVIDENCE_STATEMENT].join("\n");
   }

   /**
   ```

   With:

   ```js
       const commit = oneLine(source.sourceCommit).slice(0, 7);
       return `- ${oneLine(source.sourceRepository)}: ${where} at ${commit} (fact ${oneLine(source.fact)})`;
     });
     return ["**Evidence of practice**", "", citedByLine(rollup(entry, records)), "", ...lines, "", EVIDENCE_STATEMENT].join("\n");
   }

   /**
    * @param {number} count  From rollup: the source repositories citing a fact still in force.
    * @returns {string} The sentence that opens the evidence block's content (B17).
    */
   export function citedByLine(count) {
     if (count === 0) return "Cited by no source repository with a fact in force.";
     return count === 1 ? "Cited by 1 source repository." : `Cited by ${count} source repositories.`;
   }

   /**
   ```


   Edit 4. Replace:

   ```js
    */
   export function generatedFiles(catalog, source) {
     const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
     for (const entry of readableEntries(catalog)) {
       try {
         const withWho = replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog));
         files.set(entry.path, placeEvidence(withWho, renderEvidence(entry)));
       } catch (error) {
         throw new Error(`${entry.path}: ${error.message}`);
       }
   ```

   With:

   ```js
    */
   export function generatedFiles(catalog, source) {
     const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
     const records = readableRecords(catalog);
     for (const entry of readableEntries(catalog)) {
       try {
         const withWho = replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog));
         files.set(entry.path, placeEvidence(withWho, renderEvidence(entry, records)));
       } catch (error) {
         throw new Error(`${entry.path}: ${error.message}`);
       }
   ```

- [ ] **Step 5: Bring the seeded catalog's generated text into step**

   Run `node scripts/catalog.mjs build`. Expected: it prints `Updated catalog/technologies/managed-postgresql.md` and `Generated text: 1 file updated`, and that file's evidence block now opens with `Cited by 1 source repository.` Do not edit that file by hand.

- [ ] **Step 6: Run the tests and see them pass**

   Run `node --test scripts/catalog/evidence-cited-by.test.mjs scripts/catalog/evidence-block.test.mjs`, expecting `# pass 10`, `# fail 0`.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): open the evidence block with the cited-by count"
   git push
   ```

### Task 9: Prove that search ignores records and counts

Two catalogs that differ only in their `ExtractRecord` files and fact citations give the same search results, in the same order, with the same strengths and scores, and search's source mentions neither the count nor the records (B18). Nothing in this feature sets, suggests or orders by `GuidanceStrength` from a count or a nudge. This task adds a test only: search already reads neither, so the test passes as soon as it is written. If it fails, stop and raise it, because something earlier in the build broke B18.

**Files:**

- Test: `scripts/catalog/search-evidence-blind.test.mjs`

**Interfaces:**

Consumes: From Task 7: the index's `citedBySourceRepositories`. From the existing search tests: `fakeIndex`, `searchCatalogFiles` and the fake embedder.

Produces no code: this task adds a test of behaviour the earlier tasks already have.

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/search-evidence-blind.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { recordPath } from "./paths.mjs";
import { searchWith } from "./search.mjs";
import { entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles } from "./test-support.mjs";

const embedder = fakeEmbedder();
const GROUP = "example-org/fare-engine-knowledge";
const REVISION = "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f";
const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const QUERIES = ["stop calls to a failing dependency", "calls to a failing dependency, replaced by event streaming", "who decides on identity providers"];

/**
 * @param {string} fact
 * @param {string} sourceRepository
 * @returns {object} A fact citation of the fare engine group.
 */
function cites(fact, sourceRepository) {
  return { repository: GROUP, path: "content/_repository/storage-01.md", revision: REVISION, fact, sourceRepository, sourceCommit: COMMIT, sourceLocations: [{ path: "src/Cache.cs", lines: [3, 40] }] };
}

/**
 * @returns {Record<string, string>} The search catalog with fact citations on both entries and the
 *   group's ExtractRecord, one of whose cited facts is superseded and one awaiting review.
 */
function withEvidence() {
  const record = {
    schemaVersion: 1, repository: GROUP, revision: REVISION,
    source: { repository: "https://github.com/example-org/fare-engine", commit: COMMIT },
    exportedOn: "2026-01-01",
    facts: [{ id: "F1", topic: "resilience" }, { id: "F2", topic: "integration", superseded: { cause: "removed" } }, { id: "F3", topic: "storage" }],
    reviews: [],
  };
  return {
    ...searchCatalogFiles(),
    [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"], sources: [cites("F1", "https://github.com/example-org/fare-engine"), cites("F1", "https://github.com/example-org/pricing")] },
      POSITIVE_SECTIONS,
    ),
    "catalog/technologies/legacy-esb.md": entryMarkdown(
      { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"], sources: [cites("F2", "https://github.com/example-org/fare-engine")] },
      { Reason: "Replaced by event streaming and out of vendor support." },
    ),
  };
}

/**
 * @param {{results: {record: object, score: number}[], closestDomains: {record: object, score: number}[]}} ranking
 * @returns {object} What a developer sees of a ranking: keys, scores and strengths, in order.
 */
function seen({ results, closestDomains }) {
  const view = ({ record, score }) => ({ key: record.key, score, strength: record.strength ?? null });
  return { results: results.map(view), closestDomains: closestDomains.map(view) };
}

test("B18: two catalogs that differ only in extract records and fact citations give the same results, order and strengths", async () => {
  const plain = await fakeIndex();
  const evidenced = await fakeIndex(withEvidence());
  assert.equal(evidenced.records.find((item) => item.id === "circuit-breaker").citedBySourceRepositories, 2, "the counts are really there");
  assert.equal(evidenced.records.find((item) => item.id === "legacy-esb").citedBySourceRepositories, 0);
  for (const query of QUERIES) {
    assert.deepEqual(seen(await searchWith({ index: evidenced, embedder, query })), seen(await searchWith({ index: plain, embedder, query })), query);
  }
});

test("B18: search reads neither the count nor the extract records", () => {
  const text = readFileSync(new URL("./search.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(text, /citedBySourceRepositories|extractRecords|evidence\.mjs/);
});
```

- [ ] **Step 2: Run the test and see it pass already**

   Run `node --test scripts/catalog/search-evidence-blind.test.mjs`. Expected: `# pass 2`, `# fail 0`. If any test fails, stop and raise it: do not change search to make it pass.

- [ ] **Step 3: Run the tests and see them pass**

   Run `node --test scripts/catalog/search-evidence-blind.test.mjs`, expecting `# pass 2`, `# fail 0`.

- [ ] **Step 4: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 5: Commit and push**

   ```bash
   git add -A
   git commit -m "test(catalog): search ignores extract records and the cited-by count"
   git push
   ```

## Increment handoff

When Task 9 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then post the handoff on feature #60:

```bash
cat > .git/handoff.md <<'END'
Increment 03 (the source repository rollup) is built: B14, B15, B16, B17, B18, B20. Next: increment 04, the skill and the sample (Tasks 10-11).
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop. The next session starts at [04](04-skill-and-sample.md).
