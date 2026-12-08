import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { parseDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";
import { sampleFiles } from "../template-state.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("the repository's own catalog validates", () => {
  const result = validateCatalog({ head: loadCatalog(workingTreeSource(ROOT)) });
  assert.deepEqual(result.errors, []);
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

test("Q7: SampleCatalog entries are plain Markdown with no HTML beyond the generated-block markers", () => {
  for (const [path, text] of Object.entries(sampleFiles()).filter(([path]) => path.endsWith(".md"))) {
    const tags = text.match(/<[^>]+>/g) ?? [];
    assert.deepEqual(
      tags.filter((tag) => !tag.startsWith("<!-- catalog:generated:")),
      [],
      path,
    );
  }
});

test("B14: the SampleCatalog's identity and integration domains list the concerns their entries answer", () => {
  const catalog = catalogFrom(sampleFiles());
  const concerns = (id) => catalog.domains.find((d) => d.id === id).doc.frontmatter.concerns;
  assert.deepEqual(concerns("identity-and-access"), ["identity", "access"]);
  assert.deepEqual(concerns("integration"), ["integration"]);
});
