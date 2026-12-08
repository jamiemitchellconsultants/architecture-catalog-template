// Helpers shared by the acceptance tests (05-acceptance.md). Not a test file itself: the test glob
// only runs *.test.mjs files.
//
// The local layer runs each walkthrough's scenario against a temporary clone whose origin/main holds
// the frozen acceptance baseline, scripts/acceptance/fixtures/approved-catalog/: the catalog as the
// template inherited it (ADR 0012), so the suite passes in any copy whatever its own catalog/ holds.
// Tests that need the real search model run only when CATALOG_MODEL_DIR names a folder that
// model-fetch has filled. The deployed layer runs only when CATALOG_ACCEPTANCE_DEPLOYED is 1.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../catalog/cli.mjs";
import { defaultContractProcess } from "../catalog/contract-check.mjs";
import { captureIo, gitRepoWithOrigin, writeFiles } from "../catalog/test-support.mjs";
import { originRepository, TEMPLATE_REPOSITORY } from "../template-state.mjs";

/** The root of this repository. */
export const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The frozen acceptance baseline: the catalog as the template inherited it (ADR 0012, B33). */
export const APPROVED_CATALOG_DIR = join(REPO_ROOT, "scripts/acceptance/fixtures/approved-catalog");

/** The folder model-fetch filled with the real search model, or undefined. */
export const MODEL_DIR = process.env.CATALOG_MODEL_DIR;

/** The skip reason for tests that need the real model, or false when they can run. */
export const NEEDS_MODEL = MODEL_DIR ? false : "set CATALOG_MODEL_DIR to a folder filled by model-fetch to run with the real search model";

/** The skip reason for the deployed layer, or false when it runs. */
export const NEEDS_DEPLOYED =
  process.env.CATALOG_ACCEPTANCE_DEPLOYED === "1" ? false : "set CATALOG_ACCEPTANCE_DEPLOYED=1, signed in with gh, to run against the deployed catalog";

/** The deployed catalog's repository: CATALOG_ACCEPTANCE_REPOSITORY, else this checkout's origin, else the template (B27). */
export const DEPLOYED_REPOSITORY = process.env.CATALOG_ACCEPTANCE_REPOSITORY ?? originRepository(REPO_ROOT) ?? TEMPLATE_REPOSITORY;

/** @returns {import("../catalog/types.mjs").ContractProcess} The real git ls-remote and npx, which need GitHub. */
export const realContract = () => defaultContractProcess();

/** The real search model's embedder id. */
export const REAL_EMBEDDER = "bge-small-en-v1.5-q8";

/** Search settings for the fake embedder, added to the clone's catalog/search.yml. */
const FAKE_SETTINGS = "  fake-test:\n    relevanceThreshold: 0.3\n    tieMargin: 0.02\n    duplicateThreshold: 0.9\n";

/**
 * Reads every file under a folder.
 * @param {string} root  The folder.
 * @param {string} prefix  What to put before each path, such as "catalog".
 * @returns {Record<string, string>} Path, with forward slashes, → text.
 */
function readTree(root, prefix) {
  const files = {};
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    const key = `${prefix}/${name}`;
    if (statSync(path).isDirectory()) Object.assign(files, readTree(path, key));
    else files[key] = readFileSync(path, "utf8");
  }
  return files;
}

/**
 * @returns {Record<string, string>} The approved catalog: every file in the frozen acceptance
 *   baseline, as catalog/<path>, with the fake embedder's search settings added to catalog/search.yml.
 */
export function approvedCatalogFiles() {
  const files = readTree(APPROVED_CATALOG_DIR, "catalog");
  files["catalog/search.yml"] = `${files["catalog/search.yml"].trimEnd()}\n${FAKE_SETTINGS}`;
  return files;
}

/**
 * Makes a temporary clone for one walkthrough. Its origin/main, and its working tree, hold the
 * approved catalog, as the scratch branch in the walkthroughs' local setup does.
 * @returns {ReturnType<typeof gitRepoWithOrigin> & {write: (files: Record<string, string|null>) => void, read: (path: string) => string}}
 *   write changes files in the working tree (null deletes one); read reads one.
 */
export function acceptanceClone() {
  const repo = gitRepoWithOrigin(approvedCatalogFiles());
  return {
    ...repo,
    write: (files) => writeFiles(repo.root, files),
    read: (path) => readFileSync(join(repo.root, path), "utf8"),
  };
}

/**
 * Runs one catalog subcommand in a folder, as a person runs it.
 * @param {string} cwd  The folder to run it in.
 * @param {string[]} args  The subcommand and its options.
 * @param {{env?: Record<string, string>, runner?: Function, contract?: import("../catalog/types.mjs").ContractProcess}} [options]
 *   runner replaces gh; contract replaces the contract check's processes, which otherwise pass
 *   with nothing to report. Pass realContract() to run the CatalogContract's own check.
 * @returns {Promise<{code: number, out: string, err: string}>} Its exit code and what it wrote.
 */
export async function catalog(cwd, args, { env = {}, runner, contract } = {}) {
  const c = captureIo({ cwd, env, runner, ...(contract ? { contract } : {}) });
  const code = await main(args, c.io);
  return { code, out: c.stdout(), err: c.stderr() };
}

/** The walkthroughs' "Check": the validation rules against the approved catalog. */
export const CHECK = ["validate", "--only", "rules", "--base", "origin/main"];

/**
 * Builds a local index of what is committed in the clone, as "Build a local index" does.
 * @param {string} cwd  The clone.
 * @param {{real?: boolean}} [options]  real uses the real model from CATALOG_MODEL_DIR; otherwise
 *   the fake embedder, which needs no model.
 * @returns {Promise<{index: object, file: string, out: string}>} The index, its file and what the
 *   command printed.
 * @throws {Error} When the index command fails.
 */
export async function buildLocalIndex(cwd, { real = false } = {}) {
  const file = "dist/semantic-index.json";
  const args = ["index", "--revision", "HEAD", "--repository", DEPLOYED_REPOSITORY, "--out", file, "--embedder", real ? REAL_EMBEDDER : "fake-test"];
  if (real) args.push("--model-dir", MODEL_DIR);
  const result = await catalog(cwd, args);
  if (result.code !== 0) throw new Error(`index failed (${result.code}):\n${result.err}`);
  return { index: JSON.parse(readFileSync(join(cwd, file), "utf8")), file, out: result.out };
}

/**
 * Searches a local index, as "Search locally" does.
 * @param {string} cwd  The clone holding dist/semantic-index.json.
 * @param {string[]} args  The query and any options.
 * @param {{real?: boolean}} [options]  real searches the real model's vector set.
 * @returns {Promise<{code: number, out: string, err: string}>}
 */
export function searchLocal(cwd, args, { real = false } = {}) {
  const extra = real ? ["--model-dir", MODEL_DIR] : [];
  return catalog(cwd, ["search", "--index", "dist/semantic-index.json", ...extra, ...args]);
}

/**
 * Commits everything in the clone.
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @param {string} [message]
 * @returns {string} The new commit.
 */
export function commitAll(clone, message = "acceptance") {
  clone.run("add", "-A");
  clone.run("commit", "-q", "--allow-empty", "-m", message);
  return clone.run("rev-parse", "HEAD");
}

/**
 * @param {object} index  A SemanticIndexFile.
 * @param {string} id  An entry's id.
 * @returns {object} The entry's record.
 * @throws {Error} When the index has no such entry.
 */
export function entryRecord(index, id) {
  const record = index.records.find((r) => r.type === "entry" && r.id === id);
  if (!record) throw new Error(`the index has no entry ${id}`);
  return record;
}

/**
 * @param {string} out  Search output.
 * @returns {string[]} The title of each numbered result, in order; a domain as "Domain: <name>".
 */
export function resultTitles(out) {
  return [...out.matchAll(/^\d+\. (.+?)(?: — .*)?$/gm)].map((m) => m[1]);
}

/**
 * @param {string} root  A folder.
 * @param {string} path  An absolute path.
 * @returns {boolean} Whether the path is inside the folder.
 */
export function isInside(root, path) {
  const rel = relative(root, path);
  return rel !== "" && !rel.startsWith("..") && !rel.startsWith(sep);
}

/**
 * Checks a quality report against Q3: it states the measure on every publication, and once the
 * catalog holds enough entries for the target to be in force, the set has at least 30 queries and
 * at least 80% of them are found in the first five results.
 * @param {string} report  The text of quality-report.md.
 * @returns {string[]} What does not meet Q3; empty when it does.
 */
export function q3Misses(report) {
  const measure = report.match(/Reference queries: (\d+)\. Found in the first 5 results: (\d+)/);
  if (!measure) return ["the report does not state the number of queries and how many were found"];
  const [queries, found] = measure.slice(1).map(Number);
  if (/^- The target is not yet in force: it applies once the catalog holds at least \d+ entries, and it holds \d+\.$/m.test(report)) return [];
  if (!/^- The target is in force: /m.test(report)) return ["the report does not say whether the target is in force"];
  const misses = [];
  if (queries < 30) misses.push(`the target is in force and the set has ${queries} queries, not at least 30`);
  if (found / queries < 0.8) misses.push(`the target is in force and ${found} of ${queries} were found in the first five`);
  return misses;
}

/**
 * Lists the values of a CatalogSnapshot that its SemanticIndex does not hold (Q4). The contract's
 * own field names, its version, the lower-case strengths, the kinds and applicability written as
 * "dimension:value" are allowed, because the snapshot derives them from what the index holds.
 * @param {object} snapshot  A CatalogSnapshot.
 * @param {object} index  The SemanticIndexFile at the same revision.
 * @returns {string[]} "<path>: <value>" for each value the index does not hold; empty when none.
 */
export function valuesNotInIndex(snapshot, index) {
  const indexText = JSON.stringify(index);
  const derived = new Set(["required", "preferred", "permitted", "discouraged", "prohibited", "pattern", "technology"]);
  const held = (value) => indexText.includes(JSON.stringify(value));
  const leaks = [];
  const visit = (value, path) => {
    if (Array.isArray(value)) value.forEach((item, i) => visit(item, `${path}[${i}]`));
    else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) visit(item, `${path}.${key}`);
    else if (typeof value === "string") {
      if (path === ".contractVersion" || derived.has(value)) return;
      if (/\.applicability\[\d+\]$/.test(path) && value.split(":").every(held)) return;
      if (!held(value)) leaks.push(`${path}: ${value}`);
    } else if (typeof value === "number" && !indexText.includes(String(value))) leaks.push(`${path}: ${value}`);
  };
  visit(snapshot, "");
  return leaks;
}
