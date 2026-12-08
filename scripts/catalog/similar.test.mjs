import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { draftPassage, similarWith } from "./similar.mjs";
import { captureIo, fakeIndex, fakeRunner, tempDir, TEST_REVISION } from "./test-support.mjs";

/**
 * Publishes the fake index as the latest release and runs similar against it.
 * @param {string[]} argv  Arguments after "similar".
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function similar(argv) {
  const text = JSON.stringify(await fakeIndex());
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/latest": {
      id: 1,
      tag_name: "index-0123456",
      target_commitish: TEST_REVISION,
      assets: [{ id: 5, name: "semantic-index.json", size: Buffer.byteLength(text) }],
    },
    "GET repos/{owner}/{repo}/releases/assets/5": text,
  });
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() }, runner });
  const code = await main(["similar", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B30: entries are ranked by similarity, best first, and domains are never listed", async () => {
  const { results } = await similarWith({ index: await fakeIndex(), embedder: fakeEmbedder(), text: "Stop calls to a failing dependency" });
  assert.deepEqual(
    results.map(({ record, score }) => [record.key, score.toFixed(2)]),
    [
      ["entry:circuit-breaker", "0.56"],
      ["entry:legacy-esb", "0.17"],
    ],
  );
});

test("the text is embedded as a passage, as publication embeds each entry, not as a query", async () => {
  const embedder = { ...fakeEmbedder(), embedQuery: async () => assert.fail("similar must not embed the text as a query") };
  const { results } = await similarWith({ index: await fakeIndex(), embedder, text: "Replace the legacy ESB with event streaming", limit: 1 });
  assert.deepEqual(results.map(({ record }) => record.id), ["legacy-esb"]);
});

test("a draft is compared without its template guidance or placeholders", () => {
  const draft = [
    "---",
    "id: retry-with-backoff",
    "kind: ArchitecturePattern",
    'title: "<Required for every entry: a short name for the pattern>"',
    "---",
    "",
    "## Description",
    "",
    "> Guidance: Required for a Preferred or Permitted entry.",
    "Retry a failed call after a growing pause.",
    "",
    "## Agent considerations",
    "",
    "> Guidance: One bullet for each element.",
    "- Cap the number of retries.",
    "",
  ].join("\n");
  assert.equal(
    draftPassage(draft),
    ["Retry a failed call after a growing pause.", "Retry a failed call after a growing pause.", "Cap the number of retries."].join("\n"),
  );
});

test("B30: similar prints each close entry's score, id, title, kind and strength, from the latest index", async () => {
  const { code, stdout } = await similar(["--text", "Stop calls to a failing dependency"]);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      "Catalog revision 0123456 (index-0123456), entries closest to the draft:",
      "0.56 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred)",
      "0.17 legacy-esb — Legacy ESB (TechnologyChoice, strength: Prohibited)",
      "",
    ].join("\n"),
  );
});

test("similar --file compares a draft entry file, here against a local index file", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await fakeIndex()));
  writeFileSync(
    join(folder, "draft.md"),
    "---\nid: esb-replacement\nkind: ArchitecturePattern\ntitle: Replace the legacy ESB\n---\n\n## Description\n\nMove integrations off the legacy ESB onto event streaming.\n",
  );
  const c = captureIo({ cwd: folder });
  const code = await main(["similar", "--file", "draft.md", "--index", "index.json", "--limit", "1"], c.io);
  assert.equal(code, EXIT.OK);
  assert.match(c.stdout(), /^Catalog revision 0123456 \(local index file index\.json\), entries closest to the draft:\n\d\.\d\d legacy-esb — Legacy ESB \(TechnologyChoice, strength: Prohibited\)\n$/);
});

test("similar says why when the latest index cannot be fetched, and shows nothing", async () => {
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() }, runner: fakeRunner({}).runner });
  assert.equal(await main(["similar", "--text", "anything"], c.io), EXIT.ERROR);
  assert.equal(c.stdout(), "");
  assert.match(c.stderr(), /^Could not fetch the latest catalog index: .*\nNo similar entries are shown\.\n$/);
});

test("similar needs exactly one of --text and --file", async () => {
  const c = captureIo();
  assert.equal(await main(["similar"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /give either --text "<text>" or --file <draft\.md>/);
});
