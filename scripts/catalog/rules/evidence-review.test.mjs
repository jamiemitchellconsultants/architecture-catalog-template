import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { evidenceSummary, OLD_AFTER_DAYS } from "../evidence.mjs";
import { recordPath } from "../paths.mjs";
import { captureIo, catalogFrom, entryMarkdown, gitRepoWith, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { evidenceReviewRule, nudgeFindings } from "./evidence-review.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const RECORD_FILE = recordPath("example-org-fare-engine-knowledge");
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
    { id: "F4", topic: "storage", superseded: { cause: "path-left", replacedBy: [] } },
    { id: "F5", topic: "messaging" },
  ],
  reviews: [],
};

/**
 * @param {string} fact
 * @param {string} [repository]
 * @returns {object} A citation of a fact of the group.
 */
function cites(fact, repository = GROUP) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact,
    sourceRepository: "https://github.com/example-org/fare-engine", sourceCommit: RECORD.source.commit,
    sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * @param {string} id
 * @param {object[]} sources
 * @returns {string} A Permitted technology choice citing the sources.
 */
function entry(id, sources) {
  return entryMarkdown({ id, kind: "TechnologyChoice", title: id, strength: "Permitted", domains: ["integration"], sources }, { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." });
}

/**
 * @param {object} record  The record's content, or null for none.
 * @param {Record<string, string>} [files]  More catalog files.
 * @returns {import("../types.mjs").Catalog}
 */
function catalog(record, files = {}) {
  return catalogFrom({ ...minimalCatalogFiles(), ...(record === null ? {} : { [RECORD_FILE]: JSON.stringify(record) }), ...files });
}

test("B3: facts in force that no entry cites and no FactReview covers give one warning for the group, listing them", () => {
  const head = catalog({ ...RECORD, reviews: [{ fact: "F5", reason: "A test harness.", reviewer: "a-maintainer", date: "2026-12-20" }] }, {
    "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F3")]),
  });
  assert.deepEqual(nudgeFindings(head, NOW).map(({ severity, file, item, message }) => ({ severity, file, item, message })), [{
    severity: "warning",
    file: RECORD_FILE,
    item: "facts",
    message: `1 fact of ${GROUP} in force is cited by no entry and has no FactReview: F1. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none`,
  }]);
});

test("B3, Q3: however many facts await review, the group gets one warning listing the first ten", () => {
  const facts = Array.from({ length: 25 }, (_, i) => ({ id: `F${i + 1}`, topic: "system" }));
  const [warning, ...rest] = nudgeFindings(catalog({ ...RECORD, facts }), NOW);
  assert.deepEqual(rest, []);
  assert.match(warning.message, /^25 facts of .* are cited by no entry and have no FactReview: F1, F2, F3, F4, F5, F6, F7, F8, F9, F10 and 15 more\. /);
});

test("B4: an entry citing a fact its record shows superseded gets one warning naming the cause and the replacement", () => {
  const head = catalog(RECORD, {
    "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F2"), cites("F2"), cites("F4"), cites("F1"), cites("F3"), cites("F5")]),
  });
  assert.deepEqual(nudgeFindings(head, NOW).map(({ file, item, message }) => ({ file, item, message })), [
    { file: "catalog/technologies/fare-cache.md", item: "sources", message: `cites F2 of ${GROUP}, which its ExtractRecord shows superseded (corrected), replaced by F3. Run import-compare against the group to see the change and choose what to cite` },
    { file: "catalog/technologies/fare-cache.md", item: "sources", message: `cites F4 of ${GROUP}, which its ExtractRecord shows superseded (path-left), with nothing replacing it. Run import-compare against the group to see the change and choose what to cite` },
  ]);
});

test("B5: an extract that last changed more than 90 days ago gives one warning for the group, with the date and the age", () => {
  const head = catalog({ ...RECORD, exportedOn: "2026-09-01" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) });
  assert.deepEqual(nudgeFindings(head, NOW).map(({ item, message }) => ({ item, message })), [
    { item: "exportedOn", message: `the extract of ${GROUP} last changed on 2026-09-01, 110 days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again; evidence.oldAfterDays in catalog/catalog.yml sets this age, and 0 turns this warning off` },
  ]);
  assert.deepEqual(nudgeFindings(catalog({ ...RECORD, exportedOn: "2026-09-21" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) }), NOW), []);
});

test("B3, B4: citations of a group with no record raise nothing, and only count as unrecorded", () => {
  const head = catalog(null, { "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F2", "example-org/other-group")]) });
  assert.deepEqual(nudgeFindings(head, NOW), []);
  assert.deepEqual(evidenceSummary(head, NOW).unrecorded, ["example-org/other-group"]);
});

test("B12: the nudge is warnings only, so a catalog whose only findings are nudges has no errors", () => {
  const head = catalog({ ...RECORD, exportedOn: "2026-01-01" }, { "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F2")]) });
  const findings = evidenceReviewRule.check({ head, base: null, changes: [], now: NOW, initialising: false });
  assert.equal(findings.length, 3);
  assert.ok(findings.every((item) => item.severity === "warning"));
  const result = validateCatalog({ head, now: NOW });
  assert.deepEqual(result.errors, []);
  assert.equal(result.warnings.filter((item) => item.rule === "evidence-review").length, 3);
});

test("B12, B13: validate prints the nudges as warning annotations and still succeeds", async () => {
  const repo = gitRepoWith({ ...minimalCatalogFiles(), [RECORD_FILE]: JSON.stringify({ ...RECORD, exportedOn: "2020-01-01" }) });
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  const c = captureIo({ cwd: repo.root });
  const code = await main(["validate", "--only", "rules", "--format", "github"], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), new RegExp(`::warning file=${RECORD_FILE.replace(/\./g, "\\.")},title=facts::.*cited by no entry`));
  assert.match(c.stdout(), /::warning file=.*,title=exportedOn::.*last changed on 2020-01-01/);
});
