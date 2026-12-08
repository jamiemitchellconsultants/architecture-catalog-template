// similar: lists the catalog entries closest to a draft's text (B30). The authoring skill runs it to
// refer to entries the catalog already holds by id, and to spot a likely duplicate (B32). It compares
// against the latest published index, fetched with the person's own GitHub sign-in, or with --index
// against a local index file.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { cacheRoot, FetchError, fetchLatestIndex } from "../fetch-index.mjs";
import { chooseVectorSet } from "../search.mjs";
import { draftPassage, formatSimilar, SIMILAR_LIMIT, similarWith } from "../similar.mjs";

/** One line for the help text. */
export const summary = "List the catalog entries closest to a draft's text.";

/**
 * Compares a text, or a draft entry file, with every entry in the index.
 * @param {string[]} argv  Options: --text "<text>" or --file <draft.md>; --limit <n> (default 5);
 *   --index <file> and --model-dir <folder> (default .cache/model) to compare against a local index
 *   file instead of the latest release; --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the comparison ran; EXIT.ERROR when the index could not
 *   be fetched.
 * @throws {UsageError} When neither or both of --text and --file are given, or an option is wrong.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    text: { type: "string" },
    file: { type: "string" },
    limit: { type: "string", default: String(SIMILAR_LIMIT) },
    index: { type: "string" },
    "model-dir": { type: "string" },
    "vector-set": { type: "string" },
  });
  if ((values.text === undefined) === (values.file === undefined)) throw new UsageError('give either --text "<text>" or --file <draft.md>');
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError("--limit must be a whole number of at least 1");
  if (values["model-dir"] !== undefined && values.index === undefined) throw new UsageError("--model-dir goes with --index");
  const text = values.text ?? draftPassage(readFileSync(resolve(io.cwd, values.file), "utf8"));
  if (text.trim() === "") throw new UsageError("the text to compare is empty");

  let index;
  let modelDir;
  let source;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
    modelDir = resolve(io.cwd, values["model-dir"] ?? ".cache/model");
    source = { indexFile: values.index };
  } else {
    try {
      const latest = fetchLatestIndex({ github: io.github, cacheDir: cacheRoot(io.env) });
      ({ index, modelDir } = latest);
      source = { tag: latest.tag };
    } catch (error) {
      if (!(error instanceof FetchError)) throw error;
      io.stderr(`Could not fetch the latest catalog index: ${error.message}\nNo similar entries are shown.\n`);
      return EXIT.ERROR;
    }
  }
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir });
  const { results } = await similarWith({ index, embedder, text, limit });
  io.stdout(formatSimilar({ index, source, results, threshold: vectorSet.thresholds.duplicate }));
  return EXIT.OK;
}
