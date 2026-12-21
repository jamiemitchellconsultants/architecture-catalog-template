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
import { readQueries } from "../catalog/quality.mjs";
import { sampleFiles, sampleIds } from "../template-state.mjs";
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

// The deployed catalog publishes the SampleCatalog (feature #13), on which the local layer's question
// scores just above the threshold, so the deployed check asks one the sample has nothing for.
test("B17 and B41: with no good match, search says so and names the closest domains to ask", { skip }, async () => {
  const { out } = await searchDeployed(["how do we print boarding passes at the gate"]);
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

// Feature #13, the sample catalog (docs/features/sample-catalog/feature.md, User section): the
// template's latest release publishes the SampleCatalog. This file is template-only, so these
// checks never run against a copy.

/** @returns {{snapshot: any, index: any}} The latest release's snapshot and index. */
function latestSnapshotAndIndex() {
  const dir = downloadLatest(["catalog-snapshot.json", "semantic-index.json"]);
  return { snapshot: JSON.parse(readFileSync(join(dir, "catalog-snapshot.json"), "utf8")), index: JSON.parse(readFileSync(join(dir, "semantic-index.json"), "utf8")) };
}

const SAMPLE_QUERIES = readQueries(sampleFiles()["catalog/reference-queries.yml"]);

test("#13 B1: the latest release's index and snapshot hold every SampleCatalog entry, at every strength, patterns and technologies", { skip }, () => {
  const { snapshot, index } = latestSnapshotAndIndex();
  const ids = sampleIds();
  const keys = new Set(index.records.map((record) => record.key));
  for (const id of ids.entries) assert.ok(keys.has(`entry:${id}`), `the index holds entry:${id}`);
  for (const id of ids.domains) assert.ok(keys.has(`domain:${id}`), `the index holds domain:${id}`);
  assert.deepEqual(snapshot.entries.map((entry) => entry.id).filter((id) => ids.entries.has(id)).sort(), [...ids.entries].sort());
  assert.deepEqual([...new Set(snapshot.entries.map((entry) => entry.strength))].sort(), ["discouraged", "permitted", "preferred", "prohibited", "required"]);
  assert.deepEqual([...new Set(snapshot.entries.map((entry) => entry.kind))].sort(), ["pattern", "technology"]);
});

test("#13 B2 (and #2): the reviewed query finds the Required entry in the first five, shown as Required; narrowed to Required only Required entries come back; the Prohibited entry names it as its alternative", { skip }, async () => {
  const query = SAMPLE_QUERIES.find(({ expect }) => expect === "entry:house-identity-provider");
  assert.ok(query, "a reference query expects the Required entry");
  const found = await searchDeployed([query.query]);
  assert.equal(found.code, 0, found.err);
  assert.ok(resultTitles(found.out).slice(0, 5).includes("House identity provider"), found.out);
  assert.match(found.out, /House identity provider — TechnologyChoice, strength: Required/);
  const narrowed = await searchDeployed([query.query, "--strength", "Required"]);
  const strengths = [...narrowed.out.matchAll(/, strength: (\w+)$/gm)].map((m) => m[1]);
  assert.ok(strengths.length > 0, narrowed.out);
  assert.deepEqual([...new Set(strengths)], ["Required"]);
  const prohibited = await searchDeployed(["can my application keep its own usernames and passwords"]);
  assert.match(prohibited.out, /Recorded alternatives: .*house-identity-provider \(Required\)/, prohibited.out);
});

test("#13 B3: who to ask names an invented authority or contact route, from at least three domains", { skip }, async () => {
  const { snapshot } = latestSnapshotAndIndex();
  const domains = new Set(snapshot.entries.map((entry) => entry.domain?.name).filter(Boolean));
  assert.ok(domains.size >= 3, [...domains].join(", "));
  const { out } = await searchDeployed(["stop one slow downstream service from taking my whole app down"]);
  assert.match(out, /^ {3}(Who to ask|Authority): .*\(invented\)/m, out);
});

test("#13 B4: filtered by stack or hosting, deployed search returns only entries carrying that tag", { skip }, async () => {
  const { snapshot } = latestSnapshotAndIndex();
  assert.deepEqual(Object.keys(snapshot.vocabulary).sort(), ["hosting", "stack", "workload-type"]);
  for (const dimension of ["stack", "hosting"]) {
    const tagged = snapshot.entries.find((entry) => entry.applicability.some((tag) => tag.startsWith(`${dimension}:`)));
    assert.ok(tagged, `an entry carries a ${dimension} tag`);
    const tag = tagged.applicability.find((t) => t.startsWith(`${dimension}:`));
    const { out } = await searchDeployed([tagged.title, "--tag", tag]);
    const ids = [...out.matchAll(/^ {3}id: ([a-z0-9-]+)$/gm)].map((m) => m[1]);
    assert.ok(ids.includes(tagged.id), out);
    for (const id of ids) assert.ok(snapshot.entries.find((entry) => entry.id === id).applicability.includes(tag), `${id} carries ${tag}`);
  }
});

test("#13 B5: the latest release's quality report measures every SampleCatalog reference query, and each names a record of the index", { skip }, () => {
  const { index } = latestSnapshotAndIndex();
  const keys = new Set(index.records.map((record) => record.key));
  for (const { expect } of SAMPLE_QUERIES) assert.ok(keys.has(expect), expect);
  const report = readFileSync(join(downloadLatest(["quality-report.md"]), "quality-report.md"), "utf8");
  assert.match(report, new RegExp(`Reference queries: ${SAMPLE_QUERIES.length}\\. Found in the first 5 results: \\d+`), report);
});

test("#13 B30: the latest release's description says how many of its entries are sample content", { skip }, () => {
  const { body } = api(`repos/${DEPLOYED_REPOSITORY}/releases/latest`);
  const { snapshot } = latestSnapshotAndIndex();
  const count = snapshot.entries.filter((entry) => sampleIds().entries.has(entry.id)).length;
  assert.match(body, new RegExp(`Sample content: ${count} entries in this release are invented sample content from architecture-catalog-template`), body);
});

test("#13 B31: the published catalog's name and contact route say it is an invented sample", { skip }, () => {
  const { snapshot } = latestSnapshotAndIndex();
  assert.match(snapshot.name, /sample/i);
  assert.match(snapshot.name, /invented/i);
  assert.match(snapshot.contact, /invented/i);
});

/** The SampleCatalog entry that cites an extract fact (feature #44, B23). */
const FACT_ENTRY = "managed-postgresql";

test("#44 B13, B22: the latest release's index is at format 1.3.0 and, with its snapshot, carries the sample's fact citation with every field", { skip }, () => {
  const { snapshot, index } = latestSnapshotAndIndex();
  assert.equal(index.formatVersion, "1.3.0");
  const record = index.records.find((item) => item.key === `entry:${FACT_ENTRY}`);
  assert.ok(record, `the index holds entry:${FACT_ENTRY}`);
  const citation = record.sources.find((source) => Object.hasOwn(source, "fact"));
  assert.ok(citation, "the entry's record has a fact citation");
  assert.equal(citation.fact, "F2");
  assert.match(citation.path, /^content\/_repository\//);
  assert.match(citation.sourceCommit, /^[0-9a-f]{40}$/);
  assert.ok(citation.sourceLocations.length > 0);
  const entry = snapshot.entries.find((item) => item.id === FACT_ENTRY);
  assert.deepEqual(entry.sources.find((source) => source.fact === "F2"), citation);
});

test("#44 B14, B23: on main, the sample entry citing a fact shows its evidence of practice block", { skip }, () => {
  const file = api(`repos/${DEPLOYED_REPOSITORY}/contents/catalog/technologies/${FACT_ENTRY}.md?ref=main`);
  const text = Buffer.from(file.content, "base64").toString("utf8");
  assert.match(text, /Evidence of practice/);
  assert.match(text, /sample-org\/booking-service/);
  assert.match(text, /F2/);
});

/** The SampleCatalog's extract record, of the invented group its managed PostgreSQL entry cites (feature #60, B21). */
const SAMPLE_RECORD = "catalog/evidence/sample-org-booking-knowledge.yml";

test("#60 B14, B16, B20: the latest release's index carries the sample entry's count of source repositories, entries citing no fact carry none, and the snapshot carries none", { skip }, () => {
  const { snapshot, index } = latestSnapshotAndIndex();
  assert.equal(index.formatVersion, "1.3.0");
  const record = index.records.find((item) => item.key === `entry:${FACT_ENTRY}`);
  assert.equal(record.citedBySourceRepositories, 1);
  const withoutFacts = index.records.filter((item) => item.type === "entry" && !item.sources.some((source) => Object.hasOwn(source, "fact")));
  assert.ok(withoutFacts.length > 0);
  for (const item of withoutFacts) assert.equal(Object.hasOwn(item, "citedBySourceRepositories"), false, item.key);
  assert.doesNotMatch(JSON.stringify(snapshot), /citedBySourceRepositories/);
});

test("#60 B17, B21: on main, the sample entry's evidence block opens with its count, and the sample's extract record holds a fact awaiting review and a FactReview", { skip }, () => {
  const read = (path) => Buffer.from(api(`repos/${DEPLOYED_REPOSITORY}/contents/${path}?ref=main`).content, "base64").toString("utf8");
  assert.match(read(`catalog/technologies/${FACT_ENTRY}.md`), /\*\*Evidence of practice\*\*\n\nCited by 1 source repository\.\n/);
  const record = read(SAMPLE_RECORD);
  assert.match(record, /^schemaVersion: 1$/m);
  assert.match(record, /^repository: "sample-org\/booking-knowledge"$/m);
  assert.match(record, /- \{id: "F1", topic: "storage"\}/);
  assert.match(record, /reviews:\n {2}- \{fact: "F3"/);
});
