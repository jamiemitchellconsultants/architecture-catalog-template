// Runs Pencils Down's own catalog consult, as a repo that Pencils Down 1.1.0 set up runs it, for
// B3 (05-acceptance.md). Not a test file itself. It fetches Pencils Down at its v1.1.0 tag from
// the public repository, so it needs GitHub but no token.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tempDir } from "../catalog/test-support.mjs";

/** The Pencils Down release B3 names: the first that reads catalog contract 1.0.0. */
export const PENCILS_DOWN_TAG = "v1.1.0";

/** Where Pencils Down is published. */
export const PENCILS_DOWN_URL = "https://github.com/jamiemitchellconsultants/pencils-down.git";

/** The lifecycle scripts Pencils Down installs into a repo, as its repository holds them. */
const KIT_SCRIPTS = "installer/assets/lifecycle/scripts";

let kit;

/**
 * Fetches Pencils Down at PENCILS_DOWN_TAG once per run.
 * @returns {string} The folder holding its repository at that tag.
 */
export function pencilsDownKit() {
  if (!kit) {
    kit = join(tempDir("pencils-down-"), "pencils-down");
    execFileSync("git", ["clone", "-q", "--depth", "1", "--branch", PENCILS_DOWN_TAG, PENCILS_DOWN_URL, kit], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdio: ["ignore", "ignore", "pipe"],
    });
  }
  return kit;
}

/**
 * @returns {string[]} Every file in the installed kit's scripts that names this catalog, as
 *   "<file>: <line>"; empty when none does.
 */
export function kitLinesNamingCatalog() {
  const dir = join(pencilsDownKit(), KIT_SCRIPTS);
  const hits = [];
  for (const name of readdirSync(dir)) {
    readFileSync(join(dir, name), "utf8")
      .split("\n")
      .forEach((line) => {
        if (/architecture-catalog/i.test(line)) hits.push(`${name}: ${line.trim()}`);
      });
  }
  return hits;
}

/**
 * Makes a repo as Pencils Down 1.1.0 sets one up, with the given catalog config, and runs its
 * catalog consult, which the architect phase starts with.
 * @param {object} config  The text of .pencils-down/catalog.json, as an object.
 * @param {Record<string, string>} [files]  Other files to put in the repo, path → text.
 * @returns {any} What the consult printed, parsed: status, catalog and entries.
 */
export function consult(config, files = {}) {
  const repo = tempDir("pencils-down-repo-");
  execFileSync("git", ["init", "-q"], { cwd: repo });
  cpSync(join(pencilsDownKit(), KIT_SCRIPTS), join(repo, "scripts"), { recursive: true });
  for (const [path, text] of Object.entries({ ".pencils-down/catalog.json": JSON.stringify(config, null, 2), ...files })) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  return JSON.parse(execFileSync(process.execPath, ["scripts/feature.mjs", "catalog", "consult"], { cwd: repo, encoding: "utf8" }));
}
