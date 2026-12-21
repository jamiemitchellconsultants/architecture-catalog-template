import { test } from "node:test";
import assert from "node:assert/strict";
import { groupName, usableRecords } from "../evidence.mjs";
import { recordPath } from "../paths.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "../test-support.mjs";
import { nudgeFindings } from "./evidence-review.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const DIVISION = { repository: "example-org/travel-division-ontology", commit: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" };
const NOW = new Date("2026-12-20T09:00:00Z");

/**
 * @param {object|undefined} division  The record's division, or undefined for none.
 * @returns {import("../types.mjs").Catalog} A catalog whose group record has a fact awaiting review,
 *   a superseded fact one entry cites, and an extract that last changed long ago.
 */
function catalogWith(division) {
  const record = {
    schemaVersion: 1, repository: GROUP, revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
    source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
    exportedOn: "2026-06-01",
    ...(division === undefined ? {} : { division }),
    facts: [{ id: "F1", topic: "system" }, { id: "F2", topic: "system", superseded: { cause: "removed", replacedBy: [] } }],
    reviews: [],
  };
  const citation = { repository: GROUP, path: "content/_repository/system-01.md", revision: record.revision, fact: "F2", sourceRepository: record.source.repository, sourceCommit: record.source.commit, sourceLocations: [{ path: "deploy/app.yaml", lines: [1, 9] }] };
  return catalogFrom({
    ...minimalCatalogFiles(),
    [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record),
    "catalog/technologies/fare-cache.md": entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources: [citation] }, { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." }),
  });
}

test("B9: every nudge warning for a group whose record names its division names the division and its commit", () => {
  const findings = nudgeFindings(catalogWith(DIVISION), NOW);
  assert.equal(findings.length, 3, "awaiting, superseded and old");
  for (const finding of findings) assert.match(finding.message, /example-org\/fare-engine-knowledge \(via example-org\/travel-division-ontology at a1b2c3d\)/);
});

test("B9: a group whose record names no division is named as before", () => {
  const findings = nudgeFindings(catalogWith(undefined), NOW);
  assert.equal(findings.length, 3);
  for (const finding of findings) assert.doesNotMatch(finding.message, /\(via /);
  assert.equal(groupName(usableRecords(catalogWith(undefined))[0]), GROUP);
});
