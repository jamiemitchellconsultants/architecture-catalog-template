// required-checks: shows, or adds, the catalog's required checks on the default branch (B26).

import { EXIT, parseOptions } from "../cli.mjs";
import { applyRequiredChecks, REQUIRED_CHECKS, requiredChecksOn } from "../required-checks.mjs";

/** One line for the help text. */
export const summary = "Show, or with --apply add, the catalog's required checks on the default branch.";

/**
 * @param {string[]} argv  Options: --branch <name> (default main); --apply.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when every catalog check is required (or was just added);
 *   EXIT.FAILED when showing and any is missing.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    branch: { type: "string", default: "main" },
    apply: { type: "boolean", default: false },
  });
  if (values.apply) {
    const { added } = applyRequiredChecks(io.github, values.branch);
    io.stdout(added.length ? `Added to ${values.branch}: ${added.join(", ")}\n` : `Every catalog check is already required on ${values.branch}\n`);
    return EXIT.OK;
  }
  const current = requiredChecksOn(io.github, values.branch) ?? [];
  const missing = REQUIRED_CHECKS.filter((name) => !current.includes(name));
  if (missing.length === 0) {
    io.stdout(`Every catalog check is required on ${values.branch}\n`);
    return EXIT.OK;
  }
  io.stdout(`Missing on ${values.branch}: ${missing.join(", ")}\nRun with --apply, as the repository owner, to add them.\n`);
  return EXIT.FAILED;
}
