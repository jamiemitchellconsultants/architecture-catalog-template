// import-fetch: the deterministic start of a RepositoryImport (B52, B53). The catalog-import skill
// runs it, then reads only the folder it names, makes no claim that depends on the content it lists
// as unreadable (B58), and discards that folder when the import is done.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { discardFetched, fetchRepository, formatFetch, ImportProblem, unreadableMarkers } from "../import-fetch.mjs";
import { loadCatalog } from "../model.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Clone a group repository at one revision into a temporary folder for an import.";

/**
 * Fetches a repository, or discards a fetched folder.
 * @param {string[]} argv  Options: --repository <owner/name|Git URL|local path> (required unless
 *   --discard); --revision <branch, tag or commit>; --paths <a,b>; --out <manifest.json>, a copy of
 *   the manifest; or --discard <folder> alone.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the repository was fetched, even with some paths
 *   missing, or the folder discarded; EXIT.FAILED when the repository, the revision or every named
 *   path cannot be used, with no folder left behind.
 * @throws {UsageError} When an option is missing or not allowed, or catalog/catalog.yml lists
 *   markers of unconverted content that are not regular expressions.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    repository: { type: "string" },
    revision: { type: "string" },
    paths: { type: "string" },
    out: { type: "string" },
    discard: { type: "string" },
  });
  if (values.discard !== undefined) {
    if (Object.keys(values).length > 1) throw new UsageError("--discard <folder> takes no other option");
    const outcome = discardFetched(values.discard);
    io.stdout(outcome === "discarded" ? `Discarded ${values.discard}\n` : `${values.discard} does not exist; nothing to discard.\n`);
    return EXIT.OK;
  }
  if (values.repository === undefined) throw new UsageError("--repository <owner/name, Git URL or local path> is required");
  const markers = unreadableMarkers(loadCatalog(workingTreeSource(io.cwd)).settings);
  let manifest;
  try {
    manifest = fetchRepository({
      repository: values.repository,
      revision: values.revision,
      paths: values.paths === undefined ? [] : values.paths.split(","),
      cwd: io.cwd,
      markers,
    });
  } catch (error) {
    if (!(error instanceof ImportProblem)) throw error;
    io.stderr(`Cannot import: ${error.message}. No draft can be made from it, and nothing was fetched or pushed.\n`);
    return EXIT.FAILED;
  }
  if (values.out !== undefined) writeFileSync(resolve(io.cwd, values.out), `${JSON.stringify(manifest, null, 2)}\n`);
  io.stdout(formatFetch(manifest));
  return EXIT.OK;
}
