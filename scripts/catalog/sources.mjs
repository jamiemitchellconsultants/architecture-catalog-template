// Content sources: the same catalog read from a working tree or from a Git revision, so the
// validator, the index builder and the base comparison all read it the same way.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { git } from "./git.mjs";
import { CATALOG_DIR } from "./paths.mjs";

/**
 * @typedef {object} ContentSource
 * @property {string} description         Where the content comes from, for messages.
 * @property {() => string[]} list        Every file path under catalog/, sorted, with forward slashes.
 * @property {(path: string) => string} read  The text of one listed file.
 */

/**
 * Reads catalog content from a working tree.
 * @param {string} root  Repository root folder.
 * @returns {ContentSource}
 */
export function workingTreeSource(root) {
  return {
    description: "the working tree",
    list() {
      const start = join(root, CATALOG_DIR);
      if (!existsSync(start)) return [];
      const paths = [];
      const walk = (absolute, relative) => {
        for (const item of readdirSync(absolute, { withFileTypes: true })) {
          const childRelative = `${relative}/${item.name}`;
          if (item.isDirectory()) walk(join(absolute, item.name), childRelative);
          else if (item.isFile()) paths.push(childRelative);
        }
      };
      walk(start, CATALOG_DIR);
      return paths.sort();
    },
    read(path) {
      return readFileSync(join(root, path), "utf8");
    },
  };
}

/**
 * Reads catalog content at a Git revision, without checking it out.
 * @param {string} revision  A commit or ref.
 * @param {string} cwd       Repository folder.
 * @returns {ContentSource}
 * @throws {import("./git.mjs").GitError} From list or read when the revision does not exist.
 */
export function gitSource(revision, cwd) {
  return {
    description: `revision ${revision}`,
    list() {
      const output = git(["ls-tree", "-r", "--name-only", revision, "--", `${CATALOG_DIR}/`], { cwd });
      return output.split("\n").filter(Boolean).sort();
    },
    read(path) {
      return git(["show", `${revision}:${path}`], { cwd });
    },
  };
}
