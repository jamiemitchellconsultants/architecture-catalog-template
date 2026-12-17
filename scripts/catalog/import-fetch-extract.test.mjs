import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { EXTRACT_DIR } from "./extract.mjs";
import { readManifest } from "./import-fetch.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles } from "./test-support.mjs";

const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";

/**
 * Runs import-fetch in a catalog clone.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string, dir: string}>}
 */
async function importFetch(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-fetch", ...argv], c.io);
  const stdout = c.stdout();
  return { code, stdout, stderr: c.stderr(), dir: /^Fetched .* into (\S+)$/m.exec(stdout)?.[1] };
}

test("B1: import-fetch reports the extract's SourceRepository, commit and each page with its facts in force, and records them", async () => {
  const group = gitRepoWith({ "README.md": "# Fare engine knowledge\n", ...extractFiles() });
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { code, stdout, dir } = await importFetch(catalog.root, ["--repository", group.root]);
  try {
    assert.equal(code, EXIT.OK);
    assert.equal(stdout, [
      `Fetched ${group.root} at ${group.first} into ${dir}`,
      "Read: the whole repository",
      `Code extract of https://github.com/example-org/fare-engine at ${COMMIT}: evidence of practice, never a recommendation or a strength.`,
      `  ${EXTRACT_DIR}/identity-01.md (identity): 0 facts in force; a knowledge gap`,
      `  ${EXTRACT_DIR}/messaging-01.md (messaging): 1 fact in force`,
      `  ${EXTRACT_DIR}/storage-01.md (storage): 2 facts in force; 2 superseded`,
      `Cite a fact with: node scripts/catalog.mjs import-cite --dir ${dir} --fact <id>`,
      `Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${dir}`,
      "",
    ].join("\n"));
    assert.equal(readManifest(dir).extract.sourceCommit, COMMIT);
    assert.equal(readManifest(dir).extract.pages.length, 3);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});

test("B2: named paths that leave out the extract fetch as before, with no extract recorded", async () => {
  const group = gitRepoWith({ "pages/resilience.md": "# Resilience\n", ...extractFiles() });
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { stdout, dir } = await importFetch(catalog.root, ["--repository", group.root, "--paths", "pages"]);
  try {
    assert.doesNotMatch(stdout, /Code extract/);
    assert.equal(Object.hasOwn(readManifest(dir), "extract"), false);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});

test("B5, B6: a page the reader refuses is listed as content the import cannot read, and the other pages are still read", async () => {
  const files = extractFiles();
  const page = `${EXTRACT_DIR}/messaging-01.md`;
  files[page] = files[page].replaceAll(COMMIT, "f".repeat(40));
  const group = gitRepoWith({ "pages/resilience.md": "# Resilience\n", ...files });
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { stdout, dir } = await importFetch(catalog.root, ["--repository", group.root]);
  try {
    assert.match(stdout, /Cannot read 1 file; make no claim that depends on them:\n {2}content\/_repository\/messaging-01\.md: an extract page for https:\/\/github\.com\/example-org\/fare-engine at f{40}/);
    assert.deepEqual(readManifest(dir).extract.pages.map((item) => item.topic), ["identity", "storage"]);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});
