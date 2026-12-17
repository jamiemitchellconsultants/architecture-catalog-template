import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { citationYaml, EXTRACT_DIR, extractSummary, factCitation, findFact, parseExtractPage, readExtract, renderExtractPage } from "./extract.mjs";
import { tempDir } from "./test-support.mjs";

/** The extract fixture rendered by confluence-ontology-import's own renderer (ADR 0013). */
const FIXTURE = new URL("./fixtures/extract/v1/", import.meta.url);
const SOURCE = "https://github.com/example-org/fare-engine";
const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";

/** @returns {string} A scratch copy of the fixture folder. */
function copy() {
  const dir = tempDir();
  cpSync(FIXTURE, dir, { recursive: true });
  return dir;
}

test("B1: readExtract reads the manifest and every page, with the SourceRepository and commit", () => {
  const extract = readExtract(copy());
  assert.equal(extract.present, true);
  assert.deepEqual(extract.source, { repository: SOURCE, commit: COMMIT });
  assert.deepEqual(extract.problems, []);
  assert.deepEqual(extract.pages.map((page) => page.path), [
    `${EXTRACT_DIR}/identity-01.md`, `${EXTRACT_DIR}/messaging-01.md`, `${EXTRACT_DIR}/storage-01.md`,
  ]);
  assert.deepEqual(extractSummary(extract).pages, [
    { path: `${EXTRACT_DIR}/identity-01.md`, topic: "identity", inForce: 0, superseded: 0, gap: true },
    { path: `${EXTRACT_DIR}/messaging-01.md`, topic: "messaging", inForce: 1, superseded: 0, gap: false },
    { path: `${EXTRACT_DIR}/storage-01.md`, topic: "storage", inForce: 2, superseded: 2, gap: false },
  ]);
});

test("B2: a folder with no extract reads as absent, with nothing refused", () => {
  assert.deepEqual(readExtract(tempDir()), { present: false, source: null, pages: [], problems: [] });
  assert.equal(extractSummary(readExtract(tempDir())), null);
});

test("B3: a page records which facts are superseded, with their cause, reason and replacements", () => {
  const { fact } = findFact(readExtract(copy()), "F2");
  assert.deepEqual(fact.superseded, { cause: "corrected", reason: "The cache was replaced by an in-process cache.", replacements: ["F3"] });
  assert.equal(findFact(readExtract(copy()), "F4").fact.superseded.replacements.length, 0);
  assert.equal(findFact(readExtract(copy()), "F3").fact.superseded, null);
});

test("B4: a topic's first page records its knowledge gap and what was examined", () => {
  const identity = readExtract(copy()).pages.find((page) => page.topic === "identity");
  assert.deepEqual(identity.gap, { examined: "src/, infra/ and docs/adr/." });
  assert.deepEqual(identity.facts, []);
});

test("Q2: every fixture page reads back to exactly its own text", () => {
  for (const page of readExtract(copy()).pages) {
    const text = readFileSync(new URL(page.path, FIXTURE), "utf8");
    const { path, ...record } = page;
    assert.equal(renderExtractPage(record), text, path);
  }
});

test("B5, Q2: a page with a line the format does not have, such as a strength, is refused whole, naming the line", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "storage-01.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("- References: not searched\n", "- References: not searched\n- Strength: Preferred\n"));
  const extract = readExtract(dir);
  assert.deepEqual(extract.pages.map((page) => page.topic), ["identity", "messaging"]);
  assert.equal(extract.problems.length, 1);
  assert.equal(extract.problems[0].path, `${EXTRACT_DIR}/storage-01.md`);
  assert.match(extract.problems[0].reason, /^an extract page the toolkit cannot read: line \d+: expected /);
  assert.throws(() => parseExtractPage("---\nrepository: 1\n"), /line 2: expected the field repository/);
});

test("B5: a manifest of a format version the toolkit does not know refuses the whole extract", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "manifest.json");
  writeFileSync(file, readFileSync(file, "utf8").replace('"schemaVersion": 1', '"schemaVersion": 2'));
  const extract = readExtract(dir);
  assert.equal(extract.present, true);
  assert.equal(extract.source, null);
  assert.deepEqual(extract.pages, []);
  assert.deepEqual(extract.problems.map((problem) => problem.path), [
    `${EXTRACT_DIR}/identity-01.md`, `${EXTRACT_DIR}/manifest.json`, `${EXTRACT_DIR}/messaging-01.md`, `${EXTRACT_DIR}/storage-01.md`,
  ]);
  assert.match(extract.problems[0].reason, /schemaVersion is 2; this toolkit reads only 1/);
});

test("B5: a manifest with an unknown field, such as a rating, refuses the whole extract", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "manifest.json");
  writeFileSync(file, readFileSync(file, "utf8").replace('"nextFact": 6,', '"nextFact": 6,\n  "rating": "Preferred",'));
  assert.match(readExtract(dir).problems[0].reason, /unknown field rating/);
});

test("B6: a page whose header names another commit than the manifest is refused", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "messaging-01.md");
  writeFileSync(file, readFileSync(file, "utf8").replaceAll(COMMIT, "f".repeat(40)));
  const extract = readExtract(dir);
  assert.deepEqual(extract.pages.map((page) => page.topic), ["identity", "storage"]);
  assert.match(extract.problems[0].reason, /but the extract's manifest names https:\/\/github.com\/example-org\/fare-engine at 07e5c3a1/);
});

test("B9, Q3: factCitation and citationYaml give a fact's whole citation, the same every time", () => {
  const extract = readExtract(copy());
  const { page, fact } = findFact(extract, "F3");
  const citation = factCitation({ repository: "example-org/fare-engine-knowledge", revision: "a".repeat(40), page, fact });
  assert.deepEqual(citation, {
    repository: "example-org/fare-engine-knowledge",
    path: `${EXTRACT_DIR}/storage-01.md`,
    revision: "a".repeat(40),
    fact: "F3",
    sourceRepository: SOURCE,
    sourceCommit: COMMIT,
    sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }],
  });
  const yaml = citationYaml(citation);
  assert.equal(yaml, [
    '- repository: "example-org/fare-engine-knowledge"',
    `  path: "${EXTRACT_DIR}/storage-01.md"`,
    `  revision: "${"a".repeat(40)}"`,
    '  fact: "F3"',
    `  sourceRepository: "${SOURCE}"`,
    `  sourceCommit: "${COMMIT}"`,
    "  sourceLocations:",
    '    - path: "src/FareRules/Cache.cs"',
    "      lines: [3, 40]",
    '    - path: "src/FareRules/CacheOptions.cs"',
    "      lines: [1, 12]",
    "",
  ].join("\n"));
  assert.equal(citationYaml(citation), yaml);
});

test("findFact returns null for a fact no page holds", () => {
  assert.equal(findFact(readExtract(copy()), "F99"), null);
});
