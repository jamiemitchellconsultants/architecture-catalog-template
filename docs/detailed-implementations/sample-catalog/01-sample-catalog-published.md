# 01 — The template publishes the SampleCatalog (Tasks 1–6)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

Delivers B1, B2, B3, B4, B5, B6, B7, B8, B25, B28, B29, B30, B31 and B33. Depends on nothing. When
it is done, the template's `catalog/` is the `SampleCatalog`, a guard keeps it so, `npm run seed`
works in any copy not yet initialised, the acceptance suite reads a frozen baseline, and every
release says how many of its entries are sample content. Respect Q1–Q4.

### Task 1: Template state

**Files:**
- Create: `scripts/template-state.mjs`
- Test: `scripts/template-state.test.mjs`

**Interfaces:**

```js
/** The template's own repository, owner/name. */
export const TEMPLATE_REPOSITORY = "jamiemitchellconsultants/architecture-catalog-template";
/** Paths that record past decisions; the names guard does not read them (B7). */
export const HISTORY_PATHS = Object.freeze(["narrative/", "Narrative.md", "docs/adr/", "docs/features/", "docs/superpowers/", "docs/detailed-implementations/"]);
/** Absolute path of the SampleCatalog fixture folder. */
export const SAMPLE_FIXTURE = fileURLToPath(new URL("../test/fixtures/sample-catalog/", import.meta.url));
/** The file whose absence marks an initialised copy (ADR 0011). */
export const TEMPLATE_MARKER = "scripts/template.test.mjs";
/**
 * Reads the SampleCatalog fixture as catalog files.
 * @returns {Record<string, string>} "catalog/<path inside the fixture>" → text, for every file in
 *   the fixture except its top-level README.md, sorted by path.
 */
export function sampleFiles() {}
/** @returns {{entries: Set<string>, domains: Set<string>}} The ids of the SampleCatalog's entries and domains. */
export function sampleIds() {}
/**
 * @param {string} root  A checkout's root folder.
 * @returns {boolean} True when root/scripts/template.test.mjs is absent.
 */
export function isInitialised(root) {}
/**
 * @param {string} root  A checkout's root folder.
 * @returns {string|null} owner/name of its origin remote, or null when it has none or is not a Git checkout.
 */
export function originRepository(root) {}
/**
 * @param {string} root  A checkout's root folder.
 * @param {Record<string, string|undefined>} [env]  GITHUB_REPOSITORY wins when set.
 * @returns {boolean} Whether the checkout is the template repository itself (B25).
 */
export function isTemplateRepository(root, env = process.env) {}
```

- [ ] **Step 1: Write the failing test**

**File:** `scripts/template-state.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "./catalog/test-support.mjs";
import { isInitialised, isTemplateRepository, originRepository, TEMPLATE_MARKER, TEMPLATE_REPOSITORY } from "./template-state.mjs";

function repoWithOrigin(url) {
  const root = tempDir("state-");
  execFileSync("git", ["init", "-q", root]);
  if (url) execFileSync("git", ["remote", "add", "origin", url], { cwd: root });
  return root;
}

test("a tree with the template marker is not initialised; without it, it is", () => {
  const root = tempDir("state-");
  assert.equal(isInitialised(root), true);
  mkdirSync(join(root, "scripts"));
  writeFileSync(join(root, TEMPLATE_MARKER), "");
  assert.equal(isInitialised(root), false);
});

test("originRepository reads owner/name from https and ssh remotes, and is null without one", () => {
  assert.equal(originRepository(repoWithOrigin("https://github.com/acme/catalog.git")), "acme/catalog");
  assert.equal(originRepository(repoWithOrigin("git@github.com:acme/catalog.git")), "acme/catalog");
  assert.equal(originRepository(repoWithOrigin("https://github.com/acme/catalog")), "acme/catalog");
  assert.equal(originRepository(repoWithOrigin(null)), null);
  assert.equal(originRepository(tempDir("state-")), null);
});

test("B25: the template is recognised by GITHUB_REPOSITORY first, then by the origin remote", () => {
  const copy = repoWithOrigin("https://github.com/acme/catalog.git");
  const template = repoWithOrigin(`https://github.com/${TEMPLATE_REPOSITORY}.git`);
  assert.equal(isTemplateRepository(template, {}), true);
  assert.equal(isTemplateRepository(copy, {}), false);
  assert.equal(isTemplateRepository(copy, { GITHUB_REPOSITORY: TEMPLATE_REPOSITORY }), true);
  assert.equal(isTemplateRepository(template, { GITHUB_REPOSITORY: "acme/catalog" }), false);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/template-state.test.mjs`
Expected: FAIL, `Cannot find module` for `./template-state.mjs`.

- [ ] **Step 3: Write `scripts/template-state.mjs`**

Start the file with a comment line: `// The template's state, read from the tree (ADR 0011): whether a checkout is the template, whether a copy is initialised, and which ids are the SampleCatalog's.`
Then the interface above, with these bodies:

```js
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export function sampleFiles() {
  const files = {};
  const walk = (folder) => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else {
        const inside = relative(SAMPLE_FIXTURE, path).split(sep).join("/");
        if (inside !== "README.md") files[`catalog/${inside}`] = readFileSync(path, "utf8");
      }
    }
  };
  walk(SAMPLE_FIXTURE);
  return files;
}

const idsIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((n) => n.endsWith(".md") && n !== "README.md").map((n) => n.slice(0, -3)) : []);

export function sampleIds() {
  const at = (sub) => join(SAMPLE_FIXTURE, sub);
  return { entries: new Set([...idsIn(at("patterns")), ...idsIn(at("technologies"))]), domains: new Set(idsIn(at("domains"))) };
}

export function isInitialised(root) {
  return !existsSync(join(root, TEMPLATE_MARKER));
}

export function originRepository(root) {
  let url;
  try {
    url = execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
  const match = url.match(/[/:]([^/:]+\/[^/]+?)(?:\.git)?\/?$/);
  return match ? match[1] : null;
}

export function isTemplateRepository(root, env = process.env) {
  return (env.GITHUB_REPOSITORY || originRepository(root)) === TEMPLATE_REPOSITORY;
}
```

- [ ] **Step 4: Run it and see it pass**

Run: `node --test scripts/template-state.test.mjs` — Expected: 3 tests pass.
Then `npm test` and `node scripts/check-ontology-terms.mjs` — both pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(template): read the template's state from the tree (#13)"
git push
```

### Task 2: The SampleCatalog fixture and the names list

**Files:**
- Create: every file under `test/fixtures/sample-catalog/` listed below
- Create: `test/fixtures/real-organisations.txt`
- Test: `scripts/sample-catalog.test.mjs`

**Interfaces:**
- Consumes: `sampleFiles()`, `sampleIds()` from Task 1; `catalogFrom` from `scripts/catalog/test-support.mjs`; `validateCatalog`, `STRENGTHS`, `readQueries`.
- Produces: the `SampleCatalog`: entries `circuit-breaker`, `transactional-outbox`,
  `shared-database-integration` (patterns), `house-identity-provider`, `local-user-accounts`,
  `managed-postgresql` (technologies); domains `identity-and-access`, `integration`,
  `data-and-storage`.

- [ ] **Step 1: Write the failing test**

**File:** `scripts/sample-catalog.test.mjs`

```js
// The SampleCatalog (test/fixtures/sample-catalog/) covers what the template's releases must show
// (B1–B5, B8, B31). Runs in every copy: it tests the fixture, not the copy's own catalog/.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { STRENGTHS } from "./catalog/model.mjs";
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
  assert.match(text, /every entry, domain and authority in it is invented/i);
  assert.match(text, /not guidance about any real organisation/i);
});

test("sampleIds lists the SampleCatalog's entries and domains", () => {
  const { entries, domains } = sampleIds();
  assert.deepEqual([...entries].sort(), ["circuit-breaker", "house-identity-provider", "local-user-accounts", "managed-postgresql", "shared-database-integration", "transactional-outbox"]);
  assert.deepEqual([...domains].sort(), ["data-and-storage", "identity-and-access", "integration"]);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/sample-catalog.test.mjs`
Expected: FAIL, `ENOENT` for `test/fixtures/sample-catalog`.

- [ ] **Step 3: Write the fixture**

**File:** `test/fixtures/sample-catalog/README.md`

```markdown
# The SampleCatalog

This folder is the synthetic catalog the template publishes, for an invented organisation. Every
entry, domain and authority in it is invented, and it is not guidance about any real organisation.
Its sources are public documentation, cited as anyone may cite them.

`npm run seed` writes it into `catalog/`. In the template, `catalog/` must hold exactly what seeding
produces (`scripts/template.test.mjs`). To change the sample, change these files and run
`npm run seed`. A copy that has run `npm run init-catalog` keeps this folder, but `seed` refuses
there; see the template's own releases instead.
```

**File:** `test/fixtures/sample-catalog/catalog.yml`

```yaml
# The catalog's own settings. This is the SampleCatalog: its name, its contact route and every
# authority in it are invented for the architecture-catalog-template.
name: Sample catalog (invented)
contactRoute: Sample catalog stewards (invented) - raise an issue in this repository
# Optional, for the catalog-import skill (B58): import.unreadableMarkers lists the regular
# expressions, matched without regard to case, that mark a line of content an export could not
# convert. import-fetch lists each file with such a line, so no draft makes a claim that depends on
# it. Without the setting, import-fetch uses "not converted", "unsupported macro" and "attachment:".
```

**File:** `test/fixtures/sample-catalog/applicability-vocabulary.yml`

```yaml
# The ApplicabilityVocabulary: every dimension and value an entry's applicability tags may use (B4).
# The compliance team and maintainers extend it by pull request. These sample values are invented.
dimensions:
  workload-type:
    description: The kind of workload the guidance applies to.
    values:
      - online
      - batch
  stack:
    description: The language runtime an application is built on.
    values:
      - jvm
      - dotnet
      - node
      - python
  hosting:
    description: Where an application runs.
    values:
      - public-cloud
      - on-premises
```

**File:** `test/fixtures/sample-catalog/reference-queries.yml`

```yaml
# The reference query set (Q3). Each query is written the way a developer would ask it, never with
# the expected record's title or id, and names the record that should be among the first five
# results: entry:<id> or domain:<id>. Publication measures the set against every new index and
# attaches the quality report to the release. Q3 needs at least 30 queries: add some with each
# entry or domain you add.
queries:
  - query: stop one slow downstream service from taking my whole app down
    expect: entry:circuit-breaker
  - query: fail fast instead of waiting on a broken dependency
    expect: entry:circuit-breaker
  - query: how must people sign in to a new online application
    expect: entry:house-identity-provider
  - query: what do we have to use for single sign-on in a web app
    expect: entry:house-identity-provider
  - query: can my application keep its own usernames and passwords
    expect: entry:local-user-accounts
  - query: publish an event reliably in the same transaction that saves a record
    expect: entry:transactional-outbox
  - query: is it fine for two applications to read and write each other's tables
    expect: entry:shared-database-integration
  - query: which relational database should a new cloud service use
    expect: entry:managed-postgresql
  - query: who decides whether we can use a new identity provider
    expect: domain:identity-and-access
  - query: who owns decisions about APIs and messaging between applications
    expect: domain:integration
  - query: who decides how long we keep backups of application data
    expect: domain:data-and-storage
  - query: who approves a new kind of database or storage service
    expect: domain:data-and-storage
```

**File:** `test/fixtures/sample-catalog/domains/identity-and-access.md`

```markdown
---
id: identity-and-access
name: Identity and access
description: How people and services sign in and what they may do, including identity providers, single sign-on, tokens and authorisation.
authority: Sample identity team (invented)
contactRoute: sample-identity channel (invented)
concerns:
  - identity
  - access
---
```

**File:** `test/fixtures/sample-catalog/domains/integration.md`

```markdown
---
id: integration
name: Integration
description: How applications exchange data and events with each other and with partners, including APIs, messaging and resilience between services.
authority: Sample integration guild (invented)
contactRoute: sample-integration channel (invented)
concerns:
  - integration
---
```

**File:** `test/fixtures/sample-catalog/domains/data-and-storage.md`

```markdown
---
id: data-and-storage
name: Data and storage
description: How applications store, keep and recover data, including databases, retention and backups.
authority: Sample data office (invented)
contactRoute: sample-data-office channel (invented)
concerns:
  - storage
  - backup
---
```

**File:** `test/fixtures/sample-catalog/patterns/circuit-breaker.md`

```markdown
---
id: circuit-breaker
kind: ArchitecturePattern
title: Circuit breaker
strength: Preferred
domains:
  - integration
applicability:
  - dimension: workload-type
    value: online
sources:
  - title: Circuit Breaker pattern, Azure Architecture Center
    url: https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
  - title: CircuitBreaker, Martin Fowler
    url: https://martinfowler.com/bliki/CircuitBreaker.html
---

<!-- catalog:generated:who-to-ask:start -->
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

**File:** `test/fixtures/sample-catalog/patterns/transactional-outbox.md`

```markdown
---
id: transactional-outbox
kind: ArchitecturePattern
title: Transactional outbox
strength: Permitted
domains:
  - integration
  - data-and-storage
sources:
  - title: Pattern - Transactional outbox, microservices.io
    url: https://microservices.io/patterns/data/transactional-outbox.html
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

An application writes the events it must publish into an outbox table in the same database transaction as the change they describe. A separate relay reads the outbox and publishes each event, so an event is published if and only if its change was saved.

## Agent considerations

- Write the outbox row in the same transaction as the business change, never after it commits.
- Make consumers idempotent: the relay may publish an event more than once.
- Delete or archive relayed rows on a schedule so the outbox does not grow without limit.

## When to use

- A service must both save a change and tell other services about it, reliably.

## When not to use

- When losing an occasional event is acceptable and a direct publish is simpler.

## Trade-offs

- Adds a relay process to run and monitor.
- Events arrive after a short delay, not at the moment of the change.
```

**File:** `test/fixtures/sample-catalog/patterns/shared-database-integration.md`

```markdown
---
id: shared-database-integration
kind: ArchitecturePattern
title: Shared database integration
strength: Discouraged
domains:
  - integration
  - data-and-storage
sources:
  - title: IntegrationDatabase, Martin Fowler
    url: https://martinfowler.com/bliki/IntegrationDatabase.html
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Reason

Applications that read and write each other's tables cannot change their own schema without breaking the others, so every change needs every owner's agreement. Exchange data through an API or events instead.
```

**File:** `test/fixtures/sample-catalog/technologies/house-identity-provider.md`

```markdown
---
id: house-identity-provider
kind: TechnologyChoice
title: House identity provider
strength: Required
domains:
  - identity-and-access
category: SaasApplication
owner: Sample identity team (invented)
applicability:
  - dimension: workload-type
    value: online
  - dimension: hosting
    value: public-cloud
  - dimension: hosting
    value: on-premises
sources:
  - title: OpenID Connect Core 1.0, OpenID Foundation
    url: https://openid.net/specs/openid-connect-core-1_0.html
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

The house identity provider signs people in to every online application through single sign-on, so that joiners, movers and leavers are handled in one place. It is a house mandate: every online application must use it.

## Agent considerations

- Sign people in through the house identity provider with OpenID Connect, never with accounts held by the application itself.
- Request only the scopes the application needs, and read group membership from the token's claims.
- Register each application with the identity provider through infrastructure code, not by hand.

## Alternative to

- [Local user accounts](local-user-accounts.md)
```

**File:** `test/fixtures/sample-catalog/technologies/local-user-accounts.md`

```markdown
---
id: local-user-accounts
kind: TechnologyChoice
title: Local user accounts
strength: Prohibited
domains:
  - identity-and-access
category: SoftwareComponent
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Reason

User names and passwords held by an application itself are not removed when a person leaves, and are outside the house identity provider's sign-in controls.
```

**File:** `test/fixtures/sample-catalog/technologies/managed-postgresql.md`

```markdown
---
id: managed-postgresql
kind: TechnologyChoice
title: Managed PostgreSQL
strength: Preferred
domains:
  - data-and-storage
category: PlatformService
owner: Sample data office (invented)
applicability:
  - dimension: hosting
    value: public-cloud
  - dimension: stack
    value: jvm
  - dimension: stack
    value: dotnet
  - dimension: stack
    value: node
  - dimension: stack
    value: python
sources:
  - title: PostgreSQL documentation
    url: https://www.postgresql.org/docs/
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

A PostgreSQL database run by the cloud provider as a managed service, with backups, patching and failover handled for the application team. It is the default relational database for new services in the cloud.

## Agent considerations

- Use the provider's managed PostgreSQL service rather than running PostgreSQL on a virtual machine.
- Turn on automated backups and point-in-time recovery when the database is created.
- Connect with the application's own identity and least privilege, never a shared administrator account.
```

**File:** `test/fixtures/real-organisations.txt`

```text
# Real organisations that must never be named in the template's kept files (B7). The guard test
# matches each line as whole words, ignoring case, against every tracked file outside the history
# paths. This file is public: never add a confidential client's name to it. Vendors whose public
# documentation or products the toolkit cites (for example cloud providers) are not listed.
Lloyds Banking Group
Barclays
HSBC
NatWest
Tesco
Sainsbury's
British Airways
Lufthansa
Ryanair
easyJet
Unilever
Vodafone
BT Group
Deloitte
Accenture
Capgemini
Aviva
Legal & General
Rolls-Royce
BAE Systems
Marks & Spencer
```

- [ ] **Step 4: Run it and see it pass**

Run: `node --test scripts/sample-catalog.test.mjs` — Expected: 9 tests pass.
Then `npm test` and `node scripts/check-ontology-terms.mjs` — both pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(template): the SampleCatalog fixture and the real-organisations list (#13)"
git push
```

### Task 3: `npm run seed`

**Files:**
- Create: `scripts/seed.mjs`, `scripts/template-test-support.mjs`
- Modify: `package.json`
- Test: `scripts/seed.test.mjs`

**Interfaces:**

```js
// scripts/template-test-support.mjs — helpers for the template's tests (not a test file).
/**
 * Makes a scratch checkout that is not initialised: catalog/templates/ and catalog/search.yml
 * copied from this repository, an empty scripts/template.test.mjs marker, and no entries. Tests of
 * seed use it so they pass in any copy, initialised or not (feature-analyze finding 2).
 * @returns {string} The scratch root.
 */
export function scratchTree() {}
/**
 * @param {string} root
 * @returns {Record<string, string>} Every file under root except .git/, path with forward slashes → text.
 */
export function treeSnapshot(root) {}

// scripts/seed.mjs
/** The message seed refuses with in an initialised copy (B28). */
export const SEED_REFUSAL = "seed refuses: this copy has been initialised (scripts/template.test.mjs is gone), so sample content would reach the catalog's next release. See the sample in the template's own releases, or make a fresh copy from the template.";
/**
 * Writes the SampleCatalog into catalog/ and rebuilds the generated text (B29). Files whose ids
 * are not sample ids are left as they are. Checks before writing (Q1); no network (Q2).
 * @param {{root?: string}} [options]  root defaults to the current folder.
 * @returns {Promise<{written: string[], kept: string[]}>} written: catalog paths whose text
 *   changed; kept: entry and domain files that are not the SampleCatalog's.
 * @throws {Error} SEED_REFUSAL when the checkout is initialised.
 */
export async function seedCatalog(options = {}) {}
```

- [ ] **Step 1: Write the failing test**

**File:** `scripts/seed.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { entryMarkdown, POSITIVE_SECTIONS, writeFiles } from "./catalog/test-support.mjs";
import { SEED_REFUSAL, seedCatalog } from "./seed.mjs";
import { sampleFiles, TEMPLATE_MARKER } from "./template-state.mjs";
import { scratchTree, treeSnapshot } from "./template-test-support.mjs";

const TEAM = "catalog/patterns/team-pattern.md";
const teamEntry = entryMarkdown(
  { id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["integration"] },
  POSITIVE_SECTIONS,
);

test("B29: seed writes the SampleCatalog into an empty catalog and builds its generated text", async () => {
  const root = scratchTree();
  const { written } = await seedCatalog({ root });
  for (const path of Object.keys(sampleFiles())) assert.ok(written.includes(path), path);
  assert.match(readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8"), /\*\*Who to ask\*\*/);
  assert.match(readFileSync(join(root, "catalog/domains/README.md"), "utf8"), /Data and storage/);
});

test("B29: a second run changes no file", async () => {
  const root = scratchTree();
  await seedCatalog({ root });
  const before = treeSnapshot(root);
  const { written } = await seedCatalog({ root });
  assert.deepEqual(written, []);
  assert.deepEqual(treeSnapshot(root), before);
});

test("B29: seed restores an edited sample file and keeps a team's own entry", async () => {
  const root = scratchTree();
  await seedCatalog({ root });
  const original = readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8");
  writeFiles(root, { "catalog/patterns/circuit-breaker.md": original.replace("Circuit breaker", "Edited breaker"), [TEAM]: teamEntry });
  const { kept } = await seedCatalog({ root });
  assert.equal(readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8"), original);
  assert.deepEqual(kept, [TEAM]);
  assert.match(readFileSync(join(root, TEAM), "utf8"), /title: Team pattern/);
});

test("B28, Q1: seed refuses in an initialised copy and changes no file", async () => {
  const root = scratchTree();
  rmSync(join(root, TEMPLATE_MARKER));
  const before = treeSnapshot(root);
  await assert.rejects(seedCatalog({ root }), { message: SEED_REFUSAL });
  assert.deepEqual(treeSnapshot(root), before);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/seed.test.mjs` — Expected: FAIL, `Cannot find module` for `./seed.mjs`.

- [ ] **Step 3: Write `scripts/template-test-support.mjs`**

```js
// Helpers for the template's own tests. Not a test file: the test glob only runs *.test.mjs.

import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { tempDir } from "./catalog/test-support.mjs";
import { TEMPLATE_MARKER } from "./template-state.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

export function scratchTree() {
  const root = tempDir("template-scratch-");
  cpSync(join(ROOT, "catalog/templates"), join(root, "catalog/templates"), { recursive: true });
  cpSync(join(ROOT, "catalog/search.yml"), join(root, "catalog/search.yml"));
  mkdirSync(join(root, "scripts"), { recursive: true });
  writeFileSync(join(root, TEMPLATE_MARKER), "");
  return root;
}

export function treeSnapshot(root) {
  const files = {};
  const walk = (folder) => {
    for (const name of readdirSync(folder).sort()) {
      if (name === ".git") continue;
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join("/")] = readFileSync(path, "utf8");
    }
  };
  walk(root);
  return files;
}
```

- [ ] **Step 4: Write `scripts/seed.mjs`**

Start with the comment: `// npm run seed: writes the SampleCatalog into catalog/ (B29), and refuses once a copy is initialised (B28).`

The fixture's entries carry an empty who-to-ask block that the build fills, so seeding builds in a
scratch copy and copies back only files whose built text differs. That makes a second run change
nothing (B29).

```js
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { run as runBuild } from "./catalog/commands/build.mjs";
import { isInitialised, sampleFiles, sampleIds } from "./template-state.mjs";

export const SEED_REFUSAL = "seed refuses: this copy has been initialised (scripts/template.test.mjs is gone), so sample content would reach the catalog's next release. See the sample in the template's own releases, or make a fresh copy from the template.";

/** @returns {Record<string, string>} Every file under folder as "catalog/<path>" → text. */
function catalogTree(folder) {
  const files = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[`catalog/${relative(folder, path).split(sep).join("/")}`] = readFileSync(path, "utf8");
    }
  };
  walk(folder);
  return files;
}

/** @returns {string[]} catalog paths of entry and domain files whose ids are not the SampleCatalog's. */
function ownFiles(root) {
  const { entries, domains } = sampleIds();
  const found = [];
  for (const [folder, ids] of [["patterns", entries], ["technologies", entries], ["domains", domains]]) {
    const dir = join(root, "catalog", folder);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      if (name.endsWith(".md") && name !== "README.md" && !ids.has(name.slice(0, -3))) found.push(`catalog/${folder}/${name}`);
    }
  }
  return found;
}

export async function seedCatalog(options = {}) {
  const root = resolve(options.root ?? process.cwd());
  if (isInitialised(root)) throw new Error(SEED_REFUSAL);
  const scratch = mkdtempSync(join(tmpdir(), "seed-"));
  try {
    if (existsSync(join(root, "catalog"))) cpSync(join(root, "catalog"), join(scratch, "catalog"), { recursive: true });
    for (const [path, text] of Object.entries(sampleFiles())) {
      mkdirSync(dirname(join(scratch, path)), { recursive: true });
      writeFileSync(join(scratch, path), text);
    }
    const quiet = () => {};
    await runBuild([], { cwd: scratch, stdout: quiet, stderr: quiet, env: {} });
    const written = [];
    for (const [path, text] of Object.entries(catalogTree(join(scratch, "catalog")))) {
      const absolute = join(root, path);
      if (existsSync(absolute) && readFileSync(absolute, "utf8") === text) continue;
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, text);
      written.push(path);
    }
    return { written, kept: ownFiles(root) };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { written, kept } = await seedCatalog();
    console.log(`Seeded the SampleCatalog: ${written.length} file(s) written; ${kept.length} of your own entry and domain file(s) kept.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
```

- [ ] **Step 5: Add the script to `package.json`**

**Edit** `package.json`. Replace:

```json
    "catalog": "node scripts/catalog.mjs"
```

With:

```json
    "catalog": "node scripts/catalog.mjs",
    "seed": "node scripts/seed.mjs"
```

- [ ] **Step 6: Run it and see it pass**

Run: `node --test scripts/seed.test.mjs` — Expected: 4 tests pass.
Then `npm test` and `node scripts/check-ontology-terms.mjs` — both pass.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(template): npm run seed writes the SampleCatalog into catalog/ (#13)"
git push
```

### Task 4: Frozen acceptance baseline, and unit tests on the SampleCatalog

**Files:**
- Create: `scripts/acceptance/fixtures/approved-catalog/` (a copy of `catalog/` as it is now)
- Modify: `scripts/acceptance/support.mjs`, `scripts/acceptance/contract-snapshot.acceptance.mjs`
- Modify: `scripts/catalog/catalog-content.test.mjs`, `scripts/catalog/quality.test.mjs`
- Test: `scripts/acceptance/baseline.test.mjs`

**Interfaces:**

```js
// scripts/acceptance/support.mjs
/** The frozen acceptance baseline: the catalog as the template inherited it (ADR 0012, B33). */
export const APPROVED_CATALOG_DIR = join(REPO_ROOT, "scripts/acceptance/fixtures/approved-catalog");
/** @returns {Record<string, string>} Every file under APPROVED_CATALOG_DIR as catalog/<path>, with the fake embedder's search settings added. */
export function approvedCatalogFiles() {}
```

- [ ] **Step 1: Copy the baseline.** Do this before Task 5 changes `catalog/`:

```
mkdir -p scripts/acceptance/fixtures/approved-catalog
cp -R catalog/. scripts/acceptance/fixtures/approved-catalog/
```

Expected: `git status --short` lists the new folder only, holding `catalog.yml`,
`applicability-vocabulary.yml`, `reference-queries.yml`, `search.yml`, `domains/`, `patterns/` and
`templates/`.

- [ ] **Step 2: Write the failing test**

**File:** `scripts/acceptance/baseline.test.mjs`

```js
// The local acceptance suite reads a frozen baseline, not the live catalog/ (B33, ADR 0012).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APPROVED_CATALOG_DIR, approvedCatalogFiles } from "./support.mjs";

test("B33: the approved catalog of the acceptance suite is the frozen baseline", () => {
  const files = approvedCatalogFiles();
  assert.equal(files["catalog/catalog.yml"], readFileSync(join(APPROVED_CATALOG_DIR, "catalog.yml"), "utf8"));
  assert.equal(files["catalog/patterns/circuit-breaker.md"], readFileSync(join(APPROVED_CATALOG_DIR, "patterns/circuit-breaker.md"), "utf8"));
  assert.match(files["catalog/catalog.yml"], /^name: Architecture catalog$/m);
});
```

- [ ] **Step 3: Run it and see it fail**

Run: `node --test scripts/acceptance/baseline.test.mjs` — Expected: FAIL, `APPROVED_CATALOG_DIR` is not exported.

- [ ] **Step 4: Point the suite at the baseline**

**Edit** `scripts/acceptance/support.mjs`. Replace:

```js
// The local layer runs each walkthrough's scenario against a temporary clone whose origin/main holds
// the catalog exactly as this repository holds it, so "the approved catalog" means the real one.
```

With:

```js
// The local layer runs each walkthrough's scenario against a temporary clone whose origin/main holds
// the frozen acceptance baseline, scripts/acceptance/fixtures/approved-catalog/: the catalog as the
// template inherited it (ADR 0012), so the suite passes in any copy whatever its own catalog/ holds.
```

Add after the `REPO_ROOT` export:

```js
/** The frozen acceptance baseline: the catalog as the template inherited it (ADR 0012, B33). */
export const APPROVED_CATALOG_DIR = join(REPO_ROOT, "scripts/acceptance/fixtures/approved-catalog");
```

In `approvedCatalogFiles`, replace `readTree(join(REPO_ROOT, "catalog"), "catalog")` with
`readTree(APPROVED_CATALOG_DIR, "catalog")`, and change its JSDoc first line to
`@returns {Record<string, string>} The approved catalog: every file in the frozen acceptance baseline, as catalog/<path>,`.

**Edit** `scripts/acceptance/contract-snapshot.acceptance.mjs`. Replace:

```js
  const read = (name) => readFileSync(join(REPO_ROOT, "catalog/domains", name), "utf8");
```

With:

```js
  const read = (name) => readFileSync(join(APPROVED_CATALOG_DIR, "domains", name), "utf8");
```

and add `APPROVED_CATALOG_DIR` to that file's import from `./support.mjs` (keep the names sorted
as they are).

- [ ] **Step 5: Move the unit tests off the live catalog**

**Edit** `scripts/catalog/catalog-content.test.mjs`: delete the whole test
`"the repository's catalog has the circuit breaker pattern and both seed domains"` (the
`SampleCatalog` tests in `scripts/sample-catalog.test.mjs` cover its content). Keep
`"the repository's own catalog validates"`. Remove any import that is then unused.

**Edit** `scripts/catalog/quality.test.mjs`. Replace the test
`"Q3: the repository's reference queries each expect a record the catalog holds, without naming its title or id"`
so that it reads the `SampleCatalog`, not `catalog/`:

```js
test("Q3: the SampleCatalog's reference queries each expect a record it holds, without naming its title or id", () => {
  const files = sampleFiles();
  const queries = readQueries(files["catalog/reference-queries.yml"]);
  const catalog = catalogFrom(files);
```

keeping the rest of that test's body as it is. Import `sampleFiles` from `../template-state.mjs` and
`catalogFrom` from `./test-support.mjs`; remove `ROOT`, `workingTreeSource` or `readFileSync` if
they are then unused.

- [ ] **Step 6: Run it and see it pass**

Run: `node --test scripts/acceptance/baseline.test.mjs` — Expected: 1 test passes.
Then `npm test`, `npm run acceptance` and `node scripts/check-ontology-terms.mjs` — all pass.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "test(template): acceptance reads a frozen baseline; unit tests read the SampleCatalog (#13)"
git push
```

### Task 5: Seed the template, and the guard

**Files:**
- Create: `scripts/template.test.mjs`
- Modify: `catalog/**` (by `npm run seed`)

**Interfaces:**
- Consumes: `seedCatalog`, `scratchTree`, `treeSnapshot`, `isTemplateRepository`, `HISTORY_PATHS`.
- Produces: the template-only guard. `init-catalog` removes this file; its absence is the
  initialised marker.

- [ ] **Step 1: Write the failing test**

**File:** `scripts/template.test.mjs`

```js
// Template-only guard (B6–B8, B25). It keeps the template's catalog/ exactly the SampleCatalog and
// its kept files free of real organisations' names. Outside the template repository each test
// skips. init-catalog removes this file, and its absence marks a copy as initialised (ADR 0011).

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { seedCatalog } from "./seed.mjs";
import { HISTORY_PATHS, isTemplateRepository, SAMPLE_FIXTURE } from "./template-state.mjs";
import { scratchTree, treeSnapshot } from "./template-test-support.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NAMES = "test/fixtures/real-organisations.txt";
const SKIP = isTemplateRepository(ROOT) ? false : "applies only in the template repository";

test("B6: the template's catalog/ holds exactly what seeding an empty catalog produces", { skip: SKIP }, async () => {
  const scratch = scratchTree();
  await seedCatalog({ root: scratch });
  const want = treeSnapshot(join(scratch, "catalog"));
  const have = treeSnapshot(join(ROOT, "catalog"));
  const paths = [...new Set([...Object.keys(want), ...Object.keys(have)])].sort();
  const differing = paths.filter((path) => want[path] !== have[path]).map((path) => `catalog/${path}`);
  assert.deepEqual(
    differing,
    [],
    `catalog/ differs from the SampleCatalog in: ${differing.join(", ")}. Change the SampleCatalog in test/fixtures/sample-catalog/, run npm run seed, and remove any file under catalog/ that seeding does not write.`,
  );
});

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("B7: no kept file names a real organisation", { skip: SKIP }, () => {
  const names = readFileSync(join(ROOT, NAMES), "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
  const patterns = names.map((name) => [name, new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name)}(?=$|[^\\p{L}\\p{N}])`, "iu")]);
  const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .filter((path) => path !== NAMES && !HISTORY_PATHS.some((history) => path === history || path.startsWith(history)))
    .filter((path) => existsSync(join(ROOT, path)));
  const hits = [];
  for (const path of files) {
    const text = readFileSync(join(ROOT, path), "utf8");
    if (text.includes("\0")) continue;
    text.split("\n").forEach((line, at) => {
      for (const [name, pattern] of patterns) if (pattern.test(line)) hits.push(`${path}:${at + 1}: ${name}`);
    });
  }
  assert.deepEqual(hits, []);
});

test("B8: the SampleCatalog's README says it is invented", { skip: SKIP }, () => {
  const text = readFileSync(join(SAMPLE_FIXTURE, "README.md"), "utf8");
  assert.match(text, /every entry, domain and authority in it is invented/i);
  assert.match(text, /not guidance about any real organisation/i);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/template.test.mjs` — Expected: in the template clone, B6 FAILS listing
`catalog/applicability-vocabulary.yml`, `catalog/catalog.yml`, the domain files and others; B7
and B8 pass. (Outside the template, all three skip; run this task in the template.)

- [ ] **Step 3: Seed the template**

Run: `npm run seed` — Expected: `Seeded the SampleCatalog: … file(s) written; 0 of your own entry and domain file(s) kept.`
Then `node scripts/catalog.mjs build --check` — Expected: `Generated text: in step with the catalog`.

- [ ] **Step 4: Run it and see it pass**

Run: `node --test scripts/template.test.mjs` — Expected: 3 tests pass.
Then `npm test`, `npm run acceptance` and `node scripts/check-ontology-terms.mjs` — all pass. If B7
reports a hit, the name is in a kept file the feature did not write: stop and raise it.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(template): the template's catalog is the SampleCatalog, kept so by a guard (#13)"
git push
```

### Task 6: The release says how many entries are sample content

**Files:**
- Modify: `scripts/catalog/publish.mjs`, `scripts/catalog/commands/publish.mjs`
- Test: `scripts/catalog/publish.test.mjs`

**Interfaces:**

```js
// scripts/catalog/publish.mjs
/**
 * @param {string} revision        Full commit.
 * @param {string} contractCommit  The commit of the contract check that passed.
 * @param {number} [sampleEntries] How many released entries are SampleCatalog entries (B30).
 * @returns {string} The release description; with sampleEntries above 0 it ends with a line saying so.
 */
export function releaseBody(revision, contractCommit, sampleEntries = 0) {}
/** createOrRefreshRelease(github, { revision, files, contractCommit, sampleEntries = 0 }) passes sampleEntries to releaseBody. */
```

- [ ] **Step 1: Write the failing test.** Append to `scripts/catalog/publish.test.mjs`:

```js
test("B30: the description says how many entries are sample content, and nothing when none are", () => {
  assert.doesNotMatch(releaseBody(NEW, CHECK), /sample content/);
  assert.doesNotMatch(releaseBody(NEW, CHECK, 0), /sample content/);
  assert.match(releaseBody(NEW, CHECK, 1), /^Sample content: 1 entry in this release is invented sample content from architecture-catalog-template, not guidance about a real organisation\.$/m);
  assert.match(releaseBody(NEW, CHECK, 6), /^Sample content: 6 entries in this release are invented sample content from architecture-catalog-template, not guidance about a real organisation\.$/m);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/catalog/publish.test.mjs` — Expected: the new test FAILS.

- [ ] **Step 3: Write the code**

In `releaseBody`, after the existing lines and before `.join("\n")`, add when `sampleEntries > 0`:
`""` and
`` `Sample content: ${sampleEntries === 1 ? "1 entry in this release is" : `${sampleEntries} entries in this release are`} invented sample content from architecture-catalog-template, not guidance about a real organisation.` ``.
Add `sampleEntries = 0` to `createOrRefreshRelease`'s destructured input and its JSDoc, and pass it
to `releaseBody`.

In `scripts/catalog/commands/publish.mjs`, import `sampleIds` from `../../template-state.mjs` and,
where it calls `createOrRefreshRelease`, pass
`sampleEntries: required.snapshot.entries.filter((entry) => sampleIds().entries.has(entry.id)).length`.

- [ ] **Step 4: Run it and see it pass**

Run: `node --test scripts/catalog/publish.test.mjs` — Expected: all pass.
Then `npm test`, `npm run acceptance` and `node scripts/check-ontology-terms.mjs` — all pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(publish): the release says how many entries are sample content (#13)"
git push
```

**End of increment 1.** Wait for CI to be green on the branch, then post the handoff on #13:
increment 1 done (B1–B8, B25, B28–B31, B33), next is increment 2 (`02-init-catalog.md`). Stop.
