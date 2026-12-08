// quality: measures the reference query set against an index and writes the quality report (Q3).
// The publish-index workflow runs it on every new index and attaches the report to the release.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { EXIT, parseOptions } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { FILES } from "../paths.mjs";
import { measureQuality, readQueries, renderQualityReport, TOP } from "../quality.mjs";
import { chooseVectorSet } from "../search.mjs";

/** One line for the help text. */
export const summary = "Measure the reference queries against an index and write the quality report.";

/**
 * Measures and reports. The score never fails the command, so a weak score never stops
 * publication; maintainers act on the report.
 * @param {string[]} argv  Options: --index <file> (default dist/semantic-index.json);
 *   --model-dir <folder> (default .cache/model); --queries <file> (default
 *   catalog/reference-queries.yml); --out <file> (default dist/quality-report.md);
 *   --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK once the report is written, whatever the score.
 * @throws {Error} When a file cannot be read or the query set is malformed.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    index: { type: "string", default: "dist/semantic-index.json" },
    "model-dir": { type: "string", default: ".cache/model" },
    queries: { type: "string", default: FILES.referenceQueries },
    out: { type: "string", default: "dist/quality-report.md" },
    "vector-set": { type: "string" },
  });
  const index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
  const queries = readQueries(readFileSync(resolve(io.cwd, values.queries), "utf8"));
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir: resolve(io.cwd, values["model-dir"]) });
  const { outcomes, found } = await measureQuality({ index, embedder, queries });
  const out = resolve(io.cwd, values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderQualityReport({ index, vectorSet, outcomes, found }));
  if (outcomes.length === 0) {
    io.stdout(`Search quality: no reference queries to measure. Wrote ${values.out}.\n`);
    return EXIT.OK;
  }
  const percent = Math.round((found / outcomes.length) * 100);
  io.stdout(`Search quality: ${found} of ${outcomes.length} reference queries found in the first ${TOP} (${percent}%). Wrote ${values.out}.\n`);
  return EXIT.OK;
}
