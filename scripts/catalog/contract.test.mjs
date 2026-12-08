import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATALOG_CONCERNS, CHECK_BIN, CONTRACT_REPOSITORY, CONTRACT_TAG, CONTRACT_VERSION, MAX_BYTES, MAX_ENTRIES } from "./contract.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("U1, U17: the snapshot meets contract 1.0.0, checked at the contract's major tag", () => {
  assert.equal(CONTRACT_VERSION, "1.0.0");
  assert.equal(CONTRACT_REPOSITORY, "jamiemitchellconsultants/pencils-down");
  assert.equal(CONTRACT_TAG, "catalog-contract-v1");
  assert.equal(CHECK_BIN, "pencils-down-catalog-check");
});

test("Q3: the contract's limits are 1,000 entries and 5 MB", () => {
  assert.equal(MAX_ENTRIES, 1000);
  assert.equal(MAX_BYTES, 5 * 1024 * 1024);
});

test("the CatalogConcern values are the contract's twelve, frozen, as the ontology lists them", () => {
  assert.ok(Object.isFrozen(CATALOG_CONCERNS));
  const ontology = readFileSync(`${ROOT}docs/ontology.ttl`, "utf8");
  const listed = [...ontology.matchAll(/^:CatalogConcern_([a-z]+) a :CatalogConcern ;$/gm)].map((match) => match[1]);
  assert.deepEqual([...CATALOG_CONCERNS], listed);
  assert.deepEqual([...CATALOG_CONCERNS], ["identity", "storage", "messaging", "scheduling", "integration", "mobile", "access", "scaling", "availability", "backup", "security", "other"]);
});
