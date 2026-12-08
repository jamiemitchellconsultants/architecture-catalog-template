// B14 and B42 as written, with the real model against a built index. Skipped unless
// CATALOG_MODEL_DIR names a folder that model-fetch has filled and CATALOG_INDEX names an index
// built with --embedder bge-small-en-v1.5-q8. The publish-index workflow sets both, so a release
// is never made from an index that fails them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadEmbedder } from "./embedders/index.mjs";
import { searchWith } from "./search.mjs";

const MODEL_DIR = process.env.CATALOG_MODEL_DIR;
const INDEX = process.env.CATALOG_INDEX;
const skip = MODEL_DIR && INDEX ? false : "set CATALOG_MODEL_DIR and CATALOG_INDEX to run the real-model search";

/**
 * Searches the built index with the real model.
 * @param {string} query
 * @returns {Promise<import("./search.mjs").Ranking>}
 */
async function search(query) {
  const index = JSON.parse(readFileSync(INDEX, "utf8"));
  const embedder = await loadEmbedder("bge-small-en-v1.5-q8", { modelDir: MODEL_DIR });
  return searchWith({ index, embedder, query, limit: 5 });
}

test("B14: the circuit breaker is among the first five results for the developer's own words", { skip }, async () => {
  const { results } = await search("stop one slow downstream service from taking my whole app down");
  const found = results.find(({ record }) => record.key === "entry:circuit-breaker");
  assert.ok(found, results.map(({ record, score }) => `${record.key} ${score.toFixed(3)}`).join("\n"));
  assert.equal(found.record.title, "Circuit breaker");
});

test("B42: the identity and access domain is among the first five results, shown as a domain", { skip }, async () => {
  const { results } = await search("who decides whether we can use a new identity provider");
  const found = results.find(({ record }) => record.key === "domain:identity-and-access");
  assert.ok(found, results.map(({ record, score }) => `${record.key} ${score.toFixed(3)}`).join("\n"));
  assert.equal(found.record.type, "domain");
});
