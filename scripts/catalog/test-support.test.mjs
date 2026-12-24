// tempDir's folders are deleted when the process that made them ends, however it ends.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { tempDir } from "./test-support.mjs";

const SUPPORT = new URL("./test-support.mjs", import.meta.url).href;

/**
 * Runs a process that makes a temporary folder with a file in it, prints its path, then ends.
 * @param {string} ending  The statement the process ends with.
 * @returns {{dir: string, status: number|null}} The folder it made, and its exit code.
 */
function makeAndEnd(ending) {
  const script = `import { writeFileSync } from "node:fs";
import { tempDir } from ${JSON.stringify(SUPPORT)};
const dir = tempDir("temp-dir-check-");
writeFileSync(dir + "/file.txt", "x");
process.stdout.write(dir);
${ending}`;
  const { stdout, status } = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
  return { dir: stdout, status };
}

for (const [how, ending, expected] of [
  ["ends normally", "", 0],
  ["calls process.exit", "process.exit(3);", 3],
  ["crashes", 'throw new Error("crash");', 1],
]) {
  test(`a temporary folder is deleted when its process ${how}`, () => {
    const { dir, status } = makeAndEnd(ending);
    assert.equal(status, expected);
    assert.match(dir, /temp-dir-check-/);
    assert.equal(existsSync(dir), false);
  });
}

test("a process deletes only the folders it made", () => {
  const other = join(tempDir(), "temp-dir-check-other");
  mkdirSync(other);
  makeAndEnd("");
  assert.equal(existsSync(other), true);
});
