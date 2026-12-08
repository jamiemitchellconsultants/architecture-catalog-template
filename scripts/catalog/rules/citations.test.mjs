import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const PATH = "catalog/patterns/bulkhead.md";
const EXTERNAL = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };
const REPOSITORY = { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f" };

/**
 * @param {unknown} sources  The entry's sources, as YAML would give them.
 * @returns {import("../types.mjs").Finding[]} The citations rule's errors for a bulkhead entry.
 */
function errorsFor(sources) {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources },
      POSITIVE_SECTIONS,
    ),
  });
  return validateCatalog({ head }).errors.filter((error) => error.rule === "citations");
}

test("B52: an external reference and a repository citation with its Confluence page pass", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown(
      {
        id: "bulkhead",
        kind: "ArchitecturePattern",
        title: "Bulkhead",
        strength: "Permitted",
        domains: ["integration"],
        sources: [
          EXTERNAL,
          { ...REPOSITORY, title: "Resilience standards", confluencePageId: "123456", confluenceVersion: 7 },
          { repository: "https://git.example.com/platform/notes.git", path: "docs", revision: "3f2a9c1", confluenceVersion: "7.2" },
        ],
      },
      POSITIVE_SECTIONS,
    ),
  });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});

test("B52: a repository citation needs its repository, path and revision, and names the item that lacks them", () => {
  const errors = errorsFor([EXTERNAL, { repository: "example-org/payments-knowledge", path: "pages/resilience.md" }]);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, PATH);
  assert.equal(errors[0].item, "sources item 2");
  assert.match(errors[0].message, /expected revision to be the commit the content was taken from, 7 to 40 lowercase hexadecimal characters; found nothing/);
});

test("B52: a revision that is not a commit, or that YAML read as a number, fails with what to write", () => {
  const [short] = errorsFor([{ ...REPOSITORY, revision: "main" }]);
  assert.match(short.message, /found "main"/);
  const [number] = errorsFor([{ ...REPOSITORY, revision: 1234567 }]);
  assert.match(number.message, /write it in quotes, as revision: "1234567"/);
});

test("B52: the Confluence page id is text and the version a whole number or text", () => {
  const errors = errorsFor([{ ...REPOSITORY, confluencePageId: 123456, confluenceVersion: 7.5 }]);
  assert.deepEqual(
    errors.map((error) => error.message.split(";")[0]),
    ["expected confluencePageId to be text", "expected confluenceVersion to be a whole number or text"],
  );
});

test("B29: an external reference needs a title and an address starting https://", () => {
  const errors = errorsFor([{ title: "", url: "http://example.com/bulkhead" }]);
  assert.equal(errors.length, 2);
  assert.match(errors[0].message, /an external reference needs a title/);
  assert.match(errors[1].message, /expected url to be an address starting https:\/\/; found "http:\/\/example\.com\/bulkhead"/);
});

test("a citation that mixes the two shapes, has neither, or has an unknown field fails with what is expected", () => {
  const [mixed] = errorsFor([{ ...EXTERNAL, ...REPOSITORY }]);
  assert.match(mixed.message, /^has both url and repository fields; a SourceCitation is either an external reference \(title and url\) or a repository citation \(repository, path and revision\)$/);
  const [neither] = errorsFor([{ title: "Bulkhead" }]);
  assert.match(neither.message, /^has neither url nor repository/);
  const [unknown] = errorsFor([{ ...REPOSITORY, revison: "3f2a9c1" }]);
  assert.match(unknown.message, /^unknown field revison; a repository citation has only repository, path, revision, title, confluencePageId, confluenceVersion$/);
});

test("sources that are not a list, or an item that is not a citation, fail", () => {
  const [notList] = errorsFor("https://example.com/bulkhead");
  assert.equal(notList.item, "sources");
  assert.match(notList.message, /^expected a list of SourceCitations/);
  const [notItem] = errorsFor(["https://example.com/bulkhead"]);
  assert.equal(notItem.item, "sources item 1");
  assert.match(notItem.message, /found "https:\/\/example\.com\/bulkhead"$/);
});

test("a citation still holding the template's placeholders is left to the guidance-text rule", () => {
  assert.deepEqual(errorsFor([{ title: "<Optional: the name of a published reference>", url: "<The reference's address, starting https://>" }]), []);
});
