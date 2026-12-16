import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const workflow = () => parse(readFileSync(`${ROOT}.github/workflows/publish-index.yml`, "utf8"));
const runs = (job) => job.steps.map((s) => s.run ?? "").join("\n");

test("B2: publication runs only for pushes to the default branch, or by hand", () => {
  const { on } = workflow();
  assert.deepEqual(Object.keys(on).sort(), ["push", "workflow_dispatch"]);
  assert.deepEqual(on.push.branches, ["main"]);
});

test("B2, B12: a run on any branch but main fails in the guard, before anything is built or released", () => {
  const wf = workflow();
  assert.equal(wf.jobs.build.needs, "guard");
  assert.equal(wf.jobs.promote.needs, "build");
  assert.equal(wf.jobs.guard.permissions, undefined);
  const [step, ...rest] = wf.jobs.guard.steps;
  assert.deepEqual(rest, []);
  assert.equal(step.if, "github.ref != 'refs/heads/main'");
  assert.equal(step.uses, undefined);
  assert.match(step.run, /::error::/);
  assert.match(step.run, /exit 1/);
  assert.doesNotMatch(step.run, /\$\{\{/);
});

test("publication runs when anything the index is built from changes", () => {
  assert.deepEqual(workflow().on.push.paths, [
    "catalog/**",
    "scripts/catalog/**",
    "scripts/catalog.mjs",
    "package.json",
    "package-lock.json",
    "docs/semantic-index-format.md",
    "schemas/**",
    ".github/workflows/publish-index.yml",
    ".github/actions/install-gitleaks/**",
  ]);
});

test("Q2: the build is never cancelled; only promotion runs one at a time", () => {
  const wf = workflow();
  assert.equal(wf.concurrency, undefined);
  assert.equal(wf.jobs.build.concurrency, undefined);
  assert.deepEqual(wf.jobs.promote.concurrency, { group: "publish-index-promote", "cancel-in-progress": false });
  assert.deepEqual(wf.jobs.promote.needs, "build");
});

test("least permission: read by default, write only where releases are made", () => {
  const wf = workflow();
  assert.deepEqual(wf.permissions, { contents: "read" });
  assert.deepEqual(wf.jobs.build.permissions, { contents: "write" });
  assert.deepEqual(wf.jobs.promote.permissions, { contents: "write" });
});

test("B6, Q4, ADR 0009: the build checks the snapshot before the secret scan, and creates the release last", () => {
  const script = runs(workflow().jobs.build);
  const order = [
    "validate --only rules --without-contract-check",
    "model-fetch --dir .cache/model\n",
    "index --revision \"$GITHUB_SHA\"",
    "node --test scripts/catalog/search.model.test.mjs",
    "quality --index dist/semantic-index.json --model-dir .cache/model --out dist/quality-report.md",
    "snapshot --index dist/semantic-index.json --out dist/catalog-snapshot.json",
    "contract-check dist/catalog-snapshot.json --format github",
    "cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/",
    "gitleaks dir",
    "model-fetch --dir .cache/model --export dist",
    "publish create --revision \"$GITHUB_SHA\" --dir dist --contract-commit \"${{ steps.contract.outputs.commit }}\"",
  ].map((fragment) => script.indexOf(fragment));
  assert.ok(order.every((at) => at >= 0), script);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("B6: the contract check step has the id the create step reads, and nothing lets a failure through", () => {
  const steps = workflow().jobs.build.steps;
  const check = steps.find((s) => (s.run ?? "").includes("scripts/catalog.mjs contract-check"));
  assert.equal(check.id, "contract");
  for (const step of steps) assert.equal(step["continue-on-error"], undefined, step.name);
});

test("ADR 0009: a failed or cancelled build discards its release, as the last step", () => {
  const steps = workflow().jobs.build.steps;
  const last = steps[steps.length - 1];
  assert.equal(last.if, "failure() || cancelled()");
  assert.equal(last.run, 'node scripts/catalog.mjs publish discard --revision "$GITHUB_SHA"');
});

test("the index carries one vector set, made with the pinned model", () => {
  assert.match(runs(workflow().jobs.build), /index --revision "\$GITHUB_SHA" --repository "\$GITHUB_REPOSITORY" --embedder bge-small-en-v1\.5-q8 --model-dir \.cache\/model --out dist\/semantic-index\.json/);
});

test("Q2: the model is kept in the Actions cache, keyed by its pin file, and restored before it is fetched", () => {
  const steps = workflow().jobs.build.steps;
  const cache = steps.findIndex((s) => String(s.uses).startsWith("actions/cache"));
  const fetch = steps.findIndex((s) => (s.run ?? "").includes("model-fetch --dir .cache/model") && !s.run.includes("--export"));
  assert.ok(cache >= 0 && cache < fetch);
  assert.equal(steps[cache].with.path, ".cache/model");
  assert.equal(steps[cache].with.key, "catalog-model-${{ hashFiles('scripts/catalog/embedders/bge-small-en-v1.5-q8.json') }}");
});

test("B14, B42: the real-model search test runs against the index just built", () => {
  const step = workflow().jobs.build.steps.find((s) => (s.run ?? "").includes("search.model.test.mjs"));
  assert.deepEqual(step.env, { CATALOG_MODEL_DIR: ".cache/model", CATALOG_INDEX: "dist/semantic-index.json" });
});

test("B1, B13: promotion marks latest only through publish promote, then prunes to ten", () => {
  const script = runs(workflow().jobs.promote);
  assert.match(script, /publish promote --revision "\$GITHUB_SHA"/);
  assert.match(script, /publish prune --keep 10/);
});

test("every job that publishes runs Node.js 24 and names the repository for gh", () => {
  const { build, promote } = workflow().jobs;
  for (const job of [build, promote]) {
    const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
    assert.equal(node.with["node-version"], 24);
    assert.equal(job.env.GH_REPO, "${{ github.repository }}");
    assert.equal(job.env.GH_TOKEN, "${{ github.token }}");
  }
});
