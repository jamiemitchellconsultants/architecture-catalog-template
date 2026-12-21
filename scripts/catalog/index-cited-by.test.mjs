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

test("B14: source repositories are compared without regard to case, and otherwise as the citations write them", async () => {
  const index = await indexWith([cites("F1", ENGINE), cites("F3", `${ENGINE}/`)]);
  assert.equal(recordOf(index, "fare-cache").citedBySourceRepositories, 2);
  const cased = await indexWith([cites("F1", ENGINE), cites("F3", ENGINE.toUpperCase())]);
  assert.equal(recordOf(cased, "fare-cache").citedBySourceRepositories, 1);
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
