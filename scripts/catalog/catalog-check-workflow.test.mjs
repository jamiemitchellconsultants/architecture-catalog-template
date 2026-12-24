import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { REQUIRED_CHECKS } from "./required-checks.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => parse(readFileSync(`${ROOT}${path}`, "utf8"));

test("catalog-check runs on every pull request, including when its description is edited", () => {
  const workflow = read(".github/workflows/catalog-check.yml");
  assert.equal(workflow.name, "catalog-check");
  assert.deepEqual(workflow.on.pull_request.types, ["opened", "synchronize", "reopened", "edited"]);
  assert.equal(workflow.on.pull_request.paths, undefined, "a required check must run on every pull request");
});

test("catalog-check reads contents only, unless a job says otherwise", () => {
  assert.deepEqual(read(".github/workflows/catalog-check.yml").permissions, { contents: "read" });
});

test("each job's check name is its job id", () => {
  const { jobs } = read(".github/workflows/catalog-check.yml");
  for (const [id, job] of Object.entries(jobs)) assert.equal(job.name, id);
});

test("Q1: the validation job runs only the rules against the pull request's base, on Node.js 24, within five minutes", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  assert.equal(job["timeout-minutes"], 5);
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
  assert.equal(node.with["node-version"], 24);
  assert.ok(
    job.steps.some((s) =>
      (s.run ?? "").includes(
        'node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}" --revision "${{ github.event.pull_request.head.sha }}"',
      ),
    ),
  );
});

test("Q5: the secret-scan job scans the pull request's commits with the pinned gitleaks", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-secret-scan"];
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  assert.ok(job.steps.some((s) => s.uses === "./.github/actions/install-gitleaks"));
  const scan = job.steps.find((s) => /gitleaks git/.test(s.run ?? ""));
  assert.match(scan.run, /--log-opts=.*base\.sha.*\.\..*head\.sha/);
  assert.match(scan.run, /--redact/);
});

test("the generated-text job checks the generated text on Node.js 24, separately from the validation rules", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-generated-text"];
  assert.equal(job["timeout-minutes"], 5);
  const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
  assert.equal(node.with["node-version"], 24);
  assert.ok(job.steps.some((s) => s.run === "node scripts/catalog.mjs build --check"));
  const validation = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  assert.ok(!validation.steps.some((s) => /\bbuild\b/.test(s.run ?? "")), "B7: validation passes on the rules alone");
});

test("B51: the reviewer-notice job posts the notice with write access to pull requests only, and is not a required check", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-reviewer-notice"];
  assert.deepEqual(job.permissions, { contents: "read", "pull-requests": "write" });
  assert.equal(job.env.GH_TOKEN, "${{ github.token }}");
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  assert.ok(
    job.steps.some((s) =>
      (s.run ?? "").includes('node scripts/catalog.mjs notice --base "${{ github.event.pull_request.base.sha }}" --pr "${{ github.event.pull_request.number }}"'),
    ),
  );
  assert.ok(!REQUIRED_CHECKS.includes("catalog-reviewer-notice"));
  for (const [id, other] of Object.entries(read(".github/workflows/catalog-check.yml").jobs)) {
    if (id !== "catalog-reviewer-notice") assert.equal(other.permissions, undefined, `${id} keeps read-only contents`);
  }
});

test("B57: the reviewer-notice job reads the description through an environment variable, never in the script itself", () => {
  const { jobs } = read(".github/workflows/catalog-check.yml");
  const step = jobs["catalog-reviewer-notice"].steps.find((s) => /scripts\/catalog\.mjs notice/.test(s.run ?? ""));
  assert.equal(step.env.PR_BODY, "${{ github.event.pull_request.body }}");
  assert.match(step.run, /^printf '%s' "\$PR_BODY" > "\$RUNNER_TEMP\/pull-request-body\.md"\n/);
  assert.match(step.run, / --body-file "\$RUNNER_TEMP\/pull-request-body\.md"\n$/);
  for (const [id, job] of Object.entries(jobs)) {
    for (const s of job.steps) assert.doesNotMatch(s.run ?? "", /github\.event\.pull_request\.(body|title)/, `${id} keeps text a person wrote out of its scripts`);
  }
});

test("the toolkit's own tests run on every pull request", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-toolkit-tests"];
  assert.ok(job.steps.some((s) => s.run === "npm test"));
});

test("gitleaks is installed at a pinned version and checked against its published checksums", () => {
  const action = read(".github/actions/install-gitleaks/action.yml");
  assert.match(action.inputs.version.default, /^\d+\.\d+\.\d+$/);
  const script = action.runs.steps.map((s) => s.run).join("\n");
  assert.match(script, /checksums\.txt/);
  assert.match(script, /sha256sum --check --strict/);
});

test("B7: the contract check is part of catalog-validation, at the pull request's head commit, and adds no required check", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  const step = job.steps.find((s) => (s.run ?? "").includes("validate --only rules"));
  assert.match(step.run, /--revision "\$\{\{ github\.event\.pull_request\.head\.sha \}\}"/);
  assert.doesNotMatch(step.run, /--without-contract-check/);
  assert.ok(!REQUIRED_CHECKS.some((name) => /contract/.test(name)), "no separate required check");
});

test("B3, Q2: the toolkit tests run the real contract check, so every pull request measures it", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-toolkit-tests"];
  const step = job.steps.find((s) => s.run === "npm test");
  assert.equal(step.env.CATALOG_CONTRACT_NETWORK, "1");
});

test("the toolkit tests run in a temporary folder of their own, and a later step fails if anything is left in it", () => {
  const { steps } = read(".github/workflows/catalog-check.yml").jobs["catalog-toolkit-tests"];
  const at = steps.findIndex((s) => s.run === "npm test");
  assert.equal(steps[at].env.TMPDIR, "${{ runner.temp }}/tests");
  const check = steps.slice(at + 1).find((s) => (s.run ?? "").includes('ls -A "$RUNNER_TEMP/tests"'));
  assert.match(check.run, /exit 1/);
});
