import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { captureIo, fakeRunner, gitRepoWith, searchCatalogFiles } from "./test-support.mjs";
import { TEMPLATE_MARKER } from "../template-state.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CHECK = "4f711add33108434004a6a8fe0068a5b89d6716d";

/**
 * Builds dist/ as the publication's build job does, with no model.
 * @param {ReturnType<typeof gitRepoWith>} repo
 * @param {string} revision
 * @returns {Promise<void>}
 */
async function buildDist(repo, revision) {
  const io = () => captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } }).io;
  assert.equal(await main(["index", "--revision", revision, "--out", "dist/semantic-index.json"], io()), EXIT.OK);
  assert.equal(await main(["snapshot", "--index", "dist/semantic-index.json", "--out", "dist/catalog-snapshot.json"], io()), EXIT.OK);
  assert.equal(await main(["contract-check", "dist/catalog-snapshot.json"], io()), EXIT.OK);
}

test("Q6, B5: the release, the index and the snapshot name the same commit", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  await buildDist(repo, repo.first);
  const index = JSON.parse(readFileSync(join(repo.root, "dist/semantic-index.json"), "utf8"));
  const snapshot = JSON.parse(readFileSync(join(repo.root, "dist/catalog-snapshot.json"), "utf8"));
  let created;
  const upload = "https://uploads.github.com/repos/o/r/releases/7/assets";
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": (args, options) => {
      created = JSON.parse(options.input);
      return { id: 7, tag_name: created.tag_name, upload_url: `${upload}{?name,label}`, assets: [] };
    },
    [`POST ${upload}?name=catalog-snapshot.json`]: "{}",
    [`POST ${upload}?name=semantic-index.json`]: "{}",
  });
  const c = captureIo({ cwd: repo.root, runner });
  assert.equal(await main(["publish", "create", "--revision", repo.first, "--dir", "dist", "--contract-commit", CHECK], c.io), EXIT.OK, c.stderr());
  assert.equal(index.catalogRevision, repo.first);
  assert.equal(snapshot.revision, repo.first);
  assert.equal(created.target_commitish, repo.first);
  assert.equal(created.tag_name, `index-${repo.first.slice(0, 7)}`);
  for (const entry of snapshot.entries) {
    assert.equal(entry.link, index.records.find((record) => record.key === `entry:${entry.id}`).link);
  }
});

test("Q6: a snapshot from another commit is never released", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const second = repo.commit({}, "second");
  await buildDist(repo, repo.first);
  const { runner, calls } = fakeRunner({});
  const c = captureIo({ cwd: repo.root, runner });
  assert.equal(await main(["publish", "create", "--revision", second, "--dir", "dist", "--contract-commit", CHECK], c.io), EXIT.FAILED);
  assert.deepEqual(calls, []);
});

test("B30: an initialised copy's own entry that shares a sample id is not called sample content; a copy not yet initialised says so", async () => {
  const describe = async (files) => {
    const repo = gitRepoWith(files);
    await buildDist(repo, repo.first);
    let body;
    const upload = "https://uploads.github.com/repos/o/r/releases/8/assets";
    const { runner } = fakeRunner({
      "POST repos/{owner}/{repo}/releases": (args, options) => {
        body = JSON.parse(options.input).body;
        return { id: 8, tag_name: "index-x", upload_url: `${upload}{?name,label}`, assets: [] };
      },
      [`POST ${upload}?name=catalog-snapshot.json`]: "{}",
      [`POST ${upload}?name=semantic-index.json`]: "{}",
    });
    const c = captureIo({ cwd: repo.root, runner });
    assert.equal(await main(["publish", "create", "--revision", repo.first, "--dir", "dist", "--contract-commit", CHECK], c.io), EXIT.OK, c.stderr());
    return body;
  };
  assert.doesNotMatch(await describe(searchCatalogFiles()), /Sample content/, "circuit-breaker is the team's own in an initialised copy");
  assert.match(await describe({ ...searchCatalogFiles(), [TEMPLATE_MARKER]: "" }), /Sample content: 1 entry in this release is invented sample content/);
});
