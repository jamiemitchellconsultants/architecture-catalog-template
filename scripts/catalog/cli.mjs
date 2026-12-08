// The dispatcher behind `node scripts/catalog.mjs <subcommand>`: one command for CI, laptops,
// Docker and the agent skills (ADR 0003).

import { parseArgs } from "node:util";
import { SUBCOMMANDS } from "./commands/registry.mjs";
import { defaultContractProcess } from "./contract-check.mjs";
import { defaultRunner, makeGitHub } from "./github.mjs";

export { SUBCOMMANDS };

/** Exit codes every subcommand returns: 0 all is well, 2 a check failed, 1 a usage or I/O error. */
export const EXIT = Object.freeze({ OK: 0, ERROR: 1, FAILED: 2 });

/** An error in how a subcommand was called; main reports it and returns EXIT.ERROR. */
export class UsageError extends Error {
  /** @param {string} message  What was wrong with the command line. */
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

/**
 * Parses a subcommand's options with node:util parseArgs in strict mode.
 * @param {string[]} argv  Arguments after the subcommand name.
 * @param {Record<string, {type: "string"|"boolean", short?: string, multiple?: boolean, default?: string|boolean|string[]}>} options
 *   parseArgs option definitions.
 * @param {{allowPositionals?: boolean}} [settings]  Whether positional arguments are allowed.
 * @returns {{values: Record<string, any>, positionals: string[]}} The parsed options.
 * @throws {UsageError} When an option is unknown, missing its value or not allowed.
 */
export function parseOptions(argv, options, { allowPositionals = false } = {}) {
  try {
    return parseArgs({ args: argv, options, allowPositionals, strict: true });
  } catch (error) {
    throw new UsageError(error.message);
  }
}

/**
 * Builds the io for a real run: the process's streams, working directory and environment, and
 * GitHub through the gh CLI with the person's own sign-in.
 * @returns {import("./types.mjs").Io}
 */
export function defaultIo() {
  return {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    cwd: process.cwd(),
    env: process.env,
    github: makeGitHub(defaultRunner),
    contract: defaultContractProcess(),
  };
}

/**
 * Renders the help text.
 * @param {Record<string, () => Promise<{summary: string}>>} [registry]  Defaults to SUBCOMMANDS.
 * @returns {Promise<string>} The usage line and every subcommand with its summary, alphabetically.
 */
export async function helpText(registry = SUBCOMMANDS) {
  const lines = ["Usage: node scripts/catalog.mjs <subcommand> [options]", "", "Subcommands:"];
  const names = Object.keys(registry).sort();
  if (names.length === 0) lines.push("  (none yet)");
  const width = Math.max(0, ...names.map((name) => name.length));
  for (const name of names) {
    const { summary } = await registry[name]();
    lines.push(`  ${name.padEnd(width)}  ${summary}`);
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Runs one subcommand.
 * @param {string[]} argv  The command line after "node scripts/catalog.mjs".
 * @param {import("./types.mjs").Io} [io]  Defaults to defaultIo().
 * @param {Record<string, () => Promise<{summary: string, run: Function}>>} [registry]  Defaults to SUBCOMMANDS.
 * @returns {Promise<number>} The exit code: EXIT.OK, EXIT.FAILED or EXIT.ERROR.
 */
export async function main(argv, io = defaultIo(), registry = SUBCOMMANDS) {
  const [name, ...rest] = argv;
  if (name === undefined || name === "help" || name === "--help" || name === "-h") {
    io.stdout(await helpText(registry));
    return EXIT.OK;
  }
  if (!Object.hasOwn(registry, name)) {
    io.stderr(`catalog: unknown subcommand "${name}". Run "node scripts/catalog.mjs help" to list them.\n`);
    return EXIT.ERROR;
  }
  try {
    const command = await registry[name]();
    return await command.run(rest, io);
  } catch (error) {
    io.stderr(`catalog ${name}: ${error.message}\n`);
    return EXIT.ERROR;
  }
}
