import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { EXIT, main } from "./cli.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { parseRecordText } from "./record-text.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

/**
 * A catalog clone holding the record of a group repository's v1 extract.
 * @returns {Promise<{catalog: ReturnType<typeof gitRepoWith>, group: ReturnType<typeof gitRepoWith>, fetch: () => string, path: string}>}
 */
async function recorded() {
  const group = gitRepoWith(extractFiles("v1"));
  const catalog = gitRepoWith(minimalCatalogFiles());
  const fetch = () => fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  await importRecord(catalog.root, ["--fetched", fetch()]);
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

/**
 * @param {string} text  A record file's text.
 * @returns {string[]} Its review lines.
 */
function reviewLines(text) {
  return text.slice(text.indexOf("\nreviews:\n") + "\nreviews:\n".length).trimEnd().split("\n");
}

test("B7: --review takes several ids, needs no reason, and names the Git user as reviewer unless told otherwise", async () => {
  const { catalog, group, path } = await recorded();
  const result = await importRecord(catalog.root, ["--repository", group.root, "--review", "F1,F3", "--date", "2026-12-20"]);
  assert.equal(result.code, EXIT.OK, result.stderr);
  assert.equal(result.stdout, `${path}: F1, F3 reviewed by Catalog Test on 2026-12-20\n`);
  assert.deepEqual(reviewLines(readFileSync(join(catalog.root, path), "utf8")), [
    '  - {fact: "F1", reviewer: "Catalog Test", date: "2026-12-20"}',
    '  - {fact: "F3", reviewer: "Catalog Test", date: "2026-12-20"}',
  ]);
  await importRecord(catalog.root, ["--repository", group.root, "--review", "F3", "--reason", "A test harness.", "--reviewer", "Another Maintainer", "--date", "2026-12-21"]);
  assert.deepEqual(reviewLines(readFileSync(join(catalog.root, path), "utf8")), [
    '  - {fact: "F1", reviewer: "Catalog Test", date: "2026-12-20"}',
    '  - {fact: "F3", reason: "A test harness.", reviewer: "Another Maintainer", date: "2026-12-21"}',
  ]);
});

test("B7: --review awaiting reviews every fact now awaiting review, and then nothing awaits review", async () => {
  const { catalog, group, path } = await recorded();
  await importRecord(catalog.root, ["--repository", group.root, "--review", "F1", "--date", "2026-12-20"]);
  const result = await importRecord(catalog.root, ["--repository", group.root, "--review", "awaiting", "--reason", "None of these support an entry.", "--date", "2026-12-20"]);
  assert.equal(result.code, EXIT.OK, result.stderr);
  assert.equal(result.stdout, `${path}: F3, F5 reviewed by Catalog Test on 2026-12-20\n`);
  const { warnings } = validateCatalog({ head: loadCatalog(workingTreeSource(catalog.root)), now: new Date("2026-12-20T12:00:00Z") });
  assert.deepEqual(warnings.filter((w) => w.rule === "evidence-review" && w.item === "facts"), []);
  const again = await importRecord(catalog.root, ["--repository", group.root, "--review", "awaiting", "--date", "2026-12-20"]);
  assert.equal(again.code, EXIT.OK);
  assert.equal(again.stdout, `${path}: no fact of ${group.root} awaits review, so nothing was recorded\n`);
});

test("B7: only an id the record does not hold is refused; a superseded fact can be reviewed, with a note", async () => {
  const { catalog, group, path } = await recorded();
  const before = readFileSync(join(catalog.root, path), "utf8");
  const unknown = await importRecord(catalog.root, ["--repository", group.root, "--review", "F1,F40", "--date", "2026-12-20"]);
  assert.equal(unknown.code, EXIT.FAILED);
  assert.equal(unknown.stderr, `The record of ${group.root} holds no F40, so nothing was recorded.\n`);
  assert.equal(readFileSync(join(catalog.root, path), "utf8"), before);
  assert.equal((await importRecord(catalog.root, ["--repository", group.root, "--review", "F1;F2"])).code, EXIT.ERROR);
  const superseded = await importRecord(catalog.root, ["--repository", group.root, "--review", "F2", "--date", "2026-12-20"]);
  assert.equal(superseded.code, EXIT.OK, superseded.stderr);
  assert.equal(superseded.stdout, `${path}: F2 reviewed by Catalog Test on 2026-12-20 (F2 is already superseded, so its review is kept as history)\n`);
});

test("B8, B23: a refresh keeps every review, including one of a fact now superseded and one written by hand", async () => {
  const { catalog, group, fetch, path } = await recorded();
  await importRecord(catalog.root, ["--repository", group.root, "--review", "F3,F5", "--reason", "Reviewed.", "--reviewer", "a-maintainer", "--date", "2026-12-20"]);
  const file = join(catalog.root, path);
  writeFileSync(file, readFileSync(file, "utf8").replace("reviews:\n", 'reviews:\n  - {fact: "F1", date: "2026-12-19"}\n'));
  group.commit(extractFiles("v2"), "re-export");
  const result = await importRecord(catalog.root, ["--fetched", fetch()]);
  assert.match(result.stdout, /: 6 facts, 3 in force, 3 reviews kept,/);
  assert.deepEqual(reviewLines(readFileSync(file, "utf8")), [
    '  - {fact: "F1", date: "2026-12-19"}',
    '  - {fact: "F3", reason: "Reviewed.", reviewer: "a-maintainer", date: "2026-12-20"}',
    '  - {fact: "F5", reason: "Reviewed.", reviewer: "a-maintainer", date: "2026-12-20"}',
  ]);
  assert.match(readFileSync(file, "utf8"), /  - \{id: "F3", topic: "storage", superseded: \{cause: "lines-changed", replacedBy: \["F6"\]\}\}\n/);
});

test("Q5: a review written without a reason, reviewer or date still reads through the fast reader exactly as YAML reads it", () => {
  const text = [
    "schemaVersion: 1",
    'repository: "example-org/fare-engine-knowledge"',
    'revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f"',
    "source:",
    '  repository: "https://github.com/example-org/fare-engine"',
    '  commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"',
    'exportedOn: "2026-12-01"',
    "facts:",
    '  - {id: "F1", topic: "storage"}',
    '  - {id: "F2", topic: "storage"}',
    "reviews:",
    '  - {fact: "F1", reviewer: "Catalog Test", date: "2026-12-20"}',
    '  - {fact: "F2"}',
    "",
  ].join("\n");
  assert.deepEqual(parseRecordText(text), parseYaml(text));
  assert.deepEqual(parseRecordText(text).reviews, [{ fact: "F1", reviewer: "Catalog Test", date: "2026-12-20" }, { fact: "F2" }]);
});
