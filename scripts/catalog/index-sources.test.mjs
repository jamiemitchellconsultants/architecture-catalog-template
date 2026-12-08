import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, checkIndex, sourceRecords } from "./index-builder.mjs";
import { parseDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PAYMENTS = "example-org/payments-knowledge";
const RESILIENCE = {
  repository: PAYMENTS,
  path: "pages/resilience.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  title: "Resilience standards",
  confluencePageId: "123456",
  confluenceVersion: 7,
};
const AZURE = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };

/**
 * @param {string} id
 * @param {object[]} sources
 * @returns {string} A Permitted pattern citing the sources.
 */
function pattern(id, sources) {
  return entryMarkdown({ id, kind: "ArchitecturePattern", title: id, strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS);
}

/**
 * @returns {{root: string, index: object}} A catalog on disk where two entries draw on the payments
 *   repository and one on another, and its index.
 */
async function catalogAndIndex() {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    "catalog/patterns/bulkhead.md": pattern("bulkhead", [{ path: "pages/bulkhead.md", revision: "3f2a9c1", repository: PAYMENTS }, AZURE]),
    "catalog/patterns/retry-with-backoff.md": pattern("retry-with-backoff", [RESILIENCE]),
    "catalog/patterns/timeouts.md": pattern("timeouts", [{ repository: "example-org/platform-notes", path: "timeouts.md", revision: "0a1b2c3" }]),
  });
  const index = await buildIndex({
    catalog: loadCatalog(workingTreeSource(root)),
    revision: "0123456789abcdef0123456789abcdef01234567",
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-05T10:00:00.000Z",
  });
  return { root, index };
}

test("B59: every SourceCitation reaches the entry's record in full: repository, path, revision, original page, and external title and URL", async () => {
  const { index } = await catalogAndIndex();
  const record = (id) => index.records.find((r) => r.id === id);
  assert.deepEqual(record("retry-with-backoff").sources, [RESILIENCE]);
  assert.deepEqual(record("bulkhead").sources, [{ repository: PAYMENTS, path: "pages/bulkhead.md", revision: "3f2a9c1" }, AZURE]);
  assert.deepEqual(Object.keys(record("bulkhead").sources[0]), ["repository", "path", "revision"], "fields come in one order, whatever order the entry wrote them in");
  assert.deepEqual(record("legacy-esb").sources, []);
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("B59: reading the index finds every entry that drew on one group repository", async () => {
  const { index } = await catalogAndIndex();
  const drewOn = (repository) =>
    index.records.filter((r) => r.type === "entry" && r.sources.some((source) => source.repository === repository)).map((r) => r.id);
  assert.deepEqual(drewOn(PAYMENTS), ["bulkhead", "retry-with-backoff"]);
  assert.deepEqual(drewOn("example-org/platform-notes"), ["timeouts"]);
});

test("B59: the entry's own file shows every citation in full, and searching the catalog's text for the repository finds it", async () => {
  const { root } = await catalogAndIndex();
  const text = readFileSync(join(root, "catalog/patterns/retry-with-backoff.md"), "utf8");
  assert.deepEqual(parseDocument(text).frontmatter.sources, [RESILIENCE]);
  for (const line of ["repository: example-org/payments-knowledge", "path: pages/resilience.md", "revision: 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f", "confluencePageId: \"123456\"", "confluenceVersion: 7"]) {
    assert.match(text, new RegExp(`^ +(- )?${line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"), line);
  }
});

test("items that are not citations, and fields of neither shape, are left out of the record", () => {
  assert.deepEqual(sourceRecords(undefined), []);
  assert.deepEqual(sourceRecords(["a note", null, { title: "T", url: "https://example.com/", note: "x" }]), [{ title: "T", url: "https://example.com/" }]);
});
