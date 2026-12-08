import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import {
  DEFAULT_UNREADABLE_MARKERS,
  fetchRepository,
  ImportProblem,
  IMPORT_PREFIX,
  readManifest,
  repositoryKey,
  resolveRepository,
  unreadableMarkers,
} from "./import-fetch.mjs";
import { captureIo, gitRepoWith, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const RESILIENCE_V1 = "# Resilience standards\n\nUse a circuit breaker on every remote call.\n";
const RESILIENCE_V2 = "# Resilience standards\n\nUse a circuit breaker and a bulkhead on every remote call.\n";

/**
 * A GroupRepository on disk: two commits, the first tagged v1, and a catalog clone beside it.
 * @returns {{source: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>, v1: string, v2: string}}
 */
function repositories() {
  const source = gitRepoWith({ "README.md": "# Payments knowledge\n", "pages/resilience.md": RESILIENCE_V1, "pages/timeouts.md": "# Timeouts\n" });
  source.run("tag", "v1");
  const v2 = source.commit({ "pages/resilience.md": RESILIENCE_V2 }, "add the bulkhead");
  return { source, catalog: gitRepoWith(minimalCatalogFiles()), v1: source.first, v2 };
}

/**
 * Runs import-fetch in the catalog clone.
 * @param {string} cwd
 * @param {string[]} argv  Arguments after "import-fetch".
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function importFetch(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-fetch", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

/**
 * @param {string} stdout  import-fetch's output.
 * @returns {string} The fetched folder it names.
 */
function fetchedDir(stdout) {
  return /^Fetched .* into (\S+)$/m.exec(stdout)[1];
}

test("B52: import-fetch clones the named repository at its current revision into a temporary folder outside the catalog's clone, and records it", async () => {
  const { source, catalog, v2 } = repositories();
  const out = join(tempDir(), "manifest.json");
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root, "--out", out]);
  assert.equal(code, EXIT.OK);
  const dir = fetchedDir(stdout);
  try {
    assert.equal(stdout, [
      `Fetched ${source.root} at ${v2} into ${dir}`,
      "Read: the whole repository",
      `Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${dir}`,
      "",
    ].join("\n"));
    assert.ok(basename(dir).startsWith(IMPORT_PREFIX));
    assert.equal(realpathSync(dirname(dir)), realpathSync(tmpdir()));
    assert.equal(readFileSync(join(dir, "pages/resilience.md"), "utf8"), RESILIENCE_V2);
    const manifest = { repository: source.root, url: source.root, revision: v2, dir, paths: [], missing: [], unreadable: [] };
    assert.deepEqual(readManifest(dir), manifest);
    assert.deepEqual(JSON.parse(readFileSync(out, "utf8")), manifest);
    assert.equal(catalog.run("status", "--porcelain"), "", "nothing is added to the catalog's clone");
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
  assert.equal(existsSync(dir), false);
});

test("B52: a named revision, given as a tag, a branch or an abbreviated commit, is pinned and recorded", async () => {
  const { source, catalog, v1, v2 } = repositories();
  const tmpRoot = tempDir("catalog-tmp-");
  for (const [revision, expected] of [["v1", v1], ["main", v2], [v1.slice(0, 7), v1]]) {
    const manifest = fetchRepository({ repository: source.root, revision, cwd: catalog.root, tmpRoot });
    assert.equal(manifest.revision, expected, revision);
    assert.equal(readFileSync(join(manifest.dir, "pages/resilience.md"), "utf8"), expected === v1 ? RESILIENCE_V1 : RESILIENCE_V2);
  }
});

test("B53: a repository that does not exist or cannot be read is reported with Git's reason, and no folder is left", async () => {
  const { catalog } = repositories();
  const missing = join(tempDir(), "no-such-repository");
  const { code, stdout, stderr } = await importFetch(catalog.root, ["--repository", missing]);
  assert.equal(code, EXIT.FAILED);
  assert.equal(stdout, "");
  assert.match(stderr, new RegExp(`^Cannot import: the repository ${missing} does not exist, or you cannot read it with your own Git access: fatal: .+\\. No draft can be made from it, and nothing was fetched or pushed\\.\\n$`));

  const tmpRoot = tempDir("catalog-tmp-");
  assert.throws(() => fetchRepository({ repository: missing, cwd: catalog.root, tmpRoot }), ImportProblem);
  assert.deepEqual(readdirSync(tmpRoot), []);
});

test("B53: a revision that does not exist is reported, and no folder is left", async () => {
  const { source, catalog } = repositories();
  const { code, stderr } = await importFetch(catalog.root, ["--repository", source.root, "--revision", "release-9"]);
  assert.equal(code, EXIT.FAILED);
  assert.match(stderr, new RegExp(`^Cannot import: revision release-9 does not exist in ${source.root}\\.`));

  const tmpRoot = tempDir("catalog-tmp-");
  assert.throws(() => fetchRepository({ repository: source.root, revision: "release-9", cwd: catalog.root, tmpRoot }), /revision release-9 does not exist/);
  assert.deepEqual(readdirSync(tmpRoot), []);
});

test("B53: each missing path is reported and the import carries on with the others; with none left, nothing is fetched", async () => {
  const { source, catalog, v2 } = repositories();
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root, "--paths", "./pages/resilience.md,pages/retries.md,diagrams/"]);
  assert.equal(code, EXIT.OK);
  const dir = fetchedDir(stdout);
  try {
    assert.match(stdout, /\nRead: pages\/resilience\.md\n/);
    assert.match(stdout, new RegExp(`\\nMissing at ${v2}: pages/retries\\.md, diagrams\\n`));
    assert.deepEqual(readManifest(dir).paths, ["pages/resilience.md"]);
    assert.deepEqual(readManifest(dir).missing, ["pages/retries.md", "diagrams"]);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }

  const tmpRoot = tempDir("catalog-tmp-");
  assert.throws(
    () => fetchRepository({ repository: source.root, paths: ["pages/retries.md"], cwd: catalog.root, tmpRoot }),
    new RegExp(`^ImportProblem: none of the named paths exists in ${source.root} at ${v2}: pages/retries\\.md$`),
  );
  assert.deepEqual(readdirSync(tmpRoot), []);
});

test("an empty repository is reported as having nothing to import", () => {
  const { catalog } = repositories();
  const bare = join(tempDir("catalog-empty-"), "empty.git");
  catalog.run("init", "-q", "--bare", bare);
  assert.throws(() => fetchRepository({ repository: bare, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }), /has no commits, so there is nothing to import/);
});

test("the fetched folder is never inside the catalog's clone", () => {
  const { source, catalog } = repositories();
  const inside = join(catalog.root, "tmp");
  mkdirSync(inside);
  assert.throws(() => fetchRepository({ repository: source.root, cwd: catalog.root, tmpRoot: inside }), /is inside the catalog's clone/);
  assert.deepEqual(readdirSync(inside), []);
});

test("Q5: owner/name is cloned from GitHub over HTTPS, other forms as given, and a URL holding a credential is refused", () => {
  assert.deepEqual(resolveRepository("example-org/payments-knowledge", "/work"), {
    repository: "example-org/payments-knowledge",
    url: "https://github.com/example-org/payments-knowledge.git",
  });
  assert.deepEqual(resolveRepository("https://github.com/example-org/payments-knowledge.git", "/work").repository, "example-org/payments-knowledge");
  assert.deepEqual(resolveRepository("git@github.com:example-org/payments-knowledge.git", "/work").repository, "example-org/payments-knowledge");
  assert.deepEqual(resolveRepository("https://git.example.com/platform/notes.git", "/work"), {
    repository: "https://git.example.com/platform/notes.git",
    url: "https://git.example.com/platform/notes.git",
  });
  assert.deepEqual(resolveRepository("../knowledge", "/work/catalog"), { repository: "/work/knowledge", url: "/work/knowledge" });
  assert.throws(() => resolveRepository("https://x-access-token:abc123@github.com/example-org/payments-knowledge.git", "/work"), /holds a user name or credential/);
  assert.throws(() => resolveRepository("payments-knowledge", "/work"), /name the repository as owner\/name, a Git URL, or a local path/);

  const key = repositoryKey("Example-Org/Payments-Knowledge", "/work");
  assert.equal(key, "github.com/example-org/payments-knowledge");
  assert.equal(repositoryKey("https://github.com/example-org/payments-knowledge.git", "/work"), key);
  assert.equal(repositoryKey("git@github.com:example-org/payments-knowledge.git", "/work"), key);
  assert.notEqual(repositoryKey("example-org/other", "/work"), key);
});

test("--discard deletes only a folder import-fetch made, and --repository is required otherwise", async () => {
  const { catalog } = repositories();
  const other = tempDir("catalog-test-");
  const refused = captureIo({ cwd: catalog.root });
  assert.equal(await main(["import-fetch", "--discard", other], refused.io), EXIT.ERROR);
  assert.match(refused.stderr(), /deletes only a folder it made/);
  assert.equal(existsSync(other), true);

  const gone = await importFetch(catalog.root, ["--discard", join(tmpdir(), `${IMPORT_PREFIX}gone`)]);
  assert.equal(gone.code, EXIT.OK);
  assert.match(gone.stdout, /does not exist; nothing to discard\.\n$/);

  const usage = captureIo({ cwd: catalog.root });
  assert.equal(await main(["import-fetch"], usage.io), EXIT.ERROR);
  assert.match(usage.stderr(), /--repository <owner\/name, Git URL or local path> is required/);
});

/**
 * A GroupRepository holding content the import cannot read, beside readable pages.
 * @returns {ReturnType<typeof gitRepoWith>}
 */
function repositoryWithAttachments() {
  return gitRepoWith({
    "pages/resilience.md": RESILIENCE_V1,
    "pages/sizing.md": "# Sizing\n\nSee the table below.\n\n[Unsupported macro: jira-issues]\n",
    "pages/flow.drawio": "<mxfile><diagram>flow</diagram></mxfile>\n",
    "pages/attachments/limits.XLSX": "spreadsheet",
    "images/logo.png": "png",
    "data/export.bin": "\u0000\u0001binary",
  });
}

test("B58: import-fetch lists the images, diagrams, attachments, binary content and pages marked as not converted that it cannot read", async () => {
  const source = repositoryWithAttachments();
  const { catalog } = repositories();
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root]);
  assert.equal(code, EXIT.OK);
  const dir = fetchedDir(stdout);
  try {
    const unreadable = [
      { path: "data/export.bin", reason: "binary content" },
      { path: "images/logo.png", reason: "an image" },
      { path: "pages/attachments/limits.XLSX", reason: "an attachment" },
      { path: "pages/flow.drawio", reason: "a diagram" },
      { path: "pages/sizing.md", reason: "marked by the export as not converted, on line 5" },
    ];
    assert.deepEqual(readManifest(dir).unreadable, unreadable);
    const listed = ["Cannot read 5 files; make no claim that depends on them:", ...unreadable.map(({ path, reason }) => `  ${path}: ${reason}`)];
    assert.ok(stdout.includes(`\n${listed.join("\n")}\nRead only that folder.`), stdout);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});

test("B58: only the paths to read are examined", () => {
  const source = repositoryWithAttachments();
  const { catalog } = repositories();
  const manifest = fetchRepository({ repository: source.root, paths: ["pages/resilience.md", "pages/flow.drawio"], cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  assert.deepEqual(manifest.unreadable, [{ path: "pages/flow.drawio", reason: "a diagram" }]);
});

test("B58: the markers of unconverted content can be set in catalog/catalog.yml", async () => {
  assert.deepEqual(unreadableMarkers({}).map((marker) => marker.source), [...DEFAULT_UNREADABLE_MARKERS]);
  assert.ok(unreadableMarkers({ import: { unreadableMarkers: ["conversion failed"] } })[0].test("CONVERSION FAILED: macro"));
  assert.throws(() => unreadableMarkers({ import: { unreadableMarkers: "not converted" } }), /catalog\/catalog\.yml: import\.unreadableMarkers must be a list/);
  assert.throws(() => unreadableMarkers({ import: { unreadableMarkers: ["(unclosed"] } }), /holds "\(unclosed", which is not a regular expression/);

  const source = repositoryWithAttachments();
  const { catalog } = repositories();
  writeFiles(catalog.root, { "catalog/catalog.yml": "name: Catalog\ncontactRoute: Ask us\nimport:\n  unreadableMarkers:\n    - see the table below\n" });
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root, "--paths", "pages/sizing.md"]);
  assert.equal(code, EXIT.OK);
  try {
    assert.match(stdout, /\n {2}pages\/sizing\.md: marked by the export as not converted, on line 3\n/);
  } finally {
    await importFetch(catalog.root, ["--discard", fetchedDir(stdout)]);
  }
});
