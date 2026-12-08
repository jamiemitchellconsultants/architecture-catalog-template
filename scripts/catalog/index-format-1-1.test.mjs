import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATALOG_CONCERNS } from "./contract.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { buildIndex, FORMAT_VERSION, vocabularyRecord } from "./index-builder.mjs";
import { domainConcerns } from "./model.mjs";
import { indexValidator, loadIndexSchema } from "./schema.mjs";
import { searchWith } from "./search.mjs";
import { catalogFrom, domainMarkdown, fakeIndex, searchCatalogFiles, TEST_REVISION } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const VOCABULARY =
  "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n  hosting:\n    values:\n      - aws\n      - on-premises\n";

function filesWithConcerns() {
  return {
    ...searchCatalogFiles(),
    "catalog/applicability-vocabulary.yml": VOCABULARY,
    "catalog/domains/identity-and-access.md": domainMarkdown({
      id: "identity-and-access",
      name: "Identity and access",
      description: "Identity providers, single sign-on and authorisation.",
      authority: "Identity design authority",
      contactRoute: "#identity-design-authority on Slack",
      concerns: ["identity", "access"],
    }),
  };
}

test("U5: the index is format 1.1.0", async () => {
  assert.equal(FORMAT_VERSION, "1.1.0");
  assert.equal((await fakeIndex()).formatVersion, "1.1.0");
});

test("B4, ADR 0007: the index's catalog block carries the whole vocabulary, in file order", async () => {
  const index = await fakeIndex(filesWithConcerns());
  assert.equal(
    JSON.stringify(index.catalog.vocabulary),
    JSON.stringify({
      "workload-type": { description: "The kind of workload.", values: ["online", "batch"] },
      hosting: { values: ["aws", "on-premises"] },
    }),
  );
});

test("vocabularyRecord gives {} for a missing or empty vocabulary", () => {
  assert.deepEqual(vocabularyRecord(null), {});
  assert.deepEqual(vocabularyRecord({}), {});
  assert.deepEqual(vocabularyRecord({ dimensions: { size: { values: [1, "large"] } } }), { size: { values: ["1", "large"] } });
});

test("B13, ADR 0007: every domain record carries its concerns, [] when it lists none", async () => {
  const index = await fakeIndex(filesWithConcerns());
  const domain = (id) => index.records.find((record) => record.key === `domain:${id}`);
  assert.deepEqual(domain("identity-and-access").concerns, ["identity", "access"]);
  assert.deepEqual(domain("integration").concerns, []);
});

test("domainConcerns reads only text items, and nothing for a missing domain", () => {
  const catalog = catalogFrom({
    ...filesWithConcerns(),
    "catalog/domains/integration.md": domainMarkdown({ id: "integration", name: "Integration", description: "Data.", concerns: ["integration", 7] }),
  });
  assert.deepEqual(domainConcerns(catalog.domains.find((d) => d.id === "integration")), ["integration"]);
  assert.deepEqual(domainConcerns(undefined), []);
});

test("B23, Q5: a 1.1.0 index validates against the v1 schema, and so does a 1.0.0 index without the new fields", async () => {
  const index = await fakeIndex(filesWithConcerns());
  assert.deepEqual(indexValidator()(index), []);
  const old = structuredClone(index);
  old.formatVersion = "1.0.0";
  delete old.catalog.vocabulary;
  for (const record of old.records) delete record.concerns;
  assert.deepEqual(indexValidator()(old), []);
});

test("B23: the schema accepts Required and refuses an unknown strength", async () => {
  const index = await fakeIndex(filesWithConcerns());
  index.records.find((record) => record.type === "entry").strength = "Required";
  assert.deepEqual(indexValidator()(index), []);
  index.records.find((record) => record.type === "entry").strength = "Mandatory";
  assert.notDeepEqual(indexValidator()(index), []);
});

test("the schema's concern values are the contract's, and a domain may not list another", async () => {
  const schema = loadIndexSchema();
  assert.deepEqual(schema.$defs.concern.enum, [...CATALOG_CONCERNS]);
  const index = await fakeIndex(filesWithConcerns());
  index.records.find((record) => record.key === "domain:integration").concerns = ["auth"];
  assert.match(indexValidator()(index).join("\n"), /concerns/);
});

test("Q5: the catalog's own search reads a 1.0.0 index as it reads a 1.1.0 one", async () => {
  const index = await fakeIndex(filesWithConcerns());
  const old = structuredClone(index);
  old.formatVersion = "1.0.0";
  delete old.catalog.vocabulary;
  for (const record of old.records) delete record.concerns;
  const keys = async (from) => (await searchWith({ index: from, embedder: fakeEmbedder(), query: "circuit breaker failing dependency" })).results.map((r) => r.record.key);
  assert.deepEqual(await keys(old), await keys(index));
});

test("B23: the format document describes 1.1.0, Required, and readers tolerating unknown strengths", () => {
  const text = readFileSync(`${ROOT}docs/semantic-index-format.md`, "utf8");
  assert.match(text, /`Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`/);
  assert.match(text, /Readers must tolerate a `strength` value they do not know/);
  assert.match(text, /\| `vocabulary` \| object \|/);
  assert.match(text, /\| `concerns` \| list \|/);
  assert.match(text, /"formatVersion": "1\.1\.0"/);
});

test("the built index for a revision still names it", async () => {
  const index = await buildIndex({ catalog: catalogFrom(filesWithConcerns()), revision: TEST_REVISION, repository: "o/r" });
  assert.equal(index.catalogRevision, TEST_REVISION);
});
