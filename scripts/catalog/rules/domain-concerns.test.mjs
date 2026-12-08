import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG_CONCERNS } from "../contract.mjs";
import { catalogFrom, domainMarkdown, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";

const PATH = "catalog/domains/identity-and-access.md";
const ALLOWED = CATALOG_CONCERNS.join(", ");

/**
 * @param {unknown} concerns  The concerns field, or undefined to leave it out.
 * @returns {import("../types.mjs").Finding[]} The concerns findings for identity-and-access.
 */
function concernFindings(concerns) {
  const frontmatter = { id: "identity-and-access", name: "Identity and access", description: "Sign-in and authorisation." };
  if (concerns !== undefined) frontmatter.concerns = concerns;
  const head = catalogFrom({ ...minimalCatalogFiles(), [PATH]: domainMarkdown(frontmatter) });
  return validateCatalog({ head }).errors.filter((f) => f.item === "concerns");
}

test("B12: a domain listing CatalogConcern values passes", () => {
  assert.deepEqual(concernFindings(["identity", "access"]), []);
});

test("B12: a domain with no concerns listed is valid", () => {
  assert.deepEqual(concernFindings(undefined), []);
  assert.deepEqual(concernFindings([]), []);
});

test("B12: a concern that is not a CatalogConcern value fails, naming the file, the field and the allowed values", () => {
  assert.deepEqual(concernFindings(["identity", "auth"]), [
    { severity: "error", rule: "domains", file: PATH, item: "concerns", message: `expected each concern to be one of ${ALLOWED}; found "auth"` },
  ]);
});

test("concerns that are not a list fail", () => {
  const [found] = concernFindings("identity");
  assert.equal(found.message, `expected a list of CatalogConcern values, one of ${ALLOWED}; found "identity"`);
});

test("a concern listed twice fails, since the index and the contract hold each once", () => {
  const [found] = concernFindings(["access", "access"]);
  assert.equal(found.message, 'lists "access" more than once');
});
