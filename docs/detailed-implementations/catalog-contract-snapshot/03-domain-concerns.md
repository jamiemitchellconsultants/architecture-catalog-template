# 03 — Concerns from guidance domains (Tasks 14–16)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B12, B13 and B14, and respects Q1 and Q4. It depends on increment 1 (the
index already carries each domain's `concerns`, read by `domainConcerns`) and increment 2. When it
is done and merged, each `GuidanceDomain` may list the `CatalogConcern` values its entries answer,
validation refuses any other value, every `CatalogEntry` in the `CatalogSnapshot` inherits the
concerns of all its domains, and the two existing domains are seeded. The contract check's
"concerns is missing" warnings stop for every entry whose domains list concerns. No entry gains a
field (B11).

For Q1, concerns are taken in domain order, each once, so the order is fixed by the files. For Q4,
every concern in the snapshot is a value a domain record in the index holds.

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 14: Domain concerns are validated

**Files:**
- Modify: `scripts/catalog/rules/domains.mjs`
- Test: `scripts/catalog/rules/domain-concerns.test.mjs`

**Interfaces:**

Consumes `CATALOG_CONCERNS` (Task 2). Produces a check inside the existing `domains` rule (B12):
for a domain whose frontmatter gives `concerns`, one error per problem, on item `concerns`:

- not a list: `expected a list of CatalogConcern values, one of <the twelve, comma-separated>; found <value>`
- a value off the list: `expected each concern to be one of <the twelve, comma-separated>; found <value>`
- a value given twice: `lists "<value>" more than once`

An absent `concerns` is valid.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/rules/domain-concerns.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG_CONCERNS } from "../contract.mjs";
import { catalogFrom, domainMarkdown, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";

const PATH = "catalog/domains/identity-and-access.md";
const ALLOWED = CATALOG_CONCERNS.join(", ");

/**
 * @param {unknown} concerns  The concerns field, or undefined to leave it out.
 * @returns {import("../types.mjs").Finding[]} The concerns findings for identity-and-access.
 */
function concernFindings(concerns) {
  const frontmatter = { id: "identity-and-access", name: "Identity and access", description: "Sign-in and authorisation." };
  if (concerns !== undefined) frontmatter.concerns = concerns;
  const head = catalogFrom({ ...minimalCatalogFiles(), [PATH]: domainMarkdown(frontmatter) });
  return validateCatalog({ head }).errors.filter((f) => f.item === "concerns");
}

test("B12: a domain listing CatalogConcern values passes", () => {
  assert.deepEqual(concernFindings(["identity", "access"]), []);
});

test("B12: a domain with no concerns listed is valid", () => {
  assert.deepEqual(concernFindings(undefined), []);
  assert.deepEqual(concernFindings([]), []);
});

test("B12: a concern that is not a CatalogConcern value fails, naming the file, the field and the allowed values", () => {
  assert.deepEqual(concernFindings(["identity", "auth"]), [
    { severity: "error", rule: "domains", file: PATH, item: "concerns", message: `expected each concern to be one of ${ALLOWED}; found "auth"` },
  ]);
});

test("concerns that are not a list fail", () => {
  const [found] = concernFindings("identity");
  assert.equal(found.message, `expected a list of CatalogConcern values, one of ${ALLOWED}; found "identity"`);
});

test("a concern listed twice fails, since the index and the contract hold each once", () => {
  const [found] = concernFindings(["access", "access"]);
  assert.equal(found.message, 'lists "access" more than once');
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/rules/domain-concerns.test.mjs`
Expected: FAIL: "auth" is not reported.

- [ ] **Step 3: Add the check to the domains rule**

In `scripts/catalog/rules/domains.mjs`:

Replace the header comment's first line
```js
// Guidance domains (B45): each GuidanceDomain is well formed, may have no authority yet, and
```
with
```js
// Guidance domains (B45, B12): each GuidanceDomain is well formed, lists only CatalogConcern
// values among its concerns, may have no authority yet, and
```

Add `import { CATALOG_CONCERNS } from "../contract.mjs";` to the imports.

Add after the `isDate` function:
```js
/**
 * B12: checks a domain's concerns list against the CatalogConcern values.
 * @param {unknown} concerns  The domain's concerns field.
 * @param {(item: string, message: string) => void} add  Records one finding.
 * @returns {void}
 */
function checkConcerns(concerns, add) {
  if (!isGiven(concerns)) return;
  const allowed = CATALOG_CONCERNS.join(", ");
  if (!Array.isArray(concerns)) {
    add("concerns", `expected a list of CatalogConcern values, one of ${allowed}; found ${describeValue(concerns)}`);
    return;
  }
  const seen = new Set();
  for (const concern of concerns) {
    if (!CATALOG_CONCERNS.includes(concern)) add("concerns", `expected each concern to be one of ${allowed}; found ${describeValue(concern)}`);
    else if (seen.has(concern)) add("concerns", `lists ${describeValue(concern)} more than once`);
    seen.add(concern);
  }
}
```

In `check`, replace
```js
      const { name, description, authority, contactRoute, lastConfirmed } = domain.doc.frontmatter;
```
with
```js
      const { name, description, authority, contactRoute, lastConfirmed, concerns } = domain.doc.frontmatter;
```
and replace
```js
      if (isGiven(lastConfirmed) && !isDate(lastConfirmed)) {
```
with
```js
      checkConcerns(concerns, add);
      if (isGiven(lastConfirmed) && !isDate(lastConfirmed)) {
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/rules/domain-concerns.test.mjs scripts/catalog/rules/domains.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): guidance domains list their concerns"
git push
```

### Task 15: Entries inherit concerns

**Files:**
- Modify: `scripts/catalog/snapshot.mjs`
- Modify: `scripts/catalog/snapshot.test.mjs`

**Interfaces:**

Consumes each domain record's `concerns` (Task 3) through `SnapshotContext.domains` (Task 4).
Produces `concerns` on each snapshot entry (B13): every concern of each of the entry's domains,
taken in the entry's domain order, each once; no field when there are none.

- [ ] **Step 1: Write the failing tests**

Append to `scripts/catalog/snapshot.test.mjs`:

```js
/**
 * @returns {Record<string, string>} The search catalog with concerns on both domains, and an entry
 *   in identity-and-access then integration.
 */
function withConcerns() {
  const files = withAwsBatch();
  files["catalog/domains/identity-and-access.md"] = domainMarkdown({
    id: "identity-and-access",
    name: "Identity and access",
    description: "Identity providers, single sign-on and authorisation.",
    authority: "Identity design authority",
    contactRoute: "#identity-design-authority on Slack",
    concerns: ["identity", "access"],
  });
  files["catalog/domains/integration.md"] = domainMarkdown({
    id: "integration",
    name: "Integration",
    description: "How applications exchange data and events.",
    concerns: ["integration", "access"],
  });
  files["catalog/patterns/token-exchange.md"] = entryMarkdown(
    { id: "token-exchange", kind: "ArchitecturePattern", title: "Token exchange", strength: "Permitted", domains: ["identity-and-access", "integration"] },
    { Description: "Swaps one token for another at a trust boundary.", "Agent considerations": "- Exchange at the edge." },
  );
  return files;
}

test("B13: an entry inherits every concern of each of its domains, in domain order, each once", async () => {
  const index = await indexOf(withConcerns());
  assert.deepEqual(index.records.find((r) => r.key === "domain:identity-and-access").concerns, ["identity", "access"], "the fixture's concerns reached the index");
  const snapshot = buildSnapshot(index);
  assert.deepEqual(snapshot.entries.find((e) => e.id === "token-exchange").concerns, ["identity", "access", "integration"]);
  assert.deepEqual(snapshot.entries.find((e) => e.id === "circuit-breaker").concerns, ["integration", "access"]);
});

test("B13: an entry whose domains list no concerns has no concerns field", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  for (const entry of snapshot.entries) assert.ok(!Object.hasOwn(entry, "concerns"), entry.id);
});

test("Q4, Q1: concerns leak nothing and keep the field order", async () => {
  const index = await indexOf(withConcerns(), { embedders: [fakeEmbedder()] });
  const snapshot = buildSnapshot(index);
  assertNothingLeaks(index, snapshot);
  for (const entry of snapshot.entries) {
    const keys = Object.keys(entry);
    assert.deepEqual(keys, CONTRACT_ENTRY_FIELDS.filter((field) => keys.includes(field)));
  }
});
```

Add `domainMarkdown` to the import from `./test-support.mjs` at the top of the file.

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: the first B13 test FAILS: entries have no `concerns`.

- [ ] **Step 3: Map the concerns**

In `scripts/catalog/snapshot.mjs`, add before `snapshotEntry`:

```js
/**
 * B13: the concerns an entry inherits from its domains.
 * @param {object} record  An entry record.
 * @param {SnapshotContext} context
 * @returns {string[]} Every concern of each of the entry's domains, in domain order, each once.
 */
function inheritedConcerns(record, context) {
  const concerns = [];
  for (const { id } of record.domains ?? []) {
    for (const concern of context.domains.get(id)?.concerns ?? []) if (!concerns.includes(concern)) concerns.push(concern);
  }
  return concerns;
}
```

and replace the whole `snapshotEntry` function body with:

```js
export function snapshotEntry(record, context) {
  const concerns = inheritedConcerns(record, context);
  return {
    id: record.id,
    title: record.title,
    summary: record.summary,
    kind: KINDS[record.kind],
    strength: String(record.strength).toLowerCase(),
    link: record.link,
    applicability: (record.applicability ?? []).map(({ dimension, value }) => `${dimension}:${value}`),
    ...(concerns.length > 0 ? { concerns } : {}),
  };
}
```

Keep its doc comment as it is.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): snapshot entries inherit their domains' concerns"
git push
```

### Task 16: Seed the two domains

**Files:**
- Modify: `catalog/domains/identity-and-access.md`
- Modify: `catalog/domains/integration.md`
- Modify: `scripts/catalog/catalog-content.test.mjs`

**Interfaces:**

Consumes the domains rule (Task 14). Produces catalog content only (C1, B14).

- [ ] **Step 1: Write the failing test**

Append to `scripts/catalog/catalog-content.test.mjs`:

```js
test("B14: the two seed domains list the concerns their entries answer", () => {
  const catalog = loadCatalog(workingTreeSource(ROOT));
  const concerns = (id) => catalog.domains.find((d) => d.id === id).doc.frontmatter.concerns;
  assert.deepEqual(concerns("identity-and-access"), ["identity", "access"]);
  assert.deepEqual(concerns("integration"), ["integration"]);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/catalog-content.test.mjs`
Expected: FAIL: the domains list no concerns.

- [ ] **Step 3: Seed the content**

File: catalog/domains/identity-and-access.md

```md
---
id: identity-and-access
name: Identity and access
description: How people and services sign in and what they may do, including identity providers, single sign-on, tokens and authorisation.
concerns:
  - identity
  - access
---
```

File: catalog/domains/integration.md

```md
---
id: integration
name: Integration
description: How applications exchange data and events with each other and with partners, including APIs, messaging and resilience between services.
concerns:
  - integration
---
```

- [ ] **Step 4: Run the tests and check the generated text**

Run: `node --test scripts/catalog/catalog-content.test.mjs`
Expected: PASS, including "the repository's own catalog validates".

Run: `node scripts/catalog.mjs build --check`
Expected: in step. The domain directory does not show concerns, so nothing is rebuilt.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "content(catalog): seed the domains' concerns"
git push
```

- [ ] **Step 7: Open the increment's pull request and hand off**

Open the pull request with the Narrative sections and the AI-Fingerprint footer. The pull request
changes catalog content, so catalog-validation's contract check shows that the
`circuit-breaker` entry no longer gets a "concerns is missing" warning. When CI is green, post the
handoff on issue #54: increment 3 done (B12, B13, B14); next increment 4,
[04-rest-of-each-entry.md](04-rest-of-each-entry.md). Then stop.
