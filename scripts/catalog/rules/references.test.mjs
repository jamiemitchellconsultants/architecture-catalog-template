import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const BULKHEAD = "catalog/patterns/bulkhead.md";
const STREAMING = "catalog/technologies/event-streaming.md";

function pattern(sections, frontmatter = {}) {
  return entryMarkdown(
    { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], ...frontmatter },
    { ...POSITIVE_SECTIONS, ...sections },
  );
}

function technology(sections, frontmatter = {}) {
  return entryMarkdown(
    { id: "event-streaming", kind: "TechnologyChoice", title: "Event streaming", strength: "Preferred", domains: ["integration"], ...frontmatter },
    { ...POSITIVE_SECTIONS, ...sections },
  );
}

function referenceErrors(files) {
  return validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), ...files }) }).errors.filter((f) => f.rule === "references");
}

test("B10: links between existing entries of the right kinds pass", () => {
  const errors = referenceErrors({
    [BULKHEAD]: pattern({
      "Included technology choices": "- [Event streaming](../technologies/event-streaming.md)",
      "Related patterns": "- [Circuit breaker](circuit-breaker.md) — protects each compartment's calls",
    }),
    [STREAMING]: technology({ "Alternative to": "- [Legacy ESB](legacy-esb.md)" }),
  });
  assert.deepEqual(errors, []);
});

test("B10: an included technology choice that does not exist fails and names the entry and the missing id", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Included technology choices": "- [Kafka](../technologies/kafka.md)" }) });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, BULKHEAD);
  assert.equal(errors[0].item, "Included technology choices");
  assert.match(errors[0].message, /"kafka"/);
});

test("B10: a related pattern and an alternative that do not exist each fail", () => {
  const errors = referenceErrors({
    [BULKHEAD]: pattern({ "Related patterns": "- [Retry](retry-with-backoff.md)", "Alternative to": "- [Old pool](../technologies/old-pool.md)" }),
  });
  assert.deepEqual(errors.map((f) => f.item).sort(), ["Alternative to", "Related patterns"]);
  assert.match(errors.map((f) => f.message).join("\n"), /"retry-with-backoff"[\s\S]*"old-pool"|"old-pool"[\s\S]*"retry-with-backoff"/);
});

test("B10: an included technology choice that is a pattern fails", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Included technology choices": "- [Circuit breaker](circuit-breaker.md)" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /must link to a TechnologyChoice; "circuit-breaker" is an ArchitecturePattern/);
});

test("B10: a link that names an entry but points at the wrong file fails, so every link opens on GitHub", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Related patterns": "- [Circuit breaker](../technologies/circuit-breaker.md)" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /link to circuit-breaker\.md/);
});

test("B10: a link section item that is not a link fails", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Related patterns": "- Circuit breaker" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /each item in Related patterns must be a link to another entry's file/);
});

test("Included technology choices and Related patterns are for patterns only", () => {
  const errors = referenceErrors({
    [STREAMING]: technology({ "Related patterns": "- [Circuit breaker](../patterns/circuit-breaker.md)" }),
  });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].item, "Related patterns");
  assert.match(errors[0].message, /only an ArchitecturePattern/);
});

test("an entry cannot be an alternative to itself", () => {
  const errors = referenceErrors({ [STREAMING]: technology({ "Alternative to": "- [Event streaming](event-streaming.md)" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /itself/);
});

test("B10, B45: a GuidanceDomain that does not exist fails and names the entry and the domain", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({}, { domains: ["integration", "payments"] }) });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, BULKHEAD);
  assert.equal(errors[0].item, "domains");
  assert.match(errors[0].message, /"payments"[\s\S]*catalog\/domains\/payments\.md/);
});

test("B20: a SaasApplication technology choice that no pattern includes passes", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/status-page.md": entryMarkdown(
      { id: "status-page", kind: "TechnologyChoice", title: "Hosted status page", strength: "Permitted", category: "SaasApplication", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});
