import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { captureIo, entryMarkdown, extractFiles, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const BRANCH = "catalog/import-fare-engine";

/**
 * A catalog clone with its generated text in step, a fetch of a group repository holding the v1
 * extract, and a draft citing F5.
 * @returns {Promise<{repo: ReturnType<typeof gitRepoWithOrigin>, dir: string}>}
 */
async function drafted() {
  const group = gitRepoWith(extractFiles("v1"));
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  const { dir } = fetchRepository({ repository: group.root, cwd: repo.root, tmpRoot: tempDir("catalog-tmp-") });
  writeFiles(repo.root, {
    "catalog/technologies/fare-events.md": entryMarkdown(
      {
        id: "fare-events", kind: "TechnologyChoice", title: "Fare change events", strength: "Permitted", domains: ["integration"],
        sources: [{
          repository: group.root, path: "content/_repository/messaging-01.md", revision: group.first, fact: "F5",
          sourceRepository: "https://github.com/example-org/fare-engine", sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
          sourceLocations: [{ path: "docs/adr/0003-publish-fare-changes.md", lines: [1, 30] }],
        }],
      },
      { Description: "Publishes fare changes as events.", "Agent considerations": "- Publish one event per fare change." },
    ),
  });
  return { repo, dir };
}

test("B2: propose --fetched --no-record leaves the extract record as it is and says so", async () => {
  const { repo, dir } = await drafted();
  const c = captureIo({ cwd: repo.root });
  const code = await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--fetched", dir, "--no-record", "--dry-run"], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), /The extract record was left as it is, as --no-record asks\.\n/);
  assert.doesNotMatch(c.stdout(), /Refreshed catalog\/evidence\//);
  assert.equal(repo.run("status", "--porcelain", "--", "catalog/evidence"), "");
});

test("B2: --no-record without --fetched changes nothing", async () => {
  const { repo } = await drafted();
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--no-record", "--dry-run"], c.io), EXIT.OK, c.stdout() + c.stderr());
  assert.doesNotMatch(c.stdout(), /extract record/);
});
