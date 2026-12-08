import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveRelationships, domainAuthority, domainMap, loadCatalog } from "./model.mjs";
import { gitSource } from "./sources.mjs";
import { catalogFrom, domainMarkdown, entryMarkdown, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

/**
 * @param {string} id
 * @param {Record<string, string>} links  Heading → bullets of links.
 * @returns {Record<string, string>} A Preferred pattern's file, keyed by its path.
 */
function pattern(id, links = {}) {
  return {
    [`catalog/patterns/${id}.md`]: entryMarkdown(
      { id, kind: "ArchitecturePattern", title: id, strength: "Preferred", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, ...links },
    ),
  };
}

/**
 * @param {string} id
 * @param {Record<string, string>} links  Heading → bullets of links.
 * @returns {Record<string, string>} A Permitted technology choice's file, keyed by its path.
 */
function technology(id, links = {}) {
  return {
    [`catalog/technologies/${id}.md`]: entryMarkdown(
      { id, kind: "TechnologyChoice", title: id, strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, ...links },
    ),
  };
}

const RESILIENCE_LIBRARY = "- [Resilience library](../technologies/resilience-library.md)";

test("B21: a technology choice is included by every pattern that lists it, sorted, each once", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    ...technology("resilience-library"),
    ...pattern("retry-with-backoff", { "Included technology choices": `${RESILIENCE_LIBRARY}\n${RESILIENCE_LIBRARY}` }),
    ...pattern("bulkhead", { "Included technology choices": RESILIENCE_LIBRARY }),
  });
  const derived = deriveRelationships(catalog);
  assert.deepEqual(derived.get("resilience-library").includedBy, ["bulkhead", "retry-with-backoff"]);
  assert.deepEqual(derived.get("bulkhead").includedBy, []);
});

test("B38: an entry recording that it is an alternative appears on the earlier entry, whose file is unchanged", () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const later = repo.commit(
    technology("event-streaming", { "Alternative to": "- [Legacy ESB](legacy-esb.md)" }),
    "add event streaming as the alternative to the legacy ESB",
  );
  assert.equal(repo.run("diff", "--name-only", repo.first, later), "catalog/technologies/event-streaming.md");
  const derived = deriveRelationships(loadCatalog(gitSource(later, repo.root)));
  assert.deepEqual(derived.get("legacy-esb").alternatives, ["event-streaming"]);
  assert.deepEqual(derived.get("event-streaming").alternatives, [], "neither entry supersedes the other");
  assert.deepEqual(deriveRelationships(loadCatalog(gitSource(repo.first, repo.root))).get("legacy-esb").alternatives, []);
});

test("only patterns include technology choices, and links to unknown ids or to the entry itself are left out", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    ...technology("resilience-library", {
      "Included technology choices": "- [Legacy ESB](legacy-esb.md)",
      "Alternative to": "- [Itself](resilience-library.md)\n- [Gone](gone.md)",
    }),
  });
  const derived = deriveRelationships(catalog);
  assert.deepEqual(derived.get("legacy-esb"), { includedBy: [], alternatives: [] });
  assert.deepEqual(derived.get("resilience-library"), { includedBy: [], alternatives: [] });
  assert.equal(derived.has("gone"), false);
  assert.deepEqual([...derived.keys()].sort(), ["circuit-breaker", "legacy-esb", "resilience-library"]);
});

test("B39, B46: a domain's contact route is read only alongside its authority", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/domains/payments.md": domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
    }),
    "catalog/domains/data.md": domainMarkdown({ id: "data", name: "Data", description: "Data.", contactRoute: "#nobody" }),
  });
  const domains = domainMap(catalog);
  assert.deepEqual(domainAuthority(domains.get("payments")), {
    authority: "Payments design authority",
    contactRoute: "#payments-design-authority on Slack",
  });
  assert.deepEqual(domainAuthority(domains.get("integration")), { authority: null, contactRoute: null });
  assert.deepEqual(domainAuthority(domains.get("data")), { authority: null, contactRoute: null });
  assert.deepEqual(domainAuthority(undefined), { authority: null, contactRoute: null });
});
