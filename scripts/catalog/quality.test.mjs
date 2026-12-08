import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { entryCount, measureQuality, readQueries, renderQualityReport, TARGET_FROM_ENTRIES } from "./quality.mjs";
import { captureIo, catalogFrom, fakeIndex, tempDir, TEST_REVISION } from "./test-support.mjs";
import { sampleFiles } from "../template-state.mjs";

const QUERIES = [
  { query: "stop calls to a failing dependency", expect: "entry:circuit-breaker" },
  { query: "who decides on identity providers", expect: "domain:identity-and-access" },
  { query: "crew rostering approvals", expect: "entry:circuit-breaker" },
  { query: "low-code workflow", expect: "entry:workflow-saas" },
];
const QUERIES_YAML = `queries:\n${QUERIES.map((q) => `  - query: ${q.query}\n    expect: ${q.expect}\n`).join("")}`;

test("the reference query set is read, and a malformed one is refused", () => {
  assert.deepEqual(readQueries(QUERIES_YAML), QUERIES);
  assert.deepEqual(readQueries("queries: []\n"), []);
  assert.throws(() => readQueries("other: 1\n"), /has no queries list/);
  assert.throws(() => readQueries("queries:\n  - expect: entry:x\n"), /reference query 1 has no query text/);
  assert.throws(() => readQueries("queries:\n  - query: q\n    expect: circuit-breaker\n"), /must expect entry:<id> or domain:<id>, not "circuit-breaker"/);
});

test("Q3: each query's rank among the first five is measured, or why it was not found", async () => {
  const { outcomes, found } = await measureQuality({ index: await fakeIndex(), embedder: fakeEmbedder(), queries: QUERIES });
  assert.deepEqual(outcomes.map((o) => [o.rank, o.inIndex]), [[1, true], [1, true], [null, true], [null, false]]);
  assert.equal(found, 2);
});

test("Q3: the report gives the share found, the notes on the set's size and target, and every query", async () => {
  const index = await fakeIndex();
  const { outcomes, found } = await measureQuality({ index, embedder: fakeEmbedder(), queries: QUERIES });
  assert.equal(
    renderQualityReport({ index, vectorSet: index.vectorSets[0], outcomes, found }),
    [
      "# Search quality report",
      "",
      `Catalog revision ${TEST_REVISION}, vector set fake-test, relevance threshold 0.3.`,
      "",
      "Reference queries: 4. Found in the first 5 results: 2 (50%).",
      "",
      "- Q3 needs at least 30 queries; this set has 4.",
      "- The 80% target is not met.",
      `- The target is not yet in force: it applies once the catalog holds at least 30 entries, and it holds ${entryCount(index)}.`,
      "",
      "| Query | Expected | Rank |",
      "| --- | --- | --- |",
      "| stop calls to a failing dependency | entry:circuit-breaker | 1 |",
      "| who decides on identity providers | domain:identity-and-access | 1 |",
      "| crew rostering approvals | entry:circuit-breaker | not in top 5 |",
      "| low-code workflow | entry:workflow-saas | not in the index |",
      "",
    ].join("\n"),
  );
});

test("Q3: once the catalog holds 30 entries, the report says the target is in force", async () => {
  const index = await fakeIndex();
  const entry = index.records.find((record) => record.type === "entry");
  const many = { ...index, records: [...index.records, ...Array.from({ length: TARGET_FROM_ENTRIES }, (_, i) => ({ ...entry, key: `entry:e${i}`, id: `e${i}` }))] };
  const { outcomes, found } = await measureQuality({ index, embedder: fakeEmbedder(), queries: QUERIES });
  const report = renderQualityReport({ index: many, vectorSet: index.vectorSets[0], outcomes, found });
  assert.match(report, new RegExp(`^- The target is in force: the catalog holds ${entryCount(many)} entries, at least 30\\.$`, "m"));
});

test("the quality subcommand writes the report and succeeds whatever the score", async () => {
  const root = tempDir();
  writeFileSync(join(root, "index.json"), JSON.stringify(await fakeIndex()));
  writeFileSync(join(root, "queries.yml"), QUERIES_YAML);
  const c = captureIo({ cwd: root });
  assert.equal(await main(["quality", "--index", "index.json", "--queries", "queries.yml", "--out", "out/report.md"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Search quality: 2 of 4 reference queries found in the first 5 (50%). Wrote out/report.md.\n");
  assert.match(readFileSync(join(root, "out/report.md"), "utf8"), /^# Search quality report\n/);

  const missing = captureIo({ cwd: root });
  assert.equal(await main(["quality", "--index", "index.json", "--queries", "none.yml"], missing.io), EXIT.ERROR);
});

test("Q3: the SampleCatalog's reference queries each expect a record it holds, without naming its title or id", () => {
  const files = sampleFiles();
  const queries = readQueries(files["catalog/reference-queries.yml"]);
  const catalog = catalogFrom(files);
  const names = new Map([
    ...catalog.entries.map((entry) => [`entry:${entry.id}`, [entry.id, entry.doc.frontmatter.title]]),
    ...catalog.domains.map((domain) => [`domain:${domain.id}`, [domain.id, domain.doc.frontmatter.name]]),
  ]);
  assert.ok(queries.some((q) => q.query === "stop one slow downstream service from taking my whole app down" && q.expect === "entry:circuit-breaker"), "B14's query");
  assert.ok(queries.some((q) => q.query === "who decides whether we can use a new identity provider" && q.expect === "domain:identity-and-access"), "B42's query");
  for (const { query, expect } of queries) {
    assert.ok(names.has(expect), `${expect} is in the catalog`);
    for (const name of names.get(expect)) assert.ok(!query.toLowerCase().includes(String(name).toLowerCase()), `"${query}" names ${name}`);
  }
});

test("U7: a catalog with no reference queries gets a report that says so, with no percentage", async () => {
  const index = await fakeIndex();
  const report = renderQualityReport({ index, vectorSet: index.vectorSets[0], outcomes: [], found: 0 });
  assert.match(report, /^Reference queries: 0\. There are no reference queries to measure; add some to catalog\/reference-queries\.yml\.$/m);
  assert.doesNotMatch(report, /NaN/);
});
