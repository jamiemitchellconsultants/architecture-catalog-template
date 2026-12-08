// Acceptance, deployed layer: the behaviours and quality attributes that can be checked against the
// deployed catalog without changing it: the catalog's repository on GitHub, its main branch, its
// publication runs and its latest index release (05-runbook.md). It reads only, with the person's
// own gh sign-in, and runs only when CATALOG_ACCEPTANCE_DEPLOYED is 1. Behaviours that need a pull
// request or a merge are checked by the walkthroughs' test pull requests, whose catalog-check
// results are recorded in 05-acceptance.md.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { defaultRunner } from "../catalog/github.mjs";
import { tempDir } from "../catalog/test-support.mjs";
import { catalog, DEPLOYED_REPOSITORY, NEEDS_DEPLOYED, q3Misses, REPO_ROOT, resultTitles } from "./support.mjs";

const skip = NEEDS_DEPLOYED;

/** One cache for the run, so the index and model are downloaded once. */
const CACHE = skip ? "" : tempDir("acceptance-cache-");

/** gh resolves {owner}/{repo} from GH_REPO, so every call reads the deployed repository. */
const ENV = { CATALOG_CACHE_DIR: CACHE, GH_REPO: DEPLOYED_REPOSITORY };
if (!skip) process.env.GH_REPO = DEPLOYED_REPOSITORY;

/**
 * Reads the GitHub REST API with the person's own sign-in.
 * @param {string} path  An API path, such as "repos/o/r/releases/latest".
 * @returns {any} The parsed response.
 */
function api(path) {
  return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
}

/**
 * Downloads assets of the latest release into a new folder, through the REST API.
 * @param {string[]} names  Asset names.
 * @returns {string} The folder.
 * @throws {Error} When the latest release has no asset of one of the names.
 */
function downloadLatest(names) {
  const dir = tempDir("acceptance-release-");
  const { assets } = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`);
  for (const name of names) {
    const asset = assets.find((a) => a.name === name);
    if (!asset) throw new Error(`the latest release has no asset ${name}`);
    const bytes = execFileSync("gh", ["api", "-H", "Accept: application/octet-stream", asset.url], { maxBuffer: 256 * 1024 * 1024 });
    writeFileSync(join(dir, name), bytes);
  }
  return dir;
}

/**
 * Searches the latest published index, as a developer does.
 * @param {string[]} args  The query and any options.
 * @returns {Promise<{code: number, out: string, err: string}>}
 */
function searchDeployed(args) {
  return catalog(REPO_ROOT, ["search", ...args], { env: ENV, runner: defaultRunner });
}

/**
 * @param {string} revision  A commit of the deployed repository.
 * @returns {string[]} The record keys an index at that revision must hold: one per entry and domain file.
 */
function expectedKeys(revision) {
  const keys = [];
  for (const [folder, type] of [["patterns", "entry"], ["technologies", "entry"], ["domains", "domain"]]) {
    let listing = [];
    try {
      listing = api(`repos/${DEPLOYED_REPOSITORY}/contents/catalog/${folder}?ref=${revision}`);
    } catch {
      continue;
    }
    for (const item of listing) {
      if (item.type === "file" && item.name.endsWith(".md") && item.name !== "README.md") keys.push(`${type}:${item.name.slice(0, -3)}`);
    }
  }
  return keys.sort();
}

/**
 * @returns {object[]} The publish-index runs on main, newest first, up to 50.
 */
function publishRuns() {
  return api(`repos/${DEPLOYED_REPOSITORY}/actions/workflows/publish-index.yml/runs?branch=main&per_page=50`).workflow_runs;
}

test("B12: the latest release names a commit on main and holds a record for every entry and domain at that commit", { skip }, () => {
  const latest = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`);
  const index = JSON.parse(readFileSync(join(downloadLatest(["semantic-index.json"]), "semantic-index.json"), "utf8"));
  assert.equal(latest.tag_name, `index-${index.catalogRevision.slice(0, 7)}`);
  const { status } = api(`repos/${DEPLOYED_REPOSITORY}/compare/${index.catalogRevision}...main`);
  assert.ok(["ahead", "identical"].includes(status), `the indexed commit is on main (main is ${status} of it)`);
  assert.deepEqual(index.records.map((record) => record.key).sort(), expectedKeys(index.catalogRevision));
});

test("B13: no failed publication's commit is the latest release, and the latest release's commit published successfully", { skip }, () => {
  const runs = publishRuns().filter((run) => run.status === "completed");
  const latestTag = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`).tag_name;
  for (const run of runs.filter((r) => r.conclusion === "failure")) {
    assert.notEqual(latestTag, `index-${run.head_sha.slice(0, 7)}`, `the failed run ${run.html_url} did not replace the last good index`);
  }
  const published = runs.filter((r) => r.conclusion === "success").map((r) => `index-${r.head_sha.slice(0, 7)}`);
  assert.ok(published.includes(latestTag), `${latestTag} comes from a successful run`);
});

test("B14: Circuit breaker is among the first five results in the developer's own words", { skip }, async () => {
  const { code, out, err } = await searchDeployed(["stop one slow downstream service from taking my whole app down"]);
  assert.equal(code, 0, err);
  assert.ok(resultTitles(out).slice(0, 5).includes("Circuit breaker"), out);
});

test("B15: results name the revision and release, and each shows its kind, strength, id, summary, who to ask and a link at that revision", { skip }, async () => {
  const latest = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`);
  const { out } = await searchDeployed(["stop one slow downstream service from taking my whole app down"]);
  assert.match(out, new RegExp(`^Catalog revision [0-9a-f]{7} \\(${latest.tag_name}\\), searched for: `));
  assert.match(out, /^1\. .+ — (ArchitecturePattern|TechnologyChoice), strength: \w+\n {3}id: [a-z0-9-]+\n {3}.+\n {3}Who to ask: .+\n(?: {3}Recorded alternatives: .+\n)? {3}https:\/\/github\.com\/.+\/blob\/[0-9a-f]{40}\/catalog\/.+\.md$/m);
});

test("B16: with the network blocked, search says it could not fetch the index and why, and shows no results", { skip }, () => {
  const result = spawnSync(process.execPath, [join(REPO_ROOT, "scripts/catalog.mjs"), "search", "stop one slow downstream service"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, ...ENV, CATALOG_CACHE_DIR: tempDir("acceptance-empty-cache-"), HTTPS_PROXY: "http://127.0.0.1:9", https_proxy: "http://127.0.0.1:9" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout + result.stderr, /Could not fetch the latest catalog index: .+/);
  assert.match(result.stdout + result.stderr, /No results are shown\./);
  assert.doesNotMatch(result.stdout + result.stderr, /No catalog entry matched/);
});

test("B17 and B41: with no good match, search says so and names the closest domains to ask", { skip }, async () => {
  const { out } = await searchDeployed(["can I use a low-code workflow SaaS for our crew rostering approvals"]);
  assert.match(out, /No catalog entry matched closely enough\. Try describing what you need differently/);
  assert.match(out, /Closest guidance domains to ask:\n {2}- .+/);
});

test("B42: a question about who has authority finds the identity and access domain, shown as a domain", { skip }, async () => {
  const { out } = await searchDeployed(["who decides whether we can use a new identity provider"]);
  assert.ok(resultTitles(out).slice(0, 5).includes("Domain: Identity and access"), out);
});

test("B19: the published index matches its published schema, and states its format version and revision", { skip }, () => {
  const dir = downloadLatest(["semantic-index.json", "semantic-index.v1.schema.json", "semantic-index-format.md"]);
  const index = JSON.parse(readFileSync(join(dir, "semantic-index.json"), "utf8"));
  const schema = JSON.parse(readFileSync(join(dir, "semantic-index.v1.schema.json"), "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  assert.ok(ajv.validate(schema, index), JSON.stringify(ajv.errors, null, 2));
  assert.match(index.formatVersion, /^1\.\d+\.\d+$/);
  assert.match(index.catalogRevision, /^[0-9a-f]{40}$/);
  const description = readFileSync(join(dir, "semantic-index-format.md"), "utf8");
  for (const field of Object.keys(index)) assert.ok(description.includes(`| \`${field}\` |`), `the format description lists ${field}`);
});

test("B26: every catalog check is required on main", { skip }, async () => {
  const { code, out, err } = await catalog(REPO_ROOT, ["required-checks"], { env: ENV, runner: defaultRunner });
  assert.equal(code, 0, err);
  assert.equal(out.trim(), "Every catalog check is required on main");
});

test("B43 and B47: the domain directory on main lists every domain, and the domains with no authority", { skip }, () => {
  const file = api(`repos/${DEPLOYED_REPOSITORY}/contents/catalog/domains/README.md?ref=main`);
  const directory = Buffer.from(file.content, "base64").toString("utf8");
  for (const key of expectedKeys("main").filter((k) => k.startsWith("domain:"))) {
    assert.ok(directory.includes(`](${key.slice("domain:".length)}.md)`), `the directory lists ${key}`);
  }
  assert.match(directory, /^\| Domain \| Description \| Authority \| Contact route \|$/m);
});

test("Q2: at least 95% of publications on main finish within 15 minutes", { skip }, () => {
  const runs = publishRuns().filter((run) => run.status === "completed" && run.event === "push");
  assert.ok(runs.length > 0, "there are publication runs to measure");
  const quick = runs.filter((run) => Date.parse(run.updated_at) - Date.parse(run.run_started_at ?? run.created_at) <= 15 * 60 * 1000 && run.conclusion === "success");
  assert.ok(quick.length / runs.length >= 0.95, `${quick.length} of ${runs.length} runs published within 15 minutes`);
});

test("Q3: the latest quality report states the measure, and once the target is in force, at least 80% of at least 30 queries are found", { skip }, () => {
  const report = readFileSync(join(downloadLatest(["quality-report.md"]), "quality-report.md"), "utf8");
  assert.deepEqual(q3Misses(report), [], report);
});

test("Q5: the latest publication scanned its files for secrets and found none", { skip }, () => {
  const latestTag = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`).tag_name;
  const run = publishRuns().find((r) => r.conclusion === "success" && `index-${r.head_sha.slice(0, 7)}` === latestTag);
  assert.ok(run, `a successful run published ${latestTag}`);
  const { jobs } = api(`repos/${DEPLOYED_REPOSITORY}/actions/runs/${run.id}/jobs`);
  const step = jobs.flatMap((job) => job.steps ?? []).find((s) => s.name === "Scan the built files for secrets");
  assert.equal(step?.conclusion, "success");
});

test("Q6: every record of the published index resolves to a file at the index's revision", { skip }, () => {
  const index = JSON.parse(readFileSync(join(downloadLatest(["semantic-index.json"]), "semantic-index.json"), "utf8"));
  for (const record of index.records) {
    const file = api(`repos/${DEPLOYED_REPOSITORY}/contents/${record.path}?ref=${index.catalogRevision}`);
    assert.equal(file.type, "file", `${record.key} resolves to ${record.path}`);
  }
});

test("Q7: the deployed search's output is plain text and states strength in words", { skip }, async () => {
  const { out } = await searchDeployed(["--limit", "20", "stop one slow downstream service from taking my whole app down"]);
  assert.doesNotMatch(out, /\u001b\[/);
  for (const line of out.match(/^\d+\. (?!Domain:).+$/gm) ?? []) assert.match(line, /, strength: (Required|Preferred|Permitted|Discouraged|Prohibited)$/);
});
