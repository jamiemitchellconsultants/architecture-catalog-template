import { test } from "node:test";
import assert from "node:assert/strict";
import { EVIDENCE, EVIDENCE_STATEMENT, generatedFiles, placeEvidence, renderEvidence } from "./generate.mjs";
import { readGeneratedBlock } from "./markdown.mjs";
import { entryMap, loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PATH = "catalog/technologies/fare-cache.md";
const FACT = {
  repository: "example-org/fare-engine-knowledge",
  path: "content/_repository/storage-01.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  fact: "F3",
  sourceRepository: "https://github.com/example-org/fare-engine",
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
  sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }],
};
const EXTERNAL = { title: "Caching guidance", url: "https://example.org/caching" };

/**
 * A catalog on disk holding the fare cache entry with the given sources.
 * @param {object[]} sources
 * @returns {{root: string, source: ReturnType<typeof workingTreeSource>, catalog: import("./types.mjs").Catalog}}
 */
function catalogWith(sources) {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
  const source = workingTreeSource(root);
  return { root, source, catalog: loadCatalog(source) };
}

test("B14: an entry that cites facts shows each one, with the SourceRepository, paths, lines, short commit and fact id, and the statement that it is practice", () => {
  const { catalog } = catalogWith([EXTERNAL, FACT]);
  assert.equal(renderEvidence(entryMap(catalog).get("fare-cache")), [
    "**Evidence of practice**",
    "",
    "Cited by 1 source repository.",
    "",
    "- https://github.com/example-org/fare-engine: src/FareRules/Cache.cs lines 3-40; src/FareRules/CacheOptions.cs lines 1-12 at 07e5c3a (fact F3)",
    "",
    EVIDENCE_STATEMENT,
  ].join("\n"));
});

test("B14: build places the block right after the Who to ask block, and a second build changes nothing", () => {
  const { root, source, catalog } = catalogWith([FACT]);
  const text = generatedFiles(catalog, source).get(PATH);
  const lines = text.split("\n");
  const whoEnd = lines.indexOf("<!-- catalog:generated:who-to-ask:end -->");
  assert.equal(lines[whoEnd + 1], "");
  assert.equal(lines[whoEnd + 2], `<!-- catalog:generated:${EVIDENCE}:start -->`);
  assert.match(readGeneratedBlock(text, EVIDENCE), /^\*\*Evidence of practice\*\*/);
  writeFiles(root, { [PATH]: text });
  const again = workingTreeSource(root);
  assert.equal(generatedFiles(loadCatalog(again), again).get(PATH), text);
});

test("B22: an entry with no fact citation gets no evidence block, so its generated text is as before", () => {
  const { source, catalog } = catalogWith([EXTERNAL]);
  const text = generatedFiles(catalog, source).get(PATH);
  assert.equal(readGeneratedBlock(text, EVIDENCE), null);
  assert.equal(placeEvidence("unchanged\n", ""), "unchanged\n");
});

test("B14: when the last fact citation is removed, build removes the block and the blank line after it", () => {
  const { root, source, catalog } = catalogWith([FACT]);
  const withBlock = generatedFiles(catalog, source).get(PATH);
  const withoutFacts = withBlock.replace(/sources:\n(?:  .*\n|    .*\n|      .*\n)+/, "");
  writeFiles(root, { [PATH]: withoutFacts });
  const after = workingTreeSource(root);
  const text = generatedFiles(loadCatalog(after), after).get(PATH);
  assert.equal(readGeneratedBlock(text, EVIDENCE), null);
  const { catalog: plain, source: plainSource } = catalogWith([]);
  assert.equal(text, generatedFiles(plain, plainSource).get(PATH).replace(/sources: \[\]\n/, ""));
});
