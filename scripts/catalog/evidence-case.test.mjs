import { test } from "node:test";
import assert from "node:assert/strict";
import { citationState, evidenceSummary, rollup, usableRecords } from "./evidence.mjs";
import { recordPath } from "./paths.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "./test-support.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const ENGINE = "https://github.com/example-org/fare-engine";
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: ENGINE, commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
  ],
  reviews: [],
};

/**
 * @param {string} fact
 * @param {string} repository  The group repository as the citation writes it.
 * @param {string} sourceRepository  The source repository as the citation writes it.
 * @returns {object} A fact citation.
 */
function cites(fact, repository, sourceRepository) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact, sourceRepository,
    sourceCommit: RECORD.source.commit, sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * @param {object[]} sources  The entry's citations.
 * @returns {import("./types.mjs").Catalog} A catalog with the record and one entry citing the sources.
 */
function catalogCiting(sources) {
  const entry = entryMarkdown(
    { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources },
    { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." },
  );
  return catalogFrom({ ...minimalCatalogFiles(), [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(RECORD), "catalog/technologies/fare-cache.md": entry });
}

test("B14: a citation finds its group's record whatever the case of the repository name", () => {
  const catalog = catalogCiting([cites("F1", "Example-Org/Fare-Engine-Knowledge", ENGINE), cites("F2", "EXAMPLE-ORG/fare-engine-knowledge", ENGINE)]);
  const records = usableRecords(catalog);
  assert.equal(citationState(cites("F2", "Example-Org/Fare-Engine-Knowledge", ENGINE), records).state, "superseded");
  const summary = evidenceSummary(catalog, NOW);
  assert.deepEqual(summary.unrecorded, []);
  assert.deepEqual(summary.awaiting.map((item) => item.facts), [["F3"]]);
  assert.deepEqual(summary.superseded.map((item) => item.fact), ["F2"]);
});

test("B14: source repositories that differ only in case count once", () => {
  const catalog = catalogCiting([cites("F1", GROUP, ENGINE), cites("F3", GROUP, ENGINE.toUpperCase())]);
  assert.equal(rollup(catalog.entries.find((entry) => entry.id === "fare-cache"), usableRecords(catalog)), 1);
});

test("B10: cited group repositories with no record are counted once whatever their case", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/fare-cache.md": entryMarkdown(
      { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources: [cites("F1", "example-org/other", ENGINE), cites("F2", "Example-Org/Other", ENGINE)] },
      { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." },
    ),
  });
  assert.deepEqual(evidenceSummary(catalog, NOW).unrecorded, ["example-org/other"]);
});
