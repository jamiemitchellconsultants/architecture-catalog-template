// Helpers for the template's own tests. Not a test file: the test glob only runs *.test.mjs.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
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
 * @returns {Record<string, string>} Every file under root except .git/ and node_modules/, path with
 *   forward slashes → text. node_modules is left out because scratchCopy links it.
 */
export function treeSnapshot(root) {
  const files = {};
  const walk = (folder) => {
    for (const name of readdirSync(folder).sort()) {
      if (name === ".git" || name === "node_modules") continue;
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join("/")] = readFileSync(path, "utf8");
    }
  };
  walk(root);
  return files;
}

/**
 * Copies every tracked file of this repository into a new scratch folder, initialises Git there
 * with the given origin, and links node_modules, so init-catalog and the copy's own tests can run.
 * @param {string} [origin]  The origin remote URL; defaults to https://github.com/acme/catalog.git.
 * @returns {string} The scratch root.
 */
export function scratchCopy(origin = "https://github.com/acme/catalog.git") {
  const root = tempDir("template-copy-");
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  for (const path of tracked) {
    if (!existsSync(join(ROOT, path))) continue;
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(join(ROOT, path), join(root, path));
  }
  symlinkSync(join(ROOT, "node_modules"), join(root, "node_modules"), "dir");
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "template-test@example.com");
  git("config", "user.name", "Template Test");
  git("config", "commit.gpgsign", "false");
  git("remote", "add", "origin", origin);
  git("add", "-A");
  git("commit", "-q", "-m", "copy");
  return root;
}

/**
 * The environment for a node --test run started from inside a test. NODE_TEST_CONTEXT is left out:
 * a nested runner that inherits it reports to a parent that is not listening and exits 0 whatever
 * its tests do.
 * @param {Record<string, string>} [extra]  Added to the environment.
 * @returns {Record<string, string>}
 */
export function nestedTestEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

/**
 * The example `.pencils-down/catalog.json` a README gives, and whether it says what a private catalog adds.
 * @param {string} readme  A README's text.
 * @returns {{config: object, mentionsToken: boolean}} The first JSON block after the first mention of
 *   `.pencils-down/catalog.json`, parsed; and whether the README names a `token` for a private catalog.
 * @throws {Error} When the README has no such block, or the block is not JSON.
 */
export function pencilsDownExample(readme) {
  const at = readme.indexOf(".pencils-down/catalog.json");
  const block = at === -1 ? null : readme.slice(at).match(/```json\n([\s\S]*?)\n\s*```/);
  if (!block) throw new Error("the README gives no .pencils-down/catalog.json example");
  return { config: JSON.parse(block[1]), mentionsToken: /private catalog[^\n]*`"token"/.test(readme.replace(/\n\s*/g, " ")) };
}
