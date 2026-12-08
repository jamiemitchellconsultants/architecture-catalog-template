// import-compare: the comparison step of a re-import (B55, B56). The catalog-import skill runs it
// after import-fetch, for each entry that cites the fetched repository.

import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { compareEntry, formatComparison } from "../import-compare.mjs";
import { readManifest } from "../import-fetch.mjs";
import { entryMap, loadCatalog } from "../model.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Compare the content an entry cites from a repository with a fetched revision of it.";

/**
 * Compares an entry's cited paths with a folder import-fetch made.
 * @param {string[]} argv  Options: --entry <id> (required); --dir <fetched folder> (required);
 *   --json, which prints the EntryComparison as JSON.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the comparison ran, whatever it found.
 * @throws {UsageError} When an option is missing or the entry does not exist.
 * @throws {Error} When the folder was not made by import-fetch, or the entry cites nothing from it.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    entry: { type: "string" },
    dir: { type: "string" },
    json: { type: "boolean", default: false },
  });
  if (values.entry === undefined || values.dir === undefined) throw new UsageError("--entry <id> and --dir <fetched folder> are both required");
  const manifest = readManifest(values.dir);
  const entry = entryMap(loadCatalog(workingTreeSource(io.cwd))).get(values.entry);
  if (entry === undefined) throw new UsageError(`no entry has the id ${values.entry}`);
  const result = compareEntry({ entry, manifest, cwd: io.cwd });
  io.stdout(values.json ? `${JSON.stringify(result, null, 2)}\n` : formatComparison(result));
  return EXIT.OK;
}
