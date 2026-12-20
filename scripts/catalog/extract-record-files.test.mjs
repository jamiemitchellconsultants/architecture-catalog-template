import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyPath, recordPath } from "./paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const RECORD = [
  "schemaVersion: 1",
  'repository: "example-org/fare-engine-knowledge"',
  'revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f"',
  "source:",
  '  repository: "https://github.com/example-org/fare-engine"',
  '  commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"',
  'exportedOn: "2026-12-01"',
  "facts:",
  '  - {id: "F1", topic: "storage"}',
  "reviews: []",
  "",
].join("\n");

test("B1: a file under catalog/evidence/ named <key>.yml is an ExtractRecord, and anything else there is not read", () => {
  assert.deepEqual(classifyPath("catalog/evidence/example-org-fare-engine-knowledge.yml"), { type: "record", key: "example-org-fare-engine-knowledge" });
  assert.deepEqual(classifyPath("catalog/evidence/notes.md"), { type: "unknown" });
  assert.deepEqual(classifyPath("catalog/evidence/deep/x.yml"), { type: "unknown" });
  assert.equal(recordPath("example-org-fare-engine-knowledge"), "catalog/evidence/example-org-fare-engine-knowledge.yml");
});

test("B1: the catalog loads each ExtractRecord, and a catalog with none loads as before", () => {
  const path = recordPath("example-org-fare-engine-knowledge");
  const catalog = catalogFrom({ ...minimalCatalogFiles(), [path]: RECORD });
  assert.equal(catalog.extractRecords.length, 1);
  assert.equal(catalog.extractRecords[0].path, path);
  assert.equal(catalog.extractRecords[0].key, "example-org-fare-engine-knowledge");
  assert.equal(catalog.extractRecords[0].data.facts[0].id, "F1");
  assert.deepEqual(catalog.problems, []);
  assert.deepEqual(catalogFrom(minimalCatalogFiles()).extractRecords, []);
});

test("B11: a record that is not valid YAML, or not a mapping, is reported as a warning and not used", () => {
  const broken = catalogFrom({ ...minimalCatalogFiles(), [recordPath("a")]: "facts: [\n", [recordPath("b")]: "- just a list\n" });
  assert.deepEqual(broken.extractRecords.map((record) => record.data), [null, null]);
  assert.deepEqual(broken.problems, []);
  const { errors, warnings } = validateCatalog({ head: broken });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.map((w) => [w.rule, w.file]), [["extract-records", recordPath("a")], ["extract-records", recordPath("b")]]);
});

test("B11: a file elsewhere in catalog/evidence/ is still out of place", () => {
  const { errors } = validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), "catalog/evidence/notes.md": "# notes\n" }) });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].item, "location");
  assert.match(errors[0].message, /extract records in catalog\/evidence\/, as <key>\.yml/);
});
