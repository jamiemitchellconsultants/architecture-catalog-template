import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const PROHIBITED_PATH = "catalog/technologies/old-ftp.md";

function validateWith(path, text) {
  return validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), [path]: text }) });
}

function errorsFor(result, file) {
  return result.errors.filter((f) => f.file === file).map((f) => [f.item, f.message]);
}

test("B48: a Prohibited entry with id, kind, title, strength, domain and a one-sentence reason passes", () => {
  const result = validateWith(
    PROHIBITED_PATH,
    entryMarkdown(
      { id: "old-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Sends credentials in clear text." },
    ),
  );
  assert.deepEqual(result.errors, []);
});

test("B48: a negative entry missing title, domain and reason fails once for each, naming file, item and what is expected", () => {
  const result = validateWith(
    PROHIBITED_PATH,
    entryMarkdown({ id: "old-ftp", kind: "TechnologyChoice", strength: "Discouraged" }),
  );
  const errors = errorsFor(result, PROHIBITED_PATH);
  assert.deepEqual(errors.map(([item]) => item).sort(), ["Reason", "domains", "title"]);
  for (const [, message] of errors) assert.match(message, /needs/);
});

test("B48: a negative entry missing its strength is told which strengths exist", () => {
  const result = validateWith(
    PROHIBITED_PATH,
    entryMarkdown({ id: "old-ftp", kind: "TechnologyChoice", title: "Plain FTP", domains: ["integration"] }, { Reason: "Clear text." }),
  );
  const [[item, message]] = errorsFor(result, PROHIBITED_PATH);
  assert.equal(item, "strength");
  assert.match(message, /Preferred, Permitted, Discouraged, Prohibited/);
});

test("B49: a positive entry with a description and one agent consideration passes", () => {
  const result = validateWith(
    "catalog/patterns/bulkhead.md",
    entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  );
  assert.deepEqual(result.errors, []);
});

test("B49: a positive entry without a description or agent considerations fails for each", () => {
  const path = "catalog/patterns/bulkhead.md";
  const result = validateWith(
    path,
    entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"] }),
  );
  const errors = errorsFor(result, path);
  assert.deepEqual(errors.map(([item]) => item).sort(), ["Agent considerations", "Description"]);
  assert.match(errors.find(([item]) => item === "Agent considerations")[1], /at least one/);
});

test("B49: an Agent considerations section with prose but no list item fails", () => {
  const path = "catalog/patterns/bulkhead.md";
  const result = validateWith(
    path,
    entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"] },
      { Description: "Isolates pools.", "Agent considerations": "Think about pools." },
    ),
  );
  assert.deepEqual(errorsFor(result, path).map(([item]) => item), ["Agent considerations"]);
});

test("B49: the optional sections are not required", () => {
  const result = validateCatalog({ head: catalogFrom(minimalCatalogFiles()) });
  assert.deepEqual(result.errors, []);
});

test("identity: id and kind must agree with the file's place", () => {
  const path = "catalog/patterns/bulkhead.md";
  const result = validateWith(
    path,
    entryMarkdown(
      { id: "bulk-head", kind: "TechnologyChoice", title: "Bulkhead", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  );
  const errors = errorsFor(result, path);
  assert.deepEqual(errors.map(([item]) => item).sort(), ["id", "kind"]);
  assert.match(errors.find(([item]) => item === "id")[1], /expected id: bulkhead/);
  assert.match(errors.find(([item]) => item === "kind")[1], /expected kind: ArchitecturePattern/);
});

test("identity: a file name that is not a lowercase id fails", () => {
  const path = "catalog/patterns/Bulk_Head.md";
  const result = validateWith(
    path,
    entryMarkdown(
      { id: "Bulk_Head", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  );
  assert.match(errorsFor(result, path)[0][1], /lowercase id/);
});

test("a file the catalog cannot read is an error", () => {
  const result = validateWith("catalog/patterns/broken.md", "---\nid: [x\n---\n");
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].item, "document");
});
