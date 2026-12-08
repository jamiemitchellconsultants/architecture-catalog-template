import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BYTES } from "./contract.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { buildIndex } from "./index-builder.mjs";
import { buildSnapshot, renderSnapshot, SnapshotLimitError } from "./snapshot.mjs";
import { catalogFrom, domainMarkdown, entryMarkdown, minimalCatalogFiles, searchCatalogFiles, TEST_REVISION } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CONTRACT_ENTRY_FIELDS = ["id", "title", "summary", "kind", "strength", "link", "applicability", "concerns", "alternatives", "domain", "agentConsiderations", "sources"];
const CONTRACT_TOP_FIELDS = ["contractVersion", "name", "revision", "contact", "vocabulary", "entries"];

/**
 * @param {Record<string, string|null>} files
 * @param {{embedders?: object[], generatedAt?: string}} [options]
 * @returns {Promise<object>} The index at TEST_REVISION.
 */
function indexOf(files, { embedders = [], generatedAt = "2026-12-07T09:00:00.000Z" } = {}) {
  return buildIndex({ catalog: catalogFrom(files), revision: TEST_REVISION, repository: REPOSITORY, generatedAt, embedders });
}

/** @returns {Record<string, string>} The search catalog plus aws-batch, tagged batch, as B16 sets out. */
function withAwsBatch() {
  return {
    ...searchCatalogFiles(),
    "catalog/technologies/aws-batch.md": entryMarkdown(
      {
        id: "aws-batch",
        kind: "TechnologyChoice",
        title: "AWS Batch",
        strength: "Preferred",
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: "batch" }],
      },
      { Description: "Runs batch jobs on managed compute. It scales to the queue.", "Agent considerations": "- Size job queues per workload." },
    ),
  };
}

test("B2: the header describes the catalog, at the full revision, with nothing the contract does not define", async () => {
  const files = {
    ...minimalCatalogFiles(),
    "catalog/catalog.yml": "name: Architecture catalog\ncontactRoute: Raise an issue in the architecture-catalog repository\n",
  };
  const snapshot = buildSnapshot(await indexOf(files));
  assert.equal(snapshot.contractVersion, "1.0.0");
  assert.equal(snapshot.name, "Architecture catalog");
  assert.equal(snapshot.revision, TEST_REVISION);
  assert.equal(snapshot.revision.length, 40);
  assert.equal(snapshot.contact, "Raise an issue in the architecture-catalog repository");
  assert.equal(JSON.stringify(snapshot.vocabulary), JSON.stringify({ "workload-type": ["online", "batch"] }));
  assert.deepEqual(Object.keys(snapshot), CONTRACT_TOP_FIELDS);
  assert.doesNotMatch(JSON.stringify(snapshot), /vector|generatedAt/);
});

test("B2: a catalog with no contact route of its own has no contact field", async () => {
  const snapshot = buildSnapshot(await indexOf({ ...minimalCatalogFiles(), "catalog/catalog.yml": "name: Architecture catalog\n" }));
  assert.ok(!Object.hasOwn(snapshot, "contact"));
});

test("B4: every vocabulary dimension reaches the snapshot, keyed by name, values in file order, and nothing else", async () => {
  const files = {
    ...minimalCatalogFiles(),
    "catalog/applicability-vocabulary.yml":
      "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n  hosting:\n    description: Where it runs.\n    values:\n      - on-premises\n      - aws\n",
  };
  const snapshot = buildSnapshot(await indexOf(files));
  assert.equal(JSON.stringify(snapshot.vocabulary), JSON.stringify({ "workload-type": ["online", "batch"], hosting: ["on-premises", "aws"] }));
});

test("B15: exactly one entry per entry record, sorted by id, and none for a domain", async () => {
  const index = await indexOf(withAwsBatch());
  const snapshot = buildSnapshot(index);
  const entryIds = index.records.filter((r) => r.type === "entry").map((r) => r.id);
  assert.deepEqual(snapshot.entries.map((e) => e.id), ["aws-batch", "circuit-breaker", "legacy-esb"]);
  assert.equal(snapshot.entries.length, entryIds.length);
  assert.ok(!snapshot.entries.some((e) => ["integration", "identity-and-access"].includes(e.id)));
});

test("B15: a catalog with no entries gives an empty entries list", async () => {
  const files = minimalCatalogFiles();
  delete files["catalog/patterns/circuit-breaker.md"];
  delete files["catalog/technologies/legacy-esb.md"];
  assert.deepEqual(buildSnapshot(await indexOf(files)).entries, []);
});

test("B16, B5: required fields map from the index record", async () => {
  const index = await indexOf(withAwsBatch());
  const snapshot = buildSnapshot(index);
  const record = (id) => index.records.find((r) => r.key === `entry:${id}`);
  const aws = snapshot.entries.find((e) => e.id === "aws-batch");
  assert.equal(aws.title, "AWS Batch");
  assert.equal(aws.kind, "technology");
  assert.equal(aws.strength, "preferred");
  assert.equal(aws.summary, record("aws-batch").summary);
  assert.equal(aws.link, record("aws-batch").link);
  assert.deepEqual(aws.applicability, ["workload-type:batch"]);
  const breaker = snapshot.entries.find((e) => e.id === "circuit-breaker");
  assert.equal(breaker.kind, "pattern");
  assert.deepEqual(breaker.applicability, []);
  assert.equal(snapshot.revision, index.catalogRevision);
});

test("B11: an entry written before this feature, with no field added, has every field the contract requires", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  for (const entry of snapshot.entries) {
    for (const field of ["id", "title", "summary", "kind", "strength", "link", "applicability"]) {
      assert.ok(Object.hasOwn(entry, field), `${entry.id} has ${field}`);
    }
    assert.ok(entry.summary.length > 0 && entry.title.length > 0);
    assert.match(entry.link, /^https:\/\/github\.com\//);
  }
});

test("Q1: fields are written in one fixed order", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  for (const entry of snapshot.entries) {
    const keys = Object.keys(entry);
    assert.deepEqual(keys, CONTRACT_ENTRY_FIELDS.filter((field) => keys.includes(field)));
  }
});

test("Q1: two builds from the same revision are byte-identical, whatever the build time and the vectors", async () => {
  const first = renderSnapshot(await indexOf(withAwsBatch())).text;
  const second = renderSnapshot(await indexOf(withAwsBatch(), { embedders: [fakeEmbedder()], generatedAt: "2027-01-01T00:00:00.000Z" })).text;
  assert.equal(first, second);
  assert.ok(first.endsWith("}\n"));
  assert.equal(first, `${JSON.stringify(JSON.parse(first), null, 2)}\n`);
});

test("Q3: more than 1,000 entries is refused, naming the limit and the size", () => {
  const records = Array.from({ length: 1001 }, (_, n) => ({
    type: "entry",
    id: `entry-${String(n).padStart(4, "0")}`,
    kind: "ArchitecturePattern",
    title: "T",
    strength: "Preferred",
    summary: "S.",
    link: "https://github.com/o/r/blob/x/y.md",
    domains: [],
    applicability: [],
    agentConsiderations: [],
    alternatives: [],
    sources: [],
  }));
  const index = { catalogRevision: TEST_REVISION, catalog: { name: "C", contactRoute: "", vocabulary: {} }, records };
  assert.throws(() => renderSnapshot(index), (error) => error instanceof SnapshotLimitError && /1001 entries/.test(error.message) && /limit of 1000/.test(error.message));
  index.records.pop();
  assert.equal(renderSnapshot(index).snapshot.entries.length, 1000);
});

test("Q3: more than 5 MB is refused, naming the limit and the size", () => {
  const record = { type: "entry", id: "big", kind: "TechnologyChoice", title: "Big", strength: "Permitted", summary: "x".repeat(MAX_BYTES), link: "https://github.com/o/r/blob/x/y.md", domains: [], applicability: [], agentConsiderations: [], alternatives: [], sources: [] };
  const index = { catalogRevision: TEST_REVISION, catalog: { name: "C", contactRoute: "", vocabulary: {} }, records: [record] };
  assert.throws(() => renderSnapshot(index), (error) => error instanceof SnapshotLimitError && /bytes, over the CatalogContract's limit of 5242880 bytes/.test(error.message));
});

/**
 * Collects every string and number in a value, keys excluded.
 * @param {unknown} value
 * @param {Set<string>} into
 * @returns {Set<string>}
 */
function leaves(value, into = new Set()) {
  if (Array.isArray(value)) for (const item of value) leaves(item, into);
  else if (value !== null && typeof value === "object") for (const item of Object.values(value)) leaves(item, into);
  else if (value !== undefined && value !== null) into.add(String(value));
  return into;
}

/**
 * Collects every key used anywhere in a value.
 * @param {unknown} value
 * @param {Set<string>} into
 * @returns {Set<string>}
 */
function keysOf(value, into = new Set()) {
  if (Array.isArray(value)) for (const item of value) keysOf(item, into);
  else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      keysOf(item, into);
    }
  }
  return into;
}

/**
 * Q4, read in the wider sense the owner set on issue #54: every snapshot value is a value the index
 * holds at the same revision, or one of the mappings the behaviours define.
 * @param {object} index
 * @param {object} snapshot
 * @returns {void}
 */
function assertNothingLeaks(index, snapshot) {
  const held = leaves(index);
  const mappings = new Set(["1.0.0", "pattern", "technology", "required", "preferred", "permitted", "discouraged", "prohibited"]);
  for (const record of index.records) for (const tag of record.applicability ?? []) mappings.add(`${tag.dimension}:${tag.value}`);
  for (const value of leaves(snapshot)) assert.ok(held.has(value) || mappings.has(value), `the snapshot value ${JSON.stringify(value)} is not in the index`);
  const vocabularyKeys = Object.keys(index.catalog.vocabulary ?? {});
  const sourceKeys = [...keysOf(index.records.flatMap((r) => r.sources ?? []))];
  const allowed = new Set([...CONTRACT_TOP_FIELDS, ...CONTRACT_ENTRY_FIELDS, "name", "authority", "contact", ...vocabularyKeys, ...sourceKeys]);
  for (const key of keysOf(snapshot)) assert.ok(allowed.has(key), `the snapshot field ${key} is not a contract field`);
}

test("Q4: nothing new leaks into the snapshot", async () => {
  const index = await indexOf(withAwsBatch(), { embedders: [fakeEmbedder()] });
  assertNothingLeaks(index, buildSnapshot(index));
});

test("Q4: the leak check catches a value the index does not hold", async () => {
  const index = await indexOf(withAwsBatch());
  const snapshot = buildSnapshot(index);
  snapshot.entries[0].title = "Invented";
  assert.throws(() => assertNothingLeaks(index, snapshot), /Invented/);
});

/**
 * @returns {Record<string, string>} The search catalog with concerns on both domains, and an entry
 *   in identity-and-access then integration.
 */
function withConcerns() {
  const files = withAwsBatch();
  files["catalog/domains/identity-and-access.md"] = domainMarkdown({
    id: "identity-and-access",
    name: "Identity and access",
    description: "Identity providers, single sign-on and authorisation.",
    authority: "Identity design authority",
    contactRoute: "#identity-design-authority on Slack",
    concerns: ["identity", "access"],
  });
  files["catalog/domains/integration.md"] = domainMarkdown({
    id: "integration",
    name: "Integration",
    description: "How applications exchange data and events.",
    concerns: ["integration", "access"],
  });
  files["catalog/patterns/token-exchange.md"] = entryMarkdown(
    { id: "token-exchange", kind: "ArchitecturePattern", title: "Token exchange", strength: "Permitted", domains: ["identity-and-access", "integration"] },
    { Description: "Swaps one token for another at a trust boundary.", "Agent considerations": "- Exchange at the edge." },
  );
  return files;
}

test("B13: an entry inherits every concern of each of its domains, in domain order, each once", async () => {
  const index = await indexOf(withConcerns());
  assert.deepEqual(index.records.find((r) => r.key === "domain:identity-and-access").concerns, ["identity", "access"], "the fixture's concerns reached the index");
  const snapshot = buildSnapshot(index);
  assert.deepEqual(snapshot.entries.find((e) => e.id === "token-exchange").concerns, ["identity", "access", "integration"]);
  assert.deepEqual(snapshot.entries.find((e) => e.id === "circuit-breaker").concerns, ["integration", "access"]);
});

test("B13: an entry whose domains list no concerns has no concerns field", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  for (const entry of snapshot.entries) assert.ok(!Object.hasOwn(entry, "concerns"), entry.id);
});

test("Q4, Q1: concerns leak nothing and keep the field order", async () => {
  const index = await indexOf(withConcerns(), { embedders: [fakeEmbedder()] });
  const snapshot = buildSnapshot(index);
  assertNothingLeaks(index, snapshot);
  for (const entry of snapshot.entries) {
    const keys = Object.keys(entry);
    assert.deepEqual(keys, CONTRACT_ENTRY_FIELDS.filter((field) => keys.includes(field)));
  }
});

test("B18: the owning domain is the first listed, with its authority and contact route", async () => {
  const snapshot = buildSnapshot(await indexOf(withConcerns()));
  assert.equal(
    JSON.stringify(snapshot.entries.find((e) => e.id === "token-exchange").domain),
    JSON.stringify({ name: "Identity and access", authority: "Identity design authority", contact: "#identity-design-authority on Slack" }),
  );
});

test("B18, U11: a first domain with no authority yet has its name, no authority, and the catalog's contact route", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  assert.equal(JSON.stringify(snapshot.entries.find((e) => e.id === "circuit-breaker").domain), JSON.stringify({ name: "Integration", contact: "Raise an issue in the catalog repository" }));
});

test("B18: with no contact route anywhere, the domain has its name only", async () => {
  const files = { ...withAwsBatch(), "catalog/catalog.yml": "name: Architecture catalog\n" };
  const snapshot = buildSnapshot(await indexOf(files));
  assert.deepEqual(snapshot.entries.find((e) => e.id === "circuit-breaker").domain, { name: "Integration" });
});

/** @returns {Record<string, string>} B19's fixture: plain-ftp and the entry that replaces it. */
function withAlternatives() {
  return {
    ...withConcerns(),
    "catalog/technologies/plain-ftp.md": entryMarkdown(
      { id: "plain-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Sends credentials and data in clear text." },
    ),
    "catalog/technologies/managed-file-transfer.md": entryMarkdown(
      {
        id: "managed-file-transfer",
        kind: "TechnologyChoice",
        title: "Managed file transfer",
        strength: "Preferred",
        domains: ["integration"],
        sources: [
          { title: "Secure file transfer guidance", url: "https://example.org/sft" },
          { title: "SFTP explained", url: "https://example.org/sftp" },
        ],
      },
      {
        Description: "Moves files between organisations over encrypted channels.",
        "Agent considerations": "- Use SFTP or HTTPS, never FTP.\n- Rotate partner keys yearly.\n- Log every transfer.",
        "Alternative to": "- [Plain FTP](plain-ftp.md)",
      },
    ),
  };
}

test("B19: alternatives are the ids the index record lists", async () => {
  const index = await indexOf(withAlternatives());
  assert.deepEqual(index.records.find((r) => r.key === "entry:plain-ftp").alternatives, [{ id: "managed-file-transfer", strength: "Preferred" }]);
  const snapshot = buildSnapshot(index);
  assert.deepEqual(snapshot.entries.find((e) => e.id === "plain-ftp").alternatives, ["managed-file-transfer"]);
});

test("B19: agent considerations in order, and sources exactly as the index record gives them", async () => {
  const index = await indexOf(withAlternatives());
  const entry = buildSnapshot(index).entries.find((e) => e.id === "managed-file-transfer");
  assert.deepEqual(entry.agentConsiderations, ["Use SFTP or HTTPS, never FTP.", "Rotate partner keys yearly.", "Log every transfer."]);
  assert.deepEqual(entry.sources, index.records.find((r) => r.key === "entry:managed-file-transfer").sources);
  assert.equal(entry.sources.length, 2);
});

test("B19: no alternatives, considerations or sources means no field, never an empty list", async () => {
  const entry = buildSnapshot(await indexOf(withAlternatives())).entries.find((e) => e.id === "plain-ftp");
  for (const field of ["agentConsiderations", "sources"]) assert.ok(!Object.hasOwn(entry, field), field);
  const breaker = buildSnapshot(await indexOf(withAlternatives())).entries.find((e) => e.id === "circuit-breaker");
  for (const field of ["alternatives", "sources"]) assert.ok(!Object.hasOwn(breaker, field), field);
});

test("B20: no status, sunset or relationship field, nor any other index field", async () => {
  const snapshot = buildSnapshot(await indexOf(withAlternatives()));
  for (const entry of snapshot.entries) {
    for (const field of ["status", "sunset", "includedChoices", "relatedPatterns", "alternativeTo", "includedBy", "path", "owner", "category", "domains", "key", "type"]) {
      assert.ok(!Object.hasOwn(entry, field), `${entry.id} has no ${field}`);
    }
  }
});

test("Q4, Q1: the complete snapshot leaks nothing, keeps the field order and is reproducible", async () => {
  const index = await indexOf(withAlternatives(), { embedders: [fakeEmbedder()] });
  const snapshot = buildSnapshot(index);
  assertNothingLeaks(index, snapshot);
  for (const entry of snapshot.entries) {
    const keys = Object.keys(entry);
    assert.deepEqual(keys, CONTRACT_ENTRY_FIELDS.filter((field) => keys.includes(field)));
  }
  assert.equal(renderSnapshot(index).text, renderSnapshot(await indexOf(withAlternatives())).text);
});
