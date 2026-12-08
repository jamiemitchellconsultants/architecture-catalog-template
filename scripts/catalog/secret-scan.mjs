// The secret scan, run on a maintainer's machine (B27, Q5). The pull request's catalog-secret-scan
// job runs gitleaks on the pull request's commits. Locally the same gitleaks scans the catalog's
// files as they are, committed or not, and with a base also the commits since it, as the pull
// request does. gitleaks is optional on a laptop: without it the scan is skipped and says so.

import { spawnSync } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, join } from "node:path";
import { CATALOG_DIR } from "./paths.mjs";

/** What the scan says when gitleaks is not installed. */
export const SKIPPED = "Secret scan: skipped, gitleaks is not installed. The pull request runs it.";

/** The options every local gitleaks run takes: findings shown, secrets redacted, no colour. */
export const GITLEAKS_OPTIONS = Object.freeze(["--redact", "--no-banner", "--no-color", "--verbose"]);

/**
 * Finds a program on the PATH, as a shell would.
 * @param {string} name  The program's name, such as "gitleaks".
 * @param {Record<string, string|undefined>} env  The environment whose PATH (and, on Windows,
 *   PATHEXT) is searched.
 * @returns {string|null} The program's full path, or null when it is not on the PATH.
 */
export function findOnPath(name, env) {
  const folders = (env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean);
  const extensions = process.platform === "win32" ? ["", ...(env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";")] : [""];
  for (const folder of folders) {
    for (const extension of extensions) {
      const candidate = join(folder, `${name}${extension}`);
      try {
        if (!statSync(candidate).isFile()) continue;
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // Not here; look further.
      }
    }
  }
  return null;
}

/**
 * The gitleaks commands a local scan runs.
 * @param {string|null} base  The commit the branch is compared with, or null.
 * @returns {string[][]} gitleaks arguments: the catalog's files, then, with a base, the commits
 *   from the base to HEAD, as the pull request's job scans them.
 */
export function scanCommands(base) {
  const commands = [["dir", ...GITLEAKS_OPTIONS, CATALOG_DIR]];
  if (base) commands.push(["git", ...GITLEAKS_OPTIONS, `--log-opts=${base}..HEAD`, "."]);
  return commands;
}

/**
 * @param {string} text
 * @returns {string[]} The text's lines, indented by four spaces, without trailing blank lines.
 */
function indented(text) {
  return text.replace(/\s+$/, "").split(/\r?\n/).map((line) => `    ${line}`);
}

/**
 * Runs the secret scan.
 * @param {{cwd: string, env: Record<string, string|undefined>, base?: string|null}} input
 *   cwd is the root of the catalog's clone; env the environment gitleaks is looked for in and run
 *   with; base the commit to scan commits from, or null.
 * @returns {{ok: boolean, skipped: boolean, text: string}} ok is false when gitleaks found a secret
 *   or could not run; text is whole lines: the result, and for each failed command, the command
 *   and what gitleaks printed.
 */
export function scanSecrets({ cwd, env, base = null }) {
  const gitleaks = findOnPath("gitleaks", env);
  if (!gitleaks) return { ok: true, skipped: true, text: `${SKIPPED}\n` };
  const failed = [];
  for (const args of scanCommands(base)) {
    const result = spawnSync(gitleaks, args, { cwd, env, encoding: "utf8" });
    if (result.status !== 0) {
      const output = `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? result.error.message : ""}`;
      failed.push(`  gitleaks ${args.join(" ")}`, ...indented(output));
    }
  }
  const scanned = base ? `${CATALOG_DIR}/ and the commits since ${base}` : `${CATALOG_DIR}/`;
  if (failed.length === 0) return { ok: true, skipped: false, text: `Secret scan: no secrets found in ${scanned}\n` };
  return { ok: false, skipped: false, text: `Secret scan: failed in ${scanned}; remove each secret gitleaks reports\n${failed.join("\n")}\n` };
}
