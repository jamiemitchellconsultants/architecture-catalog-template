// The SampleCatalog (test/fixtures/sample-catalog/) covers what the template's releases must show
// (B1–B5, B8, B31). Runs in every copy: it tests the fixture, not the copy's own catalog/.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { findSection } from "./catalog/markdown.mjs";
import { deriveRelationships, isNegative, STRENGTHS } from "./catalog/model.mjs";
import { readQueries } from "./catalog/quality.mjs";
import { catalogFrom } from "./catalog/test-support.mjs";
import { validateCatalog } from "./catalog/validate.mjs";
import { SAMPLE_FIXTURE, sampleFiles, sampleIds } from "./template-state.mjs";

const files = sampleFiles();
const catalog = catalogFrom(files);
const frontmatter = (item) => item.doc.frontmatter;

test("B1: the SampleCatalog validates", () => {
  assert.deepEqual(catalog.problems, []);
  assert.deepEqual(validateCatalog({ head: catalog }).errors, []);
});

test("B1: the SampleCatalog has an entry at every strength, and both patterns and technologies", () => {
  const strengths = new Set(catalog.entries.map((entry) => frontmatter(entry).strength));
  for (const strength of STRENGTHS) assert.ok(strengths.has(strength), `an entry at ${strength}`);
  const kinds = new Set(catalog.entries.map((entry) => entry.kind));
  assert.ok(kinds.has("ArchitecturePattern"));
  assert.ok(kinds.has("TechnologyChoice"));
});

test("B1: every entry follows the contract in full: it has agent considerations, and a Discouraged or Prohibited entry names an alternative", () => {
  const relationships = deriveRelationships(catalog);
  for (const entry of catalog.entries) {
    assert.ok(findSection(entry.doc, "Agent considerations")?.items.length > 0, `${entry.id} has agent considerations`);
    if (isNegative(frontmatter(entry).strength)) assert.ok(relationships.get(entry.id).alternatives.length > 0, `${entry.id} names an alternative`);
  }
});

test("B3: at least three domains, each with an invented authority and contact route", () => {
  assert.ok(catalog.domains.length >= 3);
  for (const id of ["identity-and-access", "integration"]) assert.ok(catalog.domains.some((domain) => domain.id === id), id);
  for (const domain of catalog.domains) {
    assert.match(frontmatter(domain).authority, /\(invented\)/, domain.id);
    assert.match(frontmatter(domain).contactRoute, /\(invented\)/, domain.id);
  }
});

test("B3: identity-and-access and integration keep the concerns the deployed checks expect", () => {
  const concerns = (id) => frontmatter(catalog.domains.find((domain) => domain.id === id)).concerns;
  assert.deepEqual(concerns("identity-and-access"), ["identity", "access"]);
  assert.deepEqual(concerns("integration"), ["integration"]);
});

test("B4: the vocabulary has workload-type, stack and hosting, and entries carry stack and hosting tags", () => {
  assert.deepEqual(Object.keys(catalog.vocabulary.dimensions).sort(), ["hosting", "stack", "workload-type"]);
  const tags = catalog.entries.flatMap((entry) => frontmatter(entry).applicability ?? []);
  for (const dimension of ["stack", "hosting"]) assert.ok(tags.some((tag) => tag.dimension === dimension), dimension);
});

test("B2, B5: every reference query names a SampleCatalog record without its title or id, and one expects the Required entry", () => {
  const queries = readQueries(files["catalog/reference-queries.yml"]);
  const records = new Map([
    ...catalog.entries.map((entry) => [`entry:${entry.id}`, [entry.id, frontmatter(entry).title]]),
    ...catalog.domains.map((domain) => [`domain:${domain.id}`, [domain.id, frontmatter(domain).name]]),
  ]);
  for (const { query, expect } of queries) {
    assert.ok(records.has(expect), `${expect} is in the SampleCatalog`);
    for (const name of records.get(expect)) assert.ok(!query.toLowerCase().includes(name.toLowerCase()), `"${query}" names ${name}`);
  }
  const required = catalog.entries.filter((entry) => frontmatter(entry).strength === "Required").map((entry) => `entry:${entry.id}`);
  assert.ok(queries.some(({ expect }) => required.includes(expect)), "a reference query expects the Required entry");
});

test("B31: the catalog's name and contact route say it is an invented sample", () => {
  const settings = parse(files["catalog/catalog.yml"]);
  assert.match(settings.name, /sample/i);
  assert.match(settings.name, /invented/i);
  assert.match(settings.contactRoute, /invented/i);
});

test("B8: the fixture README states the content is invented and is not guidance about any real organisation", () => {
  const text = readFileSync(join(SAMPLE_FIXTURE, "README.md"), "utf8");
  assert.match(text, /every\s+entry,\s+domain\s+and\s+authority\s+in\s+it\s+is\s+invented/i);
  assert.match(text, /not\s+guidance\s+about\s+any\s+real\s+organisation/i);
});

test("sampleIds lists the SampleCatalog's entries and domains", () => {
  const { entries, domains } = sampleIds();
  assert.deepEqual([...entries].sort(), ["circuit-breaker", "house-identity-provider", "local-user-accounts", "managed-postgresql", "shared-database-integration", "transactional-outbox"]);
  assert.deepEqual([...domains].sort(), ["data-and-storage", "identity-and-access", "integration"]);
});
