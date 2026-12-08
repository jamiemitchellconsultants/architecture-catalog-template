// search: the reference search (C9). Fetches the latest published index and its model with the
// developer's own GitHub sign-in, embeds the query locally and prints the closest entries and
// domains as plain text (B14 to B17, B41, B42, Q7). --strength and --tag narrow it to entries of
// those strengths with those applicability tags (B18). With --index it searches a local index file.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { cacheRoot, FetchError, fetchLatestIndex } from "../fetch-index.mjs";
import { STRENGTHS } from "../model.mjs";
import { chooseVectorSet, DEFAULT_LIMIT, formatResults, parseTag, searchWith } from "../search.mjs";

/** One line for the help text. */
export const summary = "Search the latest published catalog index in your own words.";

/**
 * Runs one search.
 * @param {string[]} argv  The query, in words; options: --limit <n> (default 5); --strength <s>,
 *   repeatable, to return only entries with one of those strengths; --tag <dimension:value>,
 *   repeatable, to return only entries with every one of those tags; --index <file> and
 *   --model-dir <folder> (default .cache/model) to search a local index file instead of the latest
 *   release; --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the search ran, whether or not anything matched;
 *   EXIT.ERROR when the index could not be fetched (B16).
 * @throws {UsageError} When there is no query or an option is wrong.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(
    argv,
    {
      limit: { type: "string", default: String(DEFAULT_LIMIT) },
      index: { type: "string" },
      "model-dir": { type: "string" },
      "vector-set": { type: "string" },
      strength: { type: "string", multiple: true, default: [] },
      tag: { type: "string", multiple: true, default: [] },
    },
    { allowPositionals: true },
  );
  const query = positionals.join(" ").trim();
  if (query === "") throw new UsageError('say what you need in your own words, for example: node scripts/catalog.mjs search "stop one slow service taking my app down"');
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError("--limit must be a whole number of at least 1");
  if (values["model-dir"] !== undefined && values.index === undefined) throw new UsageError("--model-dir goes with --index");
  for (const strength of values.strength) {
    if (!STRENGTHS.includes(strength)) throw new UsageError(`--strength must be one of ${STRENGTHS.join(", ")}; found "${strength}"`);
  }
  let tags;
  try {
    tags = values.tag.map(parseTag);
  } catch (error) {
    throw new UsageError(`--tag: ${error.message}`);
  }
  const filters = { strengths: values.strength, tags };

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
      io.stderr(`Could not fetch the latest catalog index: ${error.message}\nNo results are shown.\n`);
      return EXIT.ERROR;
    }
  }
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir });
  const ranking = await searchWith({ index, embedder, query, limit, filters });
  io.stdout(formatResults({ index, source, query, ranking, filters }));
  return EXIT.OK;
}
