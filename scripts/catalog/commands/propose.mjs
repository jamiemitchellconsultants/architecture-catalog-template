// propose: saves a draft the maintainer has accepted (B31). It puts the catalog changes on a new
// branch, brings the generated text into step, runs the validation rules against the base, and
// only when they pass commits, pushes and opens the pull request through REST, with a description
// that lists the sources for the reviewer, lists the content an import could not read against
// each draft (B58), states who can read entries drawn from a group repository with the
// maintainer's confirmation (B57), and carries the AI-Fingerprint (B29, B26).
// It uses the maintainer's own Git credentials and gh sign-in, and stores neither (Q5).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { computeFingerprint, git } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { CATALOG_DIR, classifyPath } from "../paths.mjs";
import { citationsOf, confirmationLine, evidenceOf, parseUnreadable, renderDescription, ROUTES } from "../pr-description.mjs";
import { findFact, readExtract } from "../extract.mjs";
import { formatFindings } from "../report.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";
import { run as build } from "./build.mjs";
import { writeRecordFromFetch } from "./import-record.mjs";

/** One line for the help text. */
export const summary = "Save an accepted draft: new branch, generated text and validation, then commit, push and open the pull request.";

/**
 * Refreshes the ExtractRecord of the group a fetch holds, so it is committed with the drafts that
 * cite it (B2). A group with no extract, or one the reader refused in part, keeps its record as it
 * is, and the line says why.
 * @param {string} dir  The fetched folder.
 * @param {string} cwd  The catalog's clone.
 * @returns {string} One line for the maintainer.
 */
export function refreshRecord(dir, cwd) {
  try {
    const { path } = writeRecordFromFetch({ dir, cwd });
    return `Refreshed ${path} from the fetch.\n`;
  } catch (error) {
    return `The extract record was not refreshed: ${error.message}\n`;
  }
}

/** What propose says when validation fails. */
export const NOTHING_SAVED = "Nothing was committed or pushed. Fix the findings and run propose again.";

/**
 * @param {string} output  Git output with one path per line.
 * @returns {string[]} The paths that are not under catalog/.
 */
function outsideCatalog(output) {
  return output.split("\n").filter((path) => path !== "" && !path.startsWith(`${CATALOG_DIR}/`));
}

/**
 * Describes the entries a change adds or changes.
 * @param {import("../types.mjs").Catalog} head  The catalog in the working tree.
 * @param {import("../types.mjs").Change[]} changes  The changes from the base.
 * @returns {{entries: import("../pr-description.mjs").DescribedEntry[], files: import("../types.mjs").EntryFile[]}}
 *   entries for the description, and the entry files themselves, in path order. Deleted entries
 *   are left out.
 */
export function changedEntries(head, changes) {
  const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
  const files = changes
    .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry" && byPath.has(change.path))
    .map((change) => ({ change, entry: byPath.get(change.path) }));
  return {
    entries: files.map(({ change, entry }) => ({
      id: entry.id,
      title: typeof entry.doc.frontmatter.title === "string" ? entry.doc.frontmatter.title : entry.id,
      path: entry.path,
      change: change.status === "A" ? "added" : "changed",
    })),
    files: files.map(({ entry }) => entry),
  };
}

/**
 * @param {import("../pr-description.mjs").DescribedEntry[]} entries
 * @returns {string} "Add <title> to the catalog" or "Change <title> in the catalog" for one entry;
 *   "Add or change <n> catalog entries" for several; "Change the catalog" for none.
 */
export function defaultTitle(entries) {
  if (entries.length === 1) {
    const [entry] = entries;
    return entry.change === "added" ? `Add ${entry.title} to the catalog` : `Change ${entry.title} in the catalog`;
  }
  return entries.length === 0 ? "Change the catalog" : `Add or change ${entries.length} catalog entries`;
}

/**
 * Proposes the catalog changes in the working tree as a pull request.
 * @param {string[]} argv  Options: --branch <name> (required); --title <title> (default from the
 *   entries); --message <commit message> (default the title); --route DirectAuthoring|
 *   StructuredAuthoring|RepositoryImport (default DirectAuthoring); --base <branch> (default main),
 *   the branch the pull request merges into; --confirmation-file <file>, the maintainer's
 *   confirmation, in their own words, that the owner team of each GroupRepository the entries cite
 *   allows the catalog's readers to read what was taken; --unreadable-file <file>, JSON listing for
 *   each draft entry's id the content the import could not read, as parseUnreadable describes;
 *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
 *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
 *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17)
 *   and the group's ExtractRecord is refreshed (B2); --no-record, which leaves that record as it is (B2);
 *   --dry-run, which stops after validation, on the current branch, and prints the description.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
 *   EXIT.FAILED when validation fails, with nothing committed or pushed; EXIT.ERROR when propose
 *   refuses to start, or the pull request could not be opened after the push.
 * @throws {UsageError} When an option is missing or not allowed, the confirmation file is empty,
 *   or the unreadable-content file is not JSON of the expected shape.
 * @throws {import("../git.mjs").GitError} When fetching, committing or pushing fails.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    branch: { type: "string" },
    title: { type: "string" },
    message: { type: "string" },
    route: { type: "string", default: "DirectAuthoring" },
    base: { type: "string", default: "main" },
    "confirmation-file": { type: "string" },
    "mandate-file": { type: "string" },
    "unreadable-file": { type: "string" },
    fetched: { type: "string" },
    "no-record": { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
  });
  if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
  if (!ROUTES.includes(values.route)) throw new UsageError(`--route must be one of ${ROUTES.join(", ")}`);
  let confirmation = null;
  if (values["confirmation-file"] !== undefined) {
    confirmation = confirmationLine(readFileSync(resolve(io.cwd, values["confirmation-file"]), "utf8"));
    if (confirmation === null) throw new UsageError(`the confirmation file ${values["confirmation-file"]} is empty; write the maintainer's confirmation in it`);
  }
  let mandate = null;
  if (values["mandate-file"] !== undefined) {
    mandate = confirmationLine(readFileSync(resolve(io.cwd, values["mandate-file"]), "utf8"));
    if (mandate === null) throw new UsageError(`the mandate file ${values["mandate-file"]} is empty; write the statement of the mandate in it`);
  }
  let unreadableById = new Map();
  if (values["unreadable-file"] !== undefined) {
    try {
      unreadableById = parseUnreadable(readFileSync(resolve(io.cwd, values["unreadable-file"]), "utf8"));
    } catch (error) {
      throw new UsageError(`the unreadable-content file ${values["unreadable-file"]}: ${error.message}`);
    }
  }
  const cwd = io.cwd;
  const run = (...args) => git(args, { cwd });
  try {
    run("check-ref-format", "--branch", values.branch);
  } catch {
    throw new UsageError(`--branch ${values.branch} is not a valid branch name`);
  }

  const staged = outsideCatalog(run("diff", "--cached", "--name-only"));
  if (staged.length > 0) {
    io.stderr(`propose saves only catalog/ files, and these other files are staged:\n${staged.map((path) => `  ${path}`).join("\n")}\nUnstage them with: git restore --staged <file>\n`);
    return EXIT.ERROR;
  }
  run("fetch", "--quiet", "origin", values.base);
  const baseRef = `origin/${values.base}`;
  const mergeBase = run("merge-base", baseRef, "HEAD").trim();
  const committed = outsideCatalog(run("diff", "--name-only", mergeBase, "HEAD"));
  if (committed.length > 0) {
    io.stderr(`propose saves only catalog/ files, and this branch already has commits changing others:\n${committed.map((path) => `  ${path}`).join("\n")}\nStart from ${baseRef}, with only the catalog changes.\n`);
    return EXIT.ERROR;
  }
  const onBranch = run("branch", "--show-current").trim() === values.branch;
  const local = run("branch", "--list", values.branch).trim() !== "";
  if (!onBranch && local) {
    io.stderr(`A branch named ${values.branch} already exists. Choose another name with --branch.\n`);
    return EXIT.ERROR;
  }
  if (run("ls-remote", "--heads", "origin", `refs/heads/${values.branch}`).trim() !== "") {
    io.stderr(`A branch named ${values.branch} already exists on origin. Choose another name with --branch.\n`);
    return EXIT.ERROR;
  }
  if (changesBetween(mergeBase, null, cwd).length === 0) {
    io.stderr(`Nothing under ${CATALOG_DIR}/ differs from ${baseRef}, so there is nothing to propose.\n`);
    return EXIT.ERROR;
  }

  if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
  if (values.fetched !== undefined) {
    io.stdout(values["no-record"] ? "The extract record was left as it is, as --no-record asks.\n" : refreshRecord(resolve(cwd, values.fetched), cwd));
  }
  await build([], io);
  const changes = changesBetween(mergeBase, null, cwd);
  const head = loadCatalog(workingTreeSource(cwd));
  const result = validateCatalog({ head, base: loadCatalog(gitSource(mergeBase, cwd)), changes });
  io.stdout(formatFindings("Validation rules", result));
  if (result.errors.length > 0) {
    io.stdout(`${NOTHING_SAVED}\n`);
    return EXIT.FAILED;
  }
  const { entries, files } = changedEntries(head, changes);
  const unknown = [...unreadableById.keys()].filter((id) => !entries.some((entry) => entry.id === id));
  if (unknown.length > 0) {
    io.stderr(`The unreadable-content file names ${unknown.join(", ")}, which this pull request does not add or change. Name each draft by its entry's id and run propose again. Nothing was committed or pushed.\n`);
    return EXIT.ERROR;
  }
  const unreadable = entries.filter((entry) => unreadableById.has(entry.id)).map((entry) => ({ id: entry.id, title: entry.title, items: unreadableById.get(entry.id) }));
  const citations = citationsOf(files);
  const extract = values.fetched === undefined ? null : readExtract(resolve(io.cwd, values.fetched));
  const confirmed = (citation) => {
    const found = extract === null ? null : findFact(extract, String(citation.fact));
    return found === null || found.page.commit !== citation.sourceCommit ? null : found.fact.confirmation !== null;
  };
  const evidence = evidenceOf(entries, files, confirmed);
  const title = values.title ?? defaultTitle(entries);
  const describe = (fingerprint) => renderDescription({ route: values.route, entries, citations, fingerprint, confirmation, unreadable, mandate, evidence });
  if (values["dry-run"]) {
    io.stdout(`\nTitle: ${title}\n\n${describe(null)}\nDry run: nothing was committed or pushed.\n`);
    return EXIT.OK;
  }

  run("add", "--all", "--", `${CATALOG_DIR}/`);
  run("commit", "--quiet", "--message", values.message ?? title);
  run("push", "--quiet", "--set-upstream", "origin", values.branch);
  const body = describe(computeFingerprint(cwd, baseRef));
  let pull;
  try {
    pull = io.github.json("repos/{owner}/{repo}/pulls", {
      method: "POST",
      body: { title, head: values.branch, base: values.base, body, draft: false },
    });
  } catch (error) {
    io.stderr(`Pushed ${values.branch}, but the pull request could not be opened: ${error.message}\nOpen it on GitHub with the title "${title}" and this description:\n\n${body}`);
    return EXIT.ERROR;
  }
  io.stdout(`Pushed ${values.branch} and opened pull request ${pull.html_url}\n`);
  return EXIT.OK;
}
