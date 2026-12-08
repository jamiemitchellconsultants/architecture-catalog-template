// notice: posts or updates the reviewer notice on a pull request (B51, B57). The
// catalog-reviewer-notice job runs it on every pull request, and again whenever the description is
// edited, passing the description in a file; with --print it shows the notice and posts nothing.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { buildNotice, publishNotice } from "../notice.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Post or update the reviewer notice on a pull request.";

/** What each outcome of publishNotice prints. */
const OUTCOMES = Object.freeze({
  posted: (pr) => `Posted the reviewer notice on pull request #${pr}.`,
  updated: (pr) => `Updated the reviewer notice on pull request #${pr}.`,
  unchanged: (pr) => `The reviewer notice on pull request #${pr} is already up to date.`,
  none: (pr) => `No reviewer notice applies to pull request #${pr}; nothing was posted.`,
});

/**
 * Compares the working tree with the base and posts the notice the change calls for.
 * @param {string[]} argv  Options: --base <ref> (required), the pull request's base commit; --pr
 *   <number>, the pull request (required unless --print); --body-file <file>, the pull request's
 *   description, read for the owner team's confirmation (without it, none is recorded); --print,
 *   which writes the notice to standard output and posts nothing.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK; the notice never fails a pull request.
 * @throws {UsageError} When an option is missing or not allowed.
 * @throws {import("../github.mjs").GitHubError} When GitHub cannot be read or written.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    base: { type: "string" },
    pr: { type: "string" },
    "body-file": { type: "string" },
    print: { type: "boolean", default: false },
  });
  if (values.base === undefined) throw new UsageError("--base <ref> is required: the pull request's base commit");
  if (!values.print && !/^[1-9]\d*$/.test(values.pr ?? "")) throw new UsageError("--pr <number> is required unless --print is given");
  let base;
  try {
    base = resolveCommit(values.base, io.cwd);
  } catch {
    throw new UsageError(`--base ${values.base} is not a commit in this repository`);
  }
  const body = values["body-file"] === undefined ? null : readFileSync(resolve(io.cwd, values["body-file"]), "utf8");
  const notice = buildNotice({ head: loadCatalog(workingTreeSource(io.cwd)), changes: changesBetween(base, null, io.cwd), body });
  if (values.print) {
    io.stdout(notice ?? "No reviewer notice applies.\n");
    return EXIT.OK;
  }
  const outcome = publishNotice(io.github, Number(values.pr), notice);
  io.stdout(`${OUTCOMES[outcome](values.pr)}\n`);
  return EXIT.OK;
}
