import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { RECORD_HEADER, recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const V2 = "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a";

/**
 * A catalog clone and a group repository holding the v1 extract fixture.
 * @returns {{catalog: ReturnType<typeof gitRepoWith>, group: ReturnType<typeof gitRepoWith>, fetch: () => string, path: string}}
 *   fetch fetches the group's current revision and returns the folder; path is the record's path.
 */
function setup() {
  const group = gitRepoWith(extractFiles("v1"));
  const catalog = gitRepoWith(minimalCatalogFiles());
  const fetch = () => fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  return { catalog, group, fetch, path: recordPath(recordKey(group.root)) };
}

/**
 * Runs import-record.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function importRecord(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-record", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B1, Q2: import-record writes the group's ExtractRecord with every fact, its topic and whether it is in force, and a second run gives the same bytes", async () => {
  const { catalog, group, fetch, path } = setup();
  const dir = fetch();
  const result = await importRecord(catalog.root, ["--fetched", dir]);
  assert.equal(result.code, EXIT.OK);
  const changed = group.run("log", "-1", "--format=%cs");
  assert.equal(result.stdout, `${path}: 5 facts, 3 in force, 0 reviews kept, extract last changed ${changed}\n`);
  const text = readFileSync(join(catalog.root, path), "utf8");
  assert.equal(text, [
    RECORD_HEADER,
    "schemaVersion: 1",
    `repository: ${JSON.stringify(group.root)}`,
    `revision: "${group.first}"`,
    "source:",
    '  repository: "https://github.com/example-org/fare-engine"',
    `  commit: "${V1}"`,
    `exportedOn: "${changed}"`,
    "facts:",
    '  - {id: "F1", topic: "storage"}',
    '  - {id: "F2", topic: "storage", superseded: {cause: "corrected", replacedBy: ["F3"]}}',
    '  - {id: "F3", topic: "storage"}',
    '  - {id: "F4", topic: "storage", superseded: {cause: "path-left", replacedBy: []}}',
    '  - {id: "F5", topic: "messaging"}',
    "reviews: []",
    "",
  ].join("\n"));
  await importRecord(catalog.root, ["--fetched", dir]);
  assert.equal(readFileSync(join(catalog.root, path), "utf8"), text);
  assert.deepEqual(validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)) }).errors, []);
});

test("B7: --review records a FactReview with the reason, the reviewer and the date", async () => {
  const { catalog, fetch, group, path } = setup();
  await importRecord(catalog.root, ["--fetched", fetch()]);
  const result = await importRecord(catalog.root, ["--repository", group.root, "--review", "F5", "--reason", "Describes a test harness, not production use.", "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
  assert.equal(result.code, EXIT.OK);
  assert.equal(result.stdout, `${path}: F5 reviewed by a-maintainer on 2026-12-20\n`);
  const text = readFileSync(join(catalog.root, path), "utf8");
  assert.match(text, /\nreviews:\n  - \{fact: "F5", reason: "Describes a test harness, not production use\.", reviewer: "a-maintainer", date: "2026-12-20"\}\n$/);
  assert.deepEqual(validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)) }).errors, []);
});

test("B7: a review needs a reason and a reviewer, and is refused for a superseded or unknown fact, or a group with no record", async () => {
  const { catalog, fetch, group, path } = setup();
  const review = (fact, reason = "Not relevant to any entry.") => importRecord(catalog.root, ["--repository", group.root, "--review", fact, "--reason", reason, "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
  assert.equal((await review("F5")).stderr, `The catalog holds no record of ${group.root}. Run import-record --fetched <folder> first.\n`);
  await importRecord(catalog.root, ["--fetched", fetch()]);
  const before = readFileSync(join(catalog.root, path), "utf8");
  assert.equal((await review("F5", "  ")).code, EXIT.ERROR);
  assert.equal((await importRecord(catalog.root, ["--repository", group.root, "--review", "F5", "--reason", "x"])).code, EXIT.ERROR);
  const superseded = await review("F2");
  assert.equal(superseded.code, EXIT.FAILED);
  assert.equal(superseded.stderr, `F2 is superseded in the record of ${group.root}; a superseded fact needs no review.\n`);
  assert.equal((await review("F40")).stderr, `The record of ${group.root} holds no F40, so it cannot be reviewed.\n`);
  assert.equal(readFileSync(join(catalog.root, path), "utf8"), before);
});

test("B8: refreshing the record keeps reviews of facts still in force and drops a review of a fact now superseded", async () => {
  const { catalog, fetch, group, path } = setup();
  await importRecord(catalog.root, ["--fetched", fetch()]);
  for (const fact of ["F3", "F5"]) {
    await importRecord(catalog.root, ["--repository", group.root, "--review", fact, "--reason", `Reviewed ${fact}.`, "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
  }
  group.commit(extractFiles("v2"), "re-export");
  const result = await importRecord(catalog.root, ["--fetched", fetch()]);
  assert.match(result.stdout, /: 6 facts, 3 in force, 1 reviews kept,/);
  const text = readFileSync(join(catalog.root, path), "utf8");
  assert.match(text, new RegExp(`  commit: "${V2}"`));
  assert.match(text, /  - \{id: "F3", topic: "storage", superseded: \{cause: "lines-changed", replacedBy: \["F6"\]\}\}\n/);
  assert.match(text, /  - \{id: "F6", topic: "storage"\}\n/);
  assert.match(text, /\nreviews:\n  - \{fact: "F5", reason: "Reviewed F5\.", reviewer: "a-maintainer", date: "2026-12-20"\}\n$/);
});

test("B1: a fetch with no extract, or with a page the reader refuses, records nothing", async () => {
  const catalog = gitRepoWith(minimalCatalogFiles());
  const plain = gitRepoWith({ "README.md": "# Confluence pages only\n" });
  const dir = fetchRepository({ repository: plain.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const none = await importRecord(catalog.root, ["--fetched", dir]);
  assert.equal(none.code, EXIT.FAILED);
  assert.match(none.stderr, /holds no code extract this toolkit can read, so there is nothing to record\.\n$/);
  const files = extractFiles("v1");
  files["content/_repository/storage-01.md"] += "- Strength: Preferred\n";
  const bad = gitRepoWith(files);
  const badDir = fetchRepository({ repository: bad.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const refused = await importRecord(catalog.root, ["--fetched", badDir]);
  assert.equal(refused.code, EXIT.FAILED);
  assert.match(refused.stderr, /^Part of the extract of .* could not be read, so nothing was recorded: content\/_repository\/storage-01\.md: /);
  assert.equal(existsSync(join(catalog.root, "catalog/evidence")), false);
});
