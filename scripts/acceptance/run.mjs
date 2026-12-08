#!/usr/bin/env node
// Runs the executable acceptance tests (05-acceptance.md) in one environment, on Windows, Mac or
// Linux alike:
//
//   node scripts/acceptance/run.mjs local [--model-dir <folder>]
//   node scripts/acceptance/run.mjs deployed [--repository <owner/name>]
//
// local runs the local layer against temporary clones of this repository's catalog. With
// --model-dir, a folder that model-fetch has filled, it also runs the tests of search by meaning
// and times search (Q4); without it, those are skipped and say so. deployed runs the read-only
// checks against the deployed catalog with your own gh sign-in. npm run acceptance and
// npm run acceptance:deployed run the same.

import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { originRepository, TEMPLATE_REPOSITORY } from "../template-state.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = resolve(HERE, "../..");

/** The Q4 timing test, kept with the toolkit's tests, that the local run includes. */
const Q4_TIMING = join(ROOT, "scripts/catalog/search.timing.model.test.mjs");

/** The message the deployed run prints when the copy has no deployed acceptance tests (B17). */
export const NO_DEPLOYED_TESTS = "There are no deployed acceptance tests in this catalog: init-catalog removed the template's, which check its own published sample.";

/**
 * @param {string[]} files  The deployed run's test files.
 * @returns {string|null} NO_DEPLOYED_TESTS when there are none, so the run says so and succeeds; otherwise null.
 */
export function deployedSummary(files) {
  return files.length === 0 ? NO_DEPLOYED_TESTS : null;
}

/**
 * @param {string} name  An acceptance test file's name.
 * @returns {boolean} Whether it is a deployed-layer file: deployed.acceptance.mjs, or one ending
 *   in .deployed.acceptance.mjs.
 */
const isDeployed = (name) => name === "deployed.acceptance.mjs" || name.endsWith(".deployed.acceptance.mjs");

/**
 * Works out which test files and environment one run needs.
 * @param {string[]} argv  The arguments after the script's name.
 * @param {Record<string, string|undefined>} inherited  The environment to start from.
 * @returns {{files: string[], env: Record<string, string|undefined>}} The test files, and the
 *   environment to run them in. NODE_TEST_CONTEXT is always left out: inherited from an enclosing
 *   node --test, it makes the nested run report to that parent and exit 0 whatever fails.
 * @throws {Error} When the environment is neither local nor deployed, or an option is unknown.
 */
export function plan(argv, inherited = process.env) {
  const env = { ...inherited, NODE_TEST_CONTEXT: undefined };
  const { values, positionals } = parseArgs({
    args: argv,
    options: { "model-dir": { type: "string" }, repository: { type: "string" } },
    allowPositionals: true,
    strict: true,
  });
  const where = positionals[0] ?? "local";
  const acceptance = readdirSync(HERE).filter((name) => name.endsWith(".acceptance.mjs")).sort();
  if (where === "local") {
    const files = acceptance.filter((name) => !isDeployed(name)).map((name) => join(HERE, name));
    const modelDir = values["model-dir"] ? resolve(values["model-dir"]) : env.CATALOG_MODEL_DIR;
    return { files: [...files, Q4_TIMING], env: { ...env, CATALOG_MODEL_DIR: modelDir, CATALOG_ACCEPTANCE_DEPLOYED: undefined } };
  }
  if (where === "deployed") {
    const repository = values.repository ?? env.CATALOG_ACCEPTANCE_REPOSITORY ?? originRepository(ROOT) ?? TEMPLATE_REPOSITORY;
    return { files: acceptance.filter(isDeployed).map((name) => join(HERE, name)), env: { ...env, CATALOG_ACCEPTANCE_DEPLOYED: "1", CATALOG_ACCEPTANCE_REPOSITORY: repository } };
  }
  throw new Error(`the environment must be local or deployed; found "${where}"`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { files, env } = plan(process.argv.slice(2));
    const summary = env.CATALOG_ACCEPTANCE_DEPLOYED === "1" ? deployedSummary(files) : null;
    if (summary !== null) {
      process.stdout.write(`${summary}\n`);
      process.exitCode = 0;
    } else {
      const clean = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined));
      const result = spawnSync(process.execPath, ["--test", "--test-concurrency=1", ...files], { cwd: ROOT, env: clean, stdio: "inherit" });
      process.exitCode = result.status ?? 1;
    }
  } catch (error) {
    process.stderr.write(`acceptance: ${error.message}\n`);
    process.exitCode = 1;
  }
}
