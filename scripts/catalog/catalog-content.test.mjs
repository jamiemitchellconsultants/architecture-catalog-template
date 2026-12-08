import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("the repository's own catalog validates", () => {
  const result = validateCatalog({ head: loadCatalog(workingTreeSource(ROOT)) });
  assert.deepEqual(result.errors, []);
});

test("the repository's catalog has the circuit breaker pattern and both seed domains", () => {
  const catalog = loadCatalog(workingTreeSource(ROOT));
  assert.ok(catalog.entries.some((e) => e.id === "circuit-breaker" && e.kind === "ArchitecturePattern"));
  assert.deepEqual(catalog.domains.map((d) => d.id).sort(), ["identity-and-access", "integration"]);
  assert.ok(catalog.settings.contactRoute.length > 0);
});

test("B1: an entry's metadata is at the top of its file and its guidance follows in the same file", () => {
  const text = entryMarkdown(
    {
      id: "nightly-batch",
      kind: "TechnologyChoice",
      title: "Nightly batch scheduler",
      strength: "Preferred",
      owner: "Data platform team",
      domains: ["integration"],
      applicability: [{ dimension: "workload-type", value: "batch" }],
    },
    {
      Description: "Runs scheduled batch jobs.",
      "Agent considerations": "- Schedule jobs outside the online peak.",
      "When to use": "Jobs that run on a schedule.",
      "When not to use": "Work that must answer a user while they wait.",
    },
  );
  const result = validateCatalog({
    head: catalogFrom({ ...minimalCatalogFiles(), "catalog/technologies/nightly-batch.md": text }),
  });
  assert.deepEqual(result.errors, []);
  const frontmatterEnd = text.indexOf("\n---\n", 4);
  const metadata = text.slice(0, frontmatterEnd);
  for (const key of ["id:", "title:", "kind:", "strength:", "owner:", "domains:", "applicability:"]) {
    assert.ok(metadata.includes(`\n${key}`), `${key} is in the frontmatter`);
  }
  const doc = parseDocument(text);
  assert.deepEqual(doc.sections.map((s) => s.heading).filter((h) => h.startsWith("When")), ["When to use", "When not to use"]);
});

test("Q7: seed entries are plain Markdown with no HTML beyond the generated-block markers", () => {
  const text = readFileSync(`${ROOT}catalog/patterns/circuit-breaker.md`, "utf8");
  const tags = text.match(/<[^>]+>/g) ?? [];
  assert.deepEqual(
    tags.filter((tag) => !tag.startsWith("<!-- catalog:generated:")),
    [],
  );
});

test("B14: the two seed domains list the concerns their entries answer", () => {
  const catalog = loadCatalog(workingTreeSource(ROOT));
  const concerns = (id) => catalog.domains.find((d) => d.id === id).doc.frontmatter.concerns;
  assert.deepEqual(concerns("identity-and-access"), ["identity", "access"]);
  assert.deepEqual(concerns("integration"), ["integration"]);
});
