import { test } from "node:test";
import assert from "node:assert/strict";
import { pathExistsAt } from "./git.mjs";
import { buildIndex, checkIndex } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { gitSource } from "./sources.mjs";
import { domainMarkdown, entryMarkdown, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CIRCUIT_BREAKER = "catalog/patterns/circuit-breaker.md";

/**
 * Builds the index at a commit and checks it as publication does.
 * @param {ReturnType<typeof gitRepoWith>} repo
 * @param {string} revision
 * @returns {Promise<{index: object, record: (id: string) => object}>}
 */
async function indexAt(repo, revision) {
  const index = await buildIndex({
    catalog: loadCatalog(gitSource(revision, repo.root)),
    revision,
    repository: REPOSITORY,
    generatedAt: "2026-12-05T10:00:00.000Z",
  });
  assert.deepEqual(checkIndex(index, { pathExists: (path) => pathExistsAt(revision, path, repo.root) }), []);
  return { index, record: (id) => index.records.find((r) => r.key === `entry:${id}`) };
}

/**
 * @param {string} id
 * @param {string} strength
 * @param {Record<string, string>} sections
 * @returns {string}
 */
function patternText(id, strength, sections) {
  return entryMarkdown({ id, kind: "ArchitecturePattern", title: id, strength, domains: ["integration"] }, sections);
}

test("B21: a pattern's record lists what it includes and relates to, and each included choice lists every pattern that includes it", async () => {
  const library = "- [Resilience library](../technologies/resilience-library.md)";
  const repo = gitRepoWith({
    ...minimalCatalogFiles(),
    "catalog/technologies/resilience-library.md": entryMarkdown(
      { id: "resilience-library", kind: "TechnologyChoice", title: "Resilience library", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
    [CIRCUIT_BREAKER]: patternText("circuit-breaker", "Preferred", {
      ...POSITIVE_SECTIONS,
      "Included technology choices": library,
      "Related patterns": "- [Retry with backoff](retry-with-backoff.md)",
    }),
    "catalog/patterns/retry-with-backoff.md": patternText("retry-with-backoff", "Preferred", {
      ...POSITIVE_SECTIONS,
      "Included technology choices": library,
    }),
  });
  const { record } = await indexAt(repo, repo.first);
  assert.deepEqual(record("circuit-breaker").includedChoices, ["resilience-library"]);
  assert.deepEqual(record("circuit-breaker").relatedPatterns, ["retry-with-backoff"]);
  assert.deepEqual(record("resilience-library").includedBy, ["circuit-breaker", "retry-with-backoff"]);
  assert.deepEqual(record("retry-with-backoff").includedBy, []);
});

test("B38: the later entry's record names the earlier one, and the earlier one's record lists it with its strength", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const later = repo.commit({
    "catalog/technologies/event-streaming.md": entryMarkdown(
      { id: "event-streaming", kind: "TechnologyChoice", title: "Event streaming", strength: "Preferred", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
  });
  assert.equal(repo.run("diff", "--name-only", repo.first, later), "catalog/technologies/event-streaming.md");
  const { record } = await indexAt(repo, later);
  assert.deepEqual(record("legacy-esb").alternatives, [{ id: "event-streaming", strength: "Preferred" }]);
  assert.equal(record("legacy-esb").strength, "Prohibited");
  assert.deepEqual(record("legacy-esb").alternativeTo, []);
  assert.deepEqual(record("event-streaming").alternativeTo, ["legacy-esb"]);
  assert.deepEqual(record("event-streaming").alternatives, [], "neither entry supersedes the other");
});

test("B24: an entry changed from Preferred to Discouraged shows its new strength and its alternatives, and its history keeps the old one", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const later = repo.commit(
    {
      [CIRCUIT_BREAKER]: patternText("circuit-breaker", "Discouraged", {
        Reason: "Service mesh resilience now gives every service a breaker without code.",
      }),
      "catalog/patterns/service-mesh-resilience.md": patternText("service-mesh-resilience", "Preferred", {
        ...POSITIVE_SECTIONS,
        "Alternative to": "- [Circuit breaker](circuit-breaker.md)",
      }),
    },
    "withdraw the circuit breaker in favour of service mesh resilience",
  );
  assert.equal((await indexAt(repo, repo.first)).record("circuit-breaker").strength, "Preferred");
  const { record } = await indexAt(repo, later);
  assert.equal(record("circuit-breaker").strength, "Discouraged");
  assert.deepEqual(record("circuit-breaker").alternatives, [{ id: "service-mesh-resilience", strength: "Preferred" }]);
  const history = repo.run("log", "-p", "main", "--", CIRCUIT_BREAKER);
  assert.match(history, /^-strength: Preferred$/m);
  assert.match(history, /^\+strength: Discouraged$/m);
});

test("B39, B46: each domain in an entry's record has its authority and contact route, or null for both while none is assigned", async () => {
  const repo = gitRepoWith({
    ...minimalCatalogFiles(),
    "catalog/domains/payments.md": domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
    }),
    [CIRCUIT_BREAKER]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["payments", "integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  const { record } = await indexAt(repo, repo.first);
  assert.deepEqual(record("circuit-breaker").domains, [
    { id: "payments", name: "Payments", authority: "Payments design authority", contactRoute: "#payments-design-authority on Slack" },
    { id: "integration", name: "Integration", authority: null, contactRoute: null },
  ]);
});
