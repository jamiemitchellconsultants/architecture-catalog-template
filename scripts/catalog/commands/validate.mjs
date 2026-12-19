// validate: checks the catalog in the working tree as the pull request's required checks do (C3,
// C5, B27). By default it runs every check, each under its own heading: the validation rules, then
// the CatalogContract's check on a snapshot of the catalog, the generated text, and the secret
// scan when gitleaks is installed. --only runs one of them; the catalog-validation job runs --only
// rules, which includes the contract check (B7). With --base, the rules that compare with what is
// already approved use the catalog at that commit, and the secret scan also scans the commits
// since it, as the pull request's checks do. The snapshot is built at --revision (default HEAD),
// with no model, and the contract check is run only when the validation rules pass.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { runContractCheck } from "../contract-check.mjs";
import { hasUncommittedChanges, linkRepository, pathExistsAt, resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { scanSecrets } from "../secret-scan.mjs";
import { renderSnapshot, SnapshotLimitError } from "../snapshot.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";
import { isInitialised, TEMPLATE_MARKER } from "../../template-state.mjs";
import { checkGeneratedText } from "./build.mjs";
import { indexAtRevision } from "./snapshot.mjs";

/** One line for the help text. */
export const summary = "Check the catalog as the pull request does: validation rules and contract check, generated text and secret scan.";

/** The values --only takes: every check, or one of them. */
export const ONLY = Object.freeze(["all", "rules", "generated-text", "secret-scan"]);

/** What validate says when the validation rules failed, so the contract check was not run. */
export const CONTRACT_NOT_RUN = "Contract check: not run, because the validation rules failed.\n";

const FORMATS = ["text", "github"];

/**
 * Resolves the base given with --base.
 * @param {string} ref  A branch, tag or commit.
 * @param {string} cwd  Repository folder.
 * @returns {string} The commit.
 * @throws {UsageError} When the ref names no commit.
 */
function resolveBase(ref, cwd) {
  try {
    return resolveCommit(ref, cwd);
  } catch {
    throw new UsageError(`--base ${ref} is not a commit in this repository`);
  }
}

/**
 * Runs the validation rules over the working tree's catalog.
 * @param {{cwd: string, revision: string|null, format: "text"|"github"}} input  revision is the
 *   base commit, whose catalog and changes the rules compare with, or null.
 * @returns {{ok: boolean, text: string}} Whether no rule fails, and the findings as whole lines.
 */
function checkRules({ cwd, revision, format }) {
  const base = revision === null ? null : loadCatalog(gitSource(revision, cwd));
  const changes = revision === null ? [] : changesBetween(revision, null, cwd);
  const initialising = revision !== null && pathExistsAt(revision, TEMPLATE_MARKER, cwd) && isInitialised(cwd);
  const result = validateCatalog({ head: loadCatalog(workingTreeSource(cwd)), base, changes, initialising });
  return { ok: result.errors.length === 0, text: formatFindings("Validation rules", result, format) };
}

/**
 * Builds the snapshot at a revision and runs the CatalogContract's check on it (B7, B8, B9).
 * @param {{io: import("../types.mjs").Io, revision: string, repository?: string, format: "text"|"github"}} input
 *   revision is any ref; repository is the --repository option.
 * @returns {Promise<{ok: boolean, text: string}>} ok only when the check passed.
 */
async function checkContract({ io, revision, repository, format }) {
  const links = linkRepository({ given: repository, env: io.env, cwd: io.cwd });
  let built;
  try {
    built = await indexAtRevision({ cwd: io.cwd, revision, repository: links.repository });
  } catch {
    return { ok: false, text: `Contract check: failed; the snapshot is built at a commit, and ${revision} names none here. Run validate in a clone of the catalog, or give --revision <ref>.\n` };
  }
  if (!built.ok) return { ok: false, text: `Contract check: failed; no snapshot was built.\n${built.message}` };
  let rendered;
  try {
    rendered = renderSnapshot(built.index);
  } catch (error) {
    if (!(error instanceof SnapshotLimitError)) throw error;
    return { ok: false, text: `Contract check: failed; ${error.message}.\n` };
  }
  const where = links.from === "none" ? " Its links name local/catalog: give --repository owner/name, or add the catalog's GitHub origin remote." : "";
  let text = `Contract check: snapshot built at ${built.commit}.${where}\n`;
  if (hasUncommittedChanges(io.cwd, "catalog")) text += "Changes under catalog/ that are not committed are not in it.\n";
  const dir = mkdtempSync(join(tmpdir(), "catalog-snapshot-"));
  try {
    const file = join(dir, "catalog-snapshot.json");
    writeFileSync(file, rendered.text);
    const result = runContractCheck({ file, label: "catalog-snapshot.json", process: io.contract, format });
    return { ok: result.ok, text: text + result.text };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Runs the checks.
 * @param {string[]} argv  Options: --only all|rules|generated-text|secret-scan (default all);
 *   --format text|github, where github adds annotations to the findings; --base <ref>;
 *   --revision <ref> (default HEAD), the commit the snapshot is built at; --repository owner/name
 *   for the snapshot's links; --without-contract-check, which leaves the contract check out.
 * @param {import("../types.mjs").Io} io  The secret scan looks for gitleaks on io.env's PATH; the
 *   contract check runs through io.contract.
 * @returns {Promise<number>} EXIT.OK when every check run passes, a skipped secret scan included;
 *   EXIT.FAILED when any fails.
 * @throws {UsageError} When an option value is not allowed or the base names no commit.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    only: { type: "string", default: "all" },
    format: { type: "string", default: "text" },
    base: { type: "string" },
    revision: { type: "string", default: "HEAD" },
    repository: { type: "string" },
    "without-contract-check": { type: "boolean", default: false },
  });
  if (!ONLY.includes(values.only)) throw new UsageError(`--only must be one of ${ONLY.join(", ")}`);
  if (!FORMATS.includes(values.format)) throw new UsageError(`--format must be one of ${FORMATS.join(", ")}`);
  const revision = values.base === undefined ? null : resolveBase(values.base, io.cwd);
  const wanted = (check) => values.only === "all" || values.only === check;
  const results = [];
  if (wanted("rules")) {
    const rules = checkRules({ cwd: io.cwd, revision, format: values.format });
    results.push(rules);
    if (!values["without-contract-check"]) {
      results.push(rules.ok ? await checkContract({ io, revision: values.revision, repository: values.repository, format: values.format }) : { ok: true, text: CONTRACT_NOT_RUN });
    }
  }
  if (wanted("generated-text")) results.push(checkGeneratedText(io.cwd));
  if (wanted("secret-scan")) results.push(scanSecrets({ cwd: io.cwd, env: io.env, base: values.base ?? null }));
  io.stdout(results.map(({ text }) => text).join("\n"));
  return results.every(({ ok }) => ok) ? EXIT.OK : EXIT.FAILED;
}
