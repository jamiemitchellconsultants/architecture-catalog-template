import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { matchesFilters, NO_FILTERS, parseTag, searchWith } from "./search.mjs";
import { captureIo, entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const QUERY = "isolate calls to a failing dependency";

/**
 * @param {string} id
 * @param {string} strength
 * @param {string[]} values  workload-type values to tag it with.
 * @param {string} description
 * @returns {string} A pattern entry.
 */
function pattern(id, strength, values, description) {
  return entryMarkdown(
    { id, kind: "ArchitecturePattern", title: id, strength, domains: ["integration"], applicability: values.map((value) => ({ dimension: "workload-type", value })) },
    { ...POSITIVE_SECTIONS, Description: description },
  );
}

/**
 * @returns {Promise<object>} An index where three patterns answer QUERY: a Preferred circuit breaker
 *   for online workloads, a Permitted bulkhead for batch, and a Permitted queue for both.
 */
async function index() {
  return fakeIndex({
    ...searchCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": pattern("circuit-breaker", "Preferred", ["online"], "Stops calls to a failing dependency."),
    "catalog/patterns/bulkhead.md": pattern("bulkhead", "Permitted", ["batch"], "Isolates calls to each dependency in its own pool."),
    "catalog/patterns/queue-load-levelling.md": pattern("queue-load-levelling", "Permitted", ["online", "batch"], "Isolate a failing dependency behind a queue of calls."),
  });
}

/**
 * @param {object} filters
 * @returns {Promise<string[]>} The ids of the results for QUERY with the filters.
 */
async function ids(filters) {
  const { results } = await searchWith({ index: await index(), embedder: fakeEmbedder(), query: QUERY, limit: 10, filters });
  return results.map(({ record }) => record.id);
}

test("B18: with no filter, entries of every strength and tag are found", async () => {
  assert.deepEqual((await ids(NO_FILTERS)).sort(), ["bulkhead", "circuit-breaker", "queue-load-levelling"]);
});

test("B18: a strength filter returns only entries with that strength; several strengths return either", async () => {
  assert.deepEqual(await ids({ strengths: ["Preferred"], tags: [] }), ["circuit-breaker"]);
  assert.deepEqual((await ids({ strengths: ["Permitted"], tags: [] })).sort(), ["bulkhead", "queue-load-levelling"]);
  assert.deepEqual((await ids({ strengths: ["Preferred", "Permitted"], tags: [] })).length, 3);
  assert.deepEqual(await ids({ strengths: ["Prohibited"], tags: [] }), []);
});

test("B18: a tag filter returns only entries with that tag; several tags must all be present", async () => {
  const batch = { dimension: "workload-type", value: "batch" };
  const online = { dimension: "workload-type", value: "online" };
  assert.deepEqual((await ids({ strengths: [], tags: [batch] })).sort(), ["bulkhead", "queue-load-levelling"]);
  assert.deepEqual(await ids({ strengths: [], tags: [batch, online] }), ["queue-load-levelling"]);
  assert.deepEqual(await ids({ strengths: ["Preferred"], tags: [batch] }), []);
});

test("B18: with any filter, domains are not results, and the closest domains are still named when no entry passes", async () => {
  const query = "who decides on identity providers";
  const unfiltered = await searchWith({ index: await index(), embedder: fakeEmbedder(), query });
  assert.deepEqual(unfiltered.results.map(({ record }) => record.key), ["domain:identity-and-access"]);
  const filtered = await searchWith({ index: await index(), embedder: fakeEmbedder(), query, filters: { strengths: ["Preferred"], tags: [] } });
  assert.deepEqual(filtered.results, []);
  assert.equal(filtered.closestDomains[0].record.key, "domain:identity-and-access");
  assert.equal(matchesFilters({ type: "domain" }, { strengths: ["Preferred"], tags: [] }), false);
});

test("a tag is read as dimension:value, with spaces around either part ignored", () => {
  assert.deepEqual(parseTag("workload-type:batch"), { dimension: "workload-type", value: "batch" });
  assert.deepEqual(parseTag(" workload-type: batch "), { dimension: "workload-type", value: "batch" });
  assert.throws(() => parseTag("batch"), /a tag is written dimension:value, such as workload-type:batch; found "batch"/);
  assert.throws(() => parseTag("workload-type:"), /a tag is written dimension:value/);
});

test("B18: search --strength and --tag narrow the results and say so", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await index()));
  const c = captureIo({ cwd: folder });
  const code = await main(["search", QUERY, "--index", "index.json", "--strength", "Permitted", "--tag", "workload-type:online"], c.io);
  assert.equal(code, EXIT.OK);
  const lines = c.stdout().split("\n");
  assert.deepEqual(lines.slice(0, 4), [
    `Catalog revision 0123456 (local index file index.json), searched for: "${QUERY}"`,
    "Only entries with strength Permitted, tag workload-type: online",
    "",
    "1. queue-load-levelling — ArchitecturePattern, strength: Permitted",
  ]);
  assert.doesNotMatch(c.stdout(), /\n2\. /);
});

test("B18: when no entry passes the filters, search says so and names whom to ask", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await index()));
  const c = captureIo({ cwd: folder });
  assert.equal(await main(["search", QUERY, "--index", "index.json", "--strength", "Prohibited"], c.io), EXIT.OK);
  assert.match(c.stdout(), /\nNo catalog entry that passes the filters matched closely enough\. Try fewer filters, or describe what you need differently\.\nClosest guidance domains to ask:\n/);
});

test("an unknown strength or a tag without a value is a usage error", async () => {
  const strength = captureIo();
  assert.equal(await main(["search", QUERY, "--strength", "Recommended"], strength.io), EXIT.ERROR);
  assert.match(strength.stderr(), /--strength must be one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
  const tag = captureIo();
  assert.equal(await main(["search", QUERY, "--tag", "batch"], tag.io), EXIT.ERROR);
  assert.match(tag.stderr(), /--tag: a tag is written dimension:value/);
});

test("B24: a search narrowed to Required returns only Required entries, shown as such, and a Required alternative is shown as (Required)", async () => {
  const files = searchCatalogFiles();
  files["catalog/technologies/entra-id.md"] = entryMarkdown(
    { id: "entra-id", kind: "TechnologyChoice", title: "Entra ID", strength: "Required", domains: ["identity-and-access"] },
    { Description: "Signs people in to live applications with the organisation's identity provider.", "Agent considerations": "- Use Entra ID for every sign-in to a live application.", "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
  );
  const root = tempDir();
  const index = await fakeIndex(files);
  writeFiles(root, { "index.json": JSON.stringify(index) });
  const narrowed = captureIo({ cwd: root });
  assert.equal(await main(["search", "--index", "index.json", "--strength", "Required", "--limit", "20", "sign in with the identity provider"], narrowed.io), EXIT.OK, narrowed.stderr());
  const titles = narrowed.stdout().match(/^\d+\. (?!Domain:).+$/gm) ?? [];
  assert.ok(titles.length > 0, narrowed.stdout());
  for (const line of titles) assert.match(line, /strength: Required$/);
  const esb = captureIo({ cwd: root });
  assert.equal(await main(["search", "--index", "index.json", "--limit", "20", "legacy enterprise service bus replaced by event streaming"], esb.io), EXIT.OK);
  assert.match(esb.stdout(), /Recorded alternatives: entra-id \(Required\)/);
});
