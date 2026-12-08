// check-urls: confirms that each address a draft cites responds (B29). The authoring skill runs it
// on every reference it means to cite, and drops or replaces any that fail.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { parseDocument } from "../markdown.mjs";
import { checkUrls, citedUrls, formatUrlChecks } from "../urls.mjs";

/** One line for the help text. */
export const summary = "Check that each cited address responds.";

/**
 * Checks the addresses given, or those an entry cites.
 * @param {string[]} argv  Addresses as positionals, or --entry <file> to check the url of each of
 *   that entry's sources.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when every address responded, EXIT.FAILED when any did not.
 * @throws {UsageError} When there are both addresses and --entry, or neither.
 * @throws {Error} When the entry file cannot be read or parsed.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(argv, { entry: { type: "string" } }, { allowPositionals: true });
  if (values.entry !== undefined && positionals.length > 0) throw new UsageError("give either addresses or --entry <file>, not both");
  let urls = positionals;
  if (values.entry !== undefined) {
    const doc = parseDocument(readFileSync(resolve(io.cwd, values.entry), "utf8"));
    if (doc.error) throw new Error(`${values.entry}: ${doc.error}`);
    urls = citedUrls(doc);
    if (urls.length === 0) {
      io.stdout(`${values.entry} cites no external address.\n`);
      return EXIT.OK;
    }
  }
  if (urls.length === 0) throw new UsageError("give one or more addresses, or --entry <file>");
  const checks = await checkUrls(urls);
  io.stdout(formatUrlChecks(checks));
  return checks.every((check) => check.ok) ? EXIT.OK : EXIT.FAILED;
}
