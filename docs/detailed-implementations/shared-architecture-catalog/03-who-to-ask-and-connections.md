# 03 — Who to ask, and how entries connect (Tasks 21–25)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B21, B24, B38, B39, B43 and B46, and respects Q6 and Q7. It depends on
increment 2. When it is done each `SemanticIndex` record carries an entry's links both ways: the
patterns that include a technology choice, and the entries recorded as alternatives to an entry,
each with its `GuidanceStrength`. Every entry shows who to ask about it in a generated block, and
`catalog/domains/README.md` lists every `GuidanceDomain` in one file. The `build` subcommand writes
that generated text, and a new `catalog-generated-text` job fails a pull request whose generated
text is out of step. The next index published from the default branch carries the new fields; its
format version stays 1.0.0, because increment 1 already defined both fields.

Every code block that holds a whole file is introduced by a `File:` line naming its path. Write
the file with exactly that content. When a task shows a file that already exists, replace the whole
file.

### Task 21: Reverse relationships in the model

**Files:**
- Modify: `scripts/catalog/model.mjs`
- Test: `scripts/catalog/relationships.test.mjs`

**Interfaces:**

Consumes `loadCatalog`, `readableEntries` and the `links` each entry carries (Task 3). Produces the
reverse relationships that the index builder (Task 22) puts in each record, and the one reading of
a domain's authority that the index builder and the generated text (Tasks 23 and 24) share.

```js
// scripts/catalog/model.mjs (added)
/**
 * Reads a domain's authority and contact route. The contact route is reported only alongside an
 * authority, so a domain with no authority shows the gap rather than a route to nobody (B46).
 * @param {import("./types.mjs").DomainFile|undefined} domain  Undefined when no such domain exists.
 * @returns {{authority: string|null, contactRoute: string|null}} Both null when no authority is
 *   assigned yet.
 */
export function domainAuthority(domain) {}

/**
 * Derives the reverse relationships no entry file holds (B21, B38).
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, {includedBy: string[], alternatives: string[]}>} One item for each readable
 *   entry's id: includedBy holds the patterns that include it, alternatives the entries that record
 *   they are an alternative to it. Both are sorted and hold each id once. Links to ids that are not
 *   entries, and an entry's links to itself, are left out; the references rule reports them.
 */
export function deriveRelationships(catalog) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/relationships.test.mjs

```js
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
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/relationships.test.mjs`
Expected: FAIL, with a syntax error saying `./model.mjs` does not provide an export named
`deriveRelationships`.

- [ ] **Step 3: Derive the relationships and read a domain's authority**

File: scripts/catalog/model.mjs

```js
// The catalog model (C2): reads catalog content into one in-memory catalog, and derives what no
// single file holds: which patterns include each technology choice, and which entries are
// alternatives to each entry (B21, B38). Every other component reads the catalog through it.

import { basename } from "node:path";
import { parse as parseYaml } from "yaml";
import { finding } from "./findings.mjs";
import { findSection, parseDocument, parseLink } from "./markdown.mjs";
import { classifyPath, FILES } from "./paths.mjs";

/** Every GuidanceStrength value, strongest recommendation first. */
export const STRENGTHS = Object.freeze(["Preferred", "Permitted", "Discouraged", "Prohibited"]);

/** Every TechnologyCategory value. */
export const CATEGORIES = Object.freeze(["SaasApplication", "TechnicalTooling", "PlatformService", "SoftwareComponent"]);

/** The link sections an entry may hold, keyed by the name used in EntryFile.links. */
export const LINK_SECTIONS = Object.freeze({
  includedChoices: "Included technology choices",
  relatedPatterns: "Related patterns",
  alternativeTo: "Alternative to",
});

/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is Preferred or Permitted.
 */
export function isPositive(strength) {
  return strength === "Preferred" || strength === "Permitted";
}

/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is Discouraged or Prohibited.
 */
export function isNegative(strength) {
  return strength === "Discouraged" || strength === "Prohibited";
}

/**
 * Reads the ids named in an entry's link sections. The id is the link target's file name without
 * ".md". Items that do not start with a link are skipped here and reported by the references rule.
 * @param {import("./types.mjs").ParsedDocument} doc
 * @returns {{includedChoices: string[], relatedPatterns: string[], alternativeTo: string[]}}
 */
export function readLinks(doc) {
  const links = { includedChoices: [], relatedPatterns: [], alternativeTo: [] };
  for (const [key, heading] of Object.entries(LINK_SECTIONS)) {
    for (const item of findSection(doc, heading)?.items ?? []) {
      const link = parseLink(item);
      if (link) links[key].push(basename(link.target).replace(/\.md$/, ""));
    }
  }
  return links;
}

/**
 * Reads one YAML file of the catalog.
 * @param {import("./sources.mjs").ContentSource} source
 * @param {string[]} files  Every listed path.
 * @param {string} path     The file to read.
 * @param {import("./types.mjs").Finding[]} problems  Receives a finding when the file is not valid.
 * @returns {Record<string, any>|null} The parsed mapping, or null when absent or not valid.
 */
function readYamlFile(source, files, path, problems) {
  if (!files.includes(path)) return null;
  try {
    const value = parseYaml(source.read(path));
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      problems.push(finding("catalog-files", path, "file", "expected a set of key: value lines"));
      return null;
    }
    return value;
  } catch (error) {
    problems.push(finding("catalog-files", path, "file", `not valid YAML: ${String(error.message).split("\n")[0]}`));
    return null;
  }
}

/**
 * Loads the catalog from a content source.
 * @param {import("./sources.mjs").ContentSource} source  A working tree or a Git revision.
 * @returns {import("./types.mjs").Catalog} The catalog; unreadable or misplaced files are in `problems`.
 */
export function loadCatalog(source) {
  const files = source.list();
  /** @type {import("./types.mjs").EntryFile[]} */
  const entries = [];
  /** @type {import("./types.mjs").DomainFile[]} */
  const domains = [];
  /** @type {import("./types.mjs").Finding[]} */
  const problems = [];
  for (const path of files) {
    const place = classifyPath(path);
    if (place.type === "entry" || place.type === "domain") {
      const doc = parseDocument(source.read(path));
      if (doc.error) problems.push(finding("catalog-files", path, "document", doc.error));
      if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
      else domains.push({ path, id: place.id, doc });
    } else if (place.type === "unknown") {
      problems.push(
        finding(
          "catalog-files",
          path,
          "location",
          "the catalog does not read this file: entries go in catalog/patterns/ or catalog/technologies/, domains in catalog/domains/, as <id>.md",
        ),
      );
    }
  }
  const vocabulary = readYamlFile(source, files, FILES.vocabulary, problems);
  const settings = readYamlFile(source, files, FILES.settings, problems) ?? {};
  const search = readYamlFile(source, files, FILES.search, problems);
  return { entries, domains, vocabulary, settings, search, files, problems };
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").EntryFile[]} Entries whose file parsed without error.
 */
export function readableEntries(catalog) {
  return catalog.entries.filter((entry) => entry.doc.error === null);
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").DomainFile[]} Domains whose file parsed without error.
 */
export function readableDomains(catalog) {
  return catalog.domains.filter((domain) => domain.doc.error === null);
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, import("./types.mjs").EntryFile>} The first entry for each id, in path order.
 */
export function entryMap(catalog) {
  const map = new Map();
  for (const entry of catalog.entries) if (!map.has(entry.id)) map.set(entry.id, entry);
  return map;
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, import("./types.mjs").DomainFile>} The first domain for each id.
 */
export function domainMap(catalog) {
  const map = new Map();
  for (const domain of catalog.domains) if (!map.has(domain.id)) map.set(domain.id, domain);
  return map;
}

/**
 * Reads a domain's authority and contact route. The contact route is reported only alongside an
 * authority, so a domain with no authority shows the gap rather than a route to nobody (B46).
 * @param {import("./types.mjs").DomainFile|undefined} domain  Undefined when no such domain exists.
 * @returns {{authority: string|null, contactRoute: string|null}} Both null when no authority is
 *   assigned yet.
 */
export function domainAuthority(domain) {
  const frontmatter = domain?.doc.frontmatter ?? {};
  const authority = typeof frontmatter.authority === "string" && frontmatter.authority.trim() ? frontmatter.authority.trim() : null;
  const route = authority && typeof frontmatter.contactRoute === "string" ? frontmatter.contactRoute.trim() : "";
  return { authority, contactRoute: route || null };
}

/**
 * Derives the reverse relationships no entry file holds (B21, B38). An entry records only its own
 * outbound links, so a later entry that records it is an alternative to an earlier one never
 * changes the earlier entry's file.
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, {includedBy: string[], alternatives: string[]}>} One item for each readable
 *   entry's id: includedBy holds the patterns that include it, alternatives the entries that record
 *   they are an alternative to it. Both are sorted and hold each id once. Links to ids that are not
 *   entries, and an entry's links to itself, are left out; the references rule reports them.
 */
export function deriveRelationships(catalog) {
  const entries = readableEntries(catalog);
  /** @type {Map<string, {includedBy: Set<string>, alternatives: Set<string>}>} */
  const found = new Map();
  for (const entry of entries) if (!found.has(entry.id)) found.set(entry.id, { includedBy: new Set(), alternatives: new Set() });
  for (const entry of entries) {
    if (entry.kind === "ArchitecturePattern") {
      for (const id of entry.links.includedChoices) if (id !== entry.id) found.get(id)?.includedBy.add(entry.id);
    }
    for (const id of entry.links.alternativeTo) if (id !== entry.id) found.get(id)?.alternatives.add(entry.id);
  }
  const sorted = (ids) => [...ids].sort((a, b) => a.localeCompare(b));
  return new Map([...found].map(([id, { includedBy, alternatives }]) => [id, { includedBy: sorted(includedBy), alternatives: sorted(alternatives) }]));
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/relationships.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): derive which patterns include a choice and which entries are alternatives"
git push
```

### Task 22: Relationships and authorities in index records

**Files:**
- Modify: `scripts/catalog/index-builder.mjs`
- Test: `scripts/catalog/index-relationships.test.mjs`

**Interfaces:**

Consumes `deriveRelationships` and `domainAuthority` (Task 21), and `buildIndex` and `checkIndex`
(Task 9). Produces records whose `includedBy` and `alternatives` are filled, so the search in
increment 4 can name an entry's alternatives (B38). The record shape is the one 00-overview.md
gives; only the values change, so the schema and the format version are unchanged.

```js
// scripts/catalog/index-builder.mjs (changed)
/**
 * Builds the index for one CatalogRevision. Each entry record's includedBy holds the patterns that
 * include the entry, and its alternatives hold each entry recorded as an alternative to it, with
 * that entry's strength. Each domain in a record has its authority and contact route, or null for
 * both while none is assigned.
 * @param {{catalog: import("./types.mjs").Catalog, revision: string, repository: string, generatedAt?: string, embedders?: object[]}} input
 *   catalog must be loaded from that revision; embedders is [] until increment 4.
 * @returns {Promise<object>} A SemanticIndexFile as 00-overview.md describes.
 */
export async function buildIndex(input) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/index-relationships.test.mjs

```js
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
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/index-relationships.test.mjs`
Expected: FAIL: the B21, B38 and B24 tests find `includedBy` and `alternatives` empty. The B39
test passes already, because increment 1 put each domain's authority in the record; it stays as
the guard for the move to `domainAuthority`.

- [ ] **Step 3: Fill the derived fields from the model**

The private authority reader moves to the model as `domainAuthority`, so the index and the
generated text read a domain's authority the same way.

File: scripts/catalog/index-builder.mjs

```js
// The index builder (C7): builds the SemanticIndex for one CatalogRevision and checks it before
// it can be published (B12, B19, B50, Q6, ADR 0004). Each entry's record carries its links both
// ways and each of its domains with the authority and contact route (B21, B24, B38, B39, B46).

import { findSection, sectionText } from "./markdown.mjs";
import { deriveRelationships, domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
import { indexValidator } from "./schema.mjs";

/** The format version this builder writes. */
export const FORMAT_VERSION = "1.0.0";

const SUMMARY_LIMIT = 200;

/**
 * Makes a one-line summary.
 * @param {string} text  Section text, possibly several lines.
 * @returns {string} The first sentence with whitespace collapsed, cut to at most 200 characters
 *   (ending in "…" when cut).
 */
export function summarise(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  const sentence = flat.match(/^(.+?[.!?])(?:\s|$)/);
  const first = sentence ? sentence[1] : flat;
  return first.length > SUMMARY_LIMIT ? `${first.slice(0, SUMMARY_LIMIT - 1).trimEnd()}…` : first;
}

/**
 * @param {string} repository  owner/name.
 * @param {string} revision    Full commit.
 * @param {string} path        Repository-relative path.
 * @returns {string} A link to the file at that revision on GitHub.
 */
export function fileLink(repository, revision, path) {
  return `https://github.com/${repository}/blob/${revision}/${path}`;
}

/**
 * Builds the index for one CatalogRevision.
 * @param {{catalog: import("./types.mjs").Catalog, revision: string, repository: string, generatedAt?: string, embedders?: object[]}} input
 *   catalog must be loaded from that revision; embedders is [] until increment 4.
 * @returns {Promise<object>} A SemanticIndexFile as 00-overview.md describes.
 */
export async function buildIndex({ catalog, revision, repository, generatedAt = new Date().toISOString(), embedders = [] }) {
  const domains = domainMap(catalog);
  const relationships = deriveRelationships(catalog);
  const entries = [...readableEntries(catalog)].sort((a, b) => a.id.localeCompare(b.id));
  const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
  const entryRecords = entries.map((entry) => {
    const { frontmatter } = entry.doc;
    const isPattern = entry.kind === "ArchitecturePattern";
    const derived = relationships.get(entry.id) ?? { includedBy: [], alternatives: [] };
    return {
      type: "entry",
      key: `entry:${entry.id}`,
      id: entry.id,
      kind: entry.kind,
      title: frontmatter.title,
      strength: frontmatter.strength,
      summary: summarise(sectionText(entry.doc, "Description") || sectionText(entry.doc, "Reason")),
      path: entry.path,
      link: fileLink(repository, revision, entry.path),
      domains: (frontmatter.domains ?? []).map((id) => {
        const domain = domains.get(id);
        return { id, name: domain?.doc.frontmatter.name ?? id, ...domainAuthority(domain) };
      }),
      owner: typeof frontmatter.owner === "string" ? frontmatter.owner : null,
      applicability: frontmatter.applicability ?? [],
      category: frontmatter.category ?? null,
      agentConsiderations: findSection(entry.doc, "Agent considerations")?.items ?? [],
      includedChoices: isPattern ? entry.links.includedChoices : [],
      relatedPatterns: isPattern ? entry.links.relatedPatterns : [],
      alternativeTo: entry.links.alternativeTo,
      includedBy: derived.includedBy,
      alternatives: derived.alternatives.map((id) => ({ id, strength: strengths.get(id) })),
      sources: frontmatter.sources ?? [],
    };
  });
  const domainRecords = [...readableDomains(catalog)]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((domain) => {
      const { frontmatter } = domain.doc;
      return {
        type: "domain",
        key: `domain:${domain.id}`,
        id: domain.id,
        name: frontmatter.name ?? domain.id,
        description: frontmatter.description ?? "",
        ...domainAuthority(domain),
        lastConfirmed: frontmatter.lastConfirmed ? String(frontmatter.lastConfirmed) : null,
        entryCount: entries.filter((entry) => (entry.doc.frontmatter.domains ?? []).includes(domain.id)).length,
        path: domain.path,
        link: fileLink(repository, revision, domain.path),
      };
    });
  if (embedders.length > 0) throw new Error("embedders are added in increment 4");
  return {
    formatVersion: FORMAT_VERSION,
    catalogRevision: revision,
    repository,
    generatedAt,
    catalog: { name: catalog.settings.name ?? "Architecture catalog", contactRoute: catalog.settings.contactRoute ?? "" },
    records: [...entryRecords, ...domainRecords],
    vectorSets: [],
  };
}

/**
 * Checks an index before it can be published: it matches its schema (B19), and every record's
 * file exists at the index's revision (Q6).
 * @param {object} index
 * @param {{pathExists: (path: string) => boolean}} options  pathExists says whether a file exists
 *   at the index's revision.
 * @returns {string[]} One message per problem; [] when the index can be published.
 */
export function checkIndex(index, { pathExists }) {
  const problems = indexValidator()(index).map((message) => `schema: ${message}`);
  for (const record of index.records ?? []) {
    if (!pathExists(record.path)) problems.push(`record ${record.key}: ${record.path} does not exist at ${index.catalogRevision}`);
  }
  return problems;
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/index-relationships.test.mjs scripts/catalog/index-builder.test.mjs scripts/catalog/index-format.test.mjs`
Expected: PASS, 20 tests.

Run: `node scripts/catalog.mjs index --repository jamiemitchellconsultants/architecture-catalog --out dist/semantic-index.json`
Expected: `Wrote dist/semantic-index.json: 1 entry and 2 domains at revision <commit>.`, and the
circuit breaker's record in that file has `"includedBy": []` and `"alternatives": []`, because the
seed content has no links yet.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): show relationships both ways in index records"
git push
```

### Task 23: The "Who to ask" block

**Files:**
- Modify: `scripts/catalog/markdown.mjs`
- Create: `scripts/catalog/generate.mjs`
- Test: `scripts/catalog/who-to-ask.test.mjs`

**Interfaces:**

Consumes `domainAuthority` (Task 21) and `domainMap` (Task 3), the catalog's `contactRoute` from
`catalog/catalog.yml`, and the empty block markers that the seed entry (Task 7) and the templates
(Task 19) already hold. Produces the block's text, and the reading and replacing of generated blocks
that `build` (Task 25) uses.

```js
// scripts/catalog/markdown.mjs (added)
/**
 * The marker lines around a generated block. Each is an HTML comment, which GitHub does not show.
 * @param {string} name  The block's name, for example "who-to-ask".
 * @returns {{start: string, end: string}} The start and end lines.
 */
export function generatedMarkers(name) {}

/**
 * Reads the content of a generated block.
 * @param {string} text  The whole file.
 * @param {string} name  The block's name.
 * @returns {string|null} The trimmed text between the markers ("" for an empty block), or null
 *   when the file has no such block.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
export function readGeneratedBlock(text, name) {}

/**
 * Replaces the content of a generated block, leaving every other line as it is. A file with no
 * such block gets one right after its frontmatter, or at the top when it has none.
 * @param {string} text     The whole file.
 * @param {string} name     The block's name.
 * @param {string} content  The new content; "" leaves the markers with nothing between them.
 * @returns {string} The file's new text. Replacing with the same content again changes nothing.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
export function replaceGeneratedBlock(text, name, content) {}

// scripts/catalog/generate.mjs
/** The name of the generated block in each entry, between its marker lines. */
export const WHO_TO_ASK = "who-to-ask";

/**
 * Renders the content of an entry's "Who to ask" block: one line for each domain the entry names,
 * in the entry's order (B39, B46).
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").Catalog} catalog  The catalog the entry belongs to.
 * @returns {string} Markdown, starting "**Who to ask**", with no trailing newline.
 */
export function renderWhoToAsk(entry, catalog) {}
```

The block reads, for an entry in one domain with an authority and one without:

```md
<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Integration: Integration design authority, through #integration-design-authority on Slack
- Identity and access: no authority is assigned yet. Ask the catalog first: Raise an issue in the architecture-catalog repository

<!-- catalog:generated:who-to-ask:end -->
```

The blank lines inside the markers keep the comments apart from the text, so GitHub renders the
text as ordinary Markdown (Q7). The block sits before the first section, so it belongs to no
section and no validation rule reads it.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/who-to-ask.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderWhoToAsk } from "./generate.mjs";
import { parseDocument, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
import { entryMap } from "./model.mjs";
import { catalogFrom, domainMarkdown, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const PAYMENTS = domainMarkdown({
  id: "payments",
  name: "Payments",
  description: "Taking and refunding payments.",
  authority: "Payments design authority",
  contactRoute: "#payments-design-authority on Slack",
});

/**
 * Loads the minimal catalog with the circuit breaker in the given domains.
 * @param {string[]} domains
 * @returns {{catalog: import("./types.mjs").Catalog, entry: import("./types.mjs").EntryFile}}
 */
function circuitBreakerIn(domains) {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/domains/payments.md": PAYMENTS,
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains },
      POSITIVE_SECTIONS,
    ),
  });
  return { catalog, entry: entryMap(catalog).get("circuit-breaker") };
}

test("B39: an entry shows its domain, the domain's authority and the contact route", () => {
  const { catalog, entry } = circuitBreakerIn(["payments"]);
  assert.equal(
    renderWhoToAsk(entry, catalog),
    "**Who to ask**\n\n- Payments: Payments design authority, through #payments-design-authority on Slack",
  );
});

test("B46: where the domain has no authority, the entry says so and gives the catalog's own contact route", () => {
  const { catalog, entry } = circuitBreakerIn(["integration"]);
  assert.equal(
    renderWhoToAsk(entry, catalog),
    "**Who to ask**\n\n- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the catalog repository",
  );
});

test("each domain the entry names has its own line, in the entry's order, and an unknown id is named as such", () => {
  const { catalog, entry } = circuitBreakerIn(["integration", "payments", "unknown-domain"]);
  assert.deepEqual(renderWhoToAsk(entry, catalog).split("\n").slice(2), [
    "- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the catalog repository",
    "- Payments: Payments design authority, through #payments-design-authority on Slack",
    "- unknown-domain: not a guidance domain in this catalog",
  ]);
});

test("a generated block is read between its markers, and is empty or missing when it is", () => {
  const empty = entryMarkdown({ id: "x" }, { Description: "Text." });
  assert.equal(readGeneratedBlock(empty, "who-to-ask"), "");
  assert.equal(readGeneratedBlock("---\nid: x\n---\n\n## Description\n", "who-to-ask"), null);
  const filled = replaceGeneratedBlock(empty, "who-to-ask", "**Who to ask**\n\n- One line");
  assert.equal(readGeneratedBlock(filled, "who-to-ask"), "**Who to ask**\n\n- One line");
});

test("Q7: replacing a block changes only the lines between its markers, keeps them apart from the text, and is stable", () => {
  const before = entryMarkdown(
    { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
    POSITIVE_SECTIONS,
  );
  const after = replaceGeneratedBlock(before, "who-to-ask", "**Who to ask**\n\n- Integration: someone");
  assert.equal(
    after,
    before.replace(
      "<!-- catalog:generated:who-to-ask:start -->\n<!-- catalog:generated:who-to-ask:end -->",
      "<!-- catalog:generated:who-to-ask:start -->\n\n**Who to ask**\n\n- Integration: someone\n\n<!-- catalog:generated:who-to-ask:end -->",
    ),
  );
  assert.equal(replaceGeneratedBlock(after, "who-to-ask", "**Who to ask**\n\n- Integration: someone"), after);
  assert.deepEqual(parseDocument(after).frontmatter, parseDocument(before).frontmatter);
  assert.deepEqual(parseDocument(after).sections, parseDocument(before).sections);
  assert.equal(replaceGeneratedBlock(after, "who-to-ask", ""), before);
});

test("a file with no block gets one right after its frontmatter", () => {
  const before = "---\nid: x\n---\n\n## Description\n\nText.\n";
  assert.equal(
    replaceGeneratedBlock(before, "who-to-ask", "**Who to ask**"),
    "---\nid: x\n---\n\n<!-- catalog:generated:who-to-ask:start -->\n\n**Who to ask**\n\n<!-- catalog:generated:who-to-ask:end -->\n\n## Description\n\nText.\n",
  );
});

test("a block whose markers are missing, repeated or out of order is refused, naming the markers", () => {
  const start = "<!-- catalog:generated:who-to-ask:start -->";
  const end = "<!-- catalog:generated:who-to-ask:end -->";
  for (const text of [`${start}\n\n## Description\n`, `${end}\n${start}\n`, `${start}\n${end}\n${start}\n${end}\n`]) {
    assert.throws(() => replaceGeneratedBlock(text, "who-to-ask", "x"), /who-to-ask block needs one start marker line/);
    assert.throws(() => readGeneratedBlock(text, "who-to-ask"), /who-to-ask block needs one start marker line/);
  }
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/who-to-ask.test.mjs`
Expected: FAIL, with `Cannot find module` for `./generate.mjs`.

- [ ] **Step 3: Read and replace generated blocks**

File: scripts/catalog/markdown.mjs

```js
// Parses catalog Markdown documents: YAML frontmatter and level-2 sections (C2, ADR 0002), and
// reads and replaces the generated blocks between marker lines (C4).

import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

const FRONTMATTER = /^---\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const ITEM = /^[-*] /;
const LINK = /^\[([^\]]*)\]\(([^)\s]+)\)/;

/**
 * Parses YAML frontmatter and level-2 sections. Never throws: a malformed document comes back
 * with `error` set and empty frontmatter.
 * @param {string} text  The whole file.
 * @returns {import("./types.mjs").ParsedDocument}
 */
export function parseDocument(text) {
  const source = text.replace(/\r\n/g, "\n");
  let frontmatter = {};
  let body = source;
  let error = null;
  if (source.startsWith("---\n")) {
    const match = source.match(FRONTMATTER);
    if (!match) {
      error = "the frontmatter has no closing --- line";
      body = "";
    } else {
      body = source.slice(match[0].length);
      try {
        const parsed = parseYaml(match[1] ?? "");
        if (parsed === null || parsed === undefined) {
          frontmatter = {};
        } else if (typeof parsed !== "object" || Array.isArray(parsed)) {
          error = "the frontmatter is not a set of key: value lines";
        } else {
          frontmatter = parsed;
        }
      } catch (yamlError) {
        error = `the frontmatter is not valid YAML: ${String(yamlError.message).split("\n")[0]}`;
      }
    }
  }
  return { frontmatter, body, sections: parseSections(body), error };
}

/**
 * Splits a body into level-2 sections, ignoring headings inside code fences. Text before the
 * first level-2 heading belongs to no section.
 * @param {string} body
 * @returns {import("./types.mjs").Section[]}
 */
export function parseSections(body) {
  /** @type {{heading: string, lines: string[]}[]} */
  const raw = [];
  let current = null;
  let fence = null;
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const fenceMatch = line.match(FENCE);
    if (fenceMatch) {
      const char = fenceMatch[1][0];
      if (fence === null) fence = char;
      else if (char === fence) fence = null;
    } else if (fence === null && line.startsWith("## ")) {
      current = { heading: line.slice(3).trim(), lines: [] };
      raw.push(current);
      continue;
    }
    if (current) current.lines.push(line);
  }
  return raw.map(({ heading, lines }) => ({
    heading,
    text: lines.join("\n").trim(),
    items: lines.filter((line) => ITEM.test(line)).map((line) => line.slice(2).trim()),
  }));
}

/**
 * Finds a section by its exact heading.
 * @param {import("./types.mjs").ParsedDocument} doc
 * @param {string} heading  Exact heading text, for example "Agent considerations".
 * @returns {import("./types.mjs").Section|null} The first section with that heading, or null.
 */
export function findSection(doc, heading) {
  return doc.sections.find((section) => section.heading === heading) ?? null;
}

/**
 * Reads a section's text.
 * @param {import("./types.mjs").ParsedDocument} doc
 * @param {string} heading  Exact heading text.
 * @returns {string} The section's trimmed text, or "" when there is no such section.
 */
export function sectionText(doc, heading) {
  return findSection(doc, heading)?.text ?? "";
}

/**
 * Reads a Markdown link at the start of a bullet item.
 * @param {string} item  For example "[Legacy ESB](../technologies/legacy-esb.md) — replaced".
 * @returns {{text: string, target: string}|null} The link text and target, or null when the
 *   item does not start with a link.
 */
export function parseLink(item) {
  const match = item.match(LINK);
  return match ? { text: match[1], target: match[2] } : null;
}

/**
 * Writes a document as YAML frontmatter followed by its body.
 * @param {Record<string, any>} frontmatter  Written in key order.
 * @param {string} body  Written as given, after a blank line when it does not start with one.
 * @returns {string} The file's text.
 */
export function serializeDocument(frontmatter, body) {
  const yaml = stringifyYaml(frontmatter).trimEnd();
  const separator = body.startsWith("\n") ? "" : "\n";
  return `---\n${yaml}\n---\n${separator}${body}`;
}

/**
 * The marker lines around a generated block. Each is an HTML comment, which GitHub does not show.
 * @param {string} name  The block's name, for example "who-to-ask".
 * @returns {{start: string, end: string}} The start and end lines.
 */
export function generatedMarkers(name) {
  return { start: `<!-- catalog:generated:${name}:start -->`, end: `<!-- catalog:generated:${name}:end -->` };
}

/**
 * Finds a generated block's marker lines.
 * @param {string} text  The whole file.
 * @param {string} name  The block's name.
 * @returns {{lines: string[], start: number, end: number}|null} The file's lines and the line
 *   numbers (from 0) of the two markers, or null when the file has neither marker.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
function locateBlock(text, name) {
  const markers = generatedMarkers(name);
  const lines = text.split("\n");
  const at = (marker) => lines.flatMap((line, number) => (line.trim() === marker ? [number] : []));
  const starts = at(markers.start);
  const ends = at(markers.end);
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) {
    throw new Error(`the ${name} block needs one start marker line and, after it, one end marker line: ${markers.start} then ${markers.end}`);
  }
  return { lines, start: starts[0], end: ends[0] };
}

/**
 * Reads the content of a generated block.
 * @param {string} text  The whole file.
 * @param {string} name  The block's name, for example "who-to-ask".
 * @returns {string|null} The trimmed text between the markers ("" for an empty block), or null
 *   when the file has no such block.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
export function readGeneratedBlock(text, name) {
  const block = locateBlock(text, name);
  return block ? block.lines.slice(block.start + 1, block.end).join("\n").trim() : null;
}

/**
 * Replaces the content of a generated block, leaving every other line as it is. A file with no
 * such block gets one right after its frontmatter, or at the top when it has none.
 * @param {string} text     The whole file.
 * @param {string} name     The block's name, for example "who-to-ask".
 * @param {string} content  The new content; "" leaves the markers with nothing between them.
 * @returns {string} The file's new text. Replacing with the same content again changes nothing.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
export function replaceGeneratedBlock(text, name, content) {
  const markers = generatedMarkers(name);
  const inner = content.trim();
  const block = inner ? [markers.start, "", ...inner.split("\n"), "", markers.end] : [markers.start, markers.end];
  const found = locateBlock(text, name);
  if (found) return [...found.lines.slice(0, found.start), ...block, ...found.lines.slice(found.end + 1)].join("\n");
  const match = text.match(FRONTMATTER);
  const head = match ? match[0] : "";
  const rest = text.slice(head.length);
  const before = head === "" || head.endsWith("\n") ? head : `${head}\n`;
  return `${before}${head ? "\n" : ""}${block.join("\n")}\n${rest.startsWith("\n") ? "" : "\n"}${rest}`;
}
```

- [ ] **Step 4: Render the block**

File: scripts/catalog/generate.mjs

```js
// Generated sections (C4): the text derived from other files, so that it is never edited by hand.
// The "Who to ask" block in each entry shows each of its domains with the authority and contact
// route, or that none is assigned and the catalog's own contact route (B39, B46).

import { domainAuthority, domainMap } from "./model.mjs";

/** The name of the generated block in each entry, between its marker lines. */
export const WHO_TO_ASK = "who-to-ask";

/**
 * @param {unknown} value
 * @returns {string} The value as one line of text with whitespace collapsed; "" when it is not a string.
 */
function oneLine(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The catalog's own contact route, the first port of call where no domain
 *   authority is assigned yet (B46).
 */
function catalogContactRoute(catalog) {
  return oneLine(catalog.settings.contactRoute) || "catalog/catalog.yml names no contact route yet";
}

/**
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string} The domain's name, or its id when it has none.
 */
function domainName(domain) {
  return oneLine(domain.doc.frontmatter.name) || domain.id;
}

/**
 * Renders the content of an entry's "Who to ask" block: one line for each domain the entry names,
 * in the entry's order (B39, B46).
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").Catalog} catalog  The catalog the entry belongs to.
 * @returns {string} Markdown, starting "**Who to ask**", with no trailing newline.
 */
export function renderWhoToAsk(entry, catalog) {
  const domains = domainMap(catalog);
  const ids = Array.isArray(entry.doc.frontmatter.domains) ? entry.doc.frontmatter.domains : [];
  const lines = ids.map((id) => {
    const domain = domains.get(id);
    if (!domain || domain.doc.error) return `- ${id}: not a guidance domain in this catalog`;
    const { authority, contactRoute } = domainAuthority(domain);
    if (!authority) return `- ${domainName(domain)}: no authority is assigned yet. Ask the catalog first: ${catalogContactRoute(catalog)}`;
    return contactRoute ? `- ${domainName(domain)}: ${oneLine(authority)}, through ${oneLine(contactRoute)}` : `- ${domainName(domain)}: ${oneLine(authority)}`;
  });
  if (lines.length === 0) lines.push(`- This entry names no guidance domain yet. Ask the catalog first: ${catalogContactRoute(catalog)}`);
  return ["**Who to ask**", "", ...lines].join("\n");
}
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/who-to-ask.test.mjs scripts/catalog/markdown.test.mjs`
Expected: PASS, 19 tests.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): render the Who to ask block for each entry"
git push
```

### Task 24: Guidance domain directory

**Files:**
- Modify: `scripts/catalog/generate.mjs`
- Test: `scripts/catalog/domain-directory.test.mjs`

**Interfaces:**

Consumes `domainAuthority` and `readableDomains` (Tasks 21 and 3). Produces the text of
`catalog/domains/README.md`, which `build` (Task 25) writes. `classifyPath` has treated that path
as a known file since Task 3, so the catalog never reads it as a domain. The counts of entries in
domains with no authority (B47) are increment 7's.

```js
// scripts/catalog/generate.mjs (added)
/** The first line of the guidance domain directory. */
export const DIRECTORY_HEADER = "<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->";

/**
 * Renders the guidance domain directory, catalog/domains/README.md: every domain with its
 * description, authority and contact route, or that no authority is assigned yet (B43, B46).
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The file's whole text, ending in a newline.
 */
export function renderDomainDirectory(catalog) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/domain-directory.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { DIRECTORY_HEADER, renderDomainDirectory } from "./generate.mjs";
import { catalogFrom, domainMarkdown, minimalCatalogFiles } from "./test-support.mjs";

/**
 * @param {Record<string, string>} [extra]  More catalog files.
 * @returns {string} The directory for the minimal catalog with the payments domain and any extra files.
 */
function directory(extra = {}) {
  return renderDomainDirectory(
    catalogFrom({
      ...minimalCatalogFiles(),
      "catalog/domains/payments.md": domainMarkdown({
        id: "payments",
        name: "Payments",
        description: "Taking and refunding payments.",
        authority: "Payments design authority",
        contactRoute: "#payments-design-authority on Slack",
      }),
      ...extra,
    }),
  );
}

/**
 * @param {string} text
 * @returns {string[][]} The cells of each table row below the header and divider.
 */
function rows(text) {
  return text
    .split("\n")
    .filter((line) => line.startsWith("| "))
    .slice(2)
    .map((line) => line.slice(2, -2).split(/ (?<!\\)\| /));
}

test("B43: the directory lists every domain, sorted by id, with its description, authority and contact route", () => {
  assert.deepEqual(rows(directory()), [
    ["[Integration](integration.md)", "How applications exchange data and events.", "No authority assigned yet", "The catalog's contact route, below"],
    ["[Payments](payments.md)", "Taking and refunding payments.", "Payments design authority", "#payments-design-authority on Slack"],
  ]);
});

test("B43, B46: a domain with no authority says so, and the catalog's own contact route is given below the table", () => {
  const text = directory();
  assert.match(text, /\| No authority assigned yet \|/);
  assert.ok(text.endsWith("\nWhere a domain has no authority assigned yet, ask the catalog first: Raise an issue in the catalog repository.\n"));
});

test("the directory starts with the generated-file notice and its heading, and a pipe in a description keeps the table's four columns", () => {
  const text = directory({
    "catalog/domains/data.md": domainMarkdown({ id: "data", name: "Data", description: "Stores | streams\nand reports." }),
  });
  assert.deepEqual(text.split("\n").slice(0, 3), [DIRECTORY_HEADER, "", "# Guidance domains"]);
  assert.deepEqual(rows(text)[0], ["[Data](data.md)", "Stores \\| streams and reports.", "No authority assigned yet", "The catalog's contact route, below"]);
  for (const row of rows(text)) assert.equal(row.length, 4);
});

test("Q7: the directory is plain Markdown with no HTML beyond its notice, and the catalog never reads it as a domain", () => {
  const text = directory();
  assert.deepEqual(text.match(/<[^>]+>/g), [DIRECTORY_HEADER]);
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/domains/README.md": text });
  assert.deepEqual(catalog.domains.map((d) => d.id), ["integration"]);
  assert.deepEqual(catalog.problems, []);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/domain-directory.test.mjs`
Expected: FAIL, with a syntax error saying `./generate.mjs` does not provide an export named
`DIRECTORY_HEADER`.

- [ ] **Step 3: Render the directory**

File: scripts/catalog/generate.mjs

```js
// Generated sections (C4): the text derived from other files, so that it is never edited by hand.
// The "Who to ask" block in each entry shows each of its domains with the authority and contact
// route, or that none is assigned and the catalog's own contact route (B39, B46). The guidance
// domain directory lists every domain in one file (B43).

import { domainAuthority, domainMap, readableDomains } from "./model.mjs";

/** The name of the generated block in each entry, between its marker lines. */
export const WHO_TO_ASK = "who-to-ask";

/** The first line of the guidance domain directory. */
export const DIRECTORY_HEADER = "<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->";

/**
 * @param {unknown} value
 * @returns {string} The value as one line of text with whitespace collapsed; "" when it is not a string.
 */
function oneLine(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The catalog's own contact route, the first port of call where no domain
 *   authority is assigned yet (B46).
 */
function catalogContactRoute(catalog) {
  return oneLine(catalog.settings.contactRoute) || "catalog/catalog.yml names no contact route yet";
}

/**
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string} The domain's name, or its id when it has none.
 */
function domainName(domain) {
  return oneLine(domain.doc.frontmatter.name) || domain.id;
}

/**
 * Renders the content of an entry's "Who to ask" block: one line for each domain the entry names,
 * in the entry's order (B39, B46).
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").Catalog} catalog  The catalog the entry belongs to.
 * @returns {string} Markdown, starting "**Who to ask**", with no trailing newline.
 */
export function renderWhoToAsk(entry, catalog) {
  const domains = domainMap(catalog);
  const ids = Array.isArray(entry.doc.frontmatter.domains) ? entry.doc.frontmatter.domains : [];
  const lines = ids.map((id) => {
    const domain = domains.get(id);
    if (!domain || domain.doc.error) return `- ${id}: not a guidance domain in this catalog`;
    const { authority, contactRoute } = domainAuthority(domain);
    if (!authority) return `- ${domainName(domain)}: no authority is assigned yet. Ask the catalog first: ${catalogContactRoute(catalog)}`;
    return contactRoute ? `- ${domainName(domain)}: ${oneLine(authority)}, through ${oneLine(contactRoute)}` : `- ${domainName(domain)}: ${oneLine(authority)}`;
  });
  if (lines.length === 0) lines.push(`- This entry names no guidance domain yet. Ask the catalog first: ${catalogContactRoute(catalog)}`);
  return ["**Who to ask**", "", ...lines].join("\n");
}

/**
 * @param {string} text
 * @returns {string} The text made safe for one cell of a Markdown table.
 */
function cell(text) {
  return oneLine(text).replace(/\|/g, "\\|");
}

/**
 * Renders the guidance domain directory, catalog/domains/README.md: every domain with its
 * description, authority and contact route, or that no authority is assigned yet (B43, B46).
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The file's whole text, ending in a newline.
 */
export function renderDomainDirectory(catalog) {
  const rows = [...readableDomains(catalog)]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((domain) => {
      const { authority, contactRoute } = domainAuthority(domain);
      const name = `[${cell(domainName(domain))}](${domain.id}.md)`;
      const description = cell(domain.doc.frontmatter.description);
      if (!authority) return `| ${name} | ${description} | No authority assigned yet | The catalog's contact route, below |`;
      return `| ${name} | ${description} | ${cell(authority)} | ${contactRoute ? cell(contactRoute) : "None recorded"} |`;
    });
  return [
    DIRECTORY_HEADER,
    "",
    "# Guidance domains",
    "",
    "Every guidance domain in the catalog, with the authority that answers for it and how to reach them. Each domain is defined in its own file in this folder.",
    "",
    "| Domain | Description | Authority | Contact route |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
    `Where a domain has no authority assigned yet, ask the catalog first: ${catalogContactRoute(catalog)}.`,
    "",
  ].join("\n");
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/domain-directory.test.mjs scripts/catalog/who-to-ask.test.mjs`
Expected: PASS, 11 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): render the guidance domain directory"
git push
```

### Task 25: The build subcommand and the generated-text check

**Files:**
- Modify: `scripts/catalog/generate.mjs`
- Create: `scripts/catalog/commands/build.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Modify: `.github/workflows/catalog-check.yml`
- Modify: `scripts/catalog/required-checks.mjs`
- Modify: `catalog/patterns/circuit-breaker.md` (regenerated)
- Create: `catalog/domains/README.md` (generated)
- Test: `scripts/catalog/commands/build.test.mjs`
- Test: `scripts/catalog/catalog-check-workflow.test.mjs`
- Test: `scripts/catalog/required-checks.test.mjs`

**Interfaces:**

Consumes `renderWhoToAsk` and `renderDomainDirectory` (Tasks 23 and 24), `replaceGeneratedBlock`
(Task 23), `workingTreeSource` (Task 3), the subcommand pattern (Task 1), the `catalog-check`
workflow (Task 11) and `REQUIRED_CHECKS` (Task 13). Produces `build` and `build --check`, the `catalog-generated-text` job, and the
generated-text check that the local validate in increment 7 also reports (B27). The job is separate
from `catalog-validation`, so a pull request that meets every rule passes validation (B7) and
still cannot merge until its generated text is in step.

```js
// scripts/catalog/generate.mjs (added)
/**
 * Works out the text of every generated file: each readable entry with its "Who to ask" block
 * rewritten, and the guidance domain directory.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
 * @returns {Map<string, string>} Path → the text the file should have, sorted by path.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function generatedFiles(catalog, source) {}

/**
 * Lists the generated files whose text is not what the build subcommand would write.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
 * @returns {{path: string, text: string, exists: boolean}[]} Each out-of-step file with the text
 *   it should have and whether it exists now, sorted by path; [] when all are in step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function outOfStepFiles(catalog, source) {}

// scripts/catalog/commands/build.mjs
/** One line for the help text. */
export const summary = "Rewrite the generated text in entries and the domain directory, or with --check report it out of step.";

/** The command a maintainer runs to bring the generated text into step. */
export const BUILD_COMMAND = "node scripts/catalog.mjs build";

/**
 * Brings the generated text in the working tree into step with the catalog, or checks that it is.
 * @param {string[]} argv  Options: --check, which writes nothing.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the text is (now) in step; EXIT.FAILED when checking
 *   and any file is out of step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export async function run(argv, io) {}

// scripts/catalog/required-checks.mjs (changed)
/** The catalog-check jobs that must pass before a pull request can merge. */
export const REQUIRED_CHECKS = ["catalog-validation", "catalog-secret-scan", "catalog-generated-text"];
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/commands/build.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "../cli.mjs";
import { readGeneratedBlock, serializeDocument } from "../markdown.mjs";
import { captureIo, domainMarkdown, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "../test-support.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CIRCUIT_BREAKER = "catalog/patterns/circuit-breaker.md";
const LEGACY_ESB = "catalog/technologies/legacy-esb.md";
const DIRECTORY = "catalog/domains/README.md";

/**
 * Runs the catalog command in a folder.
 * @param {string} root
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function catalog(root, argv) {
  const c = captureIo({ cwd: root });
  const code = await main(argv, c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

/**
 * @param {Record<string, string|null>} [changes]  Files to add to, change in or delete from the minimal catalog.
 * @returns {string} A working tree holding the catalog.
 */
function tree(changes = {}) {
  const root = tempDir();
  writeFiles(root, { ...minimalCatalogFiles(), ...changes });
  return root;
}

/**
 * @param {string} root
 * @param {string} path
 * @returns {string}
 */
function read(root, path) {
  return readFileSync(join(root, path), "utf8");
}

test("build writes the Who to ask block into each entry and the domain directory, and lists each file it wrote", async () => {
  const root = tree();
  const first = await catalog(root, ["build"]);
  assert.equal(first.code, EXIT.OK);
  assert.equal(
    first.stdout,
    `Updated ${DIRECTORY}\nUpdated ${CIRCUIT_BREAKER}\nUpdated ${LEGACY_ESB}\nGenerated text: 3 files updated\n`,
  );
  assert.equal(
    readGeneratedBlock(read(root, CIRCUIT_BREAKER), "who-to-ask"),
    "**Who to ask**\n\n- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the catalog repository",
  );
  assert.match(read(root, DIRECTORY), /^# Guidance domains$/m);
  const again = await catalog(root, ["build"]);
  assert.equal(again.stdout, "Generated text: already in step; nothing to write\n");
});

test("build --check passes when the generated text is in step, and writes nothing", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  const before = read(root, CIRCUIT_BREAKER);
  const check = await catalog(root, ["build", "--check"]);
  assert.equal(check.code, EXIT.OK);
  assert.equal(check.stdout, "Generated text: in step with the catalog\n");
  assert.equal(read(root, CIRCUIT_BREAKER), before);
});

test("B39: when a domain gains an authority, --check fails naming each entry in it, the directory and the build command", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
      authority: "Integration design authority",
      contactRoute: "#integration-design-authority on Slack",
    }),
  });
  const before = read(root, CIRCUIT_BREAKER);
  const check = await catalog(root, ["build", "--check"]);
  assert.equal(check.code, EXIT.FAILED);
  assert.equal(
    check.stdout,
    `Generated text: 3 files out of step with the catalog\n  ${DIRECTORY}\n  ${CIRCUIT_BREAKER}\n  ${LEGACY_ESB}\nrun: node scripts/catalog.mjs build\n`,
  );
  assert.equal(read(root, CIRCUIT_BREAKER), before, "--check writes nothing");
  await catalog(root, ["build"]);
  assert.equal(
    readGeneratedBlock(read(root, CIRCUIT_BREAKER), "who-to-ask"),
    "**Who to ask**\n\n- Integration: Integration design authority, through #integration-design-authority on Slack",
  );
});

test("a block edited by hand and a missing directory are out of step", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    [CIRCUIT_BREAKER]: read(root, CIRCUIT_BREAKER).replace("no authority is assigned yet", "ask the platform team"),
    [DIRECTORY]: null,
  });
  const check = await catalog(root, ["build", "--check"]);
  assert.equal(check.code, EXIT.FAILED);
  assert.match(check.stdout, /^ {2}catalog\/domains\/README\.md \(missing\)$/m);
  assert.match(check.stdout, /^ {2}catalog\/patterns\/circuit-breaker\.md$/m);
  assert.doesNotMatch(check.stdout, /legacy-esb/);
});

test("B38: after a later entry records that it is an alternative, build changes only the later entry's file", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    "catalog/technologies/event-streaming.md": entryMarkdown(
      { id: "event-streaming", kind: "TechnologyChoice", title: "Event streaming", strength: "Preferred", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
  });
  const build = await catalog(root, ["build"]);
  assert.equal(build.stdout, "Updated catalog/technologies/event-streaming.md\nGenerated text: 1 file updated\n");
});

test("templates are left as they are, and an entry with no block gets one after its frontmatter", async () => {
  const template = "---\nid: \"<Required for every entry>\"\n---\n\n<!-- catalog:generated:who-to-ask:start -->\n<!-- catalog:generated:who-to-ask:end -->\n";
  const root = tree({
    "catalog/templates/pattern.md": template,
    [LEGACY_ESB]: serializeDocument(
      { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] },
      "\n## Reason\n\nOut of support.\n",
    ),
  });
  await catalog(root, ["build"]);
  assert.equal(read(root, "catalog/templates/pattern.md"), template);
  const text = read(root, LEGACY_ESB);
  assert.match(text, /\n---\n\n<!-- catalog:generated:who-to-ask:start -->\n\n\*\*Who to ask\*\*\n/);
  assert.ok(text.endsWith("<!-- catalog:generated:who-to-ask:end -->\n\n## Reason\n\nOut of support.\n"));
});

test("an entry whose block markers are broken stops the build, naming the file", async () => {
  const root = tree({
    [CIRCUIT_BREAKER]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ).replace("<!-- catalog:generated:who-to-ask:end -->\n", ""),
  });
  const build = await catalog(root, ["build"]);
  assert.equal(build.code, EXIT.ERROR);
  assert.match(build.stderr, /catalog\/patterns\/circuit-breaker\.md: the who-to-ask block needs one start marker line/);
  assert.equal(existsSync(join(root, DIRECTORY)), false, "nothing is written");
});

test("B43, B46: the repository's own generated text is in step, and the seed entry points to the catalog's contact route", async () => {
  const check = await catalog(ROOT, ["build", "--check"]);
  assert.equal(check.code, EXIT.OK, check.stdout);
  assert.match(
    readGeneratedBlock(read(ROOT, CIRCUIT_BREAKER), "who-to-ask"),
    /^- Integration: no authority is assigned yet\. Ask the catalog first: Raise an issue in the architecture-catalog repository$/m,
  );
  assert.match(read(ROOT, DIRECTORY), /^\| \[Identity and access\]\(identity-and-access\.md\) \|/m);
});
```

File: scripts/catalog/catalog-check-workflow.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => parse(readFileSync(`${ROOT}${path}`, "utf8"));

test("catalog-check runs on every pull request, including when its description is edited", () => {
  const workflow = read(".github/workflows/catalog-check.yml");
  assert.equal(workflow.name, "catalog-check");
  assert.deepEqual(workflow.on.pull_request.types, ["opened", "synchronize", "reopened", "edited"]);
  assert.equal(workflow.on.pull_request.paths, undefined, "a required check must run on every pull request");
});

test("catalog-check reads contents only", () => {
  assert.deepEqual(read(".github/workflows/catalog-check.yml").permissions, { contents: "read" });
});

test("each job's check name is its job id", () => {
  const { jobs } = read(".github/workflows/catalog-check.yml");
  for (const [id, job] of Object.entries(jobs)) assert.equal(job.name, id);
});

test("Q1: the validation job runs only the rules against the pull request's base, on Node.js 24, within five minutes", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  assert.equal(job["timeout-minutes"], 5);
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
  assert.equal(node.with["node-version"], 24);
  assert.ok(
    job.steps.some((s) =>
      (s.run ?? "").includes('node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}"'),
    ),
  );
});

test("Q5: the secret-scan job scans the pull request's commits with the pinned gitleaks", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-secret-scan"];
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  assert.ok(job.steps.some((s) => s.uses === "./.github/actions/install-gitleaks"));
  const scan = job.steps.find((s) => /gitleaks git/.test(s.run ?? ""));
  assert.match(scan.run, /--log-opts=.*base\.sha.*\.\..*head\.sha/);
  assert.match(scan.run, /--redact/);
});

test("the generated-text job checks the generated text on Node.js 24, separately from the validation rules", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-generated-text"];
  assert.equal(job["timeout-minutes"], 5);
  const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
  assert.equal(node.with["node-version"], 24);
  assert.ok(job.steps.some((s) => s.run === "node scripts/catalog.mjs build --check"));
  const validation = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  assert.ok(!validation.steps.some((s) => /\bbuild\b/.test(s.run ?? "")), "B7: validation passes on the rules alone");
});

test("the toolkit's own tests run on every pull request", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-toolkit-tests"];
  assert.ok(job.steps.some((s) => s.run === "npm test"));
});

test("gitleaks is installed at a pinned version and checked against its published checksums", () => {
  const action = read(".github/actions/install-gitleaks/action.yml");
  assert.match(action.inputs.version.default, /^\d+\.\d+\.\d+$/);
  const script = action.runs.steps.map((s) => s.run).join("\n");
  assert.match(script, /checksums\.txt/);
  assert.match(script, /sha256sum --check --strict/);
});
```

File: scripts/catalog/required-checks.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { EXIT, main } from "./cli.mjs";
import { makeGitHub } from "./github.mjs";
import { applyRequiredChecks, REQUIRED_CHECKS } from "./required-checks.mjs";
import { captureIo, fakeRunner } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const CHECKS = "repos/{owner}/{repo}/branches/main/protection/required_status_checks";

test("every required check is a job in catalog-check", () => {
  const { jobs } = parse(readFileSync(`${ROOT}.github/workflows/catalog-check.yml`, "utf8"));
  for (const name of REQUIRED_CHECKS) assert.ok(jobs[name], `catalog-check has a ${name} job`);
});

test("B26: missing catalog checks are added and existing checks are kept", () => {
  const { runner, calls } = fakeRunner({
    [`GET ${CHECKS}`]: { contexts: ["ai-fingerprint", "catalog-validation"], checks: [] },
    [`POST ${CHECKS}/contexts`]: (args, options) => {
      assert.deepEqual(JSON.parse(options.input), { contexts: ["catalog-secret-scan", "catalog-generated-text"] });
      return ["ai-fingerprint", "catalog-validation", "catalog-secret-scan", "catalog-generated-text"];
    },
  });
  const result = applyRequiredChecks(makeGitHub(runner), "main");
  assert.deepEqual(result, { added: ["catalog-secret-scan", "catalog-generated-text"], present: ["catalog-validation"] });
  assert.equal(calls.filter((c) => c.args[2] === "POST").length, 1);
});

test("applying twice adds nothing the second time", () => {
  const { runner, calls } = fakeRunner({
    [`GET ${CHECKS}`]: { contexts: [...REQUIRED_CHECKS], checks: [] },
  });
  assert.deepEqual(applyRequiredChecks(makeGitHub(runner), "main").added, []);
  assert.ok(!calls.some((c) => c.args[2] === "POST"));
});

test("a branch with no required status checks is reported, not changed", () => {
  const { runner } = fakeRunner({});
  assert.throws(() => applyRequiredChecks(makeGitHub(runner), "main"), /no required status checks/);
});

test("--show lists what is missing and exits 2, such as the generated-text check after increment 3", async () => {
  const { runner } = fakeRunner({ [`GET ${CHECKS}`]: { contexts: ["catalog-validation", "catalog-secret-scan"], checks: [] } });
  const c = captureIo({ runner });
  assert.equal(await main(["required-checks"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Missing on main: catalog-generated-text$/m);
});

test("--apply reports what it added", async () => {
  const { runner } = fakeRunner({
    [`GET ${CHECKS}`]: { contexts: [], checks: [{ context: "feature-gate", app_id: 15368 }] },
    [`POST ${CHECKS}/contexts`]: [],
  });
  const c = captureIo({ runner });
  assert.equal(await main(["required-checks", "--apply"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Added to main: catalog-validation, catalog-secret-scan, catalog-generated-text$/m);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/commands/build.test.mjs scripts/catalog/catalog-check-workflow.test.mjs scripts/catalog/required-checks.test.mjs`
Expected: FAIL: the build tests report `unknown subcommand "build"`, the generated-text job test
finds no `catalog-generated-text` job, and the required-checks tests find the new check neither
required nor in the workflow.

- [ ] **Step 3: Work out every generated file**

File: scripts/catalog/generate.mjs

```js
// Generated sections (C4): the text derived from other files, written by the build subcommand so
// that it is never edited by hand. The "Who to ask" block in each entry shows each of its domains
// with the authority and contact route, or that none is assigned and the catalog's own contact
// route (B39, B46). The guidance domain directory lists every domain in one file (B43).

import { replaceGeneratedBlock } from "./markdown.mjs";
import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
import { FILES } from "./paths.mjs";

/** The name of the generated block in each entry, between its marker lines. */
export const WHO_TO_ASK = "who-to-ask";

/** The first line of the guidance domain directory. */
export const DIRECTORY_HEADER = "<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->";

/**
 * @param {unknown} value
 * @returns {string} The value as one line of text with whitespace collapsed; "" when it is not a string.
 */
function oneLine(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The catalog's own contact route, the first port of call where no domain
 *   authority is assigned yet (B46).
 */
function catalogContactRoute(catalog) {
  return oneLine(catalog.settings.contactRoute) || "catalog/catalog.yml names no contact route yet";
}

/**
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string} The domain's name, or its id when it has none.
 */
function domainName(domain) {
  return oneLine(domain.doc.frontmatter.name) || domain.id;
}

/**
 * Renders the content of an entry's "Who to ask" block: one line for each domain the entry names,
 * in the entry's order (B39, B46).
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").Catalog} catalog  The catalog the entry belongs to.
 * @returns {string} Markdown, starting "**Who to ask**", with no trailing newline.
 */
export function renderWhoToAsk(entry, catalog) {
  const domains = domainMap(catalog);
  const ids = Array.isArray(entry.doc.frontmatter.domains) ? entry.doc.frontmatter.domains : [];
  const lines = ids.map((id) => {
    const domain = domains.get(id);
    if (!domain || domain.doc.error) return `- ${id}: not a guidance domain in this catalog`;
    const { authority, contactRoute } = domainAuthority(domain);
    if (!authority) return `- ${domainName(domain)}: no authority is assigned yet. Ask the catalog first: ${catalogContactRoute(catalog)}`;
    return contactRoute ? `- ${domainName(domain)}: ${oneLine(authority)}, through ${oneLine(contactRoute)}` : `- ${domainName(domain)}: ${oneLine(authority)}`;
  });
  if (lines.length === 0) lines.push(`- This entry names no guidance domain yet. Ask the catalog first: ${catalogContactRoute(catalog)}`);
  return ["**Who to ask**", "", ...lines].join("\n");
}

/**
 * @param {string} text
 * @returns {string} The text made safe for one cell of a Markdown table.
 */
function cell(text) {
  return oneLine(text).replace(/\|/g, "\\|");
}

/**
 * Renders the guidance domain directory, catalog/domains/README.md: every domain with its
 * description, authority and contact route, or that no authority is assigned yet (B43, B46).
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The file's whole text, ending in a newline.
 */
export function renderDomainDirectory(catalog) {
  const rows = [...readableDomains(catalog)]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((domain) => {
      const { authority, contactRoute } = domainAuthority(domain);
      const name = `[${cell(domainName(domain))}](${domain.id}.md)`;
      const description = cell(domain.doc.frontmatter.description);
      if (!authority) return `| ${name} | ${description} | No authority assigned yet | The catalog's contact route, below |`;
      return `| ${name} | ${description} | ${cell(authority)} | ${contactRoute ? cell(contactRoute) : "None recorded"} |`;
    });
  return [
    DIRECTORY_HEADER,
    "",
    "# Guidance domains",
    "",
    "Every guidance domain in the catalog, with the authority that answers for it and how to reach them. Each domain is defined in its own file in this folder.",
    "",
    "| Domain | Description | Authority | Contact route |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
    `Where a domain has no authority assigned yet, ask the catalog first: ${catalogContactRoute(catalog)}.`,
    "",
  ].join("\n");
}

/**
 * Works out the text of every generated file: each readable entry with its "Who to ask" block
 * rewritten, and the guidance domain directory.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
 * @returns {Map<string, string>} Path → the text the file should have, sorted by path.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function generatedFiles(catalog, source) {
  const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
  for (const entry of readableEntries(catalog)) {
    try {
      files.set(entry.path, replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog)));
    } catch (error) {
      throw new Error(`${entry.path}: ${error.message}`);
    }
  }
  return new Map([...files].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Lists the generated files whose text is not what the build subcommand would write.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
 * @returns {{path: string, text: string, exists: boolean}[]} Each out-of-step file with the text
 *   it should have and whether it exists now, sorted by path; [] when all are in step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function outOfStepFiles(catalog, source) {
  const result = [];
  for (const [path, text] of generatedFiles(catalog, source)) {
    const exists = catalog.files.includes(path);
    if (!exists || source.read(path) !== text) result.push({ path, text, exists });
  }
  return result;
}
```

- [ ] **Step 4: Add the build subcommand**

File: scripts/catalog/commands/build.mjs

```js
// build: rewrites the generated text, the "Who to ask" block in each entry and the guidance domain
// directory (C4). With --check it changes nothing and fails when any of it is out of step; the
// catalog-generated-text job runs it on every pull request.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EXIT, parseOptions } from "../cli.mjs";
import { outOfStepFiles } from "../generate.mjs";
import { loadCatalog } from "../model.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Rewrite the generated text in entries and the domain directory, or with --check report it out of step.";

/** The command a maintainer runs to bring the generated text into step. */
export const BUILD_COMMAND = "node scripts/catalog.mjs build";

/**
 * @param {number} count
 * @returns {string} "1 file" or "<count> files".
 */
function files(count) {
  return count === 1 ? "1 file" : `${count} files`;
}

/**
 * Brings the generated text in the working tree into step with the catalog, or checks that it is.
 * @param {string[]} argv  Options: --check, which writes nothing.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the text is (now) in step; EXIT.FAILED when checking
 *   and any file is out of step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, { check: { type: "boolean", default: false } });
  const source = workingTreeSource(io.cwd);
  const stale = outOfStepFiles(loadCatalog(source), source);
  if (values.check) {
    if (stale.length === 0) {
      io.stdout("Generated text: in step with the catalog\n");
      return EXIT.OK;
    }
    const lines = stale.map(({ path, exists }) => `  ${path}${exists ? "" : " (missing)"}`);
    io.stdout(`Generated text: ${files(stale.length)} out of step with the catalog\n${lines.join("\n")}\nrun: ${BUILD_COMMAND}\n`);
    return EXIT.FAILED;
  }
  for (const { path, text } of stale) {
    mkdirSync(dirname(join(io.cwd, path)), { recursive: true });
    writeFileSync(join(io.cwd, path), text);
    io.stdout(`Updated ${path}\n`);
  }
  io.stdout(stale.length === 0 ? "Generated text: already in step; nothing to write\n" : `Generated text: ${files(stale.length)} updated\n`);
  return EXIT.OK;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  index: () => import("./index.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Run the check on every pull request and make it required**

File: .github/workflows/catalog-check.yml

```yaml
# The catalog's pull request check (C13). catalog-validation, catalog-secret-scan and
# catalog-generated-text are required checks; with code-owner review a pull request cannot merge
# without them (B26). They run on every pull request, with no path filter, because a required
# check that does not run blocks the merge.

name: catalog-check

on:
  pull_request:
    types: [opened, synchronize, reopened, edited]

permissions:
  contents: read

jobs:
  catalog-validation:
    name: catalog-validation
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Validate the catalog against the pull request's base
        run: node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}"

  catalog-secret-scan:
    name: catalog-secret-scan
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: ./.github/actions/install-gitleaks
      - name: Scan the pull request's commits for secrets
        run: gitleaks git --redact --no-banner --log-opts="${{ github.event.pull_request.base.sha }}..${{ github.event.pull_request.head.sha }}" .

  catalog-generated-text:
    name: catalog-generated-text
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Check the generated text is in step with the catalog
        run: node scripts/catalog.mjs build --check

  catalog-toolkit-tests:
    name: catalog-toolkit-tests
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm test
```

File: scripts/catalog/required-checks.mjs

```js
// Makes the catalog's pull request jobs required checks on the default branch (B26). Run once by
// the repository owner, who has admin rights, after the increment that adds a required job merges.

/** The catalog-check jobs that must pass before a pull request can merge. */
export const REQUIRED_CHECKS = ["catalog-validation", "catalog-secret-scan", "catalog-generated-text"];

/**
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} branch
 * @returns {string[]|null} Every check name the branch requires, or null when it requires none.
 */
export function requiredChecksOn(github, branch) {
  try {
    const checks = github.json(`repos/{owner}/{repo}/branches/${branch}/protection/required_status_checks`);
    return [...new Set([...(checks.contexts ?? []), ...(checks.checks ?? []).map((check) => check.context)])];
  } catch (error) {
    if (error.httpStatus === 404) return null;
    throw error;
  }
}

/**
 * Adds every missing REQUIRED_CHECKS name to the branch's required checks, keeping the others.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} branch
 * @returns {{added: string[], present: string[]}} The names added and those already required.
 * @throws {Error} When the branch has no required status checks to add to; turning them on is a
 *   branch protection setting for the repository owner.
 */
export function applyRequiredChecks(github, branch) {
  const current = requiredChecksOn(github, branch);
  if (current === null) {
    throw new Error(`${branch} has no required status checks; turn them on in its branch protection settings first`);
  }
  const present = REQUIRED_CHECKS.filter((name) => current.includes(name));
  const added = REQUIRED_CHECKS.filter((name) => !current.includes(name));
  if (added.length > 0) {
    github.json(`repos/{owner}/{repo}/branches/${branch}/protection/required_status_checks/contexts`, {
      method: "POST",
      body: { contexts: added },
    });
  }
  return { added, present };
}
```

- [ ] **Step 6: Regenerate the seed content**

Run: `node scripts/catalog.mjs build --check`
Expected: exit code 2, listing `catalog/domains/README.md (missing)` and
`catalog/patterns/circuit-breaker.md`, then `run: node scripts/catalog.mjs build`.

Run: `node scripts/catalog.mjs build`
Expected:

```
Updated catalog/domains/README.md
Updated catalog/patterns/circuit-breaker.md
Generated text: 2 files updated
```

The two files then read exactly as follows. The templates are not entries, so they keep their
empty blocks.

File: catalog/patterns/circuit-breaker.md

```md
---
id: circuit-breaker
kind: ArchitecturePattern
title: Circuit breaker
strength: Preferred
domains:
  - integration
sources:
  - title: Circuit Breaker pattern, Azure Architecture Center
    url: https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
  - title: CircuitBreaker, Martin Fowler
    url: https://martinfowler.com/bliki/CircuitBreaker.html
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the architecture-catalog repository

<!-- catalog:generated:who-to-ask:end -->

## Description

A circuit breaker stops an application calling a remote service that keeps failing or timing out. After a set number of failures the breaker opens and calls fail at once, so one slow or broken downstream service cannot tie up threads and connections and take the whole application down. After a pause the breaker lets a trial call through, and closes again once the service has recovered.

## Agent considerations

- Wrap every synchronous call to a remote dependency, such as HTTP, gRPC or a database over the network, in a circuit breaker whose timeout is shorter than the caller's own.
- Give each dependency its own breaker; never share one breaker across unrelated services.
- While the breaker is open, return a defined fallback or a clear error, and log each change of state.
- Expose each breaker's state as a metric so that operations can alert when a breaker opens.

## When to use

- Calls to remote services that can fail or slow down independently of the caller.

## When not to use

- Calls to in-process components or local resources.
- As a substitute for handling the business consequences of a failed call.

## Trade-offs

- Adds a state machine and its tuning, such as failure thresholds and timeouts, for each dependency.
- A breaker that opens too readily rejects calls that would have succeeded.
```

File: catalog/domains/README.md

```md
<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->

# Guidance domains

Every guidance domain in the catalog, with the authority that answers for it and how to reach them. Each domain is defined in its own file in this folder.

| Domain | Description | Authority | Contact route |
| --- | --- | --- | --- |
| [Identity and access](identity-and-access.md) | How people and services sign in and what they may do, including identity providers, single sign-on, tokens and authorisation. | No authority assigned yet | The catalog's contact route, below |
| [Integration](integration.md) | How applications exchange data and events with each other and with partners, including APIs, messaging and resilience between services. | No authority assigned yet | The catalog's contact route, below |

Where a domain has no authority assigned yet, ask the catalog first: Raise an issue in the architecture-catalog repository.
```

- [ ] **Step 7: Run the tests and see them pass**

Run: `node --test scripts/catalog/commands/build.test.mjs scripts/catalog/catalog-check-workflow.test.mjs scripts/catalog/required-checks.test.mjs`
Expected: PASS, 22 tests.

Run: `node scripts/catalog.mjs build --check && node scripts/catalog.mjs validate`
Expected: `Generated text: in step with the catalog`, then `Validation rules: 0 errors, 0 warnings`,
exit code 0.

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, including the Q7 test in `catalog-content.test.mjs`, which allows no
HTML in the seed entry beyond the generated-block markers, and the ontology check passes.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the build subcommand and the generated-text check"
git push
```

## End of increment 3

When Task 25 is pushed and CI is green on the branch:

1. Check that the build pull request from `feature/shared-architecture-catalog/dev-build` is still
   open as a draft, and that its new `catalog-generated-text` check passes.
2. Post the increment handoff on issue #1 with
   `node scripts/feature.mjs handoff --feature 1 --body-file <file>`, saying: increment 3 is done
   (B21, B24, B38, B39, B43, B46); every entry now shows who to ask, `catalog/domains/README.md`
   lists the guidance domains, and maintainers run `node scripts/catalog.mjs build` after changing
   an entry's domains or a domain's file; the next increment is
   [04 — Search by meaning](04-search-by-meaning.md); and, once this work is merged, the
   repository owner runs `node scripts/catalog.mjs required-checks --apply` again from a clone with
   their own `gh` sign-in, to make `catalog-generated-text` a required check.
3. Stop. Pencils down.
