import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCatalog } from "../model.mjs";
import { recordPath } from "../paths.mjs";
import { workingTreeSource } from "../sources.mjs";
import { minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";

/**
 * @param {number} groups  How many ExtractRecord files to add.
 * @param {number} facts   How many facts each one holds.
 * @returns {Record<string, string>} The minimal catalog with that many records.
 */
function catalogFiles(groups, facts) {
  const files = minimalCatalogFiles();
  for (let group = 0; group < groups; group += 1) {
    const repository = `example-org/group-${String(group).padStart(3, "0")}-knowledge`;
    const lines = [
      "schemaVersion: 1",
      `repository: "${repository}"`,
      'revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f"',
      "source:",
      `  repository: "https://github.com/example-org/service-${group}"`,
      '  commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"',
      'exportedOn: "2026-12-01"',
      "facts:",
      ...Array.from({ length: facts }, (_, index) => `  - {id: "F${index + 1}", topic: "system"}`),
      "reviews: []",
      "",
    ];
    files[recordPath(`example-org-group-${String(group).padStart(3, "0")}-knowledge`)] = lines.join("\n");
  }
  return files;
}

/**
 * @param {Record<string, string>} files
 * @returns {number} Milliseconds to load the catalog from disk and run every validation rule over
 *   it, not counting the time to write the files.
 */
function timeValidation(files) {
  const root = tempDir();
  writeFiles(root, files);
  const started = performance.now();
  const head = loadCatalog(workingTreeSource(root));
  validateCatalog({ head, now: new Date("2026-12-20T00:00:00Z") });
  return performance.now() - started;
}

test("Q5: 100 extract records of 1,000 facts each add at most two seconds to validation", () => {
  const without = timeValidation(catalogFiles(0, 0));
  const withRecords = timeValidation(catalogFiles(100, 1000));
  assert.ok(withRecords - without <= 2000, `the records added ${Math.round(withRecords - without)} ms`);
});
