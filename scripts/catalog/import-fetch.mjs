// The fetch step of a RepositoryImport (B52, B53, C12). It clones the GroupRepository a maintainer
// names, read-only and with their own Git access, into a new temporary folder outside the catalog's
// clone, so nothing from it can be committed except what the maintainer accepts into a draft. It
// pins one revision and records it, with the paths to read and the paths that do not exist, in a
// manifest. It also lists the content it cannot read, such as images, diagrams, attachments and
// pages the export marked as not converted, so no draft makes a claim that depends on it (B58). It
// never contacts Confluence and never stores a credential (Q5).

import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { UsageError } from "./cli.mjs";
import { git, pathExistsAt } from "./git.mjs";
import { FILES } from "./paths.mjs";
import { byKey } from "./order.mjs";
import { EXTRACT_DIR, extractSummary, readExtract } from "./extract.mjs";

/** Every fetched folder's name starts with this, and only such folders are ever discarded. */
export const IMPORT_PREFIX = "catalog-import-";

/** Where the manifest is kept, inside the clone's .git folder so it is not part of what is read. */
export const MANIFEST_PATH = ".git/catalog-import.json";

/** A repository, revision or set of paths that cannot be imported (B53). */
export class ImportProblem extends Error {
  /** @param {string} message  Which of these it is and why. */
  constructor(message) {
    super(message);
    this.name = "ImportProblem";
  }
}

/** Each kind of file the import cannot read, by its extension, and what it is (B58). */
export const UNREADABLE_EXTENSIONS = Object.freeze({
  png: "an image",
  jpg: "an image",
  jpeg: "an image",
  gif: "an image",
  svg: "an image",
  pdf: "an attachment",
  docx: "an attachment",
  xlsx: "an attachment",
  pptx: "an attachment",
  zip: "an archive",
  drawio: "a diagram",
  vsdx: "a diagram",
});

/**
 * The lines that mark content an export could not convert, unless catalog/catalog.yml lists its
 * own under import.unreadableMarkers. Each is a regular expression matched without regard to case.
 */
export const DEFAULT_UNREADABLE_MARKERS = Object.freeze(["not converted", "unsupported macro", "attachment:"]);

/**
 * One file the import cannot read.
 * @typedef {object} UnreadableContent
 * @property {string} path    Repository-relative path.
 * @property {string} reason  What it is, such as "a diagram", or where the export marked it.
 */

/**
 * What import-fetch recorded.
 * @typedef {object} ImportManifest
 * @property {string} repository  The repository as the citation names it: owner/name for GitHub,
 *   the URL for another host, or the absolute path for a local repository.
 * @property {string} url         What was cloned.
 * @property {string} revision    The full commit the clone is pinned to.
 * @property {string} dir         The fetched folder: the clone itself.
 * @property {string[]} paths     The named paths that exist at the revision; empty when the whole
 *   repository is to be read.
 * @property {string[]} missing   The named paths that do not exist at the revision.
 * @property {UnreadableContent[]} unreadable  The files among the paths to read that the import
 *   cannot read, sorted by path (B58), including any part of an extract the reader refused (B5, B6).
 * @property {NonNullable<ReturnType<typeof extractSummary>>} [extract]  The code extract the repository holds
 *   under content/_repository/, summarised (B1); absent when it holds none, its manifest was refused,
 *   or the named paths leave it out.
 */

/** A GitHub repository named as owner/name. */
const OWNER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;
/** A URL with a scheme, such as https:// or ssh://. */
const SCHEME_URL = /^[a-z][a-z0-9+.-]*:\/\//i;
/** Git's short SSH form, such as git@github.com:owner/name.git. */
const SCP_FORM = /^[^\s/@]+@([^\s:/]+):(\S+)$/;

/**
 * @param {string} path
 * @returns {string} The path without a trailing .git or slash.
 */
function withoutGitSuffix(path) {
  return path.replace(/\/+$/, "").replace(/\.git$/, "");
}

/**
 * Works out what to clone from what the maintainer named.
 * @param {string} text  owner/name, a Git URL, or a local path that is absolute or starts ./ or ../.
 * @param {string} cwd   The folder a relative path is resolved from.
 * @returns {{repository: string, url: string}} repository as a citation names it; url to clone.
 * @throws {UsageError} When the text is none of these, or a URL holds a user name or password,
 *   which would put a credential in the manifest and the citation (Q5).
 */
export function resolveRepository(text, cwd) {
  const name = text.trim();
  if (OWNER_NAME.test(name) && !name.startsWith(".")) {
    const repository = withoutGitSuffix(name);
    return { repository, url: `https://github.com/${repository}.git` };
  }
  if (SCHEME_URL.test(name)) {
    let url;
    try {
      url = new URL(name);
    } catch {
      throw new UsageError(`${name} is not a URL Git can clone`);
    }
    if (url.password !== "" || (url.username !== "" && /^https?:$/.test(url.protocol))) {
      throw new UsageError("the repository URL holds a user name or credential; name it without one, and Git will use your own access");
    }
    if (url.hostname === "github.com") {
      return { repository: withoutGitSuffix(url.pathname.slice(1)), url: name };
    }
    return { repository: name, url: name };
  }
  const scp = SCP_FORM.exec(name);
  if (scp) {
    return { repository: scp[1] === "github.com" ? withoutGitSuffix(scp[2]) : name, url: name };
  }
  if (isAbsolute(name) || name.startsWith("./") || name.startsWith("../")) {
    const path = resolve(cwd, name);
    return { repository: path, url: path };
  }
  throw new UsageError(`name the repository as owner/name, a Git URL, or a local path starting / or ./; found "${text}"`);
}

/**
 * A key under which two ways of naming one repository compare equal: owner/name, its https URL
 * and its SSH URL all give "github.com/<owner>/<name>", in lower case.
 * @param {string} text  A repository as a citation or a manifest names it.
 * @param {string} cwd   The folder a relative local path is resolved from.
 * @returns {string|null} The key, or null when the text names no repository.
 */
export function repositoryKey(text, cwd) {
  let url;
  try {
    ({ url } = resolveRepository(text, cwd));
  } catch {
    return null;
  }
  let key;
  if (SCHEME_URL.test(url)) {
    const parsed = new URL(url);
    key = parsed.protocol === "file:" ? withoutGitSuffix(parsed.pathname) : `${parsed.hostname.toLowerCase()}${withoutGitSuffix(parsed.pathname)}`;
  } else {
    const scp = SCP_FORM.exec(url);
    key = scp ? `${scp[1].toLowerCase()}/${withoutGitSuffix(scp[2])}` : withoutGitSuffix(url);
  }
  return key.startsWith("github.com/") ? key.toLowerCase() : key;
}

/**
 * @param {string[]} args     The git arguments that failed.
 * @param {string} message    The GitError's message: the command, then git's own explanation.
 * @returns {string} The last line of git's own explanation, which holds its reason.
 */
function gitReason(args, message) {
  return message.slice(`git ${args.join(" ")} failed: `.length).trim().split("\n").at(-1).trim();
}

/**
 * @param {string} cwd
 * @returns {string} The real path of the Git clone holding cwd, or of cwd when it is not in one.
 */
function cloneRoot(cwd) {
  try {
    return realpathSync(git(["rev-parse", "--show-toplevel"], { cwd }).trim());
  } catch {
    return realpathSync(cwd);
  }
}

/**
 * @param {string} folder
 * @param {string} root
 * @returns {boolean} Whether folder is root or inside it.
 */
function isInside(folder, root) {
  const path = relative(root, folder);
  return path === "" || (!path.startsWith("..") && !isAbsolute(path));
}

/**
 * Pins the clone to the named revision: a branch, a tag or a commit.
 * @param {string} dir
 * @param {string} revision
 * @returns {boolean} Whether the revision exists.
 */
function checkOut(dir, revision) {
  const run = (...args) => git(args, { cwd: dir, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
  for (const candidate of [revision, `origin/${revision}`]) {
    try {
      run("checkout", "--quiet", "--detach", run("rev-parse", "--verify", "--quiet", `${candidate}^{commit}`));
      return true;
    } catch {
      // Not this form; try the next.
    }
  }
  try {
    run("fetch", "--quiet", "--no-tags", "origin", revision);
    run("checkout", "--quiet", "--detach", run("rev-parse", "--verify", "--quiet", "FETCH_HEAD^{commit}"));
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} path  A path as the maintainer named it.
 * @returns {string} The path without a leading ./ or a trailing slash.
 */
function normalisePath(path) {
  return path.trim().replace(/^(\.\/)+/, "").replace(/\/+$/, "");
}

/**
 * Reads the markers of unconverted content from the catalog's settings.
 * @param {{import?: {unreadableMarkers?: unknown}}} settings  catalog/catalog.yml, as the catalog
 *   model reads it.
 * @returns {RegExp[]} One case-insensitive expression for each marker; the defaults when the
 *   settings list none.
 * @throws {UsageError} When import.unreadableMarkers is not a list of valid regular expressions.
 */
export function unreadableMarkers(settings) {
  const listed = settings?.import?.unreadableMarkers;
  const markers = listed === undefined || listed === null ? DEFAULT_UNREADABLE_MARKERS : listed;
  if (!Array.isArray(markers) || markers.some((marker) => typeof marker !== "string" || marker.trim() === "")) {
    throw new UsageError(`${FILES.settings}: import.unreadableMarkers must be a list of regular expressions written as text`);
  }
  return markers.map((marker) => {
    try {
      return new RegExp(marker, "i");
    } catch (error) {
      throw new UsageError(`${FILES.settings}: import.unreadableMarkers holds "${marker}", which is not a regular expression: ${error.message}`);
    }
  });
}

/**
 * Lists the files the import cannot read (B58): files whose extension UNREADABLE_EXTENSIONS names,
 * files with binary content, and text files with a line matching one of the markers. Symbolic
 * links are not followed.
 * @param {string} dir         The fetched folder, checked out at the pinned revision.
 * @param {string[]} paths     The paths to read; empty for the whole repository.
 * @param {RegExp[]} markers   From unreadableMarkers.
 * @returns {UnreadableContent[]} Sorted by path.
 */
export function findUnreadable(dir, paths, markers) {
  const listed = git(["ls-tree", "-r", "-z", "--name-only", "HEAD", "--", ...paths], { cwd: dir }).split("\0").filter(Boolean);
  const found = [];
  for (const path of listed) {
    const extension = path.includes(".") ? path.slice(path.lastIndexOf(".") + 1).toLowerCase() : "";
    if (Object.hasOwn(UNREADABLE_EXTENSIONS, extension)) {
      found.push({ path, reason: UNREADABLE_EXTENSIONS[extension] });
      continue;
    }
    const file = join(dir, path);
    if (!lstatSync(file).isFile()) continue;
    const content = readFileSync(file);
    if (content.includes(0)) {
      found.push({ path, reason: "binary content" });
      continue;
    }
    const lines = content.toString("utf8").split(/\r?\n/);
    const at = lines.findIndex((line) => markers.some((marker) => marker.test(line)));
    if (at >= 0) found.push({ path, reason: `marked by the export as not converted, on line ${at + 1}` });
  }
  return found.sort(byKey((item) => item.path));
}

/**
 * Whether the paths to read take in the extract: the whole repository, or a path that is
 * content/_repository/, a folder holding it, or a file in it.
 * @param {string[]} paths  The named paths that exist; empty for the whole repository.
 * @returns {boolean}
 */
export function readsExtract(paths) {
  return paths.length === 0 || paths.some((path) => path === EXTRACT_DIR || EXTRACT_DIR.startsWith(`${path}/`) || path.startsWith(`${EXTRACT_DIR}/`));
}

/**
 * Clones the named repository into a new folder under tmpRoot and pins one revision.
 * @param {{repository: string, revision?: string, paths?: string[], cwd: string, tmpRoot?: string, markers?: RegExp[]}} input
 *   repository as resolveRepository takes it; revision to pin (default the default branch's
 *   head); paths to focus on (default the whole repository); cwd inside the catalog's clone;
 *   tmpRoot the folder to create the clone in (default the system's temporary folder); markers of
 *   unconverted content (default the DEFAULT_UNREADABLE_MARKERS).
 * @returns {ImportManifest} Also written to MANIFEST_PATH inside the clone.
 * @throws {ImportProblem} When the repository cannot be cloned, the revision does not exist, the
 *   repository has no commits, or none of the named paths exists. No folder is left behind.
 * @throws {UsageError} When the repository is not named in a form resolveRepository takes.
 * @throws {Error} When tmpRoot is inside the catalog's clone; nothing is cloned.
 */
export function fetchRepository({ repository, revision, paths = [], cwd, tmpRoot = tmpdir(), markers = unreadableMarkers({}) }) {
  const { repository: name, url } = resolveRepository(repository, cwd);
  const root = cloneRoot(cwd);
  if (isInside(realpathSync(tmpRoot), root)) {
    throw new Error(`the temporary folder ${tmpRoot} is inside the catalog's clone ${root}, so the import could be committed with it; set TMPDIR to a folder outside the clone`);
  }
  const dir = mkdtempSync(join(tmpRoot, IMPORT_PREFIX));
  const fail = (message) => {
    rmSync(dir, { recursive: true, force: true });
    throw new ImportProblem(message);
  };
  const clone = ["clone", "--quiet", "--no-tags", url, dir];
  try {
    git(clone, { env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  } catch (error) {
    fail(`the repository ${name} does not exist, or you cannot read it with your own Git access: ${gitReason(clone, error.message)}`);
  }
  if (revision !== undefined && !checkOut(dir, revision)) fail(`revision ${revision} does not exist in ${name}`);
  let pinned;
  try {
    pinned = git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], { cwd: dir }).trim();
  } catch {
    fail(`${name} has no commits, so there is nothing to import`);
  }
  const named = [...new Set(paths.map(normalisePath))].filter((path) => path !== "" && path !== ".");
  const found = named.filter((path) => pathExistsAt(pinned, path, dir));
  const missing = named.filter((path) => !found.includes(path));
  if (named.length > 0 && found.length === 0) fail(`none of the named paths exists in ${name} at ${pinned}: ${missing.join(", ")}`);
  const unreadable = findUnreadable(dir, found, markers);
  let extract = null;
  if (readsExtract(found)) {
    const read = readExtract(dir);
    extract = extractSummary(read);
    unreadable.push(...read.problems.filter((problem) => !unreadable.some((item) => item.path === problem.path)));
    unreadable.sort(byKey((item) => item.path));
  }
  /** @type {ImportManifest} */
  const manifest = { repository: name, url, revision: pinned, dir, paths: found, missing, unreadable, ...(extract ? { extract } : {}) };
  writeFileSync(join(dir, MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/**
 * Reads the manifest of a folder that import-fetch made.
 * @param {string} dir
 * @returns {ImportManifest}
 * @throws {Error} When the folder holds no manifest.
 */
export function readManifest(dir) {
  const path = join(dir, MANIFEST_PATH);
  if (!existsSync(path)) throw new Error(`${dir} was not made by import-fetch: it has no ${MANIFEST_PATH}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * Deletes a fetched folder, and nothing else.
 * @param {string} dir
 * @param {string} [tmpRoot]  Defaults to the system's temporary folder.
 * @returns {"discarded"|"missing"} "missing" when the folder no longer exists.
 * @throws {Error} When the folder's name does not start with IMPORT_PREFIX or it is not directly
 *   inside tmpRoot.
 */
export function discardFetched(dir, tmpRoot = tmpdir()) {
  const path = resolve(dir);
  const real = (folder) => (existsSync(folder) ? realpathSync(folder) : resolve(folder));
  if (!basename(path).startsWith(IMPORT_PREFIX) || real(dirname(path)) !== real(tmpRoot)) {
    throw new Error(`import-fetch --discard deletes only a folder it made: one named ${IMPORT_PREFIX}* directly inside ${tmpRoot}; ${dir} is not one`);
  }
  if (!existsSync(path)) return "missing";
  rmSync(path, { recursive: true, force: true });
  return "discarded";
}

/**
 * @param {ImportManifest} manifest
 * @returns {string} What was fetched, what to read, what is missing, what cannot be read, and how
 *   to discard it.
 */
export function formatFetch(manifest) {
  const lines = [
    `Fetched ${manifest.repository} at ${manifest.revision} into ${manifest.dir}`,
    `Read: ${manifest.paths.length === 0 ? "the whole repository" : manifest.paths.join(", ")}`,
  ];
  if (manifest.missing.length > 0) lines.push(`Missing at ${manifest.revision}: ${manifest.missing.join(", ")}`);
  const unreadable = manifest.unreadable ?? [];
  if (unreadable.length > 0) {
    const files = unreadable.length === 1 ? "1 file" : `${unreadable.length} files`;
    lines.push(`Cannot read ${files}; make no claim that depends on them:`, ...unreadable.map(({ path, reason }) => `  ${path}: ${reason}`));
  }
  if (manifest.extract) {
    const { sourceRepository, sourceCommit, pages } = manifest.extract;
    lines.push(
      `Code extract of ${sourceRepository} at ${sourceCommit}: evidence of practice, never a recommendation or a strength.`,
      ...pages.map(({ path, topic, inForce, superseded, gap }) => {
        const facts = `${inForce} ${inForce === 1 ? "fact" : "facts"} in force`;
        const extra = [superseded > 0 ? `${superseded} superseded` : "", gap ? "a knowledge gap" : ""].filter(Boolean).join(", ");
        return `  ${path} (${topic}): ${facts}${extra ? `; ${extra}` : ""}`;
      }),
      `Cite a fact with: node scripts/catalog.mjs import-cite --dir ${manifest.dir} --fact <id>`,
    );
  }
  lines.push(`Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${manifest.dir}`);
  return `${lines.join("\n")}\n`;
}
