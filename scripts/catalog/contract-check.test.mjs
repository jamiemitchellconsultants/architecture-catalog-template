import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONTRACT_URL, parseCheckOutput, resolveCheckCommit, runContractCheck } from "./contract-check.mjs";
import { FAKE_CHECK_COMMIT, fakeContract, tempDir } from "./test-support.mjs";

const TAG_OBJECT = "b686a51bf6313198d1bc4e148159c28286d961e9";
const PEELED = "4f711add33108434004a6a8fe0068a5b89d6716d";
const REVISION = "0123456789abcdef0123456789abcdef01234567";

/** @returns {{file: string, dir: string}} A snapshot file with two entries. */
function snapshotFile() {
  const dir = tempDir();
  const file = join(dir, "catalog-snapshot.json");
  const link = (path) => `https://github.com/o/r/blob/${REVISION}/${path}`;
  writeFileSync(
    file,
    JSON.stringify({
      revision: REVISION,
      entries: [
        { id: "plain-ftp", link: link("catalog/technologies/plain-ftp.md") },
        { id: "circuit-breaker", link: link("catalog/patterns/circuit-breaker.md") },
      ],
    }),
  );
  return { file, dir };
}

test("ADR 0009: an annotated tag is peeled to its commit", () => {
  const output = `${TAG_OBJECT}\trefs/tags/catalog-contract-v1\n${PEELED}\trefs/tags/catalog-contract-v1^{}\n`;
  assert.equal(resolveCheckCommit(output), PEELED);
});

test("ADR 0009: a lightweight tag is used as it is", () => {
  assert.equal(resolveCheckCommit(`${PEELED}\trefs/tags/catalog-contract-v1\n`), PEELED);
});

test("a tag that is not there is named", () => {
  assert.throws(() => resolveCheckCommit(`${PEELED}\trefs/tags/catalog-contract-v1.0.0\n`), /the tag catalog-contract-v1 was not found in jamiemitchellconsultants\/pencils-down/);
  assert.throws(() => resolveCheckCommit(""), /not found/);
});

test("ADR 0009: the check runs through npx at the resolved commit, and the first line names it", () => {
  const { file } = snapshotFile();
  const contract = fakeContract();
  const result = runContractCheck({ file, label: "dist/catalog-snapshot.json", process: contract });
  assert.equal(result.ok, true);
  assert.equal(result.commit, FAKE_CHECK_COMMIT);
  assert.equal(result.text.split("\n")[0], `contract check: pencils-down@${FAKE_CHECK_COMMIT} (catalog-contract-v1)`);
  assert.deepEqual(contract.calls.lsRemote, [[CONTRACT_URL, ["refs/tags/catalog-contract-v1", "refs/tags/catalog-contract-v1^{}"]]]);
  assert.deepEqual(contract.calls.npx, [["--yes", `--package=github:jamiemitchellconsultants/pencils-down#${FAKE_CHECK_COMMIT}`, "pencils-down-catalog-check", file]]);
});

test("B8: warnings pass and stay visible, by entry id and field, on the entry's file", () => {
  const { file } = snapshotFile();
  const stdout = ["warning plain-ftp alternatives: a prohibited entry should name an alternative (SHOULD)", "warning circuit-breaker concerns: is missing (SHOULD)", "check: 0 errors, 2 warnings", ""].join("\n");
  const result = runContractCheck({ file, label: "catalog-snapshot.json", process: fakeContract({ stdout }), format: "github" });
  assert.equal(result.ok, true);
  assert.match(result.text, /^Contract check: 0 errors, 2 warnings$/m);
  assert.match(result.text, /^warning catalog\/patterns\/circuit-breaker\.md {2}circuit-breaker concerns: is missing \(SHOULD\)$/m);
  assert.match(result.text, /^::warning file=catalog\/technologies\/plain-ftp\.md,title=plain-ftp alternatives::a prohibited entry should name an alternative \(SHOULD\)$/m);
});

test("B6, B7: exit 2 fails, listing every error by entry id and field", () => {
  const { file } = snapshotFile();
  const stdout = ["error plain-ftp strength: must be equal to one of the allowed values", "error snapshot contractVersion: must match pattern", "check: 2 errors, 0 warnings", ""].join("\n");
  const result = runContractCheck({ file, label: "catalog-snapshot.json", process: fakeContract({ status: 2, stdout }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /^Contract check: 2 errors, 0 warnings$/m);
  assert.match(result.text, /^error {3}catalog\/technologies\/plain-ftp\.md {2}plain-ftp strength: must be equal to one of the allowed values$/m);
  assert.match(result.text, /^error {3}catalog-snapshot\.json {2}snapshot contractVersion: must match pattern$/m);
});

test("a line the runner does not read is shown as it is, and exit 2 still fails with none read", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "catalog-snapshot.json", process: fakeContract({ status: 2, stdout: "ERROR: something new\n" }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /^ERROR: something new$/m);
  assert.match(result.text, /the check exited 2 without an error line the runner reads; its output is above/);
});

test("exit 1 from the check names an unreadable snapshot", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "x.json", process: fakeContract({ status: 1, stdout: "check: cannot read x.json: no such file\n" }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /Contract check: failed; the check could not read x\.json: check: cannot read x\.json: no such file/);
});

test("exit 1 from npx names a failed download, with npx's own words", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "x.json", process: fakeContract({ status: 1, stdout: "", stderr: "npm error code ENOTFOUND\nnpm error network request failed\n" }) });
  assert.equal(result.ok, false);
  assert.match(result.text, new RegExp(`Contract check: failed; npx could not download or start the check at pencils-down@${FAKE_CHECK_COMMIT} \\(exit 1\\)`));
  assert.match(result.text, /^ {2}npm error network request failed$/m);
});

test("a timeout is named", () => {
  const { file } = snapshotFile();
  const result = runContractCheck({ file, label: "x.json", process: fakeContract({ status: null, timedOut: true }) });
  assert.equal(result.ok, false);
  assert.match(result.text, /Contract check: failed; the check did not finish within 120 seconds/);
});

test("a tag that cannot be resolved fails before npx runs, naming the cause", () => {
  const { file } = snapshotFile();
  const contract = fakeContract({ lsRemoteError: new Error("git ls-remote failed: Could not resolve host: github.com") });
  const result = runContractCheck({ file, label: "x.json", process: contract });
  assert.equal(result.ok, false);
  assert.equal(result.commit, null);
  assert.match(result.text, /^Contract check: failed; the tag catalog-contract-v1 could not be resolved in jamiemitchellconsultants\/pencils-down: git ls-remote failed: Could not resolve host: github\.com$/m);
  assert.deepEqual(contract.calls.npx, []);
});

test("parseCheckOutput reads findings, drops the count line and keeps the rest", () => {
  const parsed = parseCheckOutput("warning a concerns: is missing (SHOULD)\ncheck: 0 errors, 1 warnings\nsomething else\n", { paths: new Map([["a", "catalog/patterns/a.md"]]), file: "s.json" });
  assert.deepEqual(parsed.warnings, [{ severity: "warning", rule: "contract-check", file: "catalog/patterns/a.md", item: "a concerns", message: "is missing (SHOULD)" }]);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.other, ["something else"]);
});
