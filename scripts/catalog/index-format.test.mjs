import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { indexValidator, loadIndexSchema } from "./schema.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const REVISION = "0123456789abcdef0123456789abcdef01234567";

function sampleIndex() {
  return {
    formatVersion: "1.0.0",
    catalogRevision: REVISION,
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-05T10:00:00.000Z",
    catalog: { name: "Architecture catalog", contactRoute: "Raise an issue" },
    records: [
      {
        type: "entry",
        key: "entry:circuit-breaker",
        id: "circuit-breaker",
        kind: "ArchitecturePattern",
        title: "Circuit breaker",
        strength: "Preferred",
        summary: "Stops calls to a failing dependency.",
        path: "catalog/patterns/circuit-breaker.md",
        link: `https://github.com/example-org/architecture-catalog/blob/${REVISION}/catalog/patterns/circuit-breaker.md`,
        domains: [{ id: "integration", name: "Integration", authority: null, contactRoute: null }],
        owner: null,
        applicability: [{ dimension: "workload-type", value: "online" }],
        category: null,
        agentConsiderations: ["Wrap each outbound call in a breaker."],
        includedChoices: [],
        relatedPatterns: [],
        alternativeTo: [],
        includedBy: [],
        alternatives: [],
        sources: [{ title: "Circuit Breaker pattern", url: "https://learn.microsoft.com/" }],
      },
      {
        type: "domain",
        key: "domain:integration",
        id: "integration",
        name: "Integration",
        description: "How applications exchange data.",
        authority: null,
        contactRoute: null,
        lastConfirmed: null,
        entryCount: 1,
        path: "catalog/domains/integration.md",
        link: `https://github.com/example-org/architecture-catalog/blob/${REVISION}/catalog/domains/integration.md`,
      },
    ],
    vectorSets: [
      {
        id: "bge-small-en-v1.5-q8",
        model: "Xenova/bge-small-en-v1.5",
        modelRevision: "abc",
        modelSha256: "0".repeat(64),
        dimensions: 2,
        metric: "cosine",
        queryPrefix: "Represent this sentence for searching relevant passages: ",
        thresholds: { relevance: 0.55, tieMargin: 0.02, duplicate: 0.9 },
        vectors: [
          { key: "entry:circuit-breaker", vector: "AACAPwAAAAA=" },
          { key: "domain:integration", vector: "AAAAAAAAgD8=" },
        ],
      },
    ],
  };
}

test("B19: a well-formed index matches the schema", () => {
  assert.deepEqual(indexValidator()(sampleIndex()), []);
});

test("B19: an index that does not state its CatalogRevision fails the schema", () => {
  const index = sampleIndex();
  delete index.catalogRevision;
  assert.ok(indexValidator()(index).some((message) => message.includes("catalogRevision")));
});

test("B19: a record with a strength outside GuidanceStrength fails the schema", () => {
  const index = sampleIndex();
  index.records[0].strength = "Great";
  assert.ok(indexValidator()(index).length > 0);
});

test("B19: format version 2 is not version 1", () => {
  const index = sampleIndex();
  index.formatVersion = "2.0.0";
  assert.ok(indexValidator()(index).length > 0);
});

test("B19: readers may meet fields added in a later minor version", () => {
  const index = sampleIndex();
  index.records[0].addedLater = "ignored by older readers";
  assert.deepEqual(indexValidator()(index), []);
});

test("B19: the format description documents every field the schema defines", () => {
  const doc = readFileSync(`${ROOT}docs/semantic-index-format.md`, "utf8");
  const schema = loadIndexSchema();
  const names = new Set([
    ...Object.keys(schema.properties),
    ...Object.keys(schema.$defs.entryRecord.properties),
    ...Object.keys(schema.$defs.domainRecord.properties),
    ...Object.keys(schema.$defs.vectorSet.properties),
    ...Object.keys(schema.$defs.vectorSet.properties.thresholds.properties),
    ...Object.keys(schema.$defs.sourceCitation.properties),
  ]);
  for (const name of names) assert.ok(doc.includes(`| \`${name}\` |`), `docs/semantic-index-format.md describes ${name}`);
});
