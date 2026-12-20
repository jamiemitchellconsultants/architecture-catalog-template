import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { recordPath } from "./paths.mjs";
import { captureIo, entryMarkdown, extractFiles, fakeRunner, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const BRANCH = "catalog/import-fare-engine";

/**
 * A catalog clone with its generated text in step, a group repository holding the v1 extract, a
 * fetch of it, and a draft citing F5.
 * @returns {Promise<{repo: ReturnType<typeof gitRepoWithOrigin>, group: ReturnType<typeof gitRepoWith>, dir: string}>}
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
  return { repo, group, dir };
}

test("B2: propose --fetched commits the group's refreshed ExtractRecord with the drafts that cite it", async () => {
  const { repo, group, dir } = await drafted();
  const { runner } = fakeRunner({ "POST repos/{owner}/{repo}/pulls": () => ({ number: 7, html_url: "https://github.com/o/r/pull/7" }) });
  const c = captureIo({ cwd: repo.root, runner });
  const code = await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--fetched", dir], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  const path = recordPath(recordKey(group.root));
  assert.match(c.stdout(), new RegExp(`Refreshed ${path.replace(/\./g, "\\.")} from the fetch\\.\\n`));
  const committed = repo.run("show", "--name-only", "--format=", "HEAD").split("\n");
  assert.ok(committed.includes(path), committed.join(", "));
  assert.ok(committed.includes("catalog/technologies/fare-events.md"));
});

test("B2: without --fetched, or with a fetch holding no extract, propose writes no record", async () => {
  const { repo } = await drafted();
  const plain = gitRepoWith({ "README.md": "# Confluence pages only\n" });
  const { dir } = fetchRepository({ repository: plain.root, cwd: repo.root, tmpRoot: tempDir("catalog-tmp-") });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["propose", "--branch", BRANCH, "--route", "RepositoryImport", "--fetched", dir, "--dry-run"], c.io), EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), /The extract record was not refreshed: .* holds no code extract this toolkit can read, so there is nothing to record\.\n/);
  assert.equal(repo.run("status", "--porcelain", "--", "catalog/evidence"), "");
});
