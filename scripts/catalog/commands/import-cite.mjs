// import-cite: prints the SourceCitation for one ExtractedFact of a fetched extract (B9, B10), so
// that an agent pastes a citation and never types a commit or a line range by hand.

import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { citationYaml, factCitation, findFact, readExtract } from "../extract.mjs";
import { readManifest } from "../import-fetch.mjs";

/** One line for the help text. */
export const summary = "Print the citation for one fact of a fetched group repository's code extract.";

/**
 * Prints one fact's citation as a YAML item for an entry's sources.
 * @param {string[]} argv  Options: --dir <fetched folder> (required); --fact <id>, such as F12 (required).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the citation on stdout; EXIT.FAILED when the folder holds
 *   no extract that can be read, or the fact is not on its pages or is superseded, with why on
 *   stderr and nothing on stdout.
 * @throws {UsageError} When an option is missing or the fact id is malformed.
 * @throws {Error} When the folder was not made by import-fetch.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, { dir: { type: "string" }, fact: { type: "string" } });
  if (values.dir === undefined || values.fact === undefined) throw new UsageError("--dir <fetched folder> and --fact <id> are both required");
  if (!/^F[1-9]\d*$/.test(values.fact)) throw new UsageError(`--fact takes a fact id such as F12; found "${values.fact}"`);
  const manifest = readManifest(values.dir);
  const extract = readExtract(values.dir);
  if (!extract.present || extract.source === null) {
    io.stderr(`${manifest.repository} at ${manifest.revision} holds no code extract this toolkit can read, so there is nothing to cite.\n`);
    return EXIT.FAILED;
  }
  const found = findFact(extract, values.fact);
  if (found === null) {
    io.stderr(`No page of the extract holds ${values.fact}. Cite only a fact import-fetch listed.\n`);
    return EXIT.FAILED;
  }
  const { superseded } = found.fact;
  if (superseded !== null) {
    const replaced = superseded.replacements.length > 0 ? ` Cite ${superseded.replacements.join(" or ")} instead, if it says what the draft needs.` : " Nothing replaces it.";
    io.stderr(`${values.fact} is superseded (${superseded.cause}: ${superseded.reason}), so it cannot be cited.${replaced}\n`);
    return EXIT.FAILED;
  }
  io.stdout(citationYaml(factCitation({ repository: manifest.repository, revision: manifest.revision, page: found.page, fact: found.fact })));
  return EXIT.OK;
}
