import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { captureIo, FAKE_CHECK_COMMIT, fakeContract, tempDir } from "../test-support.mjs";

/** @returns {string} A folder holding catalog-snapshot.json. */
function folder() {
  const dir = tempDir();
  writeFileSync(join(dir, "catalog-snapshot.json"), JSON.stringify({ revision: "r", entries: [] }));
  return dir;
}

test("ADR 0009: a passing check exits 0 and names the commit it ran", async () => {
  const c = captureIo({ cwd: folder() });
  assert.equal(await main(["contract-check", "catalog-snapshot.json"], c.io), EXIT.OK);
  assert.equal(c.stdout(), `contract check: pencils-down@${FAKE_CHECK_COMMIT} (catalog-contract-v1)\nContract check: 0 errors, 0 warnings\n`);
});

test("B6: a failing check exits 2", async () => {
  const c = captureIo({ cwd: folder(), contract: fakeContract({ status: 2, stdout: "error snapshot name: is required\n" }) });
  assert.equal(await main(["contract-check", "catalog-snapshot.json", "--format", "github"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^::error file=catalog-snapshot\.json,title=snapshot name::is required$/m);
});

test("under Actions, the passing commit is written as the step output", async () => {
  const dir = folder();
  const output = join(dir, "github-output");
  writeFileSync(output, "");
  assert.equal(await main(["contract-check", "catalog-snapshot.json"], captureIo({ cwd: dir, env: { GITHUB_OUTPUT: output } }).io), EXIT.OK);
  assert.equal(readFileSync(output, "utf8"), `commit=${FAKE_CHECK_COMMIT}\n`);
  writeFileSync(output, "");
  const failing = captureIo({ cwd: dir, env: { GITHUB_OUTPUT: output }, contract: fakeContract({ status: 2, stdout: "" }) });
  assert.equal(await main(["contract-check", "catalog-snapshot.json"], failing.io), EXIT.FAILED);
  assert.equal(readFileSync(output, "utf8"), "");
});

test("exactly one existing file is needed", async () => {
  const none = captureIo({ cwd: folder() });
  assert.equal(await main(["contract-check"], none.io), EXIT.ERROR);
  assert.match(none.stderr(), /give one snapshot file/);
  const missing = captureIo({ cwd: folder() });
  assert.equal(await main(["contract-check", "nope.json"], missing.io), EXIT.ERROR);
  assert.match(missing.stderr(), /no file nope\.json/);
});
