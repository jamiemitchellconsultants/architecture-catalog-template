import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const VOCABULARY = "catalog/applicability-vocabulary.yml";

function tagged(id, dimension, value) {
  return entryMarkdown(
    { id, kind: "TechnologyChoice", title: id, strength: "Preferred", domains: ["integration"], applicability: [{ dimension, value }] },
    POSITIVE_SECTIONS,
  );
}

function vocabulary(dimensions) {
  const lines = ["dimensions:"];
  for (const [name, values] of Object.entries(dimensions)) {
    lines.push(`  ${name}:`, "    values:", ...values.map((value) => `      - ${value}`));
  }
  return `${lines.join("\n")}\n`;
}

test("B5: a value added to the vocabulary and an entry using it in the same pull request pass together", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [VOCABULARY]: vocabulary({ "workload-type": ["online", "batch"], "data-classification": ["restricted"] }),
    "catalog/technologies/vault.md": tagged("vault", "data-classification", "restricted"),
  });
  assert.deepEqual(validateCatalog({ head, base }).errors, []);
});

test("B6: removing a value still in use fails at the vocabulary file and names each entry using it", () => {
  const files = {
    ...minimalCatalogFiles(),
    "catalog/technologies/batch-runner.md": tagged("batch-runner", "workload-type", "batch"),
    "catalog/technologies/scheduler.md": tagged("scheduler", "workload-type", "batch"),
  };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [VOCABULARY]: vocabulary({ "workload-type": ["online"] }) });
  const errors = validateCatalog({ head, base }).errors.filter((f) => f.file === VOCABULARY);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].item, "workload-type: batch");
  assert.match(errors[0].message, /catalog\/technologies\/batch-runner\.md, catalog\/technologies\/scheduler\.md/);
});

test("B6: removing a whole dimension still in use fails the same way", () => {
  const files = { ...minimalCatalogFiles(), "catalog/technologies/batch-runner.md": tagged("batch-runner", "workload-type", "batch") };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [VOCABULARY]: vocabulary({ region: ["eu"] }) });
  const errors = validateCatalog({ head, base }).errors.filter((f) => f.file === VOCABULARY);
  assert.deepEqual(errors.map((f) => f.item), ["workload-type: batch"]);
});

test("B6: removing a value that no entry uses passes", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [VOCABULARY]: vocabulary({ "workload-type": ["online"] }) });
  assert.deepEqual(validateCatalog({ head, base }).errors, []);
});

test("without a base the rule finds nothing", () => {
  const head = catalogFrom({ ...minimalCatalogFiles(), [VOCABULARY]: vocabulary({ "workload-type": ["online"] }) });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});
