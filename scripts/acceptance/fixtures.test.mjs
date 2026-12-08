// Keeps the acceptance walkthroughs' sample content in step with the catalog's rules, so a change
// to the rules that breaks a sample is caught by npm test, not by a person mid-walkthrough.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../catalog/test-support.mjs";
import { changeGroupRepository, copySamples, makeGroupRepository, sampleEntries } from "./fixtures.mjs";
import { deployedSummary, NO_DEPLOYED_TESTS, plan } from "./run.mjs";
import { acceptanceClone, catalog, CHECK, q3Misses } from "./support.mjs";

test("the sample entries are the seven that 05-acceptance.md's Appendix A lists", () => {
  assert.deepEqual(Object.keys(sampleEntries()), [
    "fail-fast-breaker",
    "scheduled-batch-ingest",
    "aws-batch",
    "crew-roster-feed",
    "hosted-status-page",
    "managed-file-transfer",
    "plain-ftp",
  ]);
});

test("every sample entry, copied into the approved catalog, passes validation and the generated-text check", async () => {
  const clone = acceptanceClone();
  assert.equal(copySamples(clone.root).length, 7);
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  const rules = await catalog(clone.root, CHECK);
  assert.equal(rules.code, 0, rules.out);
  assert.equal((await catalog(clone.root, ["build", "--check"])).code, 0);
});

test("copy refuses an unknown sample, and a folder that is not a catalog clone", () => {
  const clone = acceptanceClone();
  assert.throws(() => copySamples(clone.root, ["no-such-entry"]), /"no-such-entry" is not a sample entry/);
  assert.throws(() => copySamples(tempDir()), /has no catalog\/ folder/);
});

test("the sample group repository is made with one commit, and each re-import change adds one more", () => {
  const folder = join(tempDir(), "crew-systems-knowledge");
  const first = makeGroupRepository(folder);
  assert.ok(existsSync(join(folder, "pages/roster-integration.md")));
  assert.ok(existsSync(join(folder, "attachments/roster-flow.png")));
  const b55 = changeGroupRepository(folder, "b55");
  const b56 = changeGroupRepository(folder, "b56");
  const log = execFileSync("git", ["log", "--format=%H"], { cwd: folder, encoding: "utf8" }).trim().split("\n");
  assert.deepEqual(log, [b56, b55, first]);
  assert.throws(() => makeGroupRepository(folder), /already exists/);
  assert.throws(() => changeGroupRepository(folder, "b99"), /must be b55 or b56/);
});

test("the runner runs the local layer without the deployed checks, and the deployed layer alone", () => {
  const local = plan(["local", "--model-dir", "model"], { CATALOG_ACCEPTANCE_DEPLOYED: "1" });
  assert.ok(local.files.some((file) => file.endsWith("outcome1-compliance.acceptance.mjs")));
  assert.ok(local.files.some((file) => file.endsWith("contract-snapshot.acceptance.mjs")), "each feature's local layer runs");
  assert.ok(local.files.some((file) => file.endsWith("search.timing.model.test.mjs")), "Q4's timing runs locally");
  assert.equal(local.files.some((file) => file.endsWith("deployed.acceptance.mjs")), false);
  assert.equal(local.env.CATALOG_ACCEPTANCE_DEPLOYED, undefined);
  assert.match(local.env.CATALOG_MODEL_DIR, /model$/);
  const deployed = plan(["deployed"], {});
  for (const file of deployed.files) assert.match(file, /(^|[\\/])(deployed|[a-z0-9-]+\.deployed)\.acceptance\.mjs$/);
  assert.equal(deployed.env.CATALOG_ACCEPTANCE_DEPLOYED, "1");
  assert.ok(deployed.env.CATALOG_ACCEPTANCE_REPOSITORY, "B27: the deployed run always names a repository");
  assert.throws(() => plan(["staging"], {}), /must be local or deployed/);
});

test("the runner leaves NODE_TEST_CONTEXT out of both layers, so its nested node --test can fail when run from inside a test", () => {
  for (const where of ["local", "deployed"]) assert.equal(plan([where], { NODE_TEST_CONTEXT: "child-v8" }).env.NODE_TEST_CONTEXT, undefined, where);
});

test("Q3's check passes a report whose target is not yet in force, and enforces the target once it is", () => {
  const report = (queries, found, note) => `Reference queries: ${queries}. Found in the first 5 results: ${found} (x%).\n\n${note}\n`;
  assert.deepEqual(q3Misses(report(6, 6, "- The target is not yet in force: it applies once the catalog holds at least 30 entries, and it holds 1.")), []);
  assert.deepEqual(q3Misses(report(30, 24, "- The target is in force: the catalog holds 31 entries, at least 30.")), []);
  assert.deepEqual(q3Misses(report(6, 6, "- The target is in force: the catalog holds 31 entries, at least 30.")), ["the target is in force and the set has 6 queries, not at least 30"]);
  assert.deepEqual(q3Misses(report(30, 23, "- The target is in force: the catalog holds 31 entries, at least 30.")), ["the target is in force and 23 of 30 were found in the first five"]);
  assert.deepEqual(q3Misses(report(6, 6, "- The 80% target is met.")), ["the report does not say whether the target is in force"]);
});

test("B17: the deployed run with no deployed files says so and succeeds", () => {
  assert.equal(deployedSummary([]), NO_DEPLOYED_TESTS);
  assert.equal(deployedSummary(["x.deployed.acceptance.mjs"]), null);
});
