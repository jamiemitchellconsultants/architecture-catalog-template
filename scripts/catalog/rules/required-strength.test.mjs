import { test } from "node:test";
import assert from "node:assert/strict";
import { isNegative, isPositive, NEGATIVE_STRENGTHS, POSITIVE_STRENGTHS, STRENGTHS, strengthList } from "../model.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";

const PATH = "catalog/technologies/entra-id.md";

/**
 * @param {string} strength
 * @param {Record<string, string>} [sections]
 * @returns {import("../types.mjs").Finding[]} The errors for one entry of that strength.
 */
function errorsFor(strength, sections = POSITIVE_SECTIONS) {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "entra-id", kind: "TechnologyChoice", title: "Entra ID", strength, domains: ["integration"] }, sections),
  });
  return validateCatalog({ head }).errors.filter((f) => f.file === PATH);
}

test("B21: validation accepts Required", () => {
  assert.deepEqual(errorsFor("Required"), []);
});

test("B21: a strength off the scale fails with the whole scale", () => {
  const [error] = errorsFor("Mandatory");
  assert.equal(error.item, "strength");
  assert.equal(error.message, 'expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Mandatory"');
});

test("B22, U7: a Required entry is positive, so it needs a description and agent considerations", () => {
  const errors = errorsFor("Required", { Reason: "Mandated." });
  assert.deepEqual(errors.map((e) => e.item).sort(), ["Agent considerations", "Description"]);
  for (const error of errors) assert.match(error.message, /^a Required, Preferred or Permitted entry needs /);
});

test("C2: the positive set is kept in one place, and Required is the strongest", () => {
  assert.deepEqual([...STRENGTHS], ["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]);
  assert.deepEqual([...POSITIVE_STRENGTHS], ["Required", "Preferred", "Permitted"]);
  assert.deepEqual([...NEGATIVE_STRENGTHS], ["Discouraged", "Prohibited"]);
  assert.ok(isPositive("Required") && !isNegative("Required"));
  assert.ok(!isPositive("Mandatory") && !isNegative("Mandatory"));
});

test("strengthList puts the strengths in words", () => {
  assert.equal(strengthList(POSITIVE_STRENGTHS), "Required, Preferred or Permitted");
  assert.equal(strengthList(NEGATIVE_STRENGTHS), "Discouraged or Prohibited");
  assert.equal(strengthList(["Required"]), "Required");
  assert.equal(strengthList([]), "");
});
