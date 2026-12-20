import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIndex, checkIndex } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const FACT = {
  repository: "example-org/fare-engine-knowledge",
  path: "content/_repository/storage-01.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  fact: "F3",
  sourceRepository: "https://github.com/example-org/fare-engine",
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
  sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
};

/** @returns {Promise<object>} The index of a catalog whose fare cache entry cites FACT. */
async function indexWithFact() {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    "catalog/technologies/fare-cache.md": entryMarkdown(
      { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources: [FACT] },
      POSITIVE_SECTIONS,
    ),
  });
  return buildIndex({
    catalog: loadCatalog(workingTreeSource(root)),
    revision: "0123456789abcdef0123456789abcdef01234567",
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-17T10:00:00.000Z",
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

test("B13: the snapshot carries the fact citation unchanged in the entry's sources", async () => {
  const snapshot = buildSnapshot(await indexWithFact());
  assert.deepEqual(snapshot.entries.find((entry) => entry.id === "fare-cache").sources, [FACT]);
});
