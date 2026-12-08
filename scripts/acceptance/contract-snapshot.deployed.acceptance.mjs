// Acceptance, deployed layer, for the catalog contract snapshot (feature #54,
// docs/features/catalog-contract-snapshot/05-acceptance.md): read-only checks of the deployed
// catalog's latest release, its main branch and its workflow runs, with the person's own gh
// sign-in. Runs only when CATALOG_ACCEPTANCE_DEPLOYED is 1. It also runs Pencils Down 1.1.0's
// consult against the latest release, as a consuming repo would (B3).

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse as parseYaml } from "yaml";
import { MAX_BYTES, MAX_ENTRIES } from "../catalog/contract.mjs";
import { tempDir } from "../catalog/test-support.mjs";
import { consult, kitLinesNamingCatalog } from "./pencils-down.mjs";
import { catalog, DEPLOYED_REPOSITORY, NEEDS_DEPLOYED, realContract, REPO_ROOT, valuesNotInIndex } from "./support.mjs";

const skip = NEEDS_DEPLOYED;
const ASSETS = ["catalog-snapshot.json", "semantic-index.json", "semantic-index-format.md", "semantic-index.v1.schema.json"];

/**
 * Reads the GitHub REST API with the person's own sign-in.
 * @param {string} path
 * @returns {any}
 */
function api(path) {
  return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
}

/** @returns {string} A file's text on the deployed repository at a ref. */
function fileAt(path, ref) {
  return Buffer.from(api(`repos/${DEPLOYED_REPOSITORY}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8");
}

let latest;

/**
 * Downloads the latest release's text assets once.
 * @returns {{release: any, dir: string, text: (name: string) => string, json: (name: string) => any}}
 */
function latestRelease() {
  if (!latest) {
    const release = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`);
    const dir = tempDir("acceptance-contract-release-");
    for (const name of ASSETS) {
      const asset = release.assets.find((a) => a.name === name);
      if (!asset) continue;
      writeFileSync(join(dir, name), execFileSync("gh", ["api", "-H", "Accept: application/octet-stream", asset.url], { maxBuffer: 256 * 1024 * 1024 }));
    }
    const text = (name) => readFileSync(join(dir, name), "utf8");
    latest = { release, dir, text, json: (name) => JSON.parse(text(name)) };
  }
  return latest;
}

/** @returns {any[]} Recent runs of a workflow on main. */
function runs(workflow, extra = "") {
  return api(`repos/${DEPLOYED_REPOSITORY}/actions/workflows/${workflow}/runs?per_page=30${extra}`).workflow_runs;
}

/** @returns {number} Seconds a job's steps whose names match took, together. */
function stepSeconds(job, pattern) {
  return job.steps.filter((step) => pattern.test(step.name)).reduce((sum, step) => sum + (Date.parse(step.completed_at) - Date.parse(step.started_at)) / 1000, 0);
}

test("B1: the latest release is tagged after its commit and carries catalog-snapshot.json beside semantic-index.json", { skip }, () => {
  const { release, json } = latestRelease();
  const names = release.assets.map((a) => a.name);
  assert.ok(names.includes("catalog-snapshot.json"), names.join(", "));
  assert.ok(names.includes("semantic-index.json"), names.join(", "));
  assert.equal(release.tag_name, `index-${json("semantic-index.json").catalogRevision.slice(0, 7)}`);
});

test("B2: the published snapshot's header names contract 1.0.0, the catalog, the full revision, the contact route and the vocabulary at that revision", { skip }, () => {
  const snapshot = latestRelease().json("catalog-snapshot.json");
  assert.equal(snapshot.contractVersion, "1.0.0");
  assert.match(snapshot.revision, /^[0-9a-f]{40}$/);
  const settings = parseYaml(fileAt("catalog/catalog.yml", snapshot.revision));
  assert.equal(snapshot.name, settings.name);
  assert.equal(snapshot.contact, settings.contactRoute);
  const vocabulary = parseYaml(fileAt("catalog/applicability-vocabulary.yml", snapshot.revision)).dimensions;
  assert.deepEqual(snapshot.vocabulary, Object.fromEntries(Object.entries(vocabulary).map(([name, d]) => [name, d.values])));
  assert.deepEqual(Object.keys(snapshot).sort(), ["contact", "contractVersion", "entries", "name", "revision", "vocabulary"]);
});

test("B3: Pencils Down 1.1.0, configured with this catalog's release source and a token, consults the latest snapshot unchanged", { skip }, () => {
  const { release, json } = latestRelease();
  const snapshot = json("catalog-snapshot.json");
  const result = consult({
    source: { githubRelease: { repo: DEPLOYED_REPOSITORY, asset: "catalog-snapshot.json" } },
    token: { command: ["gh", "auth", "token"] },
  });
  assert.equal(result.status, "consulted", JSON.stringify(result));
  assert.equal(result.catalog.name, snapshot.name);
  assert.equal(result.catalog.revision, json("semantic-index.json").catalogRevision);
  assert.equal(result.catalog.releaseTag, release.tag_name);
  assert.equal(typeof result.entries.length, "number");
  assert.deepEqual(kitLinesNamingCatalog(), []);
});

test("B5, Q6: the index, the snapshot and the commit the release tag names are one revision, and every link matches", { skip }, () => {
  const { release, json } = latestRelease();
  const index = json("semantic-index.json");
  const snapshot = json("catalog-snapshot.json");
  const tagged = api(`repos/${DEPLOYED_REPOSITORY}/commits/${release.tag_name}`).sha;
  assert.equal(snapshot.revision, index.catalogRevision);
  assert.equal(tagged, index.catalogRevision);
  for (const entry of snapshot.entries) assert.equal(entry.link, index.records.find((r) => r.key === `entry:${entry.id}`)?.link, entry.id);
});

test("B6, B8: the latest release passed the contract check, names the check's commit, and passes it again now", { skip }, async () => {
  const { release, dir } = latestRelease();
  assert.match(release.body, /Contract check: pencils-down@[0-9a-f]{40} \(catalog-contract-v1\)/);
  const check = await catalog(dir, ["contract-check", "catalog-snapshot.json"], { contract: realContract() });
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /Contract check: 0 errors/);
});

test("B10: the format document attached to the latest release names the snapshot, its contract version and where the contract is published", { skip }, () => {
  const section = latestRelease().text("semantic-index-format.md").split("## The catalog snapshot")[1] ?? "";
  assert.match(section, /catalog-snapshot\.json/);
  assert.match(section, /1\.0\.0/);
  assert.match(section, /pencils-down/);
  assert.match(section, /same `CatalogRevision`/);
});

test("B14: on main, identity-and-access lists identity and access, and integration lists integration", { skip }, () => {
  assert.deepEqual(parseYaml(fileAt("catalog/domains/identity-and-access.md", "main").split("---")[1]).concerns, ["identity", "access"]);
  assert.deepEqual(parseYaml(fileAt("catalog/domains/integration.md", "main").split("---")[1]).concerns, ["integration"]);
});

test("B15: the published snapshot holds one entry per entry file at its revision, sorted by id, and no domain", { skip }, () => {
  const snapshot = latestRelease().json("catalog-snapshot.json");
  const ids = [];
  for (const folder of ["patterns", "technologies"]) {
    let listing = [];
    try {
      listing = api(`repos/${DEPLOYED_REPOSITORY}/contents/catalog/${folder}?ref=${snapshot.revision}`);
    } catch {
      continue;
    }
    for (const item of listing) if (item.type === "file" && item.name.endsWith(".md") && item.name !== "README.md") ids.push(item.name.slice(0, -3));
  }
  const published = snapshot.entries.map((e) => e.id);
  assert.deepEqual([...published].sort(), ids.sort());
  assert.deepEqual(published, [...published].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
});

test("B23, Q5: the published index is format 1.1.0 and validates against the schema released with it", { skip }, () => {
  const { json } = latestRelease();
  const index = json("semantic-index.json");
  assert.equal(index.formatVersion, "1.1.0");
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(json("semantic-index.v1.schema.json"));
  assert.equal(validate(index), true, JSON.stringify(validate.errors));
});

test("Q1: a snapshot rebuilt here from the released revision is byte-identical to the released one", { skip }, async () => {
  const { text } = latestRelease();
  const released = text("catalog-snapshot.json");
  const { revision } = JSON.parse(released);
  execFileSync("git", ["fetch", "-q", "origin", revision], { cwd: REPO_ROOT });
  const out = join(tempDir("acceptance-q1-"), "catalog-snapshot.json");
  const built = await catalog(REPO_ROOT, ["snapshot", "--revision", revision, "--repository", DEPLOYED_REPOSITORY, "--out", out]);
  assert.equal(built.code, 0, built.err);
  assert.equal(readFileSync(out, "utf8"), released);
});

test("Q2: on the CI runner, building and checking the snapshot took at most 60 seconds in publication and the pull request check stayed within budget", { skip }, () => {
  const publish = runs("publish-index.yml", "&branch=main&status=success").filter((r) => Date.parse(r.created_at) >= Date.parse("2026-12-07T00:00:00Z"));
  assert.ok(publish.length > 0, "no successful publication since the feature merged");
  for (const run of publish.slice(0, 5)) {
    const build = api(`repos/${DEPLOYED_REPOSITORY}/actions/runs/${run.id}/jobs`).jobs.find((j) => j.name === "publish-index-build");
    const seconds = stepSeconds(build, /catalog snapshot/);
    assert.ok(seconds <= 60, `run ${run.html_url}: building and checking the snapshot took ${seconds} seconds`);
  }
  const checks = runs("catalog-check.yml", "&status=success").slice(0, 10);
  assert.ok(checks.length > 0, "no successful catalog check to measure");
  for (const run of checks) {
    const job = api(`repos/${DEPLOYED_REPOSITORY}/actions/runs/${run.id}/jobs`).jobs.find((j) => j.name === "catalog-validation");
    if (!job || !job.steps.some((s) => /contract check/.test(s.name))) continue;
    const validate = stepSeconds(job, /contract check/);
    const total = (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000;
    assert.ok(validate <= 90, `run ${run.html_url}: the validate step, contract check included, took ${validate} seconds`);
    assert.ok(total <= 300, `run ${run.html_url}: catalog-validation took ${total} seconds`);
  }
});

test("Q3: the published snapshot is within the contract's limits", { skip }, () => {
  const { text } = latestRelease();
  const bytes = Buffer.byteLength(text("catalog-snapshot.json"));
  assert.ok(bytes <= MAX_BYTES, `${bytes} bytes`);
  assert.ok(JSON.parse(text("catalog-snapshot.json")).entries.length <= MAX_ENTRIES);
});

test("Q4: the published snapshot holds nothing its index does not, and the publication's secret scan of it passed", { skip }, () => {
  const { json, release } = latestRelease();
  assert.deepEqual(valuesNotInIndex(json("catalog-snapshot.json"), json("semantic-index.json")), []);
  const run = runs("publish-index.yml", "&branch=main").find((r) => r.head_sha === json("semantic-index.json").catalogRevision && r.conclusion === "success");
  assert.ok(run, `no successful publication run for ${release.tag_name}`);
  const build = api(`repos/${DEPLOYED_REPOSITORY}/actions/runs/${run.id}/jobs`).jobs.find((j) => j.name === "publish-index-build");
  const scan = build.steps.find((s) => s.name === "Scan the built files for secrets");
  const create = build.steps.find((s) => s.name === "Create the release");
  assert.equal(scan?.conclusion, "success");
  assert.ok(scan.number < create.number, "the scan ran before the release was created");
});
