import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const PATH = "catalog/patterns/bulkhead.md";
const FACT = {
  repository: "example-org/fare-engine-knowledge",
  path: "content/_repository/storage-01.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  fact: "F3",
  sourceRepository: "https://github.com/example-org/fare-engine",
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
  sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
};

/**
 * @param {unknown} sources  The entry's sources, as YAML would give them.
 * @returns {string[]} The citations rule's messages for a bulkhead entry, each with its item.
 */
function messagesFor(sources) {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
  return validateCatalog({ head }).errors.filter((error) => error.rule === "citations").map((error) => `${error.item}: ${error.message}`);
}

test("B11, B22: a citation of an extract page with its fact and the code behind it passes, beside the existing kinds", () => {
  assert.deepEqual(messagesFor([FACT, { ...FACT, sourceLocations: [{ path: "a.tf", lines: [1, 1] }, { path: "b.tf", lines: [2, 9] }] }]), []);
  assert.deepEqual(messagesFor([{ repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1" }]), []);
});

test("B11: a citation of an extract page needs the fact, the SourceRepository, a full commit and its locations", () => {
  const { fact, sourceRepository, sourceCommit, sourceLocations, ...bare } = FACT;
  const messages = messagesFor([bare]);
  assert.equal(messages.length, 4);
  for (const expected of [
    /^sources item 1: expected fact to be a fact id such as F12; a citation of an extract page names the fact and the code behind it, as import-cite prints it; found/,
    /^sources item 1: expected sourceRepository to name the SourceRepository/,
    /^sources item 1: expected sourceCommit to be the full commit/,
    /^sources item 1: expected sourceLocations to list at least one path with its lines/,
  ]) assert.ok(messages.some((message) => expected.test(message)), `${expected} in ${messages.join("; ")}`);
});

test("B11: an abbreviated commit, a reversed or missing line range and an unknown location field each fail", () => {
  assert.match(messagesFor([{ ...FACT, sourceCommit: "07e5c3a" }])[0], /sourceCommit to be the full commit/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "a.tf", lines: [9, 2] }] }])[0], /sourceLocations item 1 to have lines: \[first, last\]/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "a.tf" }] }])[0], /sourceLocations item 1 to have lines/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "/a.tf", lines: [1, 2] }] }])[0], /sourceLocations item 1 to have a path inside the SourceRepository/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "a.tf", lines: [1, 2], strength: "Preferred" }] }])[0], /unknown field strength in sourceLocations item 1/);
  assert.match(messagesFor([{ ...FACT, fact: "12" }])[0], /expected fact to be a fact id such as F12/);
});

test("B12: the fact fields on a citation outside content/_repository/ fail, naming the field", () => {
  const messages = messagesFor([{ ...FACT, path: "pages/resilience.md" }]);
  assert.equal(messages.length, 4);
  assert.ok(messages.includes('sources item 1: fact belongs only on a citation of an extract page under content/_repository/; this citation\'s path is "pages/resilience.md"'));
});

test("B12: the fact fields on an external reference fail as unknown fields", () => {
  const messages = messagesFor([{ title: "Bulkhead", url: "https://example.org/bulkhead", fact: "F3" }]);
  assert.match(messages[0], /unknown field fact; an external reference has only title, url/);
});
