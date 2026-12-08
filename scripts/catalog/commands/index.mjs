// index: builds the SemanticIndex for one catalog revision and writes it to a file (C7, C14), with
// one vector set for each embedder named (C6).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { pathExistsAt, resolveCommit } from "../git.mjs";
import { buildIndex, checkIndex } from "../index-builder.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { gitSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";

/** One line for the help text. */
export const summary = "Build the SemanticIndex for one catalog revision.";

/**
 * Builds, checks and writes the index. Nothing is written unless the catalog validates and the
 * index passes its checks.
 * @param {string[]} argv  Options: --revision <ref> (default HEAD); --repository owner/name
 *   (default GITHUB_REPOSITORY); --out <file> (default dist/semantic-index.json); --embedder <id>,
 *   repeatable, one vector set each (default none); --model-dir <folder> (default .cache/model),
 *   the model folder model-fetch fills.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when written, EXIT.FAILED when refused.
 * @throws {UsageError} When no repository is given.
 * @throws {Error} When an embedder is unknown, its model is missing, or catalog/search.yml has no
 *   thresholds for it.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    revision: { type: "string", default: "HEAD" },
    repository: { type: "string" },
    out: { type: "string", default: "dist/semantic-index.json" },
    embedder: { type: "string", multiple: true, default: [] },
    "model-dir": { type: "string", default: ".cache/model" },
  });
  const repository = values.repository ?? io.env.GITHUB_REPOSITORY;
  if (!repository) throw new UsageError("--repository owner/name is required outside GitHub Actions");
  const revision = resolveCommit(values.revision, io.cwd);
  const catalog = loadCatalog(gitSource(revision, io.cwd));
  const validation = validateCatalog({ head: catalog });
  if (validation.errors.length > 0) {
    io.stderr(formatFindings("Validation rules", validation));
    io.stderr(`The catalog at ${revision} does not validate, so no index was built.\n`);
    return EXIT.FAILED;
  }
  const modelDir = resolve(io.cwd, values["model-dir"]);
  const embedders = [];
  for (const id of values.embedder) embedders.push(await loadEmbedder(id, { modelDir }));
  const index = await buildIndex({ catalog, revision, repository, embedders });
  const problems = checkIndex(index, { pathExists: (path) => pathExistsAt(revision, path, io.cwd) });
  if (problems.length > 0) {
    io.stderr(`The index for ${revision} failed its checks, so it was not written:\n${problems.map((p) => `  ${p}`).join("\n")}\n`);
    return EXIT.FAILED;
  }
  const out = resolve(io.cwd, values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(index, null, 2)}\n`);
  const entries = index.records.filter((r) => r.type === "entry").length;
  const domains = index.records.length - entries;
  const entryWord = entries === 1 ? "entry" : "entries";
  const domainWord = domains === 1 ? "domain" : "domains";
  const sets = index.vectorSets.map((set) => set.id);
  const withSets = sets.length === 0 ? "" : `, with vector ${sets.length === 1 ? "set" : "sets"} ${sets.join(", ")}`;
  io.stdout(`Wrote ${values.out}: ${entries} ${entryWord} and ${domains} ${domainWord} at revision ${revision}${withSets}.\n`);
  return EXIT.OK;
}
