import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { captureIo, entryMarkdown, fakeRunner, gitRepoWithOrigin, minimalCatalogFiles, writeFiles } from "../test-support.mjs";

const BRANCH = "catalog/add-bulkhead";
const PULL_URL = "https://github.com/example-org/architecture-catalog/pull/7";
const SOURCE = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };

/**
 * @param {Record<string, unknown>} [changes]  Frontmatter to change or, with undefined, remove.
 * @returns {string} A valid Preferred pattern, unless changes say otherwise.
 */
function bulkhead(changes = {}) {
  const frontmatter = { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"], sources: [SOURCE], ...changes };
  for (const [key, value] of Object.entries(frontmatter)) if (value === undefined) delete frontmatter[key];
  return entryMarkdown(frontmatter, {
    Description: "Isolates each dependency in its own pool so that one failing dependency cannot use up every thread.",
    "Agent considerations": "- Give each remote dependency its own connection pool.",
  });
}

/**
 * A maintainer's clone of the catalog: main holds the minimal catalog with its generated text in
 * step, and is pushed to a bare origin.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin>>}
 */
async function catalogClone() {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  return repo;
}

/**
 * Runs propose with a fake GitHub that opens pull request 7 and records each request.
 * @param {string} cwd
 * @param {string[]} argv  Arguments after "propose".
 * @param {{failPulls?: boolean}} [options]  failPulls makes opening the pull request fail.
 * @returns {Promise<{code: number, stdout: string, stderr: string, pulls: object[]}>}
 */
async function propose(cwd, argv, { failPulls = false } = {}) {
  const pulls = [];
  const { runner } = fakeRunner(
    failPulls
      ? {}
      : {
          "POST repos/{owner}/{repo}/pulls": (args, options) => {
            pulls.push(JSON.parse(options.input));
            return { number: 7, html_url: PULL_URL };
          },
        },
  );
  const c = captureIo({ cwd, runner });
  const code = await main(["propose", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr(), pulls };
}

/**
 * @param {ReturnType<typeof gitRepoWithOrigin>} repo
 * @returns {boolean} Whether the branch exists on origin.
 */
function pushed(repo) {
  return repo.remote("branch", "--list", BRANCH) !== "";
}

test("B31: an accepted draft is saved on a new branch, validated, then pushed and proposed with its sources and fingerprint", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const { code, stdout, pulls } = await propose(repo.root, ["--branch", BRANCH, "--route", "StructuredAuthoring"]);
  assert.equal(code, EXIT.OK);
  assert.match(stdout, /Validation rules: 0 errors, 0 warnings\n/);
  assert.ok(stdout.endsWith(`Pushed ${BRANCH} and opened pull request ${PULL_URL}\n`));
  assert.equal(repo.run("branch", "--show-current"), BRANCH);
  assert.equal(repo.remote("rev-parse", BRANCH), repo.run("rev-parse", "HEAD"));
  assert.equal(repo.remote("rev-parse", "main"), repo.run("rev-parse", "main"), "main is unchanged");
  assert.match(readFileSync(join(repo.root, "catalog/patterns/bulkhead.md"), "utf8"), /\*\*Who to ask\*\*/, "the generated text is in step");
  assert.equal(repo.run("status", "--porcelain"), "", "everything is committed");

  assert.equal(pulls.length, 1);
  const [pull] = pulls;
  assert.deepEqual({ ...pull, body: undefined }, { title: "Add Bulkhead to the catalog", head: BRANCH, base: "main", draft: false, body: undefined });
  assert.match(pull.body, /^## Change\n\nContribution route: StructuredAuthoring\n\n- Added Bulkhead \(bulkhead\): catalog\/patterns\/bulkhead\.md\n/);
  assert.match(pull.body, /\n## Sources\n\n- \[Bulkhead pattern, Azure Architecture Center\]\(https:\/\/learn\.microsoft\.com\/en-us\/azure\/architecture\/patterns\/bulkhead\)\n/);
  const mergeBase = repo.run("merge-base", "origin/main", "HEAD");
  const diff = execFileSync("git", ["diff", mergeBase, "HEAD"], { cwd: repo.root });
  const fingerprint = createHash("sha256").update(diff).digest("hex").slice(0, 12);
  assert.ok(pull.body.endsWith(`\n---\n\nAI-Fingerprint: sha256:${fingerprint}\n`));
});

test("B31: a draft that fails validation is neither committed nor pushed, and can be fixed and proposed again", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead({ strength: undefined }) });
  const first = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(first.code, EXIT.FAILED);
  assert.match(first.stdout, /error {3}catalog\/patterns\/bulkhead\.md {2}strength: /);
  assert.ok(first.stdout.endsWith("Nothing was committed or pushed. Fix the findings and run propose again.\n"));
  assert.equal(first.pulls.length, 0);
  assert.equal(pushed(repo), false);
  assert.equal(repo.run("log", "-1", "--format=%s"), "generated text", "nothing is committed");
  assert.equal(repo.run("branch", "--show-current"), BRANCH, "the draft is left on its branch for the maintainer");

  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const second = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(second.code, EXIT.OK);
  assert.equal(second.pulls.length, 1);
  assert.equal(pushed(repo), true);
});

test("propose refuses to start when other files are staged or already committed on the branch", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead(), "README.md": "# Changed\n" });
  repo.run("add", "README.md");
  const staged = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(staged.code, EXIT.ERROR);
  assert.match(staged.stderr, /these other files are staged:\n {2}README\.md\n/);

  repo.run("commit", "-q", "-m", "change the readme");
  const committed = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(committed.code, EXIT.ERROR);
  assert.match(committed.stderr, /already has commits changing others:\n {2}README\.md\n/);
  assert.equal(repo.run("branch", "--show-current"), "main");
  assert.equal(pushed(repo), false);
});

test("propose refuses a branch that already exists, and a change with nothing in the catalog", async () => {
  const repo = await catalogClone();
  const nothing = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(nothing.code, EXIT.ERROR);
  assert.equal(nothing.stderr, "Nothing under catalog/ differs from origin/main, so there is nothing to propose.\n");

  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  repo.run("branch", BRANCH);
  const exists = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(exists.code, EXIT.ERROR);
  assert.equal(exists.stderr, `A branch named ${BRANCH} already exists. Choose another name with --branch.\n`);
  assert.equal(pushed(repo), false);
});

test("propose --dry-run validates and prints the description, and saves nothing", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const { code, stdout, pulls } = await propose(repo.root, ["--branch", BRANCH, "--dry-run"]);
  assert.equal(code, EXIT.OK);
  assert.match(stdout, /\nTitle: Add Bulkhead to the catalog\n\n## Change\n\nContribution route: DirectAuthoring\n/);
  assert.ok(stdout.endsWith(`- [${SOURCE.title}](${SOURCE.url})\n\nDry run: nothing was committed or pushed.\n`));
  assert.doesNotMatch(stdout, /AI-Fingerprint/);
  assert.equal(pulls.length, 0);
  assert.equal(repo.run("branch", "--show-current"), "main");
  assert.equal(repo.run("branch", "--list", BRANCH), "");
});

test("when the pull request cannot be opened, propose says the branch is pushed and gives the description", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const { code, stderr } = await propose(repo.root, ["--branch", BRANCH], { failPulls: true });
  assert.equal(code, EXIT.ERROR);
  assert.equal(pushed(repo), true);
  assert.match(stderr, /^Pushed catalog\/add-bulkhead, but the pull request could not be opened: .*HTTP 404/);
  assert.match(stderr, /with the title "Add Bulkhead to the catalog" and this description:\n\n## Change\n/);
  assert.match(stderr, /AI-Fingerprint: sha256:[0-9a-f]{12}\n$/);
});

test("propose needs a branch name and a known route", async () => {
  const c = captureIo();
  assert.equal(await main(["propose"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--branch <name> is required/);
  const d = captureIo();
  assert.equal(await main(["propose", "--branch", BRANCH, "--route", "ConfluenceImport"], d.io), EXIT.ERROR);
  assert.match(d.stderr(), /--route must be one of DirectAuthoring, StructuredAuthoring, RepositoryImport/);
});
