import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { EXTRACT_DIR } from "./extract.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";

/**
 * A fetched group repository holding the extract fixture.
 * @returns {{catalog: ReturnType<typeof gitRepoWith>, group: ReturnType<typeof gitRepoWith>, dir: string}}
 */
function fetched() {
  const group = gitRepoWith(extractFiles());
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { dir } = fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  return { catalog, group, dir };
}

/**
 * Runs import-cite.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function importCite(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-cite", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B9, Q3: import-cite prints a fact in force as one sources item, with the group repository, page, revision and the code behind it", async () => {
  const { catalog, group, dir } = fetched();
  const result = await importCite(catalog.root, ["--dir", dir, "--fact", "F5"]);
  assert.equal(result.code, EXIT.OK);
  assert.equal(result.stdout, [
    `- repository: ${JSON.stringify(group.root)}`,
    `  path: "${EXTRACT_DIR}/messaging-01.md"`,
    `  revision: "${group.first}"`,
    '  fact: "F5"',
    '  sourceRepository: "https://github.com/example-org/fare-engine"',
    `  sourceCommit: "${COMMIT}"`,
    "  sourceLocations:",
    '    - path: "docs/adr/0003-publish-fare-changes.md"',
    "      lines: [1, 30]",
    "",
  ].join("\n"));
  assert.deepEqual(await importCite(catalog.root, ["--dir", dir, "--fact", "F5"]), result);
});

test("B10: import-cite refuses a superseded fact and names its replacement", async () => {
  const { catalog, dir } = fetched();
  const { code, stdout, stderr } = await importCite(catalog.root, ["--dir", dir, "--fact", "F2"]);
  assert.equal(code, EXIT.FAILED);
  assert.equal(stdout, "");
  assert.equal(stderr, "F2 is superseded (corrected: The cache was replaced by an in-process cache.), so it cannot be cited. Cite F3 instead, if it says what the draft needs.\n");
});

test("B10: import-cite refuses a superseded fact with no replacement, and a fact no page holds", async () => {
  const { catalog, dir } = fetched();
  assert.match((await importCite(catalog.root, ["--dir", dir, "--fact", "F4"])).stderr, /F4 is superseded \(path-left: .*\), so it cannot be cited\. Nothing replaces it\.\n$/);
  const missing = await importCite(catalog.root, ["--dir", dir, "--fact", "F40"]);
  assert.equal(missing.code, EXIT.FAILED);
  assert.equal(missing.stderr, "No page of the extract holds F40. Cite only a fact import-fetch listed.\n");
});

test("B9: import-cite needs --dir and a fact id", async () => {
  const { catalog, dir } = fetched();
  assert.equal((await importCite(catalog.root, ["--dir", dir])).code, EXIT.ERROR);
  assert.equal((await importCite(catalog.root, ["--dir", dir, "--fact", "12"])).code, EXIT.ERROR);
});
