// publish: the release steps of the publish-index workflow (C14): create, promote and prune.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { isInitialised, sampleIds } from "../../template-state.mjs";
import { createOrRefreshRelease, discardRelease, KEEP_RELEASES, promoteRelease, pruneReleases, REQUIRED_ASSETS, revisionProblems } from "../publish.mjs";

/** One line for the help text. */
export const summary = "Create, promote or prune index releases (used by the publish-index workflow).";

/**
 * @param {Record<string, any>} values
 * @param {import("../types.mjs").Io} io
 * @returns {string} The full commit from --revision or GITHUB_SHA.
 * @throws {UsageError} When neither gives a 40-character commit.
 */
function revisionFrom(values, io) {
  const revision = values.revision ?? io.env.GITHUB_SHA;
  if (!/^[0-9a-f]{40}$/.test(revision ?? "")) throw new UsageError("--revision must be a full 40-character commit");
  return revision;
}

/**
 * Reads the index and the snapshot a release must carry from the folder.
 * @param {string} dir  Absolute folder.
 * @returns {{problems: string[], index: any, snapshot: any}} problems names each missing file.
 */
function readRequired(dir) {
  const problems = [];
  const [index, snapshot] = REQUIRED_ASSETS.map((name) => {
    const path = join(dir, name);
    if (!existsSync(path)) {
      problems.push(`${dir} has no ${name}`);
      return null;
    }
    return JSON.parse(readFileSync(path, "utf8"));
  });
  return { problems, index, snapshot };
}

/**
 * Runs one publication step.
 * @param {string[]} argv  "create --revision <sha> --dir <folder> --contract-commit <sha>",
 *   "discard --revision <sha>", "promote --revision <sha>" or "prune --keep <n>".
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the step succeeded.
 * @throws {UsageError} When the action or an option is wrong.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(
    argv,
    {
      revision: { type: "string" },
      dir: { type: "string", default: "dist" },
      keep: { type: "string", default: String(KEEP_RELEASES) },
      "contract-commit": { type: "string" },
    },
    { allowPositionals: true },
  );
  const [action] = positionals;
  if (action === "create") {
    const revision = revisionFrom(values, io);
    const contractCommit = values["contract-commit"];
    if (!/^[0-9a-f]{40}$/.test(contractCommit ?? "")) throw new UsageError("--contract-commit must be a full 40-character commit");
    const dir = resolve(io.cwd, values.dir);
    const required = readRequired(dir);
    const problems = required.problems.length > 0 ? required.problems : revisionProblems({ revision, index: required.index, snapshot: required.snapshot });
    if (problems.length > 0) {
      io.stderr(`No release was created for ${revision}:\n${problems.map((problem) => `  ${problem}`).join("\n")}\n`);
      return EXIT.FAILED;
    }
    const files = readdirSync(dir)
      .sort()
      .map((name) => join(dir, name))
      .filter((path) => statSync(path).isFile());
    const sample = isInitialised(io.cwd) ? new Set() : sampleIds().entries;
    const sampleEntries = (required.snapshot.entries ?? []).filter((entry) => sample.has(entry.id)).length;
    const result = createOrRefreshRelease(io.github, { revision, files, contractCommit, sampleEntries });
    io.stdout(`${result.tag}: uploaded ${result.uploaded.join(", ")}\n`);
    return EXIT.OK;
  }
  if (action === "discard") {
    const result = discardRelease(io.github, revisionFrom(values, io));
    io.stdout(`${result.message}\n`);
    return EXIT.OK;
  }
  if (action === "promote") {
    const result = promoteRelease(io.github, revisionFrom(values, io));
    io.stdout(`${result.message}\n`);
    return EXIT.OK;
  }
  if (action === "prune") {
    const keep = Number(values.keep);
    if (!Number.isInteger(keep) || keep < 1) throw new UsageError("--keep must be a whole number of at least 1");
    const removed = pruneReleases(io.github, keep);
    io.stdout(removed.length ? `Removed ${removed.join(", ")}\n` : "Nothing to remove\n");
    return EXIT.OK;
  }
  throw new UsageError("the action must be create, discard, promote or prune");
}
