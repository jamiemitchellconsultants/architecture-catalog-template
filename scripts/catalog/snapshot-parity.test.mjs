import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { buildIndex } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { gitSource } from "./sources.mjs";
import { captureIo, FAKE_CHECK_COMMIT, fakeContract, gitRepoWith, searchCatalogFiles } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";

test("B9, Q1: the published route, the local route and validate build the same snapshot at one revision", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const env = { GITHUB_REPOSITORY: REPOSITORY };
  const published = await buildIndex({ catalog: loadCatalog(gitSource(repo.first, repo.root)), revision: repo.first, repository: REPOSITORY, embedders: [fakeEmbedder()] });
  writeFileSync(join(repo.root, "full-index.json"), JSON.stringify(published));
  assert.equal(await main(["snapshot", "--index", "full-index.json", "--out", "a.json"], captureIo({ cwd: repo.root, env }).io), EXIT.OK);
  assert.equal(await main(["snapshot", "--revision", repo.first, "--out", "b.json"], captureIo({ cwd: repo.root, env }).io), EXIT.OK);
  const seen = [];
  const base = fakeContract();
  const contract = { calls: base.calls, lsRemote: base.lsRemote, npx: (args, options) => { seen.push(readFileSync(args[3], "utf8")); return base.npx(args, options); } };
  const c = captureIo({ cwd: repo.root, env, contract });
  assert.equal(await main(["validate", "--only", "rules", "--revision", repo.first], c.io), EXIT.OK);
  const a = readFileSync(join(repo.root, "a.json"), "utf8");
  assert.equal(readFileSync(join(repo.root, "b.json"), "utf8"), a);
  assert.equal(seen[0], a);
});

test("B9, ADR 0009: a result names the check commit it came from, so two results compare like for like", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), new RegExp(`^contract check: pencils-down@${FAKE_CHECK_COMMIT} \\(catalog-contract-v1\\)$`, "m"));
});
