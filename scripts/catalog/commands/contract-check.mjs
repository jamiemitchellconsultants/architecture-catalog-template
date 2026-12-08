// contract-check: runs the CatalogContract's check on a snapshot file (C17, ADR 0009), at the
// commit the contract's major tag points at, and names that commit.

import { appendFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { runContractCheck } from "../contract-check.mjs";

/** One line for the help text. */
export const summary = "Run the CatalogContract's check on a snapshot file, at the commit its major tag names.";

const FORMATS = ["text", "github"];

/**
 * Runs the check.
 * @param {string[]} argv  One snapshot file; --format text|github (default text).
 * @param {import("../types.mjs").Io} io  Appends commit=<sha> to io.env.GITHUB_OUTPUT when set
 *   and the check passed.
 * @returns {Promise<number>} EXIT.OK when the check passed; EXIT.FAILED otherwise.
 * @throws {UsageError} When there is not exactly one file, it does not exist, or the format is unknown.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(argv, { format: { type: "string", default: "text" } }, { allowPositionals: true });
  if (positionals.length !== 1) throw new UsageError("give one snapshot file: contract-check <file>");
  if (!FORMATS.includes(values.format)) throw new UsageError(`--format must be one of ${FORMATS.join(", ")}`);
  const [label] = positionals;
  const file = resolve(io.cwd, label);
  if (!existsSync(file)) throw new UsageError(`no file ${label}`);
  const result = runContractCheck({ file, label, process: io.contract, format: values.format });
  io.stdout(result.text);
  if (result.ok && io.env.GITHUB_OUTPUT) appendFileSync(io.env.GITHUB_OUTPUT, `commit=${result.commit}\n`);
  return result.ok ? EXIT.OK : EXIT.FAILED;
}
