import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { applyTieMargin, searchWith } from "./search.mjs";
import { entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles } from "./test-support.mjs";

/**
 * @param {string} key
 * @param {string|null} strength  null for a domain.
 * @param {number} score
 * @returns {import("./search.mjs").ScoredRecord}
 */
function scored(key, strength, score) {
  return { record: strength ? { type: "entry", key, strength } : { type: "domain", key }, score };
}

const keys = (list) => list.map(({ record }) => record.key);

test("B23: of two entries closer than the tie margin, the Preferred one is listed first", () => {
  const results = [scored("entry:permitted", "Permitted", 0.71), scored("entry:preferred", "Preferred", 0.7)];
  assert.deepEqual(keys(applyTieMargin(results, 0.02)), ["entry:preferred", "entry:permitted"]);
});

test("B23: entries further apart than the tie margin keep the order of their scores", () => {
  const results = [scored("entry:permitted", "Permitted", 0.75), scored("entry:preferred", "Preferred", 0.5)];
  assert.deepEqual(keys(applyTieMargin(results, 0.02)), ["entry:permitted", "entry:preferred"]);
  assert.deepEqual(keys(applyTieMargin(results, 0.25)), ["entry:permitted", "entry:preferred"], "a difference equal to the margin is not less than it");
});

test("B23: within a tie, results are ordered by strength, domains after entries, then by score", () => {
  const results = [
    scored("domain:integration", null, 0.8),
    scored("entry:prohibited", "Prohibited", 0.795),
    scored("entry:permitted-a", "Permitted", 0.79),
    scored("entry:preferred", "Preferred", 0.785),
    scored("entry:permitted-b", "Permitted", 0.783),
    scored("entry:discouraged", "Discouraged", 0.6),
  ];
  assert.deepEqual(keys(applyTieMargin(results, 0.02)), [
    "entry:preferred",
    "entry:permitted-a",
    "entry:permitted-b",
    "entry:prohibited",
    "domain:integration",
    "entry:discouraged",
  ]);
  assert.deepEqual(keys(applyTieMargin(results, 0)), keys(results), "with no margin, scores alone decide");
});

test("B23: search applies the tie margin its vector set carries from catalog/search.yml", async () => {
  const index = await fakeIndex({
    ...searchCatalogFiles(),
    "catalog/patterns/fail-fast.md": entryMarkdown(
      { id: "fail-fast", kind: "ArchitecturePattern", title: "Fail fast", strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, Description: "Stop calls to a failing dependency at once." },
    ),
  });
  const query = "stop calls to a failing dependency";
  const [set] = index.vectorSets;
  set.thresholds.tieMargin = 0;
  const { results } = await searchWith({ index, embedder: fakeEmbedder(), query });
  assert.deepEqual(keys(results).slice(0, 2), ["entry:fail-fast", "entry:circuit-breaker"]);
  const gap = results[0].score - results[1].score;
  assert.ok(gap > 0);

  set.thresholds.tieMargin = gap + 0.01;
  assert.deepEqual(keys((await searchWith({ index, embedder: fakeEmbedder(), query })).results).slice(0, 2), ["entry:circuit-breaker", "entry:fail-fast"]);
  set.thresholds.tieMargin = gap / 2;
  assert.deepEqual(keys((await searchWith({ index, embedder: fakeEmbedder(), query })).results).slice(0, 2), ["entry:fail-fast", "entry:circuit-breaker"]);
});
