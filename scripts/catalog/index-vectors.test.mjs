import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { decodeVector } from "./embedders/vectors.mjs";
import { buildIndex, checkIndex, domainPassage, entryPassage } from "./index-builder.mjs";
import { domainMap, entryMap } from "./model.mjs";
import {
  captureIo,
  catalogFrom,
  entryMarkdown,
  fakeIndex,
  gitRepoWith,
  minimalCatalogFiles,
  searchCatalogFiles,
  TEST_REVISION,
} from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("each embedder adds one vector set, with one vector per record and the thresholds from search.yml", async () => {
  const index = await fakeIndex();
  assert.equal(index.vectorSets.length, 1);
  const [set] = index.vectorSets;
  assert.deepEqual(
    { ...set, vectors: undefined },
    {
      id: "fake-test",
      model: "fake-test",
      modelRevision: "none",
      modelSha256: "0".repeat(64),
      dimensions: 64,
      metric: "cosine",
      queryPrefix: "",
      thresholds: { relevance: 0.3, tieMargin: 0.02, duplicate: 0.9 },
      vectors: undefined,
    },
  );
  assert.deepEqual(set.vectors.map((v) => v.key), index.records.map((r) => r.key));
  assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:identity-and-access", "domain:integration"]);
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("each vector is the embedding of its record's passage text", async () => {
  const files = searchCatalogFiles();
  const catalog = catalogFrom(files);
  const index = await fakeIndex(files);
  const embedder = fakeEmbedder();
  const vector = (key) => decodeVector(index.vectorSets[0].vectors.find((v) => v.key === key).vector);
  assert.deepEqual(vector("entry:circuit-breaker"), await embedder.embedQuery(entryPassage(entryMap(catalog).get("circuit-breaker"))));
  assert.deepEqual(vector("domain:integration"), await embedder.embedQuery(domainPassage(domainMap(catalog).get("integration"))));
});

test("an entry's passage holds its title, summary, description, agent considerations and when to use it", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      {
        Description: "Stops calls to a failing dependency. It reopens after a pause.",
        "Agent considerations": "- Wrap each call.\n- One breaker per dependency.",
        "When to use": "Calls to remote services.",
        "When not to use": "In-process calls.",
      },
    ),
  });
  const entries = entryMap(catalog);
  assert.equal(
    entryPassage(entries.get("circuit-breaker")),
    [
      "Circuit breaker",
      "Stops calls to a failing dependency.",
      "Stops calls to a failing dependency. It reopens after a pause.",
      "Wrap each call.",
      "One breaker per dependency.",
      "Calls to remote services.",
    ].join("\n"),
  );
  assert.equal(
    entryPassage(entries.get("legacy-esb")),
    ["Legacy ESB", "Replaced by event streaming and out of vendor support.", "Replaced by event streaming and out of vendor support."].join("\n"),
  );
});

test("B42: a domain's passage names who decides for it", () => {
  const domain = domainMap(catalogFrom(searchCatalogFiles())).get("identity-and-access");
  assert.equal(
    domainPassage(domain),
    "Identity and access\nIdentity providers, single sign-on and authorisation.\nWho decides Identity and access",
  );
});

test("an embedder with no thresholds in catalog/search.yml is refused", async () => {
  await assert.rejects(
    buildIndex({ catalog: catalogFrom(minimalCatalogFiles()), revision: TEST_REVISION, repository: "o/r", embedders: [fakeEmbedder()] }),
    /^Error: catalog\/search\.yml has no thresholds for fake-test$/,
  );
});

test("the index subcommand adds a vector set for each --embedder", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: "o/r" } });
  assert.equal(await main(["index", "--embedder", "fake-test"], c.io), EXIT.OK);
  assert.equal(c.stdout(), `Wrote dist/semantic-index.json: 2 entries and 2 domains at revision ${repo.first}, with vector set fake-test.\n`);
  const written = JSON.parse(readFileSync(join(repo.root, "dist/semantic-index.json"), "utf8"));
  assert.deepEqual(written.vectorSets.map((set) => set.id), ["fake-test"]);

  const unknown = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: "o/r" } });
  assert.equal(await main(["index", "--embedder", "no-such-model"], unknown.io), EXIT.ERROR);
  assert.match(unknown.stderr(), /unknown embedder "no-such-model"/);
});

test("the repository's search settings hold the model's thresholds", () => {
  const settings = parse(readFileSync(`${ROOT}catalog/search.yml`, "utf8"));
  assert.deepEqual(settings, {
    embedders: { "bge-small-en-v1.5-q8": { relevanceThreshold: 0.55, tieMargin: 0.02, duplicateThreshold: 0.9 } },
  });
});
