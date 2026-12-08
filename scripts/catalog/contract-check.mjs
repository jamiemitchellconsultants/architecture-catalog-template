// The contract check runner (C17, ADR 0009): resolves the CatalogContract's major tag to the
// commit it points at, runs the contract's own check through npx at that commit, and reports the
// commit, so every result names the check that produced it. The check's exit code is the verdict;
// its lines become findings by entry id and field where the runner can read them, and are shown as
// they are where it cannot.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { CHECK_BIN, CONTRACT_REPOSITORY, CONTRACT_TAG } from "./contract.mjs";
import { finding } from "./findings.mjs";
import { git } from "./git.mjs";
import { formatFindings } from "./report.mjs";

/** How long the npx check may run before it is stopped, in milliseconds. */
export const CHECK_TIMEOUT_MS = 120000;

/** Where the CatalogContract's check is fetched from. */
export const CONTRACT_URL = `https://github.com/${CONTRACT_REPOSITORY}.git`;

const FINDING_LINE = /^(error|warning) (\S+) ([^:]+): (.*)$/;
const COUNT_LINE = /^check: \d+ errors?, \d+ warnings?$/;

/**
 * Quotes one argument for the Windows shell, which npx.cmd needs.
 * @param {string} arg
 * @returns {string}
 */
function quoteForWindows(arg) {
  return `"${arg.replace(/"/g, '""')}"`;
}

/** @returns {import("./types.mjs").ContractProcess} The real git ls-remote and npx. */
export function defaultContractProcess() {
  return {
    lsRemote(url, refs) {
      // Run outside the clone, so a token actions/checkout keeps in its config is never sent.
      return String(git(["ls-remote", url, ...refs], { cwd: tmpdir(), env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }));
    },
    npx(args, { timeoutMs }) {
      const windows = process.platform === "win32";
      const result = spawnSync(windows ? "npx.cmd" : "npx", windows ? args.map(quoteForWindows) : args, {
        encoding: "utf8",
        timeout: timeoutMs,
        shell: windows,
        maxBuffer: 64 * 1024 * 1024,
      });
      return {
        status: result.status,
        stdout: result.stdout ?? "",
        stderr: result.stderr || (result.error ? String(result.error.message) : ""),
        timedOut: result.error?.code === "ETIMEDOUT",
      };
    },
  };
}

/**
 * Picks the commit a tag points at from `git ls-remote` output, peeling an annotated tag.
 * @param {string} output  Lines of "<sha>\t<ref>".
 * @param {string} [tag]  Defaults to CONTRACT_TAG.
 * @returns {string} The 40-character commit.
 * @throws {Error} When the output names no such tag.
 */
export function resolveCheckCommit(output, tag = CONTRACT_TAG) {
  const refs = new Map(
    output
      .split("\n")
      .map((line) => line.trim().split(/\s+/))
      .filter((parts) => parts.length === 2)
      .map(([sha, ref]) => [ref, sha]),
  );
  const commit = refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`);
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) throw new Error(`the tag ${tag} was not found in ${CONTRACT_REPOSITORY}`);
  return commit;
}

/**
 * Reads each entry's catalog file from the snapshot's links, for annotations.
 * @param {string} file  The snapshot file.
 * @returns {Map<string, string>} Entry id → repository-relative path; empty when the file cannot
 *   be read.
 */
function entryPaths(file) {
  try {
    const snapshot = JSON.parse(readFileSync(file, "utf8"));
    const marker = `/blob/${snapshot.revision}/`;
    return new Map(
      (snapshot.entries ?? [])
        .filter((entry) => typeof entry?.link === "string" && entry.link.includes(marker))
        .map((entry) => [entry.id, entry.link.slice(entry.link.indexOf(marker) + marker.length)]),
    );
  } catch {
    return new Map();
  }
}

/**
 * Turns the check's output into findings, by entry id and field.
 * @param {string} output  The check's standard output.
 * @param {{paths: Map<string, string>, file: string}} where  Entry id → its catalog file, and the
 *   snapshot file to name for findings about the snapshot as a whole.
 * @returns {{errors: import("./types.mjs").Finding[], warnings: import("./types.mjs").Finding[], other: string[]}}
 *   other holds every non-empty line the runner does not read, except the check's count line.
 */
export function parseCheckOutput(output, { paths, file }) {
  const errors = [];
  const warnings = [];
  const other = [];
  for (const line of output.split("\n").map((text) => text.trimEnd())) {
    const match = line.match(FINDING_LINE);
    if (match) {
      const [, severity, entry, field, message] = match;
      const item = finding("contract-check", paths.get(entry) ?? file, `${entry} ${field}`, message, severity);
      (severity === "error" ? errors : warnings).push(item);
    } else if (line !== "" && !COUNT_LINE.test(line)) {
      other.push(line);
    }
  }
  return { errors, warnings, other };
}

/**
 * @param {string} text  Possibly several lines.
 * @returns {string} The last 20 non-empty lines, each indented by two spaces, ending in "\n".
 */
function tail(text) {
  const lines = text.split("\n").filter((line) => line.trim() !== "").slice(-20);
  return lines.length === 0 ? "" : `${lines.map((line) => `  ${line}`).join("\n")}\n`;
}

/**
 * Runs the CatalogContract's check on a snapshot file at the commit the contract's major tag
 * points at (ADR 0009).
 * @param {{file: string, label: string, process: import("./types.mjs").ContractProcess, format?: "text"|"github"}} input
 *   file is the absolute path; label is how to name it in output.
 * @returns {{ok: boolean, commit: string|null, text: string}} ok only when the check exited 0;
 *   commit is null when the tag could not be resolved; text is whole lines, starting with the
 *   commit line when there is a commit.
 */
export function runContractCheck({ file, label, process: contract, format = "text" }) {
  let commit;
  try {
    commit = resolveCheckCommit(contract.lsRemote(CONTRACT_URL, [`refs/tags/${CONTRACT_TAG}`, `refs/tags/${CONTRACT_TAG}^{}`]));
  } catch (error) {
    const cause = String(error.message).split("\n")[0];
    return { ok: false, commit: null, text: `Contract check: failed; the tag ${CONTRACT_TAG} could not be resolved in ${CONTRACT_REPOSITORY}: ${cause}\n` };
  }
  const header = `contract check: pencils-down@${commit} (${CONTRACT_TAG})\n`;
  const result = contract.npx(["--yes", `--package=github:${CONTRACT_REPOSITORY}#${commit}`, CHECK_BIN, file], { timeoutMs: CHECK_TIMEOUT_MS });
  if (result.timedOut) {
    return { ok: false, commit, text: `${header}Contract check: failed; the check did not finish within ${CHECK_TIMEOUT_MS / 1000} seconds, so it was stopped. Run it again; a slow download is the usual cause.\n` };
  }
  if (result.status === 0 || result.status === 2) {
    const parsed = parseCheckOutput(result.stdout, { paths: entryPaths(file), file: label });
    let text = header + formatFindings("Contract check", parsed, format);
    if (parsed.other.length > 0) text += `${parsed.other.join("\n")}\n`;
    if (result.status === 2 && parsed.errors.length === 0) text += "Contract check: the check exited 2 without an error line the runner reads; its output is above.\n";
    return { ok: result.status === 0, commit, text };
  }
  const unreadable = result.stdout.split("\n").find((line) => line.startsWith("check: cannot read"));
  if (result.status === 1 && unreadable) {
    return { ok: false, commit, text: `${header}Contract check: failed; the check could not read ${label}: ${unreadable}\n` };
  }
  return {
    ok: false,
    commit,
    text: `${header}Contract check: failed; npx could not download or start the check at pencils-down@${commit} (exit ${result.status ?? "none"}):\n${tail(result.stderr || result.stdout)}`,
  };
}
