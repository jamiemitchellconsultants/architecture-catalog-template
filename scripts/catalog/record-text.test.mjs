import { test } from "node:test";
import assert from "node:assert/strict";
import { parse as parseYaml } from "yaml";
import { renderRecord } from "./evidence.mjs";
import { parseRecordText } from "./record-text.mjs";

const BASE = {
  schemaVersion: 1,
  repository: "example-org/fare-engine-knowledge",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3", "F4"] } },
    { id: "F3", topic: "messaging", superseded: { cause: "path-left", replacedBy: [] } },
  ],
  reviews: [{ fact: "F1", reason: "Says \"cache\", and a back\\slash: no entry rests on it.", reviewer: "octo-maintainer", date: "2026-12-15" }],
};

test("Q5: a record in import-record's layout reads exactly as the YAML parser reads it", () => {
  const records = [
    BASE,
    { ...BASE, division: { repository: "example-org/travel-division-ontology", commit: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" } },
    { ...BASE, facts: [], reviews: [] },
    { ...BASE, repository: "/tmp/a path/with spaces", reviews: [] },
  ];
  for (const record of records) {
    const text = renderRecord(record);
    assert.deepEqual(parseRecordText(text), parseYaml(text));
  }
});

test("Q5: any other text falls back to the YAML parser, so a hand-edited record reads as YAML says", () => {
  const blockStyle = renderRecord(BASE).replace('  - {id: "F1", topic: "storage"}', '  - id: F1\n    topic: storage');
  assert.deepEqual(parseRecordText(blockStyle), parseYaml(blockStyle));
  const json = JSON.stringify(BASE);
  assert.deepEqual(parseRecordText(json), BASE);
  const extraField = `${renderRecord(BASE)}notes: kept\n`;
  assert.deepEqual(parseRecordText(extraField), parseYaml(extraField));
});

test("Q5: text that is not valid YAML still raises the YAML parser's error", () => {
  assert.throws(() => parseRecordText("facts: [\n"), (error) => error.message === (() => { try { parseYaml("facts: [\n"); } catch (yamlError) { return yamlError.message; } return ""; })());
});
