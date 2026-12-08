import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { linkRepository, originRepository } from "../git.mjs";
import { captureIo, entryMarkdown, gitRepoWith, gitRepoWithOrigin, searchCatalogFiles } from "../test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";

test("B9, Q1: a snapshot from a built index and one from the revision are byte-identical", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const io = () => captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["index", "--revision", "HEAD", "--out", "dist/semantic-index.json"], io().io), EXIT.OK);
  const fromIndex = io();
  assert.equal(await main(["snapshot", "--index", "dist/semantic-index.json", "--out", "dist/a.json"], fromIndex.io), EXIT.OK);
  const fromRevision = io();
  assert.equal(await main(["snapshot", "--revision", "HEAD", "--out", "dist/b.json"], fromRevision.io), EXIT.OK);
  const a = readFileSync(join(repo.root, "dist/a.json"));
  assert.ok(a.equals(readFileSync(join(repo.root, "dist/b.json"))));
  const sha = createHash("sha256").update(a).digest("hex");
  assert.equal(fromIndex.stdout(), `Wrote dist/a.json: 2 entries at revision ${repo.first}, sha256 ${sha}.\n`);
  assert.equal(fromRevision.stdout(), `Wrote dist/b.json: 2 entries at revision ${repo.first}, sha256 ${sha}.\n`);
});

test("the default output is dist/catalog-snapshot.json", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["snapshot", "--revision", "HEAD"], c.io), EXIT.OK);
  assert.equal(JSON.parse(readFileSync(join(repo.root, "dist/catalog-snapshot.json"), "utf8")).revision, repo.first);
});

test("a catalog that does not validate at the revision gives no snapshot", async () => {
  const files = searchCatalogFiles();
  files["catalog/technologies/legacy-esb.md"] = entryMarkdown({ id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] });
  const repo = gitRepoWith(files);
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["snapshot", "--revision", "HEAD"], c.io), EXIT.FAILED);
  assert.match(c.stderr(), /does not validate, so no snapshot was built/);
  assert.ok(!existsSync(join(repo.root, "dist/catalog-snapshot.json")));
});

test("exactly one of --index and --revision is given", async () => {
  const neither = captureIo();
  assert.equal(await main(["snapshot"], neither.io), EXIT.ERROR);
  assert.match(neither.stderr(), /give --index <file> or --revision <ref>/);
  const both = captureIo();
  assert.equal(await main(["snapshot", "--index", "x.json", "--revision", "HEAD"], both.io), EXIT.ERROR);
  assert.match(both.stderr(), /not both/);
});

test("links name --repository, then GITHUB_REPOSITORY, then the GitHub origin, then local/catalog", () => {
  const repo = gitRepoWith(searchCatalogFiles());
  assert.deepEqual(linkRepository({ given: "a/b", env: { GITHUB_REPOSITORY: "c/d" }, cwd: repo.root }), { repository: "a/b", from: "option" });
  assert.deepEqual(linkRepository({ env: { GITHUB_REPOSITORY: "c/d" }, cwd: repo.root }), { repository: "c/d", from: "environment" });
  assert.deepEqual(linkRepository({ env: {}, cwd: repo.root }), { repository: "local/catalog", from: "none" });
});

test("originRepository reads owner/name from a GitHub origin in https or ssh form, and nothing else", () => {
  const repo = gitRepoWithOrigin(searchCatalogFiles());
  assert.equal(originRepository(repo.root), null, "a local bare clone is not on GitHub");
  for (const url of ["https://github.com/example-org/architecture-catalog.git", "git@github.com:example-org/architecture-catalog.git", "https://github.com/example-org/architecture-catalog"]) {
    repo.run("remote", "set-url", "origin", url);
    assert.equal(originRepository(repo.root), REPOSITORY, url);
  }
  assert.deepEqual(linkRepository({ env: {}, cwd: repo.root }), { repository: REPOSITORY, from: "origin" });
});
