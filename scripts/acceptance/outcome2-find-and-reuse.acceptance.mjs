// Acceptance, local layer: the behaviours of outcome 2, make preferred choices easy to find and
// reuse. Each test automates the walkthrough of the same id in 05-acceptance.md. Structural tests
// search with the fake embedder, which needs no model; the tests of search by meaning (B14, B17,
// B41, B42 and B20's search) run with the real model when CATALOG_MODEL_DIR is set.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { fakeRunner } from "../catalog/test-support.mjs";
import { sampleFiles } from "./fixtures.mjs";
import {
  acceptanceClone,
  buildLocalIndex,
  catalog,
  CHECK,
  commitAll,
  NEEDS_MODEL,
  REPO_ROOT,
  resultTitles,
  searchLocal,
} from "./support.mjs";

const C1 = "1111111111111111111111111111111111111111";
const C2 = "2222222222222222222222222222222222222222";
const C3 = "3333333333333333333333333333333333333333";

/**
 * A clone with the approved catalog and every sample entry committed, and a local index of it.
 * @param {{real?: boolean}} [options]  real builds the index with the real model.
 * @returns {Promise<{clone: ReturnType<typeof acceptanceClone>, index: object, revision: string}>}
 */
async function sampleCatalog({ real = false } = {}) {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  await catalog(clone.root, ["build"]);
  const revision = commitAll(clone, "samples");
  const { index } = await buildLocalIndex(clone.root, { real });
  return { clone, index, revision };
}

test("B12: an index names its catalog revision and holds one record for every entry and domain at that revision, and nothing else", async () => {
  const { clone, index, revision } = await sampleCatalog();
  assert.equal(index.catalogRevision, revision);
  const expected = clone
    .run("ls-tree", "-r", "--name-only", revision, "--", "catalog/patterns", "catalog/technologies", "catalog/domains")
    .split("\n")
    .filter((path) => path.endsWith(".md") && !path.endsWith("/README.md"))
    .map((path) => `${path.startsWith("catalog/domains/") ? "domain" : "entry"}:${path.split("/").pop().slice(0, -3)}`)
    .sort();
  assert.deepEqual(index.records.map((record) => record.key).sort(), expected);
  assert.equal(expected.length, 10, "8 entries and 2 domains");
});

test("B13: when a later merge's publication fails, the last good index stays latest, and the next good one replaces it", async () => {
  const clone = acceptanceClone();
  const assets = [{ id: 1, name: "semantic-index.json" }, { id: 2, name: "catalog-snapshot.json" }];
  const release = (id, revision) => ({ id, tag_name: `index-${revision.slice(0, 7)}`, target_commitish: revision, assets });
  const responses = {
    "GET repos/{owner}/{repo}/releases/latest": release(1, C1),
    [`GET repos/{owner}/{repo}/releases/tags/index-${C3.slice(0, 7)}`]: release(3, C3),
    [`GET repos/{owner}/{repo}/compare/${C1}...${C3}`]: { status: "ahead" },
    "PATCH repos/{owner}/{repo}/releases/3": {},
  };
  const { runner, calls } = fakeRunner(responses);
  const failed = await catalog(clone.root, ["publish", "promote", "--revision", C2], { runner });
  assert.notEqual(failed.code, 0, "C2's build made no release, so there is nothing to promote");
  assert.match(failed.err, /no release index-2222222 to promote/);
  assert.equal(calls.some((call) => call.args[2] === "PATCH"), false, "C1 stays latest");

  const recovered = await catalog(clone.root, ["publish", "promote", "--revision", C3], { runner });
  assert.equal(recovered.code, 0, recovered.err);
  const patch = calls.find((call) => call.args[2] === "PATCH");
  assert.equal(patch.args[3], "repos/{owner}/{repo}/releases/3");
  assert.deepEqual(JSON.parse(patch.options.input), { make_latest: "true" });
});

test("B14: Circuit breaker is among the first five results for the developer's own words", { skip: NEEDS_MODEL }, async () => {
  const clone = acceptanceClone();
  await buildLocalIndex(clone.root, { real: true });
  const { code, out } = await searchLocal(clone.root, ["stop one slow downstream service from taking my whole app down"], { real: true });
  assert.equal(code, 0);
  assert.ok(resultTitles(out).slice(0, 5).includes("Circuit breaker"), out);
});

test("B15: each result shows id, title, kind, strength, summary, who to ask and a link at the index's revision, and the output names the revision", async () => {
  const clone = acceptanceClone();
  const revision = clone.run("rev-parse", "HEAD");
  await buildLocalIndex(clone.root);
  const { code, out } = await searchLocal(clone.root, ["circuit breaker remote service failing"]);
  assert.equal(code, 0);
  assert.match(out, new RegExp(`^Catalog revision ${revision.slice(0, 7)} \\(local index file dist/semantic-index\\.json\\), searched for: "circuit breaker remote service failing"`));
  assert.match(out, /^1\. Circuit breaker — ArchitecturePattern, strength: Preferred\n {3}id: circuit-breaker\n {3}A circuit breaker stops an application calling a remote service that keeps failing or timing out\.\n {3}Who to ask: Integration — .+\n {3}https:\/\/github\.com\/.+\/blob\/[0-9a-f]{40}\/catalog\/patterns\/circuit-breaker\.md$/m);
  assert.ok(out.includes(`/blob/${revision}/catalog/patterns/circuit-breaker.md`), "the link is at the index's revision");
});

test("B16: when the latest index cannot be fetched, search says so and why, shows no results, and never says nothing matched", async () => {
  const clone = acceptanceClone();
  const runner = () => {
    throw Object.assign(new Error("connect ECONNREFUSED"), { stderr: "error connecting to api.github.com" });
  };
  const { code, out, err } = await catalog(clone.root, ["search", "stop one slow downstream service from taking my whole app down"], { runner, env: { CATALOG_CACHE_DIR: join(clone.root, ".cache-b16") } });
  assert.equal(code, 1);
  const said = out + err;
  assert.match(said, /Could not fetch the latest catalog index: .+/);
  assert.match(said, /No results are shown\./);
  assert.doesNotMatch(said, /No catalog entry matched/);
});

test("B17 and B41: with no good match, search says so, names the revision, suggests rewording and names the closest domains to ask", { skip: NEEDS_MODEL }, async () => {
  const clone = acceptanceClone();
  const revision = clone.run("rev-parse", "HEAD");
  await buildLocalIndex(clone.root, { real: true });
  const { code, out } = await searchLocal(clone.root, ["can I use a low-code workflow SaaS for our crew rostering approvals"], { real: true });
  assert.equal(code, 0);
  assert.match(out, new RegExp(`^Catalog revision ${revision.slice(0, 7)} `));
  assert.match(out, /No catalog entry matched closely enough\. Try describing what you need differently/);
  const domains = out.split("Closest guidance domains to ask:\n")[1]?.trimEnd().split("\n") ?? [];
  assert.ok(domains.length >= 1 && domains.length <= 3, out);
  for (const line of domains) assert.match(line, /^ {2}- .+: (no authority assigned yet; ask the catalog: .+|.+, through .+)$/);
});

test("B42: a question about who has authority finds the domain, shown as a domain with whom to ask", { skip: NEEDS_MODEL }, async () => {
  const clone = acceptanceClone();
  await buildLocalIndex(clone.root, { real: true });
  const { out } = await searchLocal(clone.root, ["who decides whether we can use a new identity provider"], { real: true });
  assert.ok(resultTitles(out).slice(0, 5).includes("Domain: Identity and access"), out);
  assert.match(out, /Domain: Identity and access\n.*\n {3}Who to ask: /);
});

test("B18: a search narrowed by strength and tag returns only matching entries, and no domains", async () => {
  const { clone } = await sampleCatalog();
  const filtered = await searchLocal(clone.root, ["--strength", "Preferred", "--tag", "workload-type:batch", "--limit", "20", "batch jobs managed compute nightly"]);
  assert.equal(filtered.code, 0);
  assert.match(filtered.out, /Only entries with strength Preferred, tag workload-type: batch/);
  assert.deepEqual(resultTitles(filtered.out), ["AWS Batch"]);

  const prohibited = await searchLocal(clone.root, ["--strength", "Prohibited", "--limit", "20", "send files partner ftp"]);
  assert.deepEqual(resultTitles(prohibited.out), ["Plain FTP"]);
  assert.doesNotMatch(prohibited.out, /Domain:/);
});

test("B19: a consumer reads the index with only the published format description and schema", async () => {
  const { index } = await sampleCatalog();
  const schema = JSON.parse(readFileSync(join(REPO_ROOT, "schemas/semantic-index.v1.schema.json"), "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const valid = ajv.validate(schema, index);
  assert.ok(valid, JSON.stringify(ajv.errors, null, 2));
  assert.match(index.formatVersion, /^1\.\d+\.\d+$/);
  assert.match(index.catalogRevision, /^[0-9a-f]{40}$/);
  const description = readFileSync(join(REPO_ROOT, "docs/semantic-index-format.md"), "utf8");
  for (const field of Object.keys(index)) assert.ok(description.includes(`| \`${field}\` |`), `the format description lists ${field}`);
  for (const field of Object.keys(index.records.find((r) => r.type === "entry"))) assert.ok(description.includes(`| \`${field}\` |`), `the format description lists the entry field ${field}`);
  assert.match(description, /A change that would break an existing reader[^.]*raises the major number/);
});

test("B20: a standalone SaaS application validates, is indexed and is returned like a pattern", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["hosted-status-page"]));
  await catalog(clone.root, ["build"]);
  assert.equal((await catalog(clone.root, CHECK)).code, 0);
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  const record = index.records.find((r) => r.id === "hosted-status-page");
  assert.equal(record.category, "SaasApplication");
  assert.deepEqual(record.includedBy, []);
  const { out } = await searchLocal(clone.root, ["hosted status page customers service down"]);
  assert.match(out, /^1\. Hosted status page — TechnologyChoice, strength: Permitted$/m);
});

test("B20: with the real model, the standalone SaaS application is found in the developer's words", { skip: NEEDS_MODEL }, async () => {
  const { clone } = await sampleCatalog({ real: true });
  const { out } = await searchLocal(clone.root, ["status page for customers during an outage"], { real: true });
  assert.ok(resultTitles(out).slice(0, 5).includes("Hosted status page"), out);
});
