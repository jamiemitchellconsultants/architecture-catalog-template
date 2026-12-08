import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const ENTRY_PATH = "catalog/patterns/circuit-breaker.md";
const RESILIENCE_V1 = "# Resilience standards\n\nUse a circuit breaker on every remote call.\n";
const RESILIENCE_V2 = "# Resilience standards\n\nUse a circuit breaker and a bulkhead on every remote call.\n";

/**
 * A GroupRepository on disk, and a catalog clone whose circuit breaker cites one of its paths at
 * its first revision, beside an external reference and another repository's page. The entry's
 * description has been edited by hand since it was drawn from the repository.
 * @param {(r1: string) => object[]} [extra]  Further citations of the repository, as {path,
 *   revision}, given its first revision.
 * @returns {{source: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>, r1: string}}
 */
function setUp(extra = () => []) {
  const source = gitRepoWith({ "pages/resilience.md": RESILIENCE_V1, "pages/timeouts.md": "# Timeouts\n" });
  const sources = [
    { title: "Circuit Breaker pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker" },
    { repository: source.root, path: "pages/resilience.md", revision: source.first },
    { repository: "example-org/other-knowledge", path: "pages/resilience.md", revision: "1234567" },
    ...extra(source.first).map((citation) => ({ repository: source.root, ...citation })),
  ];
  const catalog = gitRepoWith({
    ...minimalCatalogFiles(),
    [ENTRY_PATH]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"], sources },
      {
        Description: "Stops calls to a failing dependency. Edited by hand: the breaker opens after five failures.",
        "Agent considerations": "- Wrap each outbound call to a remote dependency in a breaker.",
      },
    ),
  });
  return { source, catalog, r1: source.first };
}

/**
 * Fetches the source at its current revision and runs import-compare for the circuit breaker.
 * @param {{source: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>}} repos
 * @param {string[]} [extra]  Further arguments.
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function compare({ source, catalog }, extra = []) {
  const { dir } = fetchRepository({ repository: source.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  const c = captureIo({ cwd: catalog.root });
  const code = await main(["import-compare", "--entry", "circuit-breaker", "--dir", dir, ...extra], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B56: content unchanged since it was cited needs no pull request, whatever else changed and whatever the revision id", async () => {
  const repos = setUp();
  repos.source.commit({ "pages/timeouts.md": "# Timeouts\n\nThirty seconds at most.\n" }, "change another page");
  const r2 = repos.source.commit({}, "an empty commit");
  const { code, stdout } = await compare(repos);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      `Comparing circuit-breaker (${ENTRY_PATH}) with ${repos.source.root} at ${r2}:`,
      `- pages/resilience.md, cited at ${repos.r1}: unchanged`,
      "",
      "The cited content has not changed since it was cited. No pull request is needed.",
      "",
    ].join("\n"),
  );
});

test("B55: changed content is shown as differences, with the entry to compare them against and the revision to cite", async () => {
  const repos = setUp();
  const r2 = repos.source.commit({ "pages/resilience.md": RESILIENCE_V2 }, "add the bulkhead");
  const { code, stdout } = await compare(repos);
  assert.equal(code, EXIT.OK);
  assert.match(stdout, new RegExp(`^Comparing circuit-breaker \\(${ENTRY_PATH}\\) with .* at ${r2}:\\n- pages/resilience\\.md, cited at ${repos.r1}: changed\\n\\n`));
  assert.match(stdout, new RegExp(`\\nDifferences in pages/resilience\\.md from ${repos.r1} to ${r2}:\\n\\ndiff --git a/pages/resilience\\.md b/pages/resilience\\.md\\n`));
  assert.match(stdout, /\n-Use a circuit breaker on every remote call\.\n\+Use a circuit breaker and a bulkhead on every remote call\.\n/);
  assert.ok(
    stdout.endsWith(
      `\nCompare each difference with the entry's current text in ${ENTRY_PATH}, which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen.\nDraft a change to circuit-breaker; update each citation's revision to ${r2}.\n`,
    ),
  );
  assert.doesNotMatch(stdout, /other-knowledge/, "citations of other repositories are left out");
});

test("B55: a path that no longer exists, did not exist when cited, or was cited at a revision the repository lacks is reported", async () => {
  const repos = setUp((r1) => [
    { path: "pages/timeouts.md", revision: r1 },
    { path: "pages/retries.md", revision: r1 },
    { path: "pages/resilience.md", revision: "deadbeefdeadbeef" },
  ]);
  const r2 = repos.source.commit({ "pages/timeouts.md": null, "pages/retries.md": "# Retries\n" }, "replace timeouts with retries");
  const { code, stdout } = await compare(repos);
  assert.equal(code, EXIT.OK);
  const lines = stdout.split("\n");
  assert.deepEqual(lines.slice(1, 5), [
    `- pages/resilience.md, cited at ${repos.r1}: unchanged`,
    `- pages/timeouts.md, cited at ${repos.r1}: no longer exists at ${r2}`,
    `- pages/retries.md, cited at ${repos.r1}: did not exist at the cited revision, so it cannot be compared`,
    `- pages/resilience.md, cited at deadbeefdeadbeef: the cited revision is not in ${repos.source.root}, so it cannot be compared`,
  ]);
  assert.match(stdout, /\nDifferences in pages\/timeouts\.md from [0-9a-f]{40} to [0-9a-f]{40}:\n\ndiff --git .*\ndeleted file mode/);
  assert.match(stdout, /\nDraft a change to circuit-breaker; update each citation's revision to [0-9a-f]{40}\.\n$/);
});

test("import-compare --json gives the comparison as data", async () => {
  const repos = setUp();
  const r2 = repos.source.commit({ "pages/resilience.md": RESILIENCE_V2 }, "add the bulkhead");
  const { stdout } = await compare(repos, ["--json"]);
  const result = JSON.parse(stdout);
  assert.deepEqual({ ...result, citations: undefined }, {
    entry: "circuit-breaker",
    path: ENTRY_PATH,
    repository: repos.source.root,
    revision: r2,
    changed: true,
    citations: undefined,
  });
  assert.deepEqual(result.citations.map(({ path, citedRevision, status }) => ({ path, citedRevision, status })), [
    { path: "pages/resilience.md", citedRevision: repos.r1, status: "changed" },
  ]);
  assert.match(result.citations[0].diff, /^diff --git a\/pages\/resilience\.md b\/pages\/resilience\.md\n/);
});

test("import-compare needs an entry that cites the repository, and a folder import-fetch made", async () => {
  const repos = setUp();
  const { dir } = fetchRepository({ repository: repos.source.root, cwd: repos.catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  const run = async (argv) => {
    const c = captureIo({ cwd: repos.catalog.root });
    return { code: await main(["import-compare", ...argv], c.io), stderr: c.stderr() };
  };
  const unknown = await run(["--entry", "bulkhead", "--dir", dir]);
  assert.equal(unknown.code, EXIT.ERROR);
  assert.match(unknown.stderr, /no entry has the id bulkhead/);
  const uncited = await run(["--entry", "legacy-esb", "--dir", dir]);
  assert.match(uncited.stderr, new RegExp(`legacy-esb cites nothing from ${repos.source.root}, so there is nothing to compare`));
  const notFetched = await run(["--entry", "circuit-breaker", "--dir", tempDir()]);
  assert.match(notFetched.stderr, /was not made by import-fetch: it has no \.git\/catalog-import\.json/);
  const usage = await run(["--entry", "circuit-breaker"]);
  assert.match(usage.stderr, /--entry <id> and --dir <fetched folder> are both required/);
});
