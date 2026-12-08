import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { parseUnreadable, renderDescription } from "./pr-description.mjs";
import { captureIo, entryMarkdown, fakeRunner, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const REPOSITORY = { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f" };
const BULKHEAD = { id: "bulkhead", title: "Bulkhead", path: "catalog/patterns/bulkhead.md", change: "added" };
const RETRY = { id: "retry-with-backoff", title: "Retry with backoff", path: "catalog/patterns/retry-with-backoff.md", change: "added" };
const DIAGRAM = { path: "pages/bulkhead.drawio", reason: "a diagram" };
const SIZING = { path: "pages/sizing.md", reason: "marked by the export as not converted, on line 5" };

test("B58: the description lists the content the import could not read against each draft, after the sources", () => {
  const text = renderDescription({
    route: "RepositoryImport",
    entries: [BULKHEAD, RETRY],
    citations: [REPOSITORY],
    fingerprint: null,
    unreadable: [
      { id: "bulkhead", title: "Bulkhead", items: [DIAGRAM, SIZING] },
      { id: "retry-with-backoff", title: "Retry with backoff", items: [] },
    ],
  });
  assert.ok(
    text.includes(
      [
        "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
        "",
        "## Content the import could not read",
        "",
        "The import could not read this content. Each draft makes no claim that depends on the content listed under it.",
        "",
        "- Bulkhead (bulkhead):",
        "  - pages/bulkhead.drawio: a diagram",
        "  - pages/sizing.md: marked by the export as not converted, on line 5",
        "",
        "## Publication of group repository material",
      ].join("\n"),
    ),
    text,
  );
  assert.doesNotMatch(text, /^- Retry with backoff \(retry-with-backoff\):$/m, "a draft with nothing unreadable is not listed");
});

test("B58: with no unreadable content there is no such section", () => {
  assert.doesNotMatch(renderDescription({ route: "RepositoryImport", entries: [BULKHEAD], citations: [REPOSITORY], fingerprint: null }), /could not read/);
});

test("the unreadable-content file is an object of entry ids, each with a list of paths and reasons", () => {
  const parsed = parseUnreadable(JSON.stringify({ bulkhead: [DIAGRAM, { path: " pages/sizing.md ", reason: "marked by the export\nas not converted" }], "retry-with-backoff": [] }));
  assert.deepEqual([...parsed], [["bulkhead", [DIAGRAM, { path: "pages/sizing.md", reason: "marked by the export as not converted" }]]]);
  assert.throws(() => parseUnreadable("not json"), /it is not JSON/);
  assert.throws(() => parseUnreadable("[]"), /expected an object of entry ids/);
  assert.throws(() => parseUnreadable(JSON.stringify({ bulkhead: [{ path: "pages/x.png" }] })), /the items for "bulkhead" must be a list of \{"path", "reason"\} items/);
});

/**
 * A maintainer's clone with a drafted bulkhead pattern drawn from the payments repository.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin>>}
 */
async function cloneWithDraft() {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources: [REPOSITORY] },
      POSITIVE_SECTIONS,
    ),
  });
  return repo;
}

/**
 * Runs propose with a fake GitHub that records the pull request it is asked to open.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string, pulls: object[]}>}
 */
async function propose(cwd, argv) {
  const pulls = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/pulls": (args, options) => {
      pulls.push(JSON.parse(options.input));
      return { number: 8, html_url: "https://github.com/example-org/architecture-catalog/pull/8" };
    },
  });
  const c = captureIo({ cwd, runner });
  const code = await main(["propose", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr(), pulls };
}

test("B58: propose --unreadable-file lists the content against each draft in the pull request", async () => {
  const repo = await cloneWithDraft();
  const file = join(tempDir(), "unreadable.json");
  writeFileSync(file, JSON.stringify({ bulkhead: [DIAGRAM] }));
  const { code, pulls } = await propose(repo.root, ["--branch", "catalog/import-payments", "--route", "RepositoryImport", "--unreadable-file", file]);
  assert.equal(code, EXIT.OK);
  assert.match(pulls[0].body, /\n## Content the import could not read\n\n.*\n\n- Bulkhead \(bulkhead\):\n {2}- pages\/bulkhead\.drawio: a diagram\n/);
});

test("propose refuses an unreadable-content file naming an entry it does not propose, and pushes nothing", async () => {
  const repo = await cloneWithDraft();
  const file = join(tempDir(), "unreadable.json");
  writeFileSync(file, JSON.stringify({ "circuit-breaker": [DIAGRAM] }));
  const { code, stderr, pulls } = await propose(repo.root, ["--branch", "catalog/import-payments", "--unreadable-file", file]);
  assert.equal(code, EXIT.ERROR);
  assert.match(stderr, /names circuit-breaker, which this pull request does not add or change\. .*Nothing was committed or pushed\.\n$/);
  assert.equal(pulls.length, 0);
  assert.equal(repo.remote("branch", "--list", "catalog/import-payments"), "");
});

test("propose refuses a malformed unreadable-content file before changing anything", async () => {
  const repo = await cloneWithDraft();
  const file = join(tempDir(), "unreadable.json");
  writeFileSync(file, "{ bulkhead: diagram }");
  const { code, stderr } = await propose(repo.root, ["--branch", "catalog/import-payments", "--unreadable-file", file]);
  assert.equal(code, EXIT.ERROR);
  assert.match(stderr, /the unreadable-content file .*unreadable\.json: it is not JSON/);
  assert.equal(repo.run("branch", "--show-current"), "main");
});
