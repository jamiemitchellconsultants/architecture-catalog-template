import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { buildNotice, NO_NOTICE, NOTICE_MARKER } from "./notice.mjs";
import { captureIo, catalogFrom, entryMarkdown, fakeRunner, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS, writeFiles } from "./test-support.mjs";

const NOTICE = [
  NOTICE_MARKER,
  "**Reviewer instructions for positive entries.** This pull request adds or changes a Required, Preferred or Permitted entry:",
  "",
  "- Bulkhead (bulkhead), strength: Permitted",
  "- Circuit breaker (circuit-breaker), strength: Preferred",
  "",
  "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
  "",
].join("\n");

const BULKHEAD = entryMarkdown(
  { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
  POSITIVE_SECTIONS,
);

/**
 * @param {Record<string, string|null>} files  Changes to the minimal catalog.
 * @returns {import("./types.mjs").Catalog}
 */
function headWith(files) {
  return catalogFrom({ ...minimalCatalogFiles(), ...files });
}

test("B51: a pull request that adds or changes a positive entry gets the reviewer instructions, naming each entry", () => {
  const notice = buildNotice({
    head: headWith({ "catalog/patterns/bulkhead.md": BULKHEAD }),
    changes: [
      { status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null },
      { status: "M", path: "catalog/patterns/circuit-breaker.md", oldPath: null },
    ],
  });
  assert.equal(notice, NOTICE);
});

test("B51: no notice applies to negative entries, domains, the vocabulary or a deletion", () => {
  const head = headWith({
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Replaced by the service mesh's own breaker." },
    ),
  });
  const changes = [
    { status: "M", path: "catalog/patterns/circuit-breaker.md", oldPath: null },
    { status: "M", path: "catalog/technologies/legacy-esb.md", oldPath: null },
    { status: "M", path: "catalog/domains/integration.md", oldPath: null },
    { status: "M", path: "catalog/applicability-vocabulary.yml", oldPath: null },
    { status: "D", path: "catalog/patterns/bulkhead.md", oldPath: null },
  ];
  assert.equal(buildNotice({ head, changes }), null);
});

/**
 * A pull request's checkout: the base commit, and the working tree with the bulkhead added.
 * @returns {{root: string, base: string}}
 */
function pullRequestCheckout() {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": BULKHEAD });
  return { root: repo.root, base: repo.first };
}

/**
 * Runs notice for pull request 7 against a fake GitHub holding the given comments.
 * @param {string} cwd
 * @param {string} base
 * @param {object[][]} pages  The pull request's comments, page by page.
 * @returns {Promise<{code: number, stdout: string, calls: {args: string[], options: object}[]}>}
 */
async function notice(cwd, base, pages) {
  const responses = {
    "POST repos/{owner}/{repo}/issues/7/comments": { id: 99 },
    "PATCH repos/{owner}/{repo}/issues/comments/12": { id: 12 },
  };
  pages.forEach((comments, i) => {
    responses[`GET repos/{owner}/{repo}/issues/7/comments?per_page=100&page=${i + 1}`] = comments;
  });
  const { runner, calls } = fakeRunner(responses);
  const c = captureIo({ cwd, runner });
  const code = await main(["notice", "--base", base, "--pr", "7"], c.io);
  return { code, stdout: c.stdout(), calls };
}

/**
 * @param {{args: string[], options: object}[]} calls
 * @returns {{call: string, body: string}[]} Each write to GitHub, as "METHOD path" and the comment body.
 */
function writes(calls) {
  return calls.filter(({ args }) => args[2] !== "GET").map(({ args, options }) => ({ call: `${args[2]} ${args[3]}`, body: JSON.parse(options.input).body }));
}

test("B51: notice posts the instructions as a new comment when the pull request has none", async () => {
  const { root, base } = pullRequestCheckout();
  const { code, stdout, calls } = await notice(root, base, [[{ id: 3, body: "Looks good" }]]);
  assert.equal(code, EXIT.OK);
  assert.equal(stdout, "Posted the reviewer notice on pull request #7.\n");
  const posted = writes(calls);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].call, "POST repos/{owner}/{repo}/issues/7/comments");
  assert.match(posted[0].body, /- Bulkhead \(bulkhead\), strength: Permitted\n/);
});

test("B51: notice updates its own comment, found on any page, instead of adding another", async () => {
  const { root, base } = pullRequestCheckout();
  const firstPage = Array.from({ length: 100 }, (_, i) => ({ id: 1000 + i, body: `comment ${i}` }));
  const { stdout, calls } = await notice(root, base, [firstPage, [{ id: 12, body: `${NOTICE_MARKER}\nan older notice` }]]);
  assert.equal(stdout, "Updated the reviewer notice on pull request #7.\n");
  assert.deepEqual(writes(calls).map(({ call }) => call), ["PATCH repos/{owner}/{repo}/issues/comments/12"]);
});

test("B51: once no positive entry is added or changed, the comment says no notice applies; with no comment, nothing is posted", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/technologies/legacy-esb.md": null });
  const withComment = await notice(repo.root, repo.first, [[{ id: 12, body: `${NOTICE_MARKER}\nan older notice` }]]);
  assert.deepEqual(writes(withComment.calls), [{ call: "PATCH repos/{owner}/{repo}/issues/comments/12", body: NO_NOTICE }]);

  const without = await notice(repo.root, repo.first, [[]]);
  assert.equal(without.stdout, "No reviewer notice applies to pull request #7; nothing was posted.\n");
  assert.deepEqual(writes(without.calls), []);
});

test("notice --print shows the notice and calls nothing", async () => {
  const { root, base } = pullRequestCheckout();
  const c = captureIo({ cwd: root });
  assert.equal(await main(["notice", "--base", base, "--print"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^<!-- catalog-reviewer-notice -->\n\*\*Reviewer instructions for positive entries\.\*\*/);
});
