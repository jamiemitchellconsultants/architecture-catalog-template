// The template's state, read from the tree (ADR 0011): whether a checkout is the template, whether a
// copy is initialised, and which ids are the SampleCatalog's.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** The template's own repository, owner/name. */
export const TEMPLATE_REPOSITORY = "jamiemitchellconsultants/architecture-catalog-template";

/** Paths that record past decisions; the names guard does not read them (B7). */
export const HISTORY_PATHS = Object.freeze(["narrative/", "Narrative.md", "docs/adr/", "docs/features/", "docs/superpowers/", "docs/detailed-implementations/"]);

/** Absolute path of the SampleCatalog fixture folder. */
export const SAMPLE_FIXTURE = fileURLToPath(new URL("../test/fixtures/sample-catalog/", import.meta.url));

/** The file whose absence marks an initialised copy (ADR 0011). */
export const TEMPLATE_MARKER = "scripts/template.test.mjs";

/**
 * Reads the SampleCatalog fixture as catalog files.
 * @returns {Record<string, string>} "catalog/<path inside the fixture>" → text, for every file in
 *   the fixture except its top-level README.md, sorted by path.
 */
export function sampleFiles() {
  const files = {};
  const walk = (folder) => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else {
        const inside = relative(SAMPLE_FIXTURE, path).split(sep).join("/");
        if (inside !== "README.md") files[`catalog/${inside}`] = readFileSync(path, "utf8");
      }
    }
  };
  walk(SAMPLE_FIXTURE);
  return files;
}

/**
 * @param {string} folder
 * @returns {string[]} The ids of the .md files in folder, other than README.md; none when it is missing.
 */
const idsIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".md") && name !== "README.md").map((name) => name.slice(0, -3)) : []);

/** @returns {{entries: Set<string>, domains: Set<string>}} The ids of the SampleCatalog's entries and domains. */
export function sampleIds() {
  const at = (sub) => join(SAMPLE_FIXTURE, sub);
  return { entries: new Set([...idsIn(at("patterns")), ...idsIn(at("technologies"))]), domains: new Set(idsIn(at("domains"))) };
}

/**
 * @param {string} root  A checkout's root folder.
 * @returns {boolean} True when root/scripts/template.test.mjs is absent.
 */
export function isInitialised(root) {
  return !existsSync(join(root, TEMPLATE_MARKER));
}

/**
 * @param {string} root  A checkout's root folder.
 * @returns {string|null} owner/name of its origin remote, or null when it has none or is not a Git checkout.
 */
export function originRepository(root) {
  let url;
  try {
    url = execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
  const match = url.match(/[/:]([^/:]+\/[^/]+?)(?:\.git)?\/?$/);
  return match ? match[1] : null;
}

/**
 * @param {string} root  A checkout's root folder.
 * @param {Record<string, string|undefined>} [env]  GITHUB_REPOSITORY wins when set.
 * @returns {boolean} Whether the checkout is the template repository itself (B25).
 */
export function isTemplateRepository(root, env = process.env) {
  return (env.GITHUB_REPOSITORY || originRepository(root)) === TEMPLATE_REPOSITORY;
}
