import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDocument } from "./catalog/markdown.mjs";
import { sampleFiles } from "./template-state.mjs";

test("B23: the SampleCatalog shows one entry citing a fact from an invented group repository and SourceRepository", () => {
  const cited = Object.entries(sampleFiles()).flatMap(([path, text]) => {
    const sources = parseDocument(text).frontmatter?.sources;
    return Array.isArray(sources) ? sources.filter((source) => source?.fact !== undefined).map((source) => ({ path, source })) : [];
  });
  assert.equal(cited.length, 1);
  const [{ path, source }] = cited;
  assert.equal(path, "catalog/technologies/managed-postgresql.md");
  assert.match(source.repository, /^sample-org\//);
  assert.match(source.sourceRepository, /\/sample-org\//);
  assert.match(source.path, /^content\/_repository\//);
});
