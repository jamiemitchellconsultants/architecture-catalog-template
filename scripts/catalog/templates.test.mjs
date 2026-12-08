import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDocument, serializeDocument } from "./markdown.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TEMPLATES = {
  pattern: { path: "catalog/patterns/bulkhead.md", kind: "ArchitecturePattern" },
  technology: { path: "catalog/technologies/event-streaming.md", kind: "TechnologyChoice" },
};
const MARKS = /^(Required for every entry|Required for a Required, Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)\b/;

function template(name) {
  return readFileSync(`${ROOT}catalog/templates/${name}.md`, "utf8");
}

function copy(name) {
  const id = TEMPLATES[name].path.split("/").pop().replace(/\.md$/, "");
  return template(name).replace(/^id: .*$/m, `id: ${id}`);
}

function firstText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return firstText(value[0]);
  if (value && typeof value === "object") return firstText(Object.values(value)[0]);
  return "";
}

function guidanceItems(name, text) {
  const head = catalogFrom({ ...minimalCatalogFiles(), [TEMPLATES[name].path]: text });
  return validateCatalog({ head }).errors.filter((f) => f.rule === "guidance-text").map((f) => f.item);
}

test("B25: each template marks every section and field as required for every entry, for positive or negative entries, or optional", () => {
  for (const name of Object.keys(TEMPLATES)) {
    const doc = parseDocument(template(name));
    assert.equal(doc.error, null);
    assert.equal(doc.frontmatter.kind, TEMPLATES[name].kind);
    for (const section of doc.sections) {
      const guidance = section.text.split("\n").filter((line) => line.startsWith("> Guidance: "));
      assert.equal(guidance.length, 1, `${name}: ${section.heading} has one guidance line`);
      assert.match(guidance[0].slice("> Guidance: ".length), MARKS, `${name}: ${section.heading} says whether it is needed`);
    }
    for (const [key, value] of Object.entries(doc.frontmatter)) {
      if (key === "kind") continue;
      assert.match(firstText(value), /^</, `${name}: ${key} is a placeholder`);
      assert.match(firstText(value).slice(1), MARKS, `${name}: ${key} says whether it is needed`);
    }
  }
});

test("B25: the pattern template has the familiar pattern sections and the technology template the technology ones", () => {
  const headings = (name) => parseDocument(template(name)).sections.map((s) => s.heading);
  assert.deepEqual(headings("pattern"), [
    "Description",
    "Agent considerations",
    "Reason",
    "Problem",
    "Context",
    "Solution",
    "When to use",
    "When not to use",
    "Trade-offs",
    "Included technology choices",
    "Related patterns",
    "Alternative to",
  ]);
  assert.deepEqual(headings("technology"), [
    "Description",
    "Agent considerations",
    "Reason",
    "Role",
    "When to use",
    "When not to use",
    "Trade-offs",
    "Alternative to",
  ]);
  assert.ok(Object.hasOwn(parseDocument(template("technology")).frontmatter, "category"));
  assert.ok(!Object.hasOwn(parseDocument(template("pattern")).frontmatter, "category"));
});

test("Q7: the templates' bodies hold no HTML beyond the generated-block markers, so GitHub shows every guidance line", () => {
  for (const name of Object.keys(TEMPLATES)) {
    const tags = parseDocument(template(name)).body.match(/<[^>]+>/g) ?? [];
    assert.deepEqual(tags.filter((tag) => !tag.startsWith("<!-- catalog:generated:")), [], name);
  }
});

test("B25: a copy submitted with its guidance in place fails and lists each section and field to complete or remove", () => {
  for (const name of Object.keys(TEMPLATES)) {
    const doc = parseDocument(copy(name));
    const expected = [...doc.sections.map((s) => s.heading), ...Object.keys(doc.frontmatter).filter((k) => k !== "id" && k !== "kind")];
    assert.deepEqual(guidanceItems(name, copy(name)).sort(), expected.sort(), name);
  }
});

test("B25: a copy with its required items completed and the rest of the guidance removed passes", () => {
  const doc = parseDocument(copy("pattern"));
  const frontmatter = { id: doc.frontmatter.id, kind: doc.frontmatter.kind, title: "Bulkhead", strength: "Permitted", domains: ["integration"] };
  const body = doc.body
    .split("\n")
    .filter((line) => !line.startsWith("> Guidance: "))
    .join("\n")
    .replace("## Description\n", `## Description\n\n${POSITIVE_SECTIONS.Description}\n`)
    .replace("## Agent considerations\n", `## Agent considerations\n\n${POSITIVE_SECTIONS["Agent considerations"]}\n`);
  const head = catalogFrom({ ...minimalCatalogFiles(), [TEMPLATES.pattern.path]: serializeDocument(frontmatter, body) });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});

test("guidance is found wherever it is left, once for each section or field", () => {
  const text = entryMarkdown(
    {
      id: "bulkhead",
      kind: "ArchitecturePattern",
      title: "Bulkhead",
      strength: "Permitted",
      domains: ["integration"],
      applicability: [{ dimension: "workload-type", value: "<One of that dimension's values>" }],
    },
    { ...POSITIVE_SECTIONS, "Trade-offs": "> Guidance: Optional. What it costs.\n\n- More pools.\n\n> Guidance: Optional. Another line." },
  );
  assert.deepEqual(guidanceItems("pattern", text).sort(), ["Trade-offs", "applicability"]);
});

test("ordinary quotes and text with angle brackets inside are not guidance", () => {
  const text = entryMarkdown(
    { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead for <service>", strength: "Permitted", domains: ["integration"] },
    { ...POSITIVE_SECTIONS, "Trade-offs": "> Guidance from the vendor: size each pool on its own." },
  );
  assert.deepEqual(guidanceItems("pattern", text), []);
});
