// build: rewrites the generated text, the "Who to ask" block in each entry and the guidance domain
// directory (C4). With --check it changes nothing and fails when any of it is out of step; the
// catalog-generated-text job runs it on every pull request.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EXIT, parseOptions } from "../cli.mjs";
import { outOfStepFiles } from "../generate.mjs";
import { loadCatalog } from "../model.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Rewrite the generated text in entries and the domain directory, or with --check report it out of step.";

/** The command a maintainer runs to bring the generated text into step. */
export const BUILD_COMMAND = "node scripts/catalog.mjs build";

/**
 * @param {number} count
 * @returns {string} "1 file" or "<count> files".
 */
function files(count) {
  return count === 1 ? "1 file" : `${count} files`;
}

/**
 * Checks that the generated text in the working tree is in step with the catalog, writing nothing.
 * The catalog-generated-text job runs this through build --check, and validate runs it locally.
 * @param {string} cwd  The root of the catalog's clone.
 * @returns {{ok: boolean, text: string}} Whether it is in step, and whole lines saying so, or
 *   naming each file out of step and the command that brings it into step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function checkGeneratedText(cwd) {
  const source = workingTreeSource(cwd);
  const stale = outOfStepFiles(loadCatalog(source), source);
  if (stale.length === 0) return { ok: true, text: "Generated text: in step with the catalog\n" };
  const lines = stale.map(({ path, exists }) => `  ${path}${exists ? "" : " (missing)"}`);
  return { ok: false, text: `Generated text: ${files(stale.length)} out of step with the catalog\n${lines.join("\n")}\nrun: ${BUILD_COMMAND}\n` };
}

/**
 * Brings the generated text in the working tree into step with the catalog, or checks that it is.
 * @param {string[]} argv  Options: --check, which writes nothing.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the text is (now) in step; EXIT.FAILED when checking
 *   and any file is out of step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, { check: { type: "boolean", default: false } });
  if (values.check) {
    const { ok, text } = checkGeneratedText(io.cwd);
    io.stdout(text);
    return ok ? EXIT.OK : EXIT.FAILED;
  }
  const source = workingTreeSource(io.cwd);
  const stale = outOfStepFiles(loadCatalog(source), source);
  for (const { path, text } of stale) {
    mkdirSync(dirname(join(io.cwd, path)), { recursive: true });
    writeFileSync(join(io.cwd, path), text);
    io.stdout(`Updated ${path}\n`);
  }
  io.stdout(stale.length === 0 ? "Generated text: already in step; nothing to write\n" : `Generated text: ${files(stale.length)} updated\n`);
  return EXIT.OK;
}
