import { test } from "node:test";
import assert from "node:assert/strict";
import { evidenceSettings } from "../evidence.mjs";
import { evidenceLine } from "../notice.mjs";
import { recordPath } from "../paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { nudgeFindings } from "./evidence-review.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-11-01",
  facts: Array.from({ length: 12 }, (_, i) => ({ id: `F${i + 1}`, topic: "system" })),
  reviews: [],
};

/**
 * @param {string|null} evidence  The evidence section's lines for catalog/catalog.yml, or null for none.
 * @param {object} [record]  The record's content.
 * @returns {import("../types.mjs").Catalog} The minimal catalog with the record and settings.
 */
function catalogWith(evidence, record = RECORD) {
  const files = minimalCatalogFiles();
  if (evidence !== null) files["catalog/catalog.yml"] = `${files["catalog/catalog.yml"].trimEnd()}\nevidence:\n${evidence}\n`;
  files[recordPath("example-org-fare-engine-knowledge")] = JSON.stringify(record);
  return catalogFrom(files);
}

test("B22: without settings, an extract is old after 90 days and a warning lists ten ids", () => {
  assert.deepEqual(evidenceSettings({}), { oldAfterDays: 90, listedFactIds: 10, problems: [] });
  const findings = nudgeFindings(catalogWith(null), NOW);
  assert.deepEqual(findings.map((f) => f.item), ["facts"]);
  assert.match(findings[0].message, /F10 and 2 more\. .* evidence\.listedFactIds in catalog\/catalog\.yml sets how many ids are listed, and 0 lists them all$/);
});

test("B22: evidence.oldAfterDays sets the age, and the warning names the setting", () => {
  const findings = nudgeFindings(catalogWith("  oldAfterDays: 30"), NOW).filter((f) => f.item === "exportedOn");
  assert.equal(findings.length, 1);
  assert.match(findings[0].message, /49 days ago, more than 30\. .*; evidence\.oldAfterDays in catalog\/catalog\.yml sets this age, and 0 turns this warning off$/);
  assert.match(evidenceLine(catalogWith("  oldAfterDays: 30"), NOW), /1 group repository whose extract last changed more than 30 days ago/);
});

test("B22: evidence.oldAfterDays 0 turns the old-extract warning off, and the notice leaves that count out", () => {
  const head = catalogWith("  oldAfterDays: 0", { ...RECORD, exportedOn: "2020-01-01" });
  assert.deepEqual(nudgeFindings(head, NOW).map((f) => f.item), ["facts"]);
  assert.doesNotMatch(evidenceLine(head, NOW), /extract last changed/);
});

test("B22: evidence.listedFactIds sets how many ids a warning lists, and 0 lists them all", () => {
  assert.match(nudgeFindings(catalogWith("  listedFactIds: 3"), NOW)[0].message, /: F1, F2, F3 and 9 more\. /);
  const all = nudgeFindings(catalogWith("  listedFactIds: 0"), NOW)[0].message;
  assert.match(all, /: F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12\. /);
  assert.doesNotMatch(all, /evidence\.listedFactIds/);
});

test("B22: a value that is not a whole number of 0 or more warns and uses the default; it never fails a check", () => {
  assert.deepEqual(evidenceSettings({ evidence: { oldAfterDays: -1, listedFactIds: "many", colour: "red" } }), {
    oldAfterDays: 90,
    listedFactIds: 10,
    problems: [
      { item: "evidence.oldAfterDays", message: "expected a whole number of days, 0 or more; found -1, so the default of 90 is used" },
      { item: "evidence.listedFactIds", message: 'expected a whole number of ids, 0 or more; found "many", so the default of 10 is used' },
      { item: "evidence.colour", message: "evidence holds only oldAfterDays and listedFactIds, so this setting is ignored" },
    ],
  });
  assert.deepEqual(evidenceSettings({ evidence: "yes" }).problems, [{ item: "evidence", message: 'expected oldAfterDays and listedFactIds; found "yes", so the defaults are used' }]);
  const { errors, warnings } = validateCatalog({ head: catalogWith("  oldAfterDays: soon"), now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.filter((w) => w.file === "catalog/catalog.yml").map((w) => [w.rule, w.item]), [["extract-records", "evidence.oldAfterDays"]]);
});
