import { test } from "node:test";
import assert from "node:assert/strict";
import { usableRecords } from "../evidence.mjs";
import { recordPath } from "../paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { extractRecordsRule } from "./extract-records.mjs";

const GOOD = {
  schemaVersion: 1,
  repository: "example-org/fare-engine-knowledge",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [{ id: "F1", topic: "storage" }],
  reviews: [],
};

/**
 * @param {Record<string, string>} records  Record file contents by key.
 * @returns {import("../types.mjs").Catalog} The minimal catalog with those records.
 */
function catalogWith(records) {
  const files = minimalCatalogFiles();
  for (const [key, text] of Object.entries(records)) files[recordPath(key)] = text;
  return catalogFrom(files);
}

test("B11: no record ever fails validation; every problem is a warning naming the file and field", () => {
  const head = catalogWith({
    "example-org-fare-engine-knowledge": JSON.stringify({ ...GOOD, strength: "Preferred", exportedOn: "someday" }),
    broken: "facts: [\n",
    list: "- just a list\n",
  });
  const { errors, warnings } = validateCatalog({ head });
  assert.deepEqual(errors, []);
  assert.deepEqual(
    warnings.filter((w) => w.rule === "extract-records").map((w) => [w.file, w.item]),
    [
      [recordPath("broken"), "file"],
      [recordPath("example-org-fare-engine-knowledge"), "exportedOn"],
      [recordPath("example-org-fare-engine-knowledge"), "strength"],
      [recordPath("list"), "file"],
    ],
  );
  assert.ok(extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false }).every((f) => f.severity === "warning"));
});

test("B11: a record with an unknown field or a bad item is still used; only the item at fault is skipped", () => {
  const data = { ...GOOD, notes: "kept by hand", facts: [{ id: "F1", topic: "storage" }, { id: "12", topic: "storage" }] };
  const head = catalogWith({ "example-org-fare-engine-knowledge": JSON.stringify(data) });
  assert.deepEqual(usableRecords(head).map((r) => r.key), ["example-org-fare-engine-knowledge"]);
});

test("B11: an unreadable record, another schemaVersion, no repository, or two records for one repository are left out of every count, and the warning says so", () => {
  const head = catalogWith({
    broken: "facts: [\n",
    "v2": JSON.stringify({ ...GOOD, schemaVersion: 2, repository: "example-org/v2" }),
    nameless: JSON.stringify({ ...GOOD, repository: undefined }),
    "example-org-twin": JSON.stringify({ ...GOOD, repository: "example-org/twin" }),
    "example-org-twin-again": JSON.stringify({ ...GOOD, repository: "Example-Org/Twin" }),
    "example-org-fare-engine-knowledge": JSON.stringify(GOOD),
  });
  assert.deepEqual(usableRecords(head).map((r) => r.key), ["example-org-fare-engine-knowledge"]);
  const messages = extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false });
  for (const key of ["broken", "v2", "nameless", "example-org-twin", "example-org-twin-again"]) {
    assert.ok(messages.some((f) => f.file === recordPath(key) && /left out of every count/.test(f.message)), key);
  }
  assert.ok(!messages.some((f) => f.file === recordPath("example-org-fare-engine-knowledge")));
});

test("B23: a hand-written record in any YAML layout, with a review that gives no reason or reviewer, raises nothing", () => {
  const text = [
    "# Written by hand.",
    "schemaVersion: 1",
    "repository: example-org/fare-engine-knowledge",
    "revision: 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
    "source:",
    "  repository: https://github.com/example-org/fare-engine",
    "  commit: 07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
    "exportedOn: '2026-12-01'",
    "facts:",
    "  - id: F1",
    "    topic: storage",
    "  - id: F2",
    "    topic: storage",
    "    superseded: {cause: corrected, replacedBy: [F3]}",
    "  - {id: F3, topic: storage}",
    "reviews:",
    "  - {fact: F1, date: '2026-12-20'}",
    "  - {fact: F2, reviewer: A Maintainer, date: '2026-12-20'}",
    "",
  ].join("\n");
  const head = catalogWith({ "example-org-fare-engine-knowledge": text });
  assert.deepEqual(extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false }), []);
  assert.equal(usableRecords(head).length, 1);
});
