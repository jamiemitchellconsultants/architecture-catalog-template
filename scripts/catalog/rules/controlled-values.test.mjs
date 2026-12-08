import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const PATH = "catalog/technologies/batch-runner.md";

function withEntry(frontmatter, extraFiles = {}) {
  const files = {
    ...minimalCatalogFiles(),
    ...extraFiles,
    [PATH]: entryMarkdown(
      { id: "batch-runner", kind: "TechnologyChoice", title: "Batch runner", strength: "Preferred", domains: ["integration"], ...frontmatter },
      POSITIVE_SECTIONS,
    ),
  };
  return validateCatalog({ head: catalogFrom(files) });
}

function only(result) {
  assert.equal(result.errors.length, 1, JSON.stringify(result.errors, null, 2));
  return result.errors[0];
}

test("B4: a strength that is not a GuidanceStrength value names the file and field and lists the allowed values", () => {
  const error = only(withEntry({ strength: "Recommended" }));
  assert.equal(error.file, PATH);
  assert.equal(error.item, "strength");
  assert.match(error.message, /one of Required, Preferred, Permitted, Discouraged, Prohibited/);
  assert.match(error.message, /"Recommended"/);
});

test("B4: a category that is not a TechnologyCategory value lists the allowed values", () => {
  const error = only(withEntry({ category: "Database" }));
  assert.equal(error.item, "category");
  assert.match(error.message, /SaasApplication, TechnicalTooling, PlatformService, SoftwareComponent/);
});

test("B4: a valid category passes", () => {
  assert.deepEqual(withEntry({ category: "SaasApplication" }).errors, []);
});

test("B4: an applicability tag with an unknown dimension lists the allowed dimensions", () => {
  const error = only(withEntry({ applicability: [{ dimension: "region", value: "eu" }] }));
  assert.equal(error.item, "applicability");
  assert.match(error.message, /dimension "region"/);
  assert.match(error.message, /workload-type/);
});

test("B4: an applicability tag with an unknown value lists that dimension's allowed values", () => {
  const error = only(withEntry({ applicability: [{ dimension: "workload-type", value: "streaming" }] }));
  assert.match(error.message, /value "streaming"/);
  assert.match(error.message, /online, batch/);
});

test("B4: a tag the vocabulary lists passes", () => {
  assert.deepEqual(withEntry({ applicability: [{ dimension: "workload-type", value: "batch" }] }).errors, []);
});

test("B4: applicability that is not a list of dimension and value pairs fails", () => {
  const error = only(withEntry({ applicability: "batch" }));
  assert.match(error.message, /list of dimension and value pairs/);
});

test("tags cannot be checked without a vocabulary file, and that is an error", () => {
  const result = withEntry(
    { applicability: [{ dimension: "workload-type", value: "batch" }] },
    { "catalog/applicability-vocabulary.yml": null },
  );
  assert.equal(only(result).file, "catalog/applicability-vocabulary.yml");
});

test("a vocabulary dimension without a list of values fails at the vocabulary file", () => {
  const result = withEntry({}, { "catalog/applicability-vocabulary.yml": "dimensions:\n  workload-type:\n    values: batch\n" });
  const error = only(result);
  assert.equal(error.file, "catalog/applicability-vocabulary.yml");
  assert.match(error.message, /workload-type/);
});
