import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { buildIndex, checkIndex, summarise } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { gitSource } from "./sources.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, writeFiles } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";

function threeConsiderations() {
  const files = minimalCatalogFiles();
  files["catalog/patterns/circuit-breaker.md"] = entryMarkdown(
    { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
    {
      Description: "Stops calls to a failing dependency. It reopens after a pause.",
      "Agent considerations": "- Wrap each call.\n- One breaker per dependency.\n- Expose breaker state as a metric.",
    },
  );
  return files;
}

async function indexAt(repo, revision) {
  return buildIndex({
    catalog: loadCatalog(gitSource(revision, repo.root)),
    revision,
    repository: REPOSITORY,
    generatedAt: "2026-12-05T10:00:00.000Z",
  });
}

test("B12: the index names its revision and holds one record for every entry and every domain at it", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const index = await indexAt(repo, repo.first);
  assert.equal(index.catalogRevision, repo.first);
  assert.equal(index.formatVersion, "1.1.0");
  assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:integration"]);
  assert.deepEqual(index.vectorSets, []);
  assert.equal(index.catalog.contactRoute, "Raise an issue in the catalog repository");
});

test("B2, B12: content that is not committed at the revision is not in its index", async () => {
  const repo = gitRepoWith(threeConsiderations());
  writeFiles(repo.root, {
    "catalog/technologies/draft.md": entryMarkdown(
      { id: "draft", kind: "TechnologyChoice", title: "Draft", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Not merged." },
    ),
  });
  const index = await indexAt(repo, repo.first);
  assert.ok(!index.records.some((r) => r.id === "draft"));
});

test("B50: agent considerations are separate items in the entry's record", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const record = (await indexAt(repo, repo.first)).records.find((r) => r.key === "entry:circuit-breaker");
  assert.deepEqual(record.agentConsiderations, ["Wrap each call.", "One breaker per dependency.", "Expose breaker state as a metric."]);
});

test("entry records carry summary, link at the revision and their domain", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const index = await indexAt(repo, repo.first);
  const entry = index.records.find((r) => r.key === "entry:circuit-breaker");
  assert.equal(entry.summary, "Stops calls to a failing dependency.");
  assert.equal(entry.link, `https://github.com/${REPOSITORY}/blob/${repo.first}/catalog/patterns/circuit-breaker.md`);
  assert.deepEqual(entry.domains, [{ id: "integration", name: "Integration", authority: null, contactRoute: null }]);
  const prohibited = index.records.find((r) => r.key === "entry:legacy-esb");
  assert.equal(prohibited.summary, "Replaced by event streaming and out of vendor support.");
  const domain = index.records.find((r) => r.key === "domain:integration");
  assert.equal(domain.entryCount, 2);
});

test("B19: a built index matches its schema and passes its checks", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const index = await indexAt(repo, repo.first);
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("Q6: a record whose file does not exist at the revision fails the check", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const index = await indexAt(repo, repo.first);
  const problems = checkIndex(index, { pathExists: (path) => !path.endsWith("legacy-esb.md") });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /entry:legacy-esb/);
});

test("summarise keeps the first sentence and at most 200 characters", () => {
  assert.equal(summarise("One.  Two."), "One.");
  assert.equal(summarise("No full stop"), "No full stop");
  assert.equal(summarise("x".repeat(300)).length, 200);
});

test("the index subcommand writes the index for a revision", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["index", "--revision", "HEAD", "--out", "dist/semantic-index.json"], c.io), EXIT.OK);
  const written = JSON.parse(readFileSync(join(repo.root, "dist/semantic-index.json"), "utf8"));
  assert.equal(written.catalogRevision, repo.first);
  assert.match(c.stdout(), /2 entries and 1 domain/);
});

test("the index subcommand refuses a catalog that does not validate and writes nothing", async () => {
  const files = threeConsiderations();
  files["catalog/technologies/legacy-esb.md"] = entryMarkdown(
    { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] },
  );
  const repo = gitRepoWith(files);
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["index", "--repository", REPOSITORY], c.io), EXIT.FAILED);
  assert.match(c.stderr(), /does not validate/);
  assert.ok(!existsSync(join(repo.root, "dist/semantic-index.json")));
});

test("the index subcommand needs a repository", async () => {
  const repo = gitRepoWith(threeConsiderations());
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["index"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--repository/);
});
