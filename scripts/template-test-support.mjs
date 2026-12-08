// Helpers for the template's own tests. Not a test file: the test glob only runs *.test.mjs.

import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { tempDir } from "./catalog/test-support.mjs";
import { TEMPLATE_MARKER } from "./template-state.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/**
 * Makes a scratch checkout that is not initialised: catalog/templates/ and catalog/search.yml
 * copied from this repository, an empty scripts/template.test.mjs marker, and no entries. Tests of
 * seed use it so they pass in any copy, initialised or not.
 * @returns {string} The scratch root.
 */
export function scratchTree() {
  const root = tempDir("template-scratch-");
  cpSync(join(ROOT, "catalog/templates"), join(root, "catalog/templates"), { recursive: true });
  cpSync(join(ROOT, "catalog/search.yml"), join(root, "catalog/search.yml"));
  mkdirSync(join(root, "scripts"), { recursive: true });
  writeFileSync(join(root, TEMPLATE_MARKER), "");
  return root;
}

/**
 * @param {string} root
 * @returns {Record<string, string>} Every file under root except .git/, path with forward slashes → text.
 */
export function treeSnapshot(root) {
  const files = {};
  const walk = (folder) => {
    for (const name of readdirSync(folder).sort()) {
      if (name === ".git") continue;
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join("/")] = readFileSync(path, "utf8");
    }
  };
  walk(root);
  return files;
}
