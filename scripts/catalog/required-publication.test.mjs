import { test } from "node:test";
import assert from "node:assert/strict";
import { checkIndex } from "./index-builder.mjs";
import { STRENGTHS } from "./model.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles } from "./test-support.mjs";

/** @returns {Record<string, string>} The search catalog with one entry at each strength. */
function oneOfEach() {
  const files = searchCatalogFiles();
  for (const strength of STRENGTHS) {
    const id = `at-${strength.toLowerCase()}`;
    const sections = ["Required", "Preferred", "Permitted"].includes(strength) ? POSITIVE_SECTIONS : { Reason: "Kept for reference." };
    files[`catalog/technologies/${id}.md`] = entryMarkdown({ id, kind: "TechnologyChoice", title: `At ${strength}`, strength, domains: ["integration"] }, sections);
  }
  return files;
}

test("B23: a Required entry reaches the index as Required, at format 1.1.0, and the index matches its schema", async () => {
  const index = await fakeIndex(oneOfEach());
  assert.equal(index.formatVersion, "1.1.0");
  assert.equal(index.records.find((r) => r.key === "entry:at-required").strength, "Required");
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("B17: each strength maps one to one onto the contract's lower-case scale", async () => {
  const snapshot = buildSnapshot(await fakeIndex(oneOfEach()));
  const strengthOf = (id) => snapshot.entries.find((e) => e.id === id).strength;
  assert.equal(strengthOf("at-required"), "required");
  assert.equal(strengthOf("at-preferred"), "preferred");
  assert.equal(strengthOf("at-permitted"), "permitted");
  assert.equal(strengthOf("at-discouraged"), "discouraged");
  assert.equal(strengthOf("at-prohibited"), "prohibited");
  const contractScale = ["required", "preferred", "permitted", "discouraged", "prohibited"];
  for (const entry of snapshot.entries) assert.ok(contractScale.includes(entry.strength), entry.id);
});
