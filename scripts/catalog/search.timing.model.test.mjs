// Q4: once the index has been fetched, a search answers within 3 seconds at the 95th percentile
// for a catalog of 1,000 entries. Each search runs the command in a new process, as a developer
// runs it, so each time includes starting Node.js and loading the model. The records' vectors are
// random, since only the work done per search matters here; the queries are embedded by the real
// model. Skipped unless CATALOG_MODEL_DIR names a folder that model-fetch has filled.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeVector, normalise } from "./embedders/vectors.mjs";
import { tempDir, TEST_REVISION } from "./test-support.mjs";

const MODEL_DIR = process.env.CATALOG_MODEL_DIR;
const skip = MODEL_DIR ? false : "set CATALOG_MODEL_DIR to a folder filled by model-fetch to time the real model";
const CLI = fileURLToPath(new URL("../catalog.mjs", import.meta.url));
const QUERIES = [
  "stop one slow downstream service from taking my whole app down",
  "who decides whether we can use a new identity provider",
  "can I use a low-code workflow SaaS for our crew rostering approvals",
  "how should two services exchange events",
  "which database should a new internal tool use",
  "retry a call to a flaky partner API",
  "where do we keep secrets for a batch job",
  "can I store passenger data in a SaaS analytics tool",
  "how do I log in to an internal web app with single sign-on",
  "what message broker is approved",
  "should I build a microservice or extend the monolith",
  "how do I cache reference data that rarely changes",
  "is a spreadsheet macro allowed for fare calculations",
  "what is the preferred way to schedule nightly jobs",
  "how do we version a public API",
  "can my app call the legacy ESB",
  "how do I make an upload resumable",
  "who approves a new cloud service",
  "best way to send emails from an internal app",
  "how should mobile apps talk to our back end",
];

/**
 * @param {number} seed
 * @returns {() => number} A small deterministic generator of numbers in [-1, 1).
 */
function random(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/**
 * @param {number} entries  How many entry records.
 * @param {number} dimensions
 * @returns {object} An index of that many entries and ten domains, with one vector set of random
 *   normalised vectors carrying the real model's id and thresholds.
 */
function syntheticIndex(entries, dimensions) {
  const next = random(42);
  const domains = Array.from({ length: 10 }, (_, i) => ({
    type: "domain",
    key: `domain:domain-${i}`,
    id: `domain-${i}`,
    name: `Domain ${i}`,
    description: `Guidance domain number ${i}.`,
    authority: null,
    contactRoute: null,
    link: `https://example.test/domains/domain-${i}.md`,
  }));
  const records = [
    ...Array.from({ length: entries }, (_, i) => ({
      type: "entry",
      key: `entry:entry-${i}`,
      id: `entry-${i}`,
      title: `Entry ${i}`,
      kind: "ArchitecturePattern",
      strength: "Preferred",
      summary: `Synthetic entry number ${i}.`,
      domains: [{ id: "domain-0", name: "Domain 0", authority: null, contactRoute: null }],
      alternatives: [],
      link: `https://example.test/patterns/entry-${i}.md`,
    })),
    ...domains,
  ];
  return {
    formatVersion: "1.0.0",
    catalogRevision: TEST_REVISION,
    catalog: { name: "Architecture catalog", contactRoute: "Ask the catalog" },
    records,
    vectorSets: [
      {
        id: "bge-small-en-v1.5-q8",
        dimensions,
        metric: "cosine",
        thresholds: { relevance: 0.55, tieMargin: 0.02, duplicate: 0.9 },
        vectors: records.map((record) => ({ key: record.key, vector: encodeVector(normalise(Array.from({ length: dimensions }, next))) })),
      },
    ],
  };
}

test("Q4: a search of 1,000 entries answers within 3 seconds at the 95th percentile", { skip, timeout: 300_000 }, (t) => {
  const folder = tempDir();
  const indexFile = join(folder, "semantic-index.json");
  writeFileSync(indexFile, JSON.stringify(syntheticIndex(1000, 384)));
  const times = [];
  for (const query of QUERIES) {
    const start = performance.now();
    const output = execFileSync(process.execPath, [CLI, "search", "--index", indexFile, "--model-dir", resolve(MODEL_DIR), query], { encoding: "utf8" });
    times.push(performance.now() - start);
    assert.match(output, /^Catalog revision 0123456 /);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1];
  t.diagnostic(`95th percentile ${Math.round(p95)} ms over ${times.length} searches`);
  assert.ok(p95 < 3000, `95th percentile ${Math.round(p95)} ms; each search: ${times.map(Math.round).join(", ")} ms`);
});
