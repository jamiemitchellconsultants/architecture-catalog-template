# 04 — The rest of each entry (Tasks 17–18)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B18, B19 and B20, and respects Q1 and Q4. It depends on increment 3. When
it is done and merged, each entry in the `CatalogSnapshot` names its owning domain, carries its
alternatives, agent considerations and sources as its `SemanticIndex` record gives them, leaves out
any of them that is empty, and carries no `status`, `sunset` or relationship field. The snapshot
is then complete: the contract check warns only where the catalog itself has a gap, such as a
`Prohibited` entry with no recorded alternative.

For Q1, the fields keep the order the overview fixes. For Q4, every value comes from the record or
its first domain record, and the one fallback, the catalog's contact route, is in the index's
catalog block. B18's case of a domain that has an authority but no contact route is not tested:
the owner decided to ignore it, and validation already refuses such a domain.

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 17: The owning domain

**Files:**
- Modify: `scripts/catalog/snapshot.mjs`
- Modify: `scripts/catalog/snapshot.test.mjs`

**Interfaces:**

Consumes each entry record's `domains` (id, name, authority, contactRoute) and
`SnapshotContext.contact` (Task 4). Produces `domain` on each snapshot entry (B18, U10, U11):

```js
/**
 * B18: the owning domain, the first the entry lists.
 * @param {object} record  An entry record.
 * @param {SnapshotContext} context
 * @returns {{name: string, authority?: string, contact?: string}|null} name; authority when one is
 *   assigned; contact as the domain's contact route, or the catalog's when the domain has no
 *   authority, left out when that is empty too. Null when the entry has no domain.
 */
function owningDomain(record, context) {}
```

- [ ] **Step 1: Write the failing tests**

Append to `scripts/catalog/snapshot.test.mjs`:

```js
test("B18: the owning domain is the first listed, with its authority and contact route", async () => {
  const snapshot = buildSnapshot(await indexOf(withConcerns()));
  assert.equal(
    JSON.stringify(snapshot.entries.find((e) => e.id === "token-exchange").domain),
    JSON.stringify({ name: "Identity and access", authority: "Identity design authority", contact: "#identity-design-authority on Slack" }),
  );
});

test("B18, U11: a first domain with no authority yet has its name, no authority, and the catalog's contact route", async () => {
  const snapshot = buildSnapshot(await indexOf(withAwsBatch()));
  assert.equal(JSON.stringify(snapshot.entries.find((e) => e.id === "circuit-breaker").domain), JSON.stringify({ name: "Integration", contact: "Raise an issue in the catalog repository" }));
});

test("B18: with no contact route anywhere, the domain has its name only", async () => {
  const files = { ...withAwsBatch(), "catalog/catalog.yml": "name: Architecture catalog\n" };
  const snapshot = buildSnapshot(await indexOf(files));
  assert.deepEqual(snapshot.entries.find((e) => e.id === "circuit-breaker").domain, { name: "Integration" });
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: the three B18 tests FAIL: entries have no `domain`.

- [ ] **Step 3: Map the owning domain**

In `scripts/catalog/snapshot.mjs`, add after `inheritedConcerns`:

```js
/**
 * B18: the owning domain, the first the entry lists.
 * @param {object} record  An entry record.
 * @param {SnapshotContext} context
 * @returns {{name: string, authority?: string, contact?: string}|null} name; authority when one is
 *   assigned; contact as the domain's contact route, or the catalog's when the domain has no
 *   authority, left out when that is empty too. Null when the entry has no domain.
 */
function owningDomain(record, context) {
  const first = (record.domains ?? [])[0];
  if (!first) return null;
  const contact = first.contactRoute || context.contact;
  return {
    name: first.name,
    ...(first.authority ? { authority: first.authority } : {}),
    ...(contact ? { contact } : {}),
  };
}
```

and replace the whole `snapshotEntry` function body with:

```js
export function snapshotEntry(record, context) {
  const concerns = inheritedConcerns(record, context);
  const domain = owningDomain(record, context);
  return {
    id: record.id,
    title: record.title,
    summary: record.summary,
    kind: KINDS[record.kind],
    strength: String(record.strength).toLowerCase(),
    link: record.link,
    applicability: (record.applicability ?? []).map(({ dimension, value }) => `${dimension}:${value}`),
    ...(concerns.length > 0 ? { concerns } : {}),
    ...(domain ? { domain } : {}),
  };
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: PASS, the Q4 and field-order tests included.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): snapshot entries name their owning domain"
git push
```

### Task 18: Alternatives, considerations and sources

**Files:**
- Modify: `scripts/catalog/snapshot.mjs`
- Modify: `scripts/catalog/snapshot.test.mjs`

**Interfaces:**

Consumes each entry record's derived `alternatives` (each `{id, strength}`), its
`agentConsiderations` and its `sources`. Produces the final `snapshotEntry` (B19, B20): the shape
in [the overview](00-overview.md#the-catalogsnapshot-tasks-4-15-17-18).

- [ ] **Step 1: Write the failing tests**

Append to `scripts/catalog/snapshot.test.mjs`:

```js
/** @returns {Record<string, string>} B19's fixture: plain-ftp and the entry that replaces it. */
function withAlternatives() {
  return {
    ...withConcerns(),
    "catalog/technologies/plain-ftp.md": entryMarkdown(
      { id: "plain-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Sends credentials and data in clear text." },
    ),
    "catalog/technologies/managed-file-transfer.md": entryMarkdown(
      {
        id: "managed-file-transfer",
        kind: "TechnologyChoice",
        title: "Managed file transfer",
        strength: "Preferred",
        domains: ["integration"],
        sources: [
          { title: "Secure file transfer guidance", url: "https://example.org/sft" },
          { title: "SFTP explained", url: "https://example.org/sftp" },
        ],
      },
      {
        Description: "Moves files between organisations over encrypted channels.",
        "Agent considerations": "- Use SFTP or HTTPS, never FTP.\n- Rotate partner keys yearly.\n- Log every transfer.",
        "Alternative to": "- [Plain FTP](plain-ftp.md)",
      },
    ),
  };
}

test("B19: alternatives are the ids the index record lists", async () => {
  const index = await indexOf(withAlternatives());
  assert.deepEqual(index.records.find((r) => r.key === "entry:plain-ftp").alternatives, [{ id: "managed-file-transfer", strength: "Preferred" }]);
  const snapshot = buildSnapshot(index);
  assert.deepEqual(snapshot.entries.find((e) => e.id === "plain-ftp").alternatives, ["managed-file-transfer"]);
});

test("B19: agent considerations in order, and sources exactly as the index record gives them", async () => {
  const index = await indexOf(withAlternatives());
  const entry = buildSnapshot(index).entries.find((e) => e.id === "managed-file-transfer");
  assert.deepEqual(entry.agentConsiderations, ["Use SFTP or HTTPS, never FTP.", "Rotate partner keys yearly.", "Log every transfer."]);
  assert.deepEqual(entry.sources, index.records.find((r) => r.key === "entry:managed-file-transfer").sources);
  assert.equal(entry.sources.length, 2);
});

test("B19: no alternatives, considerations or sources means no field, never an empty list", async () => {
  const entry = buildSnapshot(await indexOf(withAlternatives())).entries.find((e) => e.id === "plain-ftp");
  for (const field of ["agentConsiderations", "sources"]) assert.ok(!Object.hasOwn(entry, field), field);
  const breaker = buildSnapshot(await indexOf(withAlternatives())).entries.find((e) => e.id === "circuit-breaker");
  for (const field of ["alternatives", "sources"]) assert.ok(!Object.hasOwn(breaker, field), field);
});

test("B20: no status, sunset or relationship field, nor any other index field", async () => {
  const snapshot = buildSnapshot(await indexOf(withAlternatives()));
  for (const entry of snapshot.entries) {
    for (const field of ["status", "sunset", "includedChoices", "relatedPatterns", "alternativeTo", "includedBy", "path", "owner", "category", "domains", "key", "type"]) {
      assert.ok(!Object.hasOwn(entry, field), `${entry.id} has no ${field}`);
    }
  }
});

test("Q4, Q1: the complete snapshot leaks nothing, keeps the field order and is reproducible", async () => {
  const index = await indexOf(withAlternatives(), { embedders: [fakeEmbedder()] });
  const snapshot = buildSnapshot(index);
  assertNothingLeaks(index, snapshot);
  for (const entry of snapshot.entries) {
    const keys = Object.keys(entry);
    assert.deepEqual(keys, CONTRACT_ENTRY_FIELDS.filter((field) => keys.includes(field)));
  }
  assert.equal(renderSnapshot(index).text, renderSnapshot(await indexOf(withAlternatives())).text);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: the B19 tests FAIL: entries have no `alternatives`, `agentConsiderations` or `sources`.

- [ ] **Step 3: Write the final mapping**

In `scripts/catalog/snapshot.mjs`, replace the whole `snapshotEntry` function body with:

```js
export function snapshotEntry(record, context) {
  const concerns = inheritedConcerns(record, context);
  const alternatives = (record.alternatives ?? []).map((alternative) => alternative.id);
  const domain = owningDomain(record, context);
  const considerations = record.agentConsiderations ?? [];
  const sources = record.sources ?? [];
  return {
    id: record.id,
    title: record.title,
    summary: record.summary,
    kind: KINDS[record.kind],
    strength: String(record.strength).toLowerCase(),
    link: record.link,
    applicability: (record.applicability ?? []).map(({ dimension, value }) => `${dimension}:${value}`),
    ...(concerns.length > 0 ? { concerns } : {}),
    ...(alternatives.length > 0 ? { alternatives } : {}),
    ...(domain ? { domain } : {}),
    ...(considerations.length > 0 ? { agentConsiderations: [...considerations] } : {}),
    ...(sources.length > 0 ? { sources: sources.map((source) => ({ ...source })) } : {}),
  };
}
```

and replace its doc comment with:

```js
/**
 * Maps one entry record onto the contract's entry (B16 to B20). Optional fields with nothing to
 * hold are left out, never written empty (B19); status, sunset and the index's relationship
 * fields are never written (B20).
 * @param {object} record  An entry record of a SemanticIndex.
 * @param {SnapshotContext} context
 * @returns {object} The contract entry, with its fields in the fixed order.
 */
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/snapshot.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): snapshot carries alternatives, considerations and sources"
git push
```

- [ ] **Step 7: Open the increment's pull request and hand off**

Open the pull request with the Narrative sections and the AI-Fingerprint footer. When CI is green,
post the handoff on issue #54: increment 4 done (B18, B19, B20); next increment 5,
[05-required-strength.md](05-required-strength.md). Then stop.
