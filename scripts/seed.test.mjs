import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { entryMarkdown, POSITIVE_SECTIONS, writeFiles } from "./catalog/test-support.mjs";
import { SEED_REFUSAL, seedCatalog } from "./seed.mjs";
import { sampleFiles, TEMPLATE_MARKER } from "./template-state.mjs";
import { scratchTree, treeSnapshot } from "./template-test-support.mjs";

const TEAM = "catalog/patterns/team-pattern.md";
const teamEntry = entryMarkdown(
  { id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["integration"] },
  POSITIVE_SECTIONS,
);

test("B29: seed writes the SampleCatalog into an empty catalog and builds its generated text", async () => {
  const root = scratchTree();
  const { written } = await seedCatalog({ root });
  for (const path of Object.keys(sampleFiles())) assert.ok(written.includes(path), path);
  assert.match(readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8"), /\*\*Who to ask\*\*/);
  assert.match(readFileSync(join(root, "catalog/domains/README.md"), "utf8"), /Data and storage/);
});

test("B29: a second run changes no file", async () => {
  const root = scratchTree();
  await seedCatalog({ root });
  const before = treeSnapshot(root);
  const { written } = await seedCatalog({ root });
  assert.deepEqual(written, []);
  assert.deepEqual(treeSnapshot(root), before);
});

test("B29: seed restores an edited sample file and keeps a team's own entry", async () => {
  const root = scratchTree();
  await seedCatalog({ root });
  const original = readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8");
  writeFiles(root, { "catalog/patterns/circuit-breaker.md": original.replace("Circuit breaker", "Edited breaker"), [TEAM]: teamEntry });
  const { kept } = await seedCatalog({ root });
  assert.equal(readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8"), original);
  assert.deepEqual(kept, [TEAM]);
  assert.match(readFileSync(join(root, TEAM), "utf8"), /title: Team pattern/);
});

test("B28, Q1: seed refuses in an initialised copy and changes no file", async () => {
  const root = scratchTree();
  rmSync(join(root, TEMPLATE_MARKER));
  const before = treeSnapshot(root);
  await assert.rejects(seedCatalog({ root }), { message: SEED_REFUSAL });
  assert.deepEqual(treeSnapshot(root), before);
});
