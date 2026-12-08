import { test } from "node:test";
import assert from "node:assert/strict";
import { DIRECTORY_HEADER, renderDomainDirectory } from "./generate.mjs";
import { catalogFrom, domainMarkdown, minimalCatalogFiles } from "./test-support.mjs";

/**
 * @param {Record<string, string>} [extra]  More catalog files.
 * @returns {string} The directory for the minimal catalog with the payments domain and any extra files.
 */
function directory(extra = {}) {
  return renderDomainDirectory(
    catalogFrom({
      ...minimalCatalogFiles(),
      "catalog/domains/payments.md": domainMarkdown({
        id: "payments",
        name: "Payments",
        description: "Taking and refunding payments.",
        authority: "Payments design authority",
        contactRoute: "#payments-design-authority on Slack",
      }),
      ...extra,
    }),
  );
}

/**
 * @param {string} text
 * @returns {string[][]} The cells of each table row below the header and divider.
 */
function rows(text) {
  return text
    .split("\n")
    .filter((line) => line.startsWith("| "))
    .slice(2)
    .map((line) => line.slice(2, -2).split(/ (?<!\\)\| /));
}

test("B43: the directory lists every domain, sorted by id, with its description, authority and contact route", () => {
  assert.deepEqual(rows(directory()), [
    ["[Integration](integration.md)", "How applications exchange data and events.", "No authority assigned yet", "The catalog's contact route, below"],
    ["[Payments](payments.md)", "Taking and refunding payments.", "Payments design authority", "#payments-design-authority on Slack"],
  ]);
});

test("B43, B46: a domain with no authority says so, and the catalog's own contact route is given below the table", () => {
  const text = directory();
  assert.match(text, /\| No authority assigned yet \|/);
  assert.ok(text.endsWith("\nWhere a domain has no authority assigned yet, ask the catalog first: Raise an issue in the catalog repository.\n"));
});

test("the directory starts with the generated-file notice and its heading, and a pipe in a description keeps the table's four columns", () => {
  const text = directory({
    "catalog/domains/data.md": domainMarkdown({ id: "data", name: "Data", description: "Stores | streams\nand reports." }),
  });
  assert.deepEqual(text.split("\n").slice(0, 3), [DIRECTORY_HEADER, "", "# Guidance domains"]);
  assert.deepEqual(rows(text)[0], ["[Data](data.md)", "Stores \\| streams and reports.", "No authority assigned yet", "The catalog's contact route, below"]);
  for (const row of rows(text)) assert.equal(row.length, 4);
});

test("Q7: the directory is plain Markdown with no HTML beyond its notice, and the catalog never reads it as a domain", () => {
  const text = directory();
  assert.deepEqual(text.match(/<[^>]+>/g), [DIRECTORY_HEADER]);
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/domains/README.md": text });
  assert.deepEqual(catalog.domains.map((d) => d.id), ["integration"]);
  assert.deepEqual(catalog.problems, []);
});
