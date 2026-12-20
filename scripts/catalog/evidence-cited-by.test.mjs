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
