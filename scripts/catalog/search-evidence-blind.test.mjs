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
