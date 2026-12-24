// Helpers shared by the toolkit's tests. Not a test file itself: the test glob only runs
// *.test.mjs files.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { makeGitHub } from "./github.mjs";
import { buildIndex } from "./index-builder.mjs";
import { serializeDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";

/** The temporary folders this process made, to delete when it ends. */
const madeDirs = [];

/** Deletes every folder tempDir made in this process. Reports a folder it cannot delete. */
function deleteMadeDirs() {
  for (const dir of madeDirs) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch (error) {
      console.error(`could not delete the temporary folder ${dir}: ${error.message}`);
    }
  }
}

/**
 * Makes a temporary folder that is deleted when this process ends, whether it passed, failed or
 * crashed. `node --test` runs each test file in a process of its own.
 * @param {string} [prefix]
 * @returns {string} A new empty folder under the system's temporary folder.
 */
export function tempDir(prefix = "catalog-test-") {
  if (madeDirs.length === 0) process.once("exit", deleteMadeDirs);
  const dir = mkdtempSync(join(tmpdir(), prefix));
  madeDirs.push(dir);
  return dir;
}

/**
 * Writes files under a root folder, creating folders as needed. A null content deletes the file.
 * @param {string} root
 * @param {Record<string, string|null>} files  Repository-relative path → content.
 * @returns {void}
 */
export function writeFiles(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    if (content === null) {
      rmSync(absolute, { force: true });
      continue;
    }
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
}

/**
 * Writes an entry file's text.
 * @param {Record<string, any>} frontmatter
 * @param {Record<string, string>} [sections]  Heading → section text, in order.
 * @returns {string}
 */
export function entryMarkdown(frontmatter, sections = {}) {
  const lines = ["", "<!-- catalog:generated:who-to-ask:start -->", "<!-- catalog:generated:who-to-ask:end -->", ""];
  for (const [heading, text] of Object.entries(sections)) lines.push(`## ${heading}`, "", text, "");
  return serializeDocument(frontmatter, lines.join("\n"));
}

/**
 * Writes a domain file's text.
 * @param {Record<string, any>} frontmatter
 * @param {string} [body]
 * @returns {string}
 */
export function domainMarkdown(frontmatter, body = "") {
  return serializeDocument(frontmatter, body ? `\n${body}\n` : "");
}

/** A Description and Agent considerations that meet B49's minimum. */
export const POSITIVE_SECTIONS = Object.freeze({
  Description: "Stops calls to a failing dependency so that its failure does not spread to the caller.",
  "Agent considerations": "- Wrap each outbound call to a remote dependency in a breaker.",
});

/**
 * @returns {Record<string, string>} A minimal valid catalog: settings, vocabulary, one domain with
 *   no authority, one Preferred pattern and one Prohibited technology choice.
 */
export function minimalCatalogFiles() {
  return {
    "catalog/catalog.yml": "name: Architecture catalog\ncontactRoute: Raise an issue in the catalog repository\n",
    "catalog/applicability-vocabulary.yml":
      "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n",
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
    }),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
    "catalog/technologies/legacy-esb.md": entryMarkdown(
      { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Replaced by event streaming and out of vendor support." },
    ),
  };
}

/**
 * Loads a catalog from files written to a new temporary working tree.
 * @param {Record<string, string|null>} files
 * @returns {import("./types.mjs").Catalog}
 */
export function catalogFrom(files) {
  const root = tempDir();
  writeFiles(root, files);
  return loadCatalog(workingTreeSource(root));
}

/** catalog/search.yml with thresholds for the fake embedder, which tests use in place of the model. */
export const FAKE_SEARCH_SETTINGS =
  "embedders:\n  fake-test:\n    relevanceThreshold: 0.3\n    tieMargin: 0.02\n    duplicateThreshold: 0.9\n";

/** The revision test indexes name. */
export const TEST_REVISION = "0123456789abcdef0123456789abcdef01234567";

/**
 * @returns {Record<string, string>} minimalCatalogFiles with search settings for the fake embedder
 *   and a second domain, identity and access, that has an authority and a contact route.
 */
export function searchCatalogFiles() {
  return {
    ...minimalCatalogFiles(),
    "catalog/search.yml": FAKE_SEARCH_SETTINGS,
    "catalog/domains/identity-and-access.md": domainMarkdown({
      id: "identity-and-access",
      name: "Identity and access",
      description: "Identity providers, single sign-on and authorisation.",
      authority: "Identity design authority",
      contactRoute: "#identity-design-authority on Slack",
    }),
  };
}

/**
 * Builds an index with the fake embedder, as publication builds one with the model.
 * @param {Record<string, string|null>} [files]  Defaults to searchCatalogFiles().
 * @returns {Promise<object>} A SemanticIndexFile at TEST_REVISION with one vector set, "fake-test".
 */
export async function fakeIndex(files = searchCatalogFiles()) {
  return buildIndex({
    catalog: catalogFrom(files),
    revision: TEST_REVISION,
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-05T10:00:00.000Z",
    embedders: [fakeEmbedder()],
  });
}

/**
 * Creates a Git repository on branch main with one commit holding the files.
 * @param {Record<string, string|null>} files
 * @returns {{root: string, run: (...args: string[]) => string, commit: (changes: Record<string, string|null>, message?: string) => string, first: string}}
 *   run runs git in the repository; commit writes changes, commits them and returns the commit.
 */
export function gitRepoWith(files) {
  const root = tempDir("catalog-git-");
  const run = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  run("init", "-q", "-b", "main");
  run("config", "user.email", "catalog-test@example.com");
  run("config", "user.name", "Catalog Test");
  run("config", "commit.gpgsign", "false");
  const commit = (changes, message = "change") => {
    writeFiles(root, changes);
    run("add", "-A");
    run("commit", "-q", "--allow-empty", "-m", message);
    return run("rev-parse", "HEAD");
  };
  const first = commit(files, "initial");
  return { root, run, commit, first };
}

/**
 * Creates a Git repository as gitRepoWith does, with a bare clone of it as its origin remote, as a
 * maintainer's clone of the catalog has. Pushes from the repository go to the bare clone.
 * @param {Record<string, string|null>} files
 * @returns {ReturnType<typeof gitRepoWith> & {origin: string, remote: (...args: string[]) => string}}
 *   origin is the bare repository's folder; remote runs git in it.
 */
export function gitRepoWithOrigin(files) {
  const repo = gitRepoWith(files);
  const origin = tempDir("catalog-origin-");
  execFileSync("git", ["clone", "-q", "--bare", repo.root, origin]);
  repo.run("remote", "add", "origin", origin);
  repo.run("fetch", "-q", "origin");
  const remote = (...args) => execFileSync("git", args, { cwd: origin, encoding: "utf8" }).trim();
  return { ...repo, origin, remote };
}

/** The check commit the fake contract process resolves the tag to. */
export const FAKE_CHECK_COMMIT = "c0ffee0000000000000000000000000000c0ffee";

/**
 * A fake ContractProcess that records its calls. By default the tag resolves to
 * FAKE_CHECK_COMMIT and the check passes with nothing to report.
 * @param {{status?: number|null, stdout?: string, stderr?: string, timedOut?: boolean, lsRemoteError?: Error}} [options]
 * @returns {import("./types.mjs").ContractProcess & {calls: {lsRemote: [string, string[]][], npx: string[][]}}}
 */
export function fakeContract({ status = 0, stdout = "check: 0 errors, 0 warnings\n", stderr = "", timedOut = false, lsRemoteError } = {}) {
  const calls = { lsRemote: [], npx: [] };
  return {
    calls,
    lsRemote(url, refs) {
      calls.lsRemote.push([url, refs]);
      if (lsRemoteError) throw lsRemoteError;
      return `b686a51bf6313198d1bc4e148159c28286d961e9\trefs/tags/catalog-contract-v1\n${FAKE_CHECK_COMMIT}\trefs/tags/catalog-contract-v1^{}\n`;
    },
    npx(args) {
      calls.npx.push(args);
      return { status, stdout, stderr, timedOut };
    },
  };
}

/**
 * Makes an io that records what a subcommand writes.
 * @param {{cwd?: string, env?: Record<string, string>, runner?: Function, contract?: import("./types.mjs").ContractProcess}} [options]
 *   runner replaces gh; without one, any GitHub call fails. contract replaces the contract check's
 *   processes; without one, the check passes with nothing to report.
 * @returns {{io: import("./types.mjs").Io, stdout: () => string, stderr: () => string}}
 */
export function captureIo({ cwd = process.cwd(), env = {}, runner, contract = fakeContract() } = {}) {
  let out = "";
  let err = "";
  const refuse = () => {
    throw Object.assign(new Error("no GitHub in tests"), { stderr: "no GitHub in tests" });
  };
  const io = {
    stdout: (text) => { out += text; },
    stderr: (text) => { err += text; },
    cwd,
    env,
    github: makeGitHub(runner ?? refuse),
    contract,
  };
  return { io, stdout: () => out, stderr: () => err };
}

/**
 * A fake gh runner that answers from a table and records every call.
 * @param {Record<string, unknown>} responses  "METHOD path" → response. A function is called with
 *   (args, options) and its result used. Strings and Buffers are returned as they are; anything
 *   else as JSON. A missing key fails like gh does for HTTP 404.
 * @returns {{runner: Function, calls: {args: string[], options: object}[]}}
 */
export function fakeRunner(responses) {
  const calls = [];
  const runner = (args, options = {}) => {
    calls.push({ args, options });
    const key = `${args[2]} ${args[3]}`;
    if (!Object.hasOwn(responses, key)) {
      throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { stderr: "gh: Not Found (HTTP 404)" });
    }
    let value = responses[key];
    if (typeof value === "function") value = value(args, options);
    if (typeof value === "string" || Buffer.isBuffer(value)) return value;
    return JSON.stringify(value);
  };
  return { runner, calls };
}

/**
 * The files of an extract fixture under scripts/catalog/fixtures/extract/, as a map for
 * gitRepoWith or writeFiles (ADR 0013).
 * @param {"v1"|"v2"} [version]  v1 is a first export; v2 is a later export of the same
 *   SourceRepository at a new commit.
 * @returns {Record<string, string>} "content/_repository/<name>" → text, for every file.
 */
export function extractFiles(version = "v1") {
  const folder = new URL(`./fixtures/extract/${version}/content/_repository/`, import.meta.url);
  return Object.fromEntries(readdirSync(folder).sort().map((name) => [`content/_repository/${name}`, readFileSync(new URL(name, folder), "utf8")]));
}
