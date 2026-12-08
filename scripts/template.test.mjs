// Template-only guard (B6–B8, B25). It keeps the template's catalog/ exactly the SampleCatalog and
// its kept files free of real organisations' names. Outside the template repository each test
// skips. init-catalog removes this file, and its absence marks a copy as initialised (ADR 0011).

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { seedCatalog } from "./seed.mjs";
import { HISTORY_PATHS, isTemplateRepository, SAMPLE_FIXTURE } from "./template-state.mjs";
import { scratchTree, treeSnapshot } from "./template-test-support.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NAMES = "test/fixtures/real-organisations.txt";
const SKIP = isTemplateRepository(ROOT) ? false : "applies only in the template repository";

test("B6: the template's catalog/ holds exactly what seeding an empty catalog produces", { skip: SKIP }, async () => {
  const scratch = scratchTree();
  await seedCatalog({ root: scratch });
  const want = treeSnapshot(join(scratch, "catalog"));
  const have = treeSnapshot(join(ROOT, "catalog"));
  const paths = [...new Set([...Object.keys(want), ...Object.keys(have)])].sort();
  const differing = paths.filter((path) => want[path] !== have[path]).map((path) => `catalog/${path}`);
  assert.deepEqual(
    differing,
    [],
    `catalog/ differs from the SampleCatalog in: ${differing.join(", ")}. Change the SampleCatalog in test/fixtures/sample-catalog/, run npm run seed, and remove any file under catalog/ that seeding does not write.`,
  );
});

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("B7: no kept file names a real organisation", { skip: SKIP }, () => {
  const names = readFileSync(join(ROOT, NAMES), "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
  const patterns = names.map((name) => [name, new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name)}(?=$|[^\\p{L}\\p{N}])`, "iu")]);
  const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .filter((path) => path !== NAMES && !HISTORY_PATHS.some((history) => path === history || path.startsWith(history)))
    .filter((path) => existsSync(join(ROOT, path)));
  const hits = [];
  for (const path of files) {
    const text = readFileSync(join(ROOT, path), "utf8");
    if (text.includes("\0")) continue;
    text.split("\n").forEach((line, at) => {
      for (const [name, pattern] of patterns) if (pattern.test(line)) hits.push(`${path}:${at + 1}: ${name}`);
    });
  }
  assert.deepEqual(hits, []);
});

test("B8: the SampleCatalog's README says it is invented", { skip: SKIP }, () => {
  const text = readFileSync(join(SAMPLE_FIXTURE, "README.md"), "utf8");
  assert.match(text, /every\s+entry,\s+domain\s+and\s+authority\s+in\s+it\s+is\s+invented/i);
  assert.match(text, /not\s+guidance\s+about\s+any\s+real\s+organisation/i);
});
