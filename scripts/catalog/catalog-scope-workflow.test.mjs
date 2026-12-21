// The catalog-scope job in catalog-check marks a narrative proposal, so the catalog jobs are skipped
// on it. These tests read the workflow and run the job's own script in temporary repositories.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { REQUIRED_CHECKS } from "./required-checks.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const { jobs } = parse(readFileSync(`${ROOT}.github/workflows/catalog-check.yml`, "utf8"));
const SKIPPED_ON_PROPOSALS = ["catalog-validation", "catalog-generated-text", "catalog-reviewer-notice", "catalog-toolkit-tests"];
const SKIP_CONDITION = "${{ !cancelled() && needs.catalog-scope.outputs.narrative-proposal != 'true' }}";
const BOT = "github-actions[bot]";

test("the catalog jobs other than the secret scan wait for catalog-scope and run unless it marks a narrative proposal", () => {
  for (const id of SKIPPED_ON_PROPOSALS) {
    assert.equal(jobs[id].needs, "catalog-scope", `${id} needs catalog-scope`);
    assert.equal(jobs[id].if, SKIP_CONDITION, `${id} runs when catalog-scope fails or finds no proposal`);
  }
});

test("the secret scan runs on every pull request, narrative proposals included", () => {
  assert.equal(jobs["catalog-secret-scan"].needs, undefined);
  assert.equal(jobs["catalog-secret-scan"].if, undefined);
});

test("catalog-scope is not a required check and reads contents only", () => {
  assert.ok(!REQUIRED_CHECKS.includes("catalog-scope"));
  assert.equal(jobs["catalog-scope"].permissions, undefined);
  const checkout = jobs["catalog-scope"].steps.find((s) => String(s.uses).startsWith("actions/checkout"));
  assert.equal(checkout.with["persist-credentials"], false);
  assert.equal(checkout.with["fetch-depth"], 0);
});

test("catalog-scope keeps the branch name and the author out of its script", () => {
  const step = jobs["catalog-scope"].steps.find((s) => s.id === "scope");
  assert.doesNotMatch(step.run, /\$\{\{/);
});

/**
 * Runs catalog-scope's script in a repository whose pull request changes the given files.
 * @param {{headRef: string, author: string, files: string[]}} pr  The branch, the author and the
 *   paths the pull request's head commit adds.
 * @returns {string} The narrative-proposal value the script writes to its output file.
 */
function scope({ headRef, author, files }) {
  const dir = mkdtempSync(join(tmpdir(), "catalog-scope-"));
  try {
    const env = { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
    const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: dir, env, encoding: "utf8" }).trim();
    git("init", "-q");
    writeFileSync(join(dir, "README.md"), "base\n");
    git("add", "-A");
    git("commit", "-qm", "base");
    const base = git("rev-parse", "HEAD");
    for (const file of files) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), "change\n");
    }
    git("add", "-A");
    git("commit", "-qm", "head", "--allow-empty");
    const head = git("rev-parse", "HEAD");
    const output = join(dir, ".output");
    writeFileSync(output, "");
    const script = jobs["catalog-scope"].steps.find((s) => s.id === "scope").run;
    execFileSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
      cwd: dir,
      env: { ...env, HEAD_REF: headRef, AUTHOR: author, BASE_SHA: base, HEAD_SHA: head, GITHUB_OUTPUT: output },
      stdio: ["ignore", "ignore", "inherit"],
    });
    return readFileSync(output, "utf8").match(/^narrative-proposal=(.*)$/m)[1];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const PROPOSAL = { headRef: "automation/narrative-pr-80", author: BOT, files: ["Narrative.md", "narrative/entries/20261221-x.md"] };

test("a bot's narrative branch that changes only the narrative is a narrative proposal", () => {
  assert.equal(scope(PROPOSAL), "true");
});

test("a narrative branch opened by a person is not a narrative proposal", () => {
  assert.equal(scope({ ...PROPOSAL, author: "someone" }), "false");
});

test("a bot pull request from another branch is not a narrative proposal", () => {
  assert.equal(scope({ ...PROPOSAL, headRef: "automation/narrative-install" }), "false");
});

test("a narrative proposal that also changes a catalog file is not a narrative proposal", () => {
  assert.equal(scope({ ...PROPOSAL, files: [...PROPOSAL.files, "catalog/patterns/x.md"] }), "false");
});

test("a narrative proposal that changes the narrative configuration is not a narrative proposal", () => {
  assert.equal(scope({ ...PROPOSAL, files: ["Narrative.md", ".project-narrative.json"] }), "false");
});

test("a narrative proposal that changes nothing is not a narrative proposal", () => {
  assert.equal(scope({ ...PROPOSAL, files: [] }), "false");
});
