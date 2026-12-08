import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { similarWith } from "./similar.mjs";
import { captureIo, fakeIndex, searchCatalogFiles, tempDir } from "./test-support.mjs";

const TEXT = "Stop calls to a failing dependency";

test("B32: an entry at the duplicate threshold is a likely duplicate, and one just below it is not", async () => {
  const index = await fakeIndex();
  const [set] = index.vectorSets;
  const first = (await similarWith({ index, embedder: fakeEmbedder(), text: TEXT })).results[0];
  assert.equal(first.record.id, "circuit-breaker");

  set.thresholds.duplicate = first.score;
  const at = (await similarWith({ index, embedder: fakeEmbedder(), text: TEXT })).results;
  assert.deepEqual(at.map(({ record, duplicate }) => [record.id, duplicate]), [["circuit-breaker", true], ["legacy-esb", false]]);

  set.thresholds.duplicate = first.score + 1e-6;
  const below = (await similarWith({ index, embedder: fakeEmbedder(), text: TEXT })).results;
  assert.deepEqual(below.map(({ duplicate }) => duplicate), [false, false]);
});

test("B32: similar marks a draft that repeats an entry as a likely duplicate and says to offer a change instead", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await fakeIndex()));
  writeFileSync(join(folder, "draft.md"), searchCatalogFiles()["catalog/patterns/circuit-breaker.md"].replace("id: circuit-breaker", "id: stop-failing-calls"));
  const c = captureIo({ cwd: folder });
  assert.equal(await main(["similar", "--file", "draft.md", "--index", "index.json"], c.io), EXIT.OK);
  const lines = c.stdout().trimEnd().split("\n");
  assert.equal(lines[1], "1.00 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred) — likely duplicate");
  assert.doesNotMatch(lines[2], /likely duplicate/);
  assert.equal(
    lines.at(-1),
    "An entry marked likely duplicate is at or above the duplicate threshold (0.90): offer to change that entry, keeping its id, instead of drafting a new one.",
  );
});

test("B32: below the threshold, nothing is marked and no advice is given", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await fakeIndex()));
  const c = captureIo({ cwd: folder });
  assert.equal(await main(["similar", "--text", TEXT, "--index", "index.json"], c.io), EXIT.OK);
  assert.doesNotMatch(c.stdout(), /likely duplicate/);
});
