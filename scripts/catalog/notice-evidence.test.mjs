import { test } from "node:test";
import assert from "node:assert/strict";
import { buildNotice, evidenceLine, NOTICE_MARKER } from "./notice.mjs";
import { recordPath } from "./paths.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "./test-support.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-08-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
  ],
  reviews: [],
};

/**
 * @param {string} repository
 * @param {string} fact
 * @returns {object} A fact citation.
 */
function cites(repository, fact) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact,
    sourceRepository: "https://github.com/example-org/fare-engine", sourceCommit: RECORD.source.commit,
    sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * @param {object[]} sources
 * @param {object|null} record
 * @returns {import("./types.mjs").Catalog}
 */
function catalog(sources, record = RECORD) {
  return catalogFrom({
    ...minimalCatalogFiles(),
    ...(record === null ? {} : { [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record) }),
    "catalog/technologies/fare-cache.md": entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Discouraged", domains: ["integration"], sources }, { Reason: "Use the shared cache." }),
  });
}

test("B6, B10: the evidence line counts facts awaiting review, superseded citations, old extracts and unrecorded groups", () => {
  const head = catalog([cites(GROUP, "F2"), cites("example-org/other-group", "F9")]);
  assert.equal(evidenceLine(head, NOW), "**Evidence awaiting review.** 2 facts awaiting review, 1 citation of a superseded fact, 1 group repository whose extract last changed more than 90 days ago, 1 cited group repository with no extract record. The catalog-check warnings name each one, and recording a group with import-record lets the catalog nudge about it. None of this blocks the merge.");
});

test("B6: a pull request with nothing else to notice still gets the evidence line, and only it", () => {
  const head = catalog([cites(GROUP, "F2")]);
  const notice = buildNotice({ head, changes: [{ status: "M", path: "catalog/catalog.yml" }], now: NOW });
  assert.equal(notice, [NOTICE_MARKER, evidenceLine(head, NOW), ""].join("\n"));
});

test("B6: the evidence line comes after the other blocks, which are unchanged", () => {
  const head = catalog([cites(GROUP, "F2")]);
  const notice = buildNotice({ head, changes: [{ status: "A", path: "catalog/technologies/fare-cache.md" }], now: NOW });
  const line = evidenceLine(head, NOW);
  assert.ok(notice.endsWith(`\n\n${line}\n`));
  const before = notice.slice(0, -`\n${line}\n`.length);
  assert.match(before, /^<!-- catalog-reviewer-notice -->\n\*\*Publication of group repository material\.\*\* /);
  assert.doesNotMatch(before, /Evidence awaiting review/);
});

test("B6: with nothing awaiting review, the line is left out and the notice is as before", () => {
  const head = catalog([cites(GROUP, "F1"), cites(GROUP, "F3")], { ...RECORD, exportedOn: "2026-12-01" });
  assert.equal(evidenceLine(head, NOW), null);
  assert.equal(buildNotice({ head, changes: [{ status: "M", path: "catalog/catalog.yml" }], now: NOW }), null);
});
