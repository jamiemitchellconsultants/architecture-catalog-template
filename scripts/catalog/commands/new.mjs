// new: starts an entry from the template for its kind (B25), so a maintainer authoring by hand
// begins with every section and its guidance in place.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { CATALOG_DIR, entryPath, ID_PATTERN, KIND_FOLDERS } from "../paths.mjs";

/** One line for the help text. */
export const summary = "Start a new entry from the template for its kind.";

/** The --kind values, each with the entry kind it makes. */
const KINDS = Object.freeze({ pattern: "ArchitecturePattern", technology: "TechnologyChoice" });

/**
 * Copies the template for a kind to the new entry's file.
 * @param {string[]} argv  Options: --kind pattern|technology; --id <id>; --title <title>.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the file is written.
 * @throws {UsageError} When the kind or id is missing or not allowed.
 * @throws {Error} When an entry with that id exists, or the template is missing.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    kind: { type: "string" },
    id: { type: "string" },
    title: { type: "string" },
  });
  if (!Object.hasOwn(KINDS, values.kind ?? "")) throw new UsageError(`--kind must be one of ${Object.keys(KINDS).join(", ")}`);
  if (values.id === undefined || !ID_PATTERN.test(values.id)) {
    throw new UsageError("--id must be a lowercase id of letters, digits and hyphens, starting with a letter, such as event-streaming");
  }
  for (const kind of Object.keys(KIND_FOLDERS)) {
    const existing = entryPath(kind, values.id);
    if (existsSync(join(io.cwd, existing))) throw new Error(`${existing} already exists; ids are unique across both kinds, so choose another id or edit that file`);
  }
  const templatePath = `${CATALOG_DIR}/templates/${values.kind}.md`;
  if (!existsSync(join(io.cwd, templatePath))) throw new Error(`${templatePath} is missing; run this from the catalog repository's root`);
  let text = readFileSync(join(io.cwd, templatePath), "utf8").replace(/^id: .*$/m, `id: ${values.id}`);
  if (values.title !== undefined) text = text.replace(/^title: .*$/m, `title: ${JSON.stringify(values.title)}`);
  const target = entryPath(KINDS[values.kind], values.id);
  mkdirSync(dirname(join(io.cwd, target)), { recursive: true });
  writeFileSync(join(io.cwd, target), text, { flag: "wx" });
  io.stdout(`Created ${target}\nFill in each section, then run: node scripts/catalog.mjs validate\n`);
  return EXIT.OK;
}
