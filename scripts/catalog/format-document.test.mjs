import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CONTRACT_REPOSITORY, CONTRACT_VERSION } from "./contract.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const text = () => readFileSync(`${ROOT}docs/semantic-index-format.md`, "utf8");

/** @returns {string} The snapshot section, from its heading to the next level-2 heading. */
function section() {
  const all = text();
  const start = all.indexOf("## The catalog snapshot");
  assert.ok(start >= 0, "the document has a section on the snapshot");
  const end = all.indexOf("\n## ", start + 1);
  return all.slice(start, end < 0 ? undefined : end);
}

test("B10: the format document says the release also carries catalog-snapshot.json", () => {
  assert.match(section(), /also carries `catalog-snapshot\.json`/);
});

test("B10: it names the CatalogContract version the snapshot meets, and where that contract is published", () => {
  const body = section();
  assert.ok(body.includes(`\`CatalogContract\` ${CONTRACT_VERSION}`));
  assert.ok(body.includes(`https://github.com/${CONTRACT_REPOSITORY}/tree/catalog-contract-v${CONTRACT_VERSION}/installer/assets/catalog-contract/${CONTRACT_VERSION}`));
});

test("B10, B5: it says the snapshot and the index name the same CatalogRevision", () => {
  assert.match(section(), /the same `CatalogRevision`/);
});
