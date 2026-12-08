// The changed paths under catalog/ between a pull request's base and its head, with renames
// detected, for the rules that compare with what is already approved (B6, B8, B9, B45).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "./git.mjs";
import { CATALOG_DIR } from "./paths.mjs";
import { byKey } from "./order.mjs";

/**
 * Reads `git diff --name-status -M` output.
 * @param {string} output  Lines of status, tab, path (and, for a rename, tab, new path).
 * @returns {import("./types.mjs").Change[]} One change per line, in the order given. Copies are
 *   read as additions; any other status letter is read as a modification.
 */
export function parseNameStatus(output) {
  const changes = [];
  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const [code, first, second] = line.split("\t");
    const letter = code[0];
    if (letter === "R") changes.push({ status: "R", path: second, oldPath: first });
    else if (letter === "C") changes.push({ status: "A", path: second, oldPath: null });
    else if (letter === "A" || letter === "D") changes.push({ status: letter, path: first, oldPath: null });
    else changes.push({ status: "M", path: first, oldPath: null });
  }
  return changes;
}

/**
 * Lists the changed paths under catalog/ between a base commit and a head.
 * For the working tree, the head's catalog/ is staged into a temporary index, so untracked files
 * count and renames are detected, without touching the repository's own index.
 * @param {string} base  A commit.
 * @param {string|null} head  A commit, or null for the working tree.
 * @param {string} cwd  Repository folder.
 * @returns {import("./types.mjs").Change[]} Sorted by path.
 * @throws {import("./git.mjs").GitError} When a commit does not exist.
 */
export function changesBetween(base, head, cwd) {
  let output;
  if (head) {
    output = git(["diff", "--name-status", "-M", base, head, "--", `${CATALOG_DIR}/`], { cwd });
  } else {
    const folder = mkdtempSync(join(tmpdir(), "catalog-index-"));
    const env = { ...process.env, GIT_INDEX_FILE: join(folder, "index") };
    try {
      git(["read-tree", base], { cwd, env });
      git(["add", "--all", "--", `${CATALOG_DIR}/`], { cwd, env });
      output = git(["diff", "--cached", "--name-status", "-M", base, "--", `${CATALOG_DIR}/`], { cwd, env });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
  return parseNameStatus(output).sort(byKey((change) => change.path));
}
