import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyPath, domainPath, entryPath } from "./paths.mjs";
import { domainMap, entryMap, isNegative, isPositive, loadCatalog, readableEntries } from "./model.mjs";
import { gitSource, workingTreeSource } from "./sources.mjs";
import { catalogFrom, entryMarkdown, gitRepoWith, minimalCatalogFiles } from "./test-support.mjs";

test("the folder gives the kind and the file name gives the id", () => {
  assert.deepEqual(classifyPath("catalog/patterns/circuit-breaker.md"), {
    type: "entry", kind: "ArchitecturePattern", id: "circuit-breaker",
  });
  assert.deepEqual(classifyPath("catalog/technologies/legacy-esb.md"), {
    type: "entry", kind: "TechnologyChoice", id: "legacy-esb",
  });
  assert.deepEqual(classifyPath("catalog/domains/integration.md"), { type: "domain", id: "integration" });
  assert.deepEqual(classifyPath("catalog/domains/README.md"), { type: "known" });
  assert.deepEqual(classifyPath("catalog/templates/pattern.md"), { type: "template" });
  assert.deepEqual(classifyPath("catalog/patterns/nested/x.md"), { type: "unknown" });
  assert.equal(entryPath("TechnologyChoice", "x"), "catalog/technologies/x.md");
  assert.equal(domainPath("x"), "catalog/domains/x.md");
});

test("a catalog loads its entries, domains, vocabulary and settings", () => {
  const catalog = catalogFrom(minimalCatalogFiles());
  assert.deepEqual(catalog.entries.map((e) => [e.path, e.id, e.kind]), [
    ["catalog/patterns/circuit-breaker.md", "circuit-breaker", "ArchitecturePattern"],
    ["catalog/technologies/legacy-esb.md", "legacy-esb", "TechnologyChoice"],
  ]);
  assert.deepEqual(catalog.domains.map((d) => d.id), ["integration"]);
  assert.deepEqual(catalog.vocabulary.dimensions["workload-type"].values, ["online", "batch"]);
  assert.equal(catalog.settings.contactRoute, "Raise an issue in the catalog repository");
  assert.equal(catalog.search, null);
  assert.deepEqual(catalog.problems, []);
  assert.equal(entryMap(catalog).get("legacy-esb").kind, "TechnologyChoice");
  assert.equal(domainMap(catalog).get("integration").doc.frontmatter.name, "Integration");
});

test("a file out of place is a problem that says where files go", () => {
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/stray.md": "# Stray\n" });
  assert.equal(catalog.problems.length, 1);
  assert.equal(catalog.problems[0].file, "catalog/stray.md");
  assert.match(catalog.problems[0].message, /catalog\/patterns\//);
});

test("a malformed entry is listed with a problem and left out of readable entries", () => {
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/patterns/broken.md": "---\nid: [x\n---\n" });
  assert.ok(catalog.entries.some((e) => e.id === "broken"));
  assert.ok(!readableEntries(catalog).some((e) => e.id === "broken"));
  assert.equal(catalog.problems[0].file, "catalog/patterns/broken.md");
  assert.equal(catalog.problems[0].item, "document");
});

test("invalid YAML in the vocabulary is a problem, and the vocabulary is null", () => {
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/applicability-vocabulary.yml": "dimensions: [x\n" });
  assert.equal(catalog.vocabulary, null);
  assert.equal(catalog.problems[0].file, "catalog/applicability-vocabulary.yml");
});

test("link sections give the ids of linked entries", () => {
  const files = minimalCatalogFiles();
  files["catalog/patterns/circuit-breaker.md"] = entryMarkdown(
    { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
    {
      "Included technology choices": "- [Resilience library](../technologies/resilience-library.md)",
      "Related patterns": "- [Retry](../patterns/retry.md)\n- not a link",
      "Alternative to": "- [Legacy ESB](../technologies/legacy-esb.md) — replaced",
    },
  );
  const entry = entryMap(catalogFrom(files)).get("circuit-breaker");
  assert.deepEqual(entry.links, {
    includedChoices: ["resilience-library"],
    relatedPatterns: ["retry"],
    alternativeTo: ["legacy-esb"],
  });
});

test("a Git revision loads the same catalog as the working tree it was committed from", () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const fromTree = loadCatalog(workingTreeSource(repo.root));
  const fromGit = loadCatalog(gitSource(repo.first, repo.root));
  assert.deepEqual(fromGit.files, fromTree.files);
  assert.deepEqual(fromGit.entries.map((e) => e.doc.frontmatter), fromTree.entries.map((e) => e.doc.frontmatter));
});

test("strength decides positive and negative", () => {
  assert.ok(isPositive("Preferred") && isPositive("Permitted"));
  assert.ok(isNegative("Discouraged") && isNegative("Prohibited"));
  assert.ok(!isPositive("Great") && !isNegative("Great"));
});
