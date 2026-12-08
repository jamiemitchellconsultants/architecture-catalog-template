# 07 — Refinements (Tasks 46–54)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B9, B18, B23, B27, B32, B44, B47, B58 and B59, and respects Q1, Q3, Q4 and
Q7. It depends on increment 6, and it is the last increment: when it is done, the build is complete.
It adds no new component. Each task refines one that earlier increments built:

- The validation rules reject deleting an approved entry, so guidance is withdrawn by changing its
  strength instead (B9), and warn when a domain's authority was last confirmed more than 180 days
  ago (B44).
- The guidance domain directory lists the domains with no authority yet, with how many entries each
  holds (B47).
- Every `SourceCitation` reaches the entry's record in the `SemanticIndex` in full, so the entries
  that drew on one `GroupRepository` can be found there (B59).
- The reference search can be narrowed by `GuidanceStrength` and `ApplicabilityTag` (B18), and lists
  the stronger guidance first among results closer than the tie margin (B23).
- `similar` marks a likely duplicate, and the authoring skill offers a change to that entry that
  keeps its id (B32).
- `import-fetch` lists the content it cannot read, the import skill makes no claim that depends on
  it, and `propose` lists it against each draft in the pull request (B58).
- `validate` runs, by default, every check the pull request runs: the validation rules, the
  generated text and, where gitleaks is installed, the secret scan (B27).

For Q1, the two new rules each make one pass over the changes or the domains, and the Q1 test still
checks a pull request against a catalog of 1,000 entries within 60 seconds. The pull request's
`catalog-validation` job still runs `validate --only rules`, so the generated text and the secret
scan stay in their own jobs. For Q3 and Q4, the filters and the tie margin reorder and select
records that the search has already scored, in memory, so the reference query set and the timing
test run as before and must still pass with the real model. For Q7, everything new is plain text or
ordinary Markdown, and strength is always stated in words.

Every code block that holds a whole file is introduced by a `File:` line naming its path. Write
the file with exactly that content. When a task shows a file that already exists, replace the whole
file.

### Task 46: Approved entries are not deleted

**Files:**
- Create: `scripts/catalog/rules/deletion.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Modify: `scripts/catalog/pull-request.test.mjs`
- Test: `scripts/catalog/rules/deletion.test.mjs`

**Interfaces:**

Consumes `finding` (Task 3), the rule context's `base` and `changes` (Task 14), and `validateCatalog`
(Task 4). Produces the `deletion` rule (B9). For each change with status `D` whose path is an entry
on the base, it reports an error naming the entry's id, which says that retiring entries is not
supported in the initial release, and that guidance is withdrawn by changing its strength, for
example to `Discouraged`, while the entry is kept for reference (B24). Without a base it reports
nothing, because a missing entry cannot then be told from one that was never approved. The rule runs
after the citations rule.

Two tests in `pull-request.test.mjs` now run `validate --only rules`, so that they keep testing the
validation rules alone once Task 54 makes `validate` run every check by default. The test that one
run reports every rule now also deletes an approved entry and expects the `deletion` rule.

```js
// scripts/catalog/rules/deletion.mjs
/** B9: a pull request cannot delete an entry that is on the base. */
export const deletionRule = {
  id: "deletion",
  /** @returns {Finding[]} One error for each deleted entry the base holds; none without a base. */
  check({ base, changes }) {},
};
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/rules/deletion.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { validateCatalog } from "../validate.mjs";
import { captureIo, catalogFrom, entryMarkdown, gitRepoWith, minimalCatalogFiles, writeFiles } from "../test-support.mjs";

const ESB = "catalog/technologies/legacy-esb.md";

test("B9: deleting an approved entry fails and explains how guidance is withdrawn instead", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [ESB]: null });
  const errors = validateCatalog({ head, base, changes: [{ status: "D", path: ESB, oldPath: null }] }).errors;
  assert.equal(errors.length, 1);
  assert.deepEqual({ ...errors[0], message: undefined }, { severity: "error", rule: "deletion", file: ESB, item: "file", message: undefined });
  assert.match(errors[0].message, /^the approved entry "legacy-esb" cannot be deleted: retiring entries is not supported in the initial release\./);
  assert.match(errors[0].message, /Withdraw its guidance by changing its strength, for example to Discouraged, and keep the entry for reference$/);
});

test("B9: validate --base fails a pull request that deletes an approved entry", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { [ESB]: null });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^error {3}catalog\/technologies\/legacy-esb\.md {2}file: the approved entry "legacy-esb" cannot be deleted/m);
});

test("B24, B9: withdrawing guidance by lowering its strength, keeping the entry, passes", () => {
  const files = minimalCatalogFiles();
  const base = catalogFrom(files);
  const path = "catalog/patterns/circuit-breaker.md";
  const head = catalogFrom({
    ...files,
    [path]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Replaced by the service mesh's own outlier detection." },
    ),
  });
  assert.deepEqual(validateCatalog({ head, base, changes: [{ status: "M", path, oldPath: null }] }).errors, []);
});

test("without a base, a missing entry cannot be told from one never approved, so nothing is reported", () => {
  const head = catalogFrom({ ...minimalCatalogFiles(), [ESB]: null });
  const changes = [{ status: "D", path: ESB, oldPath: null }];
  assert.deepEqual(validateCatalog({ head, changes }).errors.filter((f) => f.rule === "deletion"), []);
});
```

File: scripts/catalog/pull-request.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesBetween } from "./changes.mjs";
import { EXIT, main } from "./cli.mjs";
import { loadCatalog, STRENGTHS } from "./model.mjs";
import { entryPath } from "./paths.mjs";
import { gitSource, workingTreeSource } from "./sources.mjs";
import {
  captureIo,
  catalogFrom,
  domainMarkdown,
  entryMarkdown,
  gitRepoWith,
  minimalCatalogFiles,
  POSITIVE_SECTIONS,
  writeFiles,
} from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const VOCABULARY = "catalog/applicability-vocabulary.yml";
const BOTH_DIMENSIONS =
  "dimensions:\n  workload-type:\n    values:\n      - online\n      - batch\n  data-classification:\n    values:\n      - restricted\n";

test("B37: a Discouraged or Prohibited entry that no entry is an alternative to passes", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/plain-ftp.md": entryMarkdown(
      { id: "plain-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Sends credentials and data in clear text. Kept for compliance reference." },
    ),
  });
  assert.deepEqual(validateCatalog({ head, base: catalogFrom(minimalCatalogFiles()) }).errors, []);
});

test("B7: a pull request that adds a domain, a vocabulary value and linked entries passes validate --only rules --base", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  repo.commit({
    [VOCABULARY]: BOTH_DIMENSIONS,
    "catalog/domains/payments.md": domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
      lastConfirmed: "2026-11-30",
    }),
    "catalog/technologies/event-streaming.md": entryMarkdown(
      {
        id: "event-streaming",
        kind: "TechnologyChoice",
        title: "Event streaming",
        strength: "Preferred",
        category: "PlatformService",
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: "online" }],
        sources: [
          { title: "Event-driven architecture style, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven" },
          {
            repository: "example-org/integration-knowledge",
            path: "pages/event-streaming.md",
            revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
            confluencePageId: "123456",
            confluenceVersion: 7,
          },
        ],
      },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
    "catalog/technologies/status-page.md": entryMarkdown(
      {
        id: "status-page",
        kind: "TechnologyChoice",
        title: "Hosted status page",
        strength: "Permitted",
        category: "SaasApplication",
        domains: ["payments"],
        applicability: [{ dimension: "data-classification", value: "restricted" }],
      },
      POSITIVE_SECTIONS,
    ),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration", "payments"] },
      {
        ...POSITIVE_SECTIONS,
        "Included technology choices": "- [Event streaming](../technologies/event-streaming.md)",
        "Related patterns": "- [Circuit breaker](circuit-breaker.md)",
      },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", repo.first], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("one run reports every rule a pull request breaks", () => {
  const tagged = (id, kind, value) =>
    entryMarkdown(
      { id, kind, title: id, strength: "Permitted", domains: ["integration"], applicability: [{ dimension: "workload-type", value }] },
      POSITIVE_SECTIONS,
    );
  const repo = gitRepoWith({ ...minimalCatalogFiles(), "catalog/technologies/batch-runner.md": tagged("batch-runner", "TechnologyChoice", "batch") });
  writeFiles(repo.root, {
    [VOCABULARY]: "dimensions:\n  workload-type:\n    values:\n      - online\n",
    "catalog/patterns/batch-runner.md": tagged("batch-runner", "ArchitecturePattern", "online"),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      {
        id: "bulkhead",
        kind: "ArchitecturePattern",
        title: "Bulkhead",
        strength: "Permitted",
        domains: ["integration"],
        sources: [{ repository: "example-org/integration-knowledge", path: "pages/bulkhead.md", revision: "main" }],
      },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Retry](retry-with-backoff.md)", "Trade-offs": "> Guidance: Optional." },
    ),
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
      authority: "Integration design authority",
    }),
    "catalog/technologies/legacy-esb.md": null,
  });
  const result = validateCatalog({
    head: loadCatalog(workingTreeSource(repo.root)),
    base: loadCatalog(gitSource(repo.first, repo.root)),
    changes: changesBetween(repo.first, null, repo.root),
  });
  const rules = new Set(result.errors.map((f) => f.rule));
  for (const rule of ["vocabulary", "ids", "references", "domains", "guidance-text", "citations", "deletion"]) assert.ok(rules.has(rule), `${rule} reports`);
});

/**
 * @param {number} count
 * @returns {Record<string, string>} The minimal catalog plus count generated entries of both kinds
 *   and every strength, linked to one another and tagged.
 */
function generatedCatalog(count) {
  const files = minimalCatalogFiles();
  const idOf = (n) => `entry-${String(n).padStart(4, "0")}`;
  for (let n = 0; n < count; n += 1) {
    const kind = n % 2 === 0 ? "ArchitecturePattern" : "TechnologyChoice";
    const strength = STRENGTHS[n % STRENGTHS.length];
    const sections = strength === "Preferred" || strength === "Permitted" ? { ...POSITIVE_SECTIONS } : { Reason: "Kept for reference." };
    if (kind === "ArchitecturePattern" && n + 1 < count) {
      sections["Included technology choices"] = `- [Entry ${n + 1}](../technologies/${idOf(n + 1)}.md)`;
    }
    if (kind === "ArchitecturePattern" && n >= 2) sections["Related patterns"] = `- [Entry ${n - 2}](${idOf(n - 2)}.md)`;
    if (kind === "TechnologyChoice" && n >= 3) sections["Alternative to"] = `- [Entry ${n - 2}](${idOf(n - 2)}.md)`;
    const id = idOf(n);
    files[entryPath(kind, id)] = entryMarkdown(
      {
        id,
        kind,
        title: `Entry ${n}`,
        strength,
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: n % 3 === 0 ? "batch" : "online" }],
      },
      sections,
    );
  }
  return files;
}

test("Q1: validate --only rules --base checks a pull request against a catalog of 1,000 entries within 60 seconds", async () => {
  const repo = gitRepoWith(generatedCatalog(1000));
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Entry 0](entry-0000.md)" },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  const started = performance.now();
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.OK, c.stdout());
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 60000, `took ${Math.round(elapsed)} ms`);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/rules/deletion.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: FAIL, 3 of the 8 tests: the two B9 tests that expect a finding get none, and "one run
reports every rule a pull request breaks" fails with `deletion reports`. The other 5 pass.

- [ ] **Step 3: Write the deletion rule**

File: scripts/catalog/rules/deletion.mjs

```js
// Approved entries are not deleted (B9). The initial release has no retirement: guidance is
// withdrawn by changing its strength (B24), and the entry stays for reference, with its history.

import { finding } from "../findings.mjs";

const RULE = "deletion";

/** B9: a pull request cannot delete an entry that is on the base. */
export const deletionRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} One error for each deleted entry that the base
   *   holds; none without a base.
   */
  check({ base, changes }) {
    if (!base) return [];
    const approved = new Map(base.entries.map((entry) => [entry.path, entry]));
    return changes
      .filter((change) => change.status === "D" && approved.has(change.path))
      .map((change) =>
        finding(
          RULE,
          change.path,
          "file",
          `the approved entry "${approved.get(change.path).id}" cannot be deleted: retiring entries is not supported in the initial release. Withdraw its guidance by changing its strength, for example to Discouraged, and keep the entry for reference`,
        ),
      );
  },
};
```

- [ ] **Step 4: Register the rule**

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { citationsRule } from "./citations.mjs";
import { controlledValuesRule } from "./controlled-values.mjs";
import { deletionRule } from "./deletion.mjs";
import { domainsRule } from "./domains.mjs";
import { guidanceTextRule } from "./guidance-text.mjs";
import { identityRule } from "./identity.mjs";
import { idsRule } from "./ids.mjs";
import { referencesRule } from "./references.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [
  identityRule,
  requiredContentRule,
  controlledValuesRule,
  vocabularyRule,
  idsRule,
  referencesRule,
  domainsRule,
  guidanceTextRule,
  citationsRule,
  deletionRule,
];
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/rules/deletion.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: PASS, 8 tests.

- [ ] **Step 6: Delete an approved entry and see validate refuse it**

```
git rm -q catalog/patterns/circuit-breaker.md
node scripts/catalog.mjs validate --base HEAD
```

Expected: exit code 2, and:

```
Validation rules: 1 error, 0 warnings
error   catalog/patterns/circuit-breaker.md  file: the approved entry "circuit-breaker" cannot be deleted: retiring entries is not supported in the initial release. Withdraw its guidance by changing its strength, for example to Discouraged, and keep the entry for reference
```

Then put the entry back:

Run: `git restore --staged --worktree catalog/patterns/circuit-breaker.md`
Expected: `git status` shows only the files this task changed.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (342, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): reject deleting an approved entry"
git push
```

### Task 47: A stale authority is flagged

**Files:**
- Create: `scripts/catalog/rules/stale-authority.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Modify: `scripts/catalog/pull-request.test.mjs`
- Test: `scripts/catalog/rules/stale-authority.test.mjs`

**Interfaces:**

Consumes `finding` and `readableDomains` (Task 3), `domainAuthority` (Task 21), and the rule
context's `now` (Task 4), which tests inject so that date rules are repeatable. Produces the
`stale-authority` rule (B44). A `GuidanceDomain` with an authority and a `lastConfirmed` date more
than 180 whole days, counted in UTC, before `now` gets a warning naming the domain, the authority
and the date. A warning reports and does not fail, so the check passes. A domain with no authority,
or no `lastConfirmed`, gets none, and a date that is not a real one is left to the domains rule,
which already reports it. The rule runs last.

In `pull-request.test.mjs`, the B7 test's new domain is now confirmed 30 days before the test runs,
through a `daysAgo` helper, so that it never grows stale. The test that one run reports every rule
gives the integration domain a date in 2020 and now reads warnings as well as errors.

```js
// scripts/catalog/rules/stale-authority.mjs
export const STALE_AFTER_DAYS = 180;
/**
 * @param {string} date  YYYY-MM-DD.  @param {Date} now
 * @returns {number|null} Whole days from that date to now's date, in UTC; null when the date is not a real one.
 */
export function daysSince(date, now) {}
/** B44: warns when an assigned authority was last confirmed more than 180 days ago. */
export const staleAuthorityRule = { id: "stale-authority", check({ head, now }) {} };
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/rules/stale-authority.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { daysSince } from "./stale-authority.mjs";
import { validateCatalog } from "../validate.mjs";
import { captureIo, catalogFrom, domainMarkdown, minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";

const PAYMENTS = "catalog/domains/payments.md";
const NOW = new Date("2026-12-05T10:00:00Z");

/**
 * @param {Record<string, unknown>} changes  Frontmatter for the payments domain, over a domain with
 *   an authority and a contact route.
 * @returns {import("../types.mjs").Catalog}
 */
function withPayments(changes) {
  const frontmatter = {
    id: "payments",
    name: "Payments",
    description: "Taking and refunding payments.",
    authority: "Payments design authority",
    contactRoute: "#payments-design-authority on Slack",
    ...changes,
  };
  for (const [key, value] of Object.entries(frontmatter)) if (value === undefined) delete frontmatter[key];
  return catalogFrom({ ...minimalCatalogFiles(), [PAYMENTS]: domainMarkdown(frontmatter) });
}

test("B44: an authority last confirmed more than 180 days ago passes with a warning naming the domain and the date", () => {
  const { errors, warnings } = validateCatalog({ head: withPayments({ lastConfirmed: "2026-05-01" }), now: NOW });
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
  assert.deepEqual({ ...warnings[0], message: undefined }, { severity: "warning", rule: "stale-authority", file: PAYMENTS, item: "lastConfirmed", message: undefined });
  assert.match(warnings[0].message, /^the authority of GuidanceDomain "payments", Payments design authority, was last confirmed on 2026-05-01, more than 180 days ago; /);
});

test("B44: 180 days is not yet stale, 181 days is", () => {
  assert.equal(daysSince("2026-06-08", NOW), 180);
  assert.deepEqual(validateCatalog({ head: withPayments({ lastConfirmed: "2026-06-08" }), now: NOW }).warnings, []);
  assert.equal(daysSince("2026-06-07", NOW), 181);
  assert.equal(validateCatalog({ head: withPayments({ lastConfirmed: "2026-06-07" }), now: NOW }).warnings.length, 1);
});

test("B44: a domain with no last-confirmed date, or no authority, gets no warning", () => {
  assert.deepEqual(validateCatalog({ head: withPayments({}), now: NOW }).warnings, []);
  const noAuthority = withPayments({ authority: undefined, contactRoute: undefined, lastConfirmed: "2020-01-01" });
  assert.deepEqual(validateCatalog({ head: noAuthority, now: NOW }).warnings, []);
});

test("a date that is not a real one is left to the domains rule", () => {
  assert.equal(daysSince("2026-02-30", NOW), null);
  const { errors, warnings } = validateCatalog({ head: withPayments({ lastConfirmed: "2026-02-30" }), now: NOW });
  assert.deepEqual(warnings, []);
  assert.deepEqual(errors.map((f) => f.rule), ["domains"]);
});

test("B44: validate prints the warning and still passes", async () => {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    [PAYMENTS]: domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
      lastConfirmed: "2020-01-31",
    }),
  });
  const c = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Validation rules: 0 errors, 1 warning\nwarning catalog\/domains\/payments\.md {2}lastConfirmed: the authority of GuidanceDomain "payments"/);
});
```

File: scripts/catalog/pull-request.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesBetween } from "./changes.mjs";
import { EXIT, main } from "./cli.mjs";
import { loadCatalog, STRENGTHS } from "./model.mjs";
import { entryPath } from "./paths.mjs";
import { gitSource, workingTreeSource } from "./sources.mjs";
import {
  captureIo,
  catalogFrom,
  domainMarkdown,
  entryMarkdown,
  gitRepoWith,
  minimalCatalogFiles,
  POSITIVE_SECTIONS,
  writeFiles,
} from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const VOCABULARY = "catalog/applicability-vocabulary.yml";
/**
 * @param {number} days
 * @returns {string} The date that many days before today, as YYYY-MM-DD, so a fixture's
 *   confirmation date never grows stale (B44).
 */
function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const BOTH_DIMENSIONS =
  "dimensions:\n  workload-type:\n    values:\n      - online\n      - batch\n  data-classification:\n    values:\n      - restricted\n";

test("B37: a Discouraged or Prohibited entry that no entry is an alternative to passes", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/plain-ftp.md": entryMarkdown(
      { id: "plain-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Sends credentials and data in clear text. Kept for compliance reference." },
    ),
  });
  assert.deepEqual(validateCatalog({ head, base: catalogFrom(minimalCatalogFiles()) }).errors, []);
});

test("B7: a pull request that adds a domain, a vocabulary value and linked entries passes validate --only rules --base", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  repo.commit({
    [VOCABULARY]: BOTH_DIMENSIONS,
    "catalog/domains/payments.md": domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
      lastConfirmed: daysAgo(30),
    }),
    "catalog/technologies/event-streaming.md": entryMarkdown(
      {
        id: "event-streaming",
        kind: "TechnologyChoice",
        title: "Event streaming",
        strength: "Preferred",
        category: "PlatformService",
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: "online" }],
        sources: [
          { title: "Event-driven architecture style, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven" },
          {
            repository: "example-org/integration-knowledge",
            path: "pages/event-streaming.md",
            revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
            confluencePageId: "123456",
            confluenceVersion: 7,
          },
        ],
      },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
    "catalog/technologies/status-page.md": entryMarkdown(
      {
        id: "status-page",
        kind: "TechnologyChoice",
        title: "Hosted status page",
        strength: "Permitted",
        category: "SaasApplication",
        domains: ["payments"],
        applicability: [{ dimension: "data-classification", value: "restricted" }],
      },
      POSITIVE_SECTIONS,
    ),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration", "payments"] },
      {
        ...POSITIVE_SECTIONS,
        "Included technology choices": "- [Event streaming](../technologies/event-streaming.md)",
        "Related patterns": "- [Circuit breaker](circuit-breaker.md)",
      },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", repo.first], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("one run reports every rule a pull request breaks", () => {
  const tagged = (id, kind, value) =>
    entryMarkdown(
      { id, kind, title: id, strength: "Permitted", domains: ["integration"], applicability: [{ dimension: "workload-type", value }] },
      POSITIVE_SECTIONS,
    );
  const repo = gitRepoWith({ ...minimalCatalogFiles(), "catalog/technologies/batch-runner.md": tagged("batch-runner", "TechnologyChoice", "batch") });
  writeFiles(repo.root, {
    [VOCABULARY]: "dimensions:\n  workload-type:\n    values:\n      - online\n",
    "catalog/patterns/batch-runner.md": tagged("batch-runner", "ArchitecturePattern", "online"),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      {
        id: "bulkhead",
        kind: "ArchitecturePattern",
        title: "Bulkhead",
        strength: "Permitted",
        domains: ["integration"],
        sources: [{ repository: "example-org/integration-knowledge", path: "pages/bulkhead.md", revision: "main" }],
      },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Retry](retry-with-backoff.md)", "Trade-offs": "> Guidance: Optional." },
    ),
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
      authority: "Integration design authority",
      lastConfirmed: "2020-01-31",
    }),
    "catalog/technologies/legacy-esb.md": null,
  });
  const result = validateCatalog({
    head: loadCatalog(workingTreeSource(repo.root)),
    base: loadCatalog(gitSource(repo.first, repo.root)),
    changes: changesBetween(repo.first, null, repo.root),
  });
  const rules = new Set([...result.errors, ...result.warnings].map((f) => f.rule));
  for (const rule of ["vocabulary", "ids", "references", "domains", "guidance-text", "citations", "deletion", "stale-authority"]) {
    assert.ok(rules.has(rule), `${rule} reports`);
  }
});

/**
 * @param {number} count
 * @returns {Record<string, string>} The minimal catalog plus count generated entries of both kinds
 *   and every strength, linked to one another and tagged.
 */
function generatedCatalog(count) {
  const files = minimalCatalogFiles();
  const idOf = (n) => `entry-${String(n).padStart(4, "0")}`;
  for (let n = 0; n < count; n += 1) {
    const kind = n % 2 === 0 ? "ArchitecturePattern" : "TechnologyChoice";
    const strength = STRENGTHS[n % STRENGTHS.length];
    const sections = strength === "Preferred" || strength === "Permitted" ? { ...POSITIVE_SECTIONS } : { Reason: "Kept for reference." };
    if (kind === "ArchitecturePattern" && n + 1 < count) {
      sections["Included technology choices"] = `- [Entry ${n + 1}](../technologies/${idOf(n + 1)}.md)`;
    }
    if (kind === "ArchitecturePattern" && n >= 2) sections["Related patterns"] = `- [Entry ${n - 2}](${idOf(n - 2)}.md)`;
    if (kind === "TechnologyChoice" && n >= 3) sections["Alternative to"] = `- [Entry ${n - 2}](${idOf(n - 2)}.md)`;
    const id = idOf(n);
    files[entryPath(kind, id)] = entryMarkdown(
      {
        id,
        kind,
        title: `Entry ${n}`,
        strength,
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: n % 3 === 0 ? "batch" : "online" }],
      },
      sections,
    );
  }
  return files;
}

test("Q1: validate --only rules --base checks a pull request against a catalog of 1,000 entries within 60 seconds", async () => {
  const repo = gitRepoWith(generatedCatalog(1000));
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Entry 0](entry-0000.md)" },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  const started = performance.now();
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.OK, c.stdout());
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 60000, `took ${Math.round(elapsed)} ms`);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/rules/stale-authority.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: FAIL: `stale-authority.test.mjs` with `Cannot find module` for `./stale-authority.mjs`,
and "one run reports every rule a pull request breaks" with `stale-authority reports`. The other 3
tests in `pull-request.test.mjs` pass.

- [ ] **Step 3: Write the stale-authority rule**

File: scripts/catalog/rules/stale-authority.mjs

```js
// A stale authority is flagged (B44). A GuidanceDomain whose authority was last confirmed more
// than 180 days before the check runs gets a warning, which reports and does not fail, so the
// catalog's maintainers confirm the authority again. A domain with no authority, or with no
// confirmation date, gets none.

import { finding } from "../findings.mjs";
import { domainAuthority, readableDomains } from "../model.mjs";

const RULE = "stale-authority";

/** How many days an authority's confirmation lasts before it is flagged. */
export const STALE_AFTER_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Counts whole days from a date to a moment, in UTC.
 * @param {string} date  YYYY-MM-DD.
 * @param {Date} now
 * @returns {number|null} The days from the start of that date to the start of now's date, or null
 *   when the date is not a real one (the domains rule reports it).
 */
export function daysSince(date, now) {
  if (typeof date !== "string" || !DATE.test(date)) return null;
  const then = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(then) || new Date(then).toISOString().slice(0, 10) !== date) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((today - then) / DAY_MS);
}

/** B44: warns when an assigned authority was last confirmed more than 180 days ago. */
export const staleAuthorityRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only.
   */
  check({ head, now }) {
    const findings = [];
    for (const domain of readableDomains(head)) {
      const { authority } = domainAuthority(domain);
      const { lastConfirmed } = domain.doc.frontmatter;
      if (!authority || lastConfirmed === undefined || lastConfirmed === null) continue;
      const days = daysSince(lastConfirmed, now);
      if (days === null || days <= STALE_AFTER_DAYS) continue;
      findings.push(
        finding(
          RULE,
          domain.path,
          "lastConfirmed",
          `the authority of GuidanceDomain "${domain.id}", ${authority}, was last confirmed on ${lastConfirmed}, more than ${STALE_AFTER_DAYS} days ago; confirm it with them and update lastConfirmed, or remove the authority if it no longer answers for the domain`,
          "warning",
        ),
      );
    }
    return findings;
  },
};
```

- [ ] **Step 4: Register the rule**

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { citationsRule } from "./citations.mjs";
import { controlledValuesRule } from "./controlled-values.mjs";
import { deletionRule } from "./deletion.mjs";
import { domainsRule } from "./domains.mjs";
import { guidanceTextRule } from "./guidance-text.mjs";
import { identityRule } from "./identity.mjs";
import { idsRule } from "./ids.mjs";
import { referencesRule } from "./references.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { staleAuthorityRule } from "./stale-authority.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [
  identityRule,
  requiredContentRule,
  controlledValuesRule,
  vocabularyRule,
  idsRule,
  referencesRule,
  domainsRule,
  guidanceTextRule,
  citationsRule,
  deletionRule,
  staleAuthorityRule,
];
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/rules/stale-authority.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: PASS, 9 tests.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (347, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): warn when a domain's authority is stale"
git push
```

### Task 48: Gaps in authority are visible

**Files:**
- Modify: `scripts/catalog/generate.mjs`
- Modify: `scripts/catalog/commands/build.test.mjs`
- Modify: `catalog/domains/README.md` (generated)
- Test: `scripts/catalog/domain-gaps.test.mjs`

**Interfaces:**

Consumes `renderDomainDirectory` (Task 24), `domainAuthority` (Task 21), `readableDomains` and
`readableEntries` (Task 3), and the build subcommand (Task 25). Produces B47. The guidance domain
directory gains the section "Domains with no authority yet", between the table and the closing line
that gives the catalog's contact route. It says how many of the domains have no authority yet, then
lists each, linked to its file, with how many entries name it, most entries first and then by id.
An entry that names a domain twice counts once. When every domain has an authority, the section says
so. The directory is generated text, so `build` writes the section, and `build --check` fails until
it is there.

Because the directory now counts entries, it changes whenever an entry's domains change. The B38
build test therefore expects `build` to update the directory as well as the later entry, and is
renamed to say what it protects: the earlier entry's file never changes.

```js
// scripts/catalog/generate.mjs (added)
export const GAPS_HEADING = "## Domains with no authority yet";
/** @returns {Map<string, number>} Domain id → how many readable entries name it, each entry once. */
export function entryCounts(catalog) {}
/** Now also adds the GAPS_HEADING section, before the catalog's contact route. */
export function renderDomainDirectory(catalog) {}
```

The seed catalog's section reads:

```md
## Domains with no authority yet

2 of 2 domains have no authority yet. Each is listed with how many entries belong to it.

- [Integration](integration.md): 1 entry
- [Identity and access](identity-and-access.md): 0 entries
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/domain-gaps.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { entryCounts, GAPS_HEADING, renderDomainDirectory } from "./generate.mjs";
import { captureIo, catalogFrom, domainMarkdown, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PAYMENTS = domainMarkdown({
  id: "payments",
  name: "Payments",
  description: "Taking and refunding payments.",
  authority: "Payments design authority",
  contactRoute: "#payments-design-authority on Slack",
});

/**
 * @returns {Record<string, string>} The minimal catalog, whose integration domain has no authority
 *   and two entries, with payments, which has one, a data domain with none and no entries, and a
 *   bulkhead pattern in both integration and payments.
 */
function files() {
  return {
    ...minimalCatalogFiles(),
    "catalog/domains/payments.md": PAYMENTS,
    "catalog/domains/data.md": domainMarkdown({ id: "data", name: "Data", description: "Stores, streams and reports." }),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration", "payments", "integration"] },
      POSITIVE_SECTIONS,
    ),
  };
}

/**
 * @param {string} text  The directory.
 * @returns {string[]} The lines of its section on domains with no authority, up to the blank line
 *   before the catalog's contact route.
 */
function gapSection(text) {
  const lines = text.split("\n");
  const start = lines.indexOf(GAPS_HEADING);
  assert.ok(start > 0, "the directory has the section");
  return lines.slice(start, lines.findIndex((line, i) => i > start && line.startsWith("Where a domain has no authority")) - 1);
}

test("B47: the directory shows which domains have no authority and how many entries each holds, most entries first", () => {
  assert.deepEqual(gapSection(renderDomainDirectory(catalogFrom(files()))), [
    "## Domains with no authority yet",
    "",
    "2 of 3 domains have no authority yet. Each is listed with how many entries belong to it.",
    "",
    "- [Integration](integration.md): 3 entries",
    "- [Data](data.md): 0 entries",
  ]);
});

test("B47: entries of both kinds are counted, once each, however often an entry names the domain", () => {
  const counts = entryCounts(catalogFrom(files()));
  assert.deepEqual(Object.fromEntries(counts), { integration: 3, payments: 1 });
});

test("B47: when every domain has an authority, the directory says so", () => {
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/domains/integration.md": PAYMENTS.replaceAll("payments", "integration") });
  assert.deepEqual(gapSection(renderDomainDirectory(catalog)), [GAPS_HEADING, "", "Every domain has an authority."]);
});

test("B47: one domain with no authority is counted in the singular, and the catalog's contact route still ends the file", () => {
  const text = renderDomainDirectory(catalogFrom(minimalCatalogFiles()));
  assert.deepEqual(gapSection(text).slice(2), ["1 of 1 domain has no authority yet. Each is listed with how many entries belong to it.", "", "- [Integration](integration.md): 2 entries"]);
  assert.ok(text.endsWith("\nWhere a domain has no authority assigned yet, ask the catalog first: Raise an issue in the catalog repository.\n"));
});

test("B47: build writes the section into the directory, and build --check fails until it is there", async () => {
  const root = tempDir();
  writeFiles(root, files());
  const check = captureIo({ cwd: root });
  assert.equal(await main(["build", "--check"], check.io), EXIT.FAILED);
  assert.equal(await main(["build"], captureIo({ cwd: root }).io), EXIT.OK);
  assert.match(readFileSync(join(root, "catalog/domains/README.md"), "utf8"), /\n## Domains with no authority yet\n\n2 of 3 domains have no authority yet\./);
  assert.equal(await main(["build", "--check"], captureIo({ cwd: root }).io), EXIT.OK);
});
```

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

test("B38: after a later entry records that it is an alternative, build never changes the earlier entry's file", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    "catalog/technologies/event-streaming.md": entryMarkdown(
      { id: "event-streaming", kind: "TechnologyChoice", title: "Event streaming", strength: "Preferred", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
  });
  const build = await catalog(root, ["build"]);
  // The directory changes too, because it counts the integration domain's entries (B47).
  assert.equal(build.stdout, "Updated catalog/domains/README.md\nUpdated catalog/technologies/event-streaming.md\nGenerated text: 2 files updated\n");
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

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/domain-gaps.test.mjs scripts/catalog/commands/build.test.mjs`
Expected: FAIL: `domain-gaps.test.mjs` with `does not provide an export named 'GAPS_HEADING'`, and
the B38 build test, because the directory is not updated yet. The other 7 build tests pass.

- [ ] **Step 3: Add the section to the directory**

File: scripts/catalog/generate.mjs

```js
// Generated sections (C4): the text derived from other files, written by the build subcommand so
// that it is never edited by hand. The "Who to ask" block in each entry shows each of its domains
// with the authority and contact route, or that none is assigned and the catalog's own contact
// route (B39, B46). The guidance domain directory lists every domain in one file (B43), and the
// domains with no authority yet with how many entries each holds, so the gaps are visible (B47).

import { replaceGeneratedBlock } from "./markdown.mjs";
import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
import { FILES } from "./paths.mjs";

/** The name of the generated block in each entry, between its marker lines. */
export const WHO_TO_ASK = "who-to-ask";

/** The first line of the guidance domain directory. */
export const DIRECTORY_HEADER = "<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->";

/** The heading of the directory's section listing the domains with no authority yet (B47). */
export const GAPS_HEADING = "## Domains with no authority yet";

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
 * @param {number} count
 * @returns {string} "1 entry" or "<count> entries".
 */
function entries(count) {
  return count === 1 ? "1 entry" : `${count} entries`;
}

/**
 * Counts the entries that name each domain.
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, number>} Domain id → how many readable entries name it; an entry naming a
 *   domain twice counts once.
 */
export function entryCounts(catalog) {
  const counts = new Map();
  for (const entry of readableEntries(catalog)) {
    const ids = Array.isArray(entry.doc.frontmatter.domains) ? new Set(entry.doc.frontmatter.domains) : new Set();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/**
 * Renders the section listing the domains with no authority yet (B47).
 * @param {import("./types.mjs").DomainFile[]} domains  Every readable domain.
 * @param {Map<string, number>} counts  From entryCounts.
 * @returns {string[]} The section's lines: its heading, a sentence saying how many of the domains
 *   have no authority, then one bullet for each with its entry count, most entries first, then by id; or
 *   a sentence saying every domain has one.
 */
function gapLines(domains, counts) {
  const gaps = domains
    .filter((domain) => !domainAuthority(domain).authority)
    .map((domain) => ({ domain, count: counts.get(domain.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.domain.id.localeCompare(b.domain.id));
  const lines = [GAPS_HEADING, ""];
  if (gaps.length === 0) return [...lines, "Every domain has an authority."];
  const noun = domains.length === 1 ? "domain" : "domains";
  lines.push(`${gaps.length} of ${domains.length} ${noun} ${gaps.length === 1 ? "has" : "have"} no authority yet. Each is listed with how many entries belong to it.`, "");
  for (const { domain, count } of gaps) lines.push(`- [${domainName(domain)}](${domain.id}.md): ${entries(count)}`);
  return lines;
}

/**
 * Renders the guidance domain directory, catalog/domains/README.md: every domain with its
 * description, authority and contact route, or that no authority is assigned yet (B43, B46), then
 * the domains with no authority yet with their entry counts (B47).
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {string} The file's whole text, ending in a newline.
 */
export function renderDomainDirectory(catalog) {
  const domains = [...readableDomains(catalog)].sort((a, b) => a.id.localeCompare(b.id));
  const rows = domains.map((domain) => {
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
    ...gapLines(domains, entryCounts(catalog)),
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

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/domain-gaps.test.mjs scripts/catalog/commands/build.test.mjs`
Expected: PASS, 13 tests.

- [ ] **Step 5: Regenerate the directory**

Run: `node scripts/catalog.mjs build --check`
Expected: exit code 2, listing `catalog/domains/README.md`, then `run: node scripts/catalog.mjs
build`.

Run: `node scripts/catalog.mjs build`
Expected:

```
Updated catalog/domains/README.md
Generated text: 1 file updated
```

The directory then reads exactly as follows.

File: catalog/domains/README.md

```md
<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->

# Guidance domains

Every guidance domain in the catalog, with the authority that answers for it and how to reach them. Each domain is defined in its own file in this folder.

| Domain | Description | Authority | Contact route |
| --- | --- | --- | --- |
| [Identity and access](identity-and-access.md) | How people and services sign in and what they may do, including identity providers, single sign-on, tokens and authorisation. | No authority assigned yet | The catalog's contact route, below |
| [Integration](integration.md) | How applications exchange data and events with each other and with partners, including APIs, messaging and resilience between services. | No authority assigned yet | The catalog's contact route, below |

## Domains with no authority yet

2 of 2 domains have no authority yet. Each is listed with how many entries belong to it.

- [Integration](integration.md): 1 entry
- [Identity and access](identity-and-access.md): 0 entries

Where a domain has no authority assigned yet, ask the catalog first: Raise an issue in the architecture-catalog repository.
```

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (352, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): show domains with no authority in the directory"
git push
```

### Task 49: Every source in full in the index

**Files:**
- Modify: `scripts/catalog/index-builder.mjs`
- Modify: `docs/semantic-index-format.md`
- Test: `scripts/catalog/index-sources.test.mjs`

**Interfaces:**

Consumes `buildIndex` (Task 9), and `EXTERNAL_FIELDS`, `REPOSITORY_FIELDS` and
`isRepositoryCitation` (Task 41). Produces B59. Each entry's record in the `SemanticIndex` carries
every `SourceCitation` the entry gives, with every field of its shape that the entry gives, the value
unchanged and in a fixed order: `repository`, `path`, `revision`, `title`, `confluencePageId` and
`confluenceVersion` for a path in a `GroupRepository`, and `title` and `url` for an external
reference. Items that are not objects, and fields of neither shape, are left out; the citations rule
already fails both, so a published index never meets them. The index format does not change, so its
version stays as it is. The format description gains a paragraph saying that the record shows the
same sources as the entry's own file, and how to find every entry that drew on one repository.

The entry's own file already shows every citation in full in its frontmatter, which the GitHub web
view renders as a table (Q7). The tests check that too, and that searching the catalog's files for a
repository's name finds the entries that cite it. Nothing flags or judges a source (U54).

```js
// scripts/catalog/index-builder.mjs (added)
/**
 * @param {unknown} sources  The entry's sources, as its frontmatter gives them.
 * @returns {object[]} One item for each citation, every field of its shape the entry gives, unchanged.
 */
export function sourceRecords(sources) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/index-sources.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, checkIndex, sourceRecords } from "./index-builder.mjs";
import { parseDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PAYMENTS = "example-org/payments-knowledge";
const RESILIENCE = {
  repository: PAYMENTS,
  path: "pages/resilience.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  title: "Resilience standards",
  confluencePageId: "123456",
  confluenceVersion: 7,
};
const AZURE = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };

/**
 * @param {string} id
 * @param {object[]} sources
 * @returns {string} A Permitted pattern citing the sources.
 */
function pattern(id, sources) {
  return entryMarkdown({ id, kind: "ArchitecturePattern", title: id, strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS);
}

/**
 * @returns {{root: string, index: object}} A catalog on disk where two entries draw on the payments
 *   repository and one on another, and its index.
 */
async function catalogAndIndex() {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    "catalog/patterns/bulkhead.md": pattern("bulkhead", [{ path: "pages/bulkhead.md", revision: "3f2a9c1", repository: PAYMENTS }, AZURE]),
    "catalog/patterns/retry-with-backoff.md": pattern("retry-with-backoff", [RESILIENCE]),
    "catalog/patterns/timeouts.md": pattern("timeouts", [{ repository: "example-org/platform-notes", path: "timeouts.md", revision: "0a1b2c3" }]),
  });
  const index = await buildIndex({
    catalog: loadCatalog(workingTreeSource(root)),
    revision: "0123456789abcdef0123456789abcdef01234567",
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-05T10:00:00.000Z",
  });
  return { root, index };
}

test("B59: every SourceCitation reaches the entry's record in full: repository, path, revision, original page, and external title and URL", async () => {
  const { index } = await catalogAndIndex();
  const record = (id) => index.records.find((r) => r.id === id);
  assert.deepEqual(record("retry-with-backoff").sources, [RESILIENCE]);
  assert.deepEqual(record("bulkhead").sources, [{ repository: PAYMENTS, path: "pages/bulkhead.md", revision: "3f2a9c1" }, AZURE]);
  assert.deepEqual(Object.keys(record("bulkhead").sources[0]), ["repository", "path", "revision"], "fields come in one order, whatever order the entry wrote them in");
  assert.deepEqual(record("legacy-esb").sources, []);
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("B59: reading the index finds every entry that drew on one group repository", async () => {
  const { index } = await catalogAndIndex();
  const drewOn = (repository) =>
    index.records.filter((r) => r.type === "entry" && r.sources.some((source) => source.repository === repository)).map((r) => r.id);
  assert.deepEqual(drewOn(PAYMENTS), ["bulkhead", "retry-with-backoff"]);
  assert.deepEqual(drewOn("example-org/platform-notes"), ["timeouts"]);
});

test("B59: the entry's own file shows every citation in full, and searching the catalog's text for the repository finds it", async () => {
  const { root } = await catalogAndIndex();
  const text = readFileSync(join(root, "catalog/patterns/retry-with-backoff.md"), "utf8");
  assert.deepEqual(parseDocument(text).frontmatter.sources, [RESILIENCE]);
  for (const line of ["repository: example-org/payments-knowledge", "path: pages/resilience.md", "revision: 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f", "confluencePageId: \"123456\"", "confluenceVersion: 7"]) {
    assert.match(text, new RegExp(`^ +(- )?${line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"), line);
  }
});

test("items that are not citations, and fields of neither shape, are left out of the record", () => {
  assert.deepEqual(sourceRecords(undefined), []);
  assert.deepEqual(sourceRecords(["a note", null, { title: "T", url: "https://example.com/", note: "x" }]), [{ title: "T", url: "https://example.com/" }]);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/index-sources.test.mjs`
Expected: FAIL, with `does not provide an export named 'sourceRecords'`.

- [ ] **Step 3: Copy each citation in full into the record**

File: scripts/catalog/index-builder.mjs

```js
// The index builder (C7): builds the SemanticIndex for one CatalogRevision and checks it before
// it can be published (B12, B19, B50, Q6, ADR 0004). Each entry's record carries its links both
// ways and each of its domains with the authority and contact route (B21, B24, B38, B39, B46).
// Each embedder adds one vector set, carrying its search thresholds from catalog/search.yml (C6).
// Every SourceCitation reaches its entry's record in full (B59).

import { encodeVector } from "./embedders/vectors.mjs";
import { findSection, sectionText } from "./markdown.mjs";
import { deriveRelationships, domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
import { FILES } from "./paths.mjs";
import { EXTERNAL_FIELDS, isRepositoryCitation, REPOSITORY_FIELDS } from "./rules/citations.mjs";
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
 * Copies an entry's sources into its record, every field in full (B59).
 * @param {unknown} sources  The entry's sources, as its frontmatter gives them.
 * @returns {object[]} One item for each citation: a repository citation with repository, path,
 *   revision, title, confluencePageId and confluenceVersion, or an external reference with title
 *   and url, each field the entry gives, its value unchanged, in that order. Items that are not
 *   objects, and fields that belong to neither shape, are left out; the citations rule fails both.
 */
export function sourceRecords(sources) {
  if (!Array.isArray(sources)) return [];
  return sources
    .filter((source) => source !== null && typeof source === "object" && !Array.isArray(source))
    .map((source) => {
      const fields = isRepositoryCitation(source) ? REPOSITORY_FIELDS : EXTERNAL_FIELDS;
      return Object.fromEntries(fields.filter((field) => source[field] !== undefined && source[field] !== null).map((field) => [field, source[field]]));
    });
}

/**
 * The text an entry is embedded from: its title, summary, description or reason, agent
 * considerations and when to use it, one per line, leaving out what the entry does not have.
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string}
 */
export function entryPassage(entry) {
  const { doc } = entry;
  const parts = [
    doc.frontmatter.title,
    summarise(sectionText(doc, "Description") || sectionText(doc, "Reason")),
    sectionText(doc, "Description"),
    sectionText(doc, "Reason"),
    ...(findSection(doc, "Agent considerations")?.items ?? []),
    sectionText(doc, "When to use"),
  ];
  return parts.filter((part) => typeof part === "string" && part.trim() !== "").join("\n");
}

/**
 * The text a domain is embedded from: its name, its description, and "Who decides <name>", so a
 * question about who has authority finds the domain (B42).
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string}
 */
export function domainPassage(domain) {
  const name = domain.doc.frontmatter.name ?? domain.id;
  return [name, domain.doc.frontmatter.description ?? "", `Who decides ${name}`].filter((part) => part.trim() !== "").join("\n");
}

/**
 * Reads an embedder's thresholds from catalog/search.yml.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {string} id  The embedder's id.
 * @returns {{relevance: number, tieMargin: number, duplicate: number}}
 * @throws {Error} When catalog/search.yml has no thresholds for the embedder.
 */
export function thresholdsFor(catalog, id) {
  const settings = catalog.search?.embedders?.[id];
  if (!settings) throw new Error(`${FILES.search} has no thresholds for ${id}`);
  return { relevance: settings.relevanceThreshold, tieMargin: settings.tieMargin, duplicate: settings.duplicateThreshold };
}

/**
 * Builds the index for one CatalogRevision.
 * @param {{catalog: import("./types.mjs").Catalog, revision: string, repository: string, generatedAt?: string, embedders?: import("./embedders/index.mjs").Embedder[]}} input
 *   catalog must be loaded from that revision; each embedder adds one vector set.
 * @returns {Promise<object>} A SemanticIndexFile as 00-overview.md describes.
 * @throws {Error} When catalog/search.yml has no thresholds for one of the embedders.
 */
export async function buildIndex({ catalog, revision, repository, generatedAt = new Date().toISOString(), embedders = [] }) {
  const thresholds = embedders.map((embedder) => thresholdsFor(catalog, embedder.id));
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
      sources: sourceRecords(frontmatter.sources),
    };
  });
  const domainFiles = [...readableDomains(catalog)].sort((a, b) => a.id.localeCompare(b.id));
  const domainRecords = domainFiles.map((domain) => {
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
  const records = [...entryRecords, ...domainRecords];
  const passages = [...entries.map(entryPassage), ...domainFiles.map(domainPassage)];
  const vectorSets = [];
  for (const [at, embedder] of embedders.entries()) {
    const vectors = await embedder.embedPassages(passages);
    vectorSets.push({
      id: embedder.id,
      model: embedder.model,
      modelRevision: embedder.modelRevision,
      modelSha256: embedder.modelSha256,
      dimensions: embedder.dimensions,
      metric: "cosine",
      queryPrefix: embedder.queryPrefix,
      thresholds: thresholds[at],
      vectors: records.map((record, i) => ({ key: record.key, vector: encodeVector(vectors[i]) })),
    });
  }
  return {
    formatVersion: FORMAT_VERSION,
    catalogRevision: revision,
    repository,
    generatedAt,
    catalog: { name: catalog.settings.name ?? "Architecture catalog", contactRoute: catalog.settings.contactRoute ?? "" },
    records,
    vectorSets,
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

- [ ] **Step 4: Describe it in the format description**

File: docs/semantic-index-format.md

````md
# Semantic index format, version 1

The architecture catalog publishes its `SemanticIndex` as one JSON file, `semantic-index.json`,
attached to a release of the catalog's repository after every merge to the default branch. The
newest is marked as the repository's latest release, and its tag is `index-<first seven characters
of the commit>`. This document and the JSON Schema `semantic-index.v1.schema.json`, both attached
to every release, are everything a reader needs. Reading the index needs no code from the
catalog's repository, and the catalog knows nothing about its readers (B19).

## Versioning

`formatVersion` is a semantic version. A change that would break an existing reader, such as
removing or renaming a field or changing its meaning, raises the major number, and the new major
version gets a new schema file. Adding an optional field or a vector set raises the minor number
only. Readers must ignore fields they do not know, and use only the vector sets they understand.

## Top-level fields

| Field | Type | Meaning |
| --- | --- | --- |
| `formatVersion` | text | The format version, `1.<minor>.<patch>` for this document. |
| `catalogRevision` | text | The full 40-character commit of the default branch that the index was built from: the `CatalogRevision`. |
| `repository` | text | The catalog's repository as `owner/name`. |
| `generatedAt` | text | When the index was built, as an ISO 8601 date and time. |
| `catalog` | object | The catalog's `name` and its own `contactRoute`, the first port of call when a domain has no authority yet. |
| `records` | list | One record for every entry and every guidance domain at `catalogRevision`, and nothing else. Entries come first, then domains, each sorted by id. |
| `vectorSets` | list | Zero or more named sets of vectors for searching by meaning. |

Within `catalog`:

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | text | The catalog's name. |
| `contactRoute` | text | How to reach the catalog's maintainers and the compliance team. |

## Entry records

A record whose `type` is `entry` describes one `ArchitecturePattern` or `TechnologyChoice`.

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | text | Always `entry`. |
| `key` | text | `entry:<id>`. Unique across all records, and used by vector sets. |
| `id` | text | The entry's id, unique across both kinds and never changed once merged. |
| `kind` | text | `ArchitecturePattern` or `TechnologyChoice`. |
| `title` | text | The entry's title. |
| `strength` | text | Its `GuidanceStrength`: `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. |
| `summary` | text | One line: the first sentence of its description, or of its reason for a negative entry. |
| `path` | text | The entry's file in the repository. |
| `link` | text | A link to the entry's file at `catalogRevision`. |
| `domains` | list | Each guidance domain the entry belongs to, with `id`, `name`, `authority` and `contactRoute`. Authority and contact route are null when no authority is assigned yet; use `catalog.contactRoute` then. |
| `owner` | text or null | Who maintains the entry's text. |
| `applicability` | list | Its applicability tags, each a `dimension` and `value`. Empty means no structured restriction. |
| `category` | text or null | For a technology choice: `SaasApplication`, `TechnicalTooling`, `PlatformService` or `SoftwareComponent`. |
| `agentConsiderations` | list of text | Each element an agentic tool working on a developer's behalf can consume, one item each. |
| `includedChoices` | list of ids | For a pattern: the technology choices it includes. |
| `relatedPatterns` | list of ids | For a pattern: the patterns it relates to. |
| `alternativeTo` | list of ids | The entries this entry records that it is an alternative to. |
| `includedBy` | list of ids | Derived: the patterns that include this entry. |
| `alternatives` | list | Derived: the entries recorded as alternatives to this one, each with its `id` and `strength`. |
| `sources` | list | Every `SourceCitation` the entry gives, as described below. |

Each item of `sources` is either an external reference or a path in a group repository:

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | text | The reference's title. Required with `url` for an external reference. |
| `url` | text | The reference's address. |
| `repository` | text | The group repository the entry drew on. Required with `path` and `revision` for a repository citation. |
| `path` | text | The path read in that repository. |
| `revision` | text | The repository revision read. |
| `confluencePageId` | text | The original page's id, where the repository records it. |
| `confluenceVersion` | number or text | The original page's version, where the repository records it. |

Every citation the entry gives is in its record, with every field the entry gives for it and the
value unchanged, so the record shows the same sources as the entry's own file (B59). To find every
entry that drew on one group repository, select the entry records with a `sources` item whose
`repository` is that repository. The catalog records sources; it does not judge them.

## Domain records

A record whose `type` is `domain` describes one guidance domain.

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | text | Always `domain`. |
| `key` | text | `domain:<id>`. |
| `id` | text | The domain's id. |
| `name` | text | The domain's name. |
| `description` | text | What decisions the domain covers. |
| `authority` | text or null | Who can answer compliance questions for the domain; null when none is assigned yet. |
| `contactRoute` | text or null | How to reach the authority; null when no authority is assigned yet. |
| `lastConfirmed` | text or null | The date the authority was last confirmed, as `YYYY-MM-DD`. |
| `entryCount` | number | How many entries belong to the domain. |
| `path` | text | The domain's file in the repository. |
| `link` | text | A link to the domain's file at `catalogRevision`. |

## Vector sets

Each vector set holds one vector per record, made by one embedding model. Similarity is cosine
similarity between L2-normalised vectors, which for normalised vectors is their dot product.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | text | The embedder's id, for example `bge-small-en-v1.5-q8`. |
| `model` | text | The model's name. |
| `modelRevision` | text | The model revision the vectors were made with. |
| `modelSha256` | text | SHA-256 of the model's weights file. |
| `dimensions` | number | Length of every vector. |
| `metric` | text | Always `cosine`. |
| `queryPrefix` | text | Text to put before a query before embedding it; empty for none. Records were embedded without it. |
| `thresholds` | object | The search settings tuned for this model, below. |
| `vectors` | list | One item per record: its `key` and its `vector`, base64 of little-endian 32-bit floats. |

Within `thresholds`, every value is a cosine similarity:

| Field | Type | Meaning |
| --- | --- | --- |
| `relevance` | number | A result below this is not shown. |
| `tieMargin` | number | Two results closer than this are treated as equally relevant, and the stronger guidance is listed first. |
| `duplicate` | number | A new description at or above this similarity to an entry is probably a duplicate of it. |

To search, embed the query (with `queryPrefix`) with the same model, compute its cosine
similarity with every vector, and rank the records by it.

## Example

```json
{
  "formatVersion": "1.0.0",
  "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
  "repository": "example-org/architecture-catalog",
  "generatedAt": "2026-12-05T10:00:00.000Z",
  "catalog": { "name": "Architecture catalog", "contactRoute": "Raise an issue" },
  "records": [
    {
      "type": "domain",
      "key": "domain:integration",
      "id": "integration",
      "name": "Integration",
      "description": "How applications exchange data.",
      "authority": null,
      "contactRoute": null,
      "lastConfirmed": null,
      "entryCount": 0,
      "path": "catalog/domains/integration.md",
      "link": "https://github.com/example-org/architecture-catalog/blob/0123456789abcdef0123456789abcdef01234567/catalog/domains/integration.md"
    }
  ],
  "vectorSets": []
}
```
````

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/index-sources.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (356, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): carry every source citation in full into the index"
git push
```

### Task 50: Search can be narrowed by strength and applicability

**Files:**
- Modify: `scripts/catalog/search.mjs`
- Modify: `scripts/catalog/commands/search.mjs`
- Test: `scripts/catalog/search-filters.test.mjs`

**Interfaces:**

Consumes `rank`, `searchWith` (Task 29) and `formatResults` (Task 31), the search subcommand (Task
31), and `STRENGTHS` (Task 3). Produces B18:

- `search --strength <strength>` returns only entries with that `GuidanceStrength`. It can be given
  more than once, and an entry with any of the strengths named passes.
- `search --tag <dimension:value>` returns only entries with that `ApplicabilityTag`, matched
  literally. It can be given more than once, and an entry must have every tag named. An entry with
  no tag in that dimension does not pass.
- With any filter, domains are not results, because a filter is about entries. When no entry passes
  the filters and the relevance threshold, the search says so and still names the closest domains
  to ask (B41).
- The output's second line says which filters applied, such as `Only entries with strength
  Permitted, tag workload-type: online`.
- A strength that is not one of the four, or a tag without a dimension and a value, is a usage
  error.

The filters run over records the search has already scored, so they add no measurable time (Q4).

```js
// scripts/catalog/search.mjs (added)
/** @typedef {{strengths: string[], tags: {dimension: string, value: string}[]}} Filters */
export const NO_FILTERS = Object.freeze({ strengths: [], tags: [] });
/** @returns {{dimension: string, value: string}} @throws {Error} When it is not dimension:value. */
export function parseTag(text) {}
/** @returns {boolean} Whether any filter is given. */
export function hasFilters(filters) {}
/** @returns {boolean} Whether a record passes: with filters, an entry of a strength named with every tag named. */
export function matchesFilters(record, filters) {}
export const NO_FILTERED_MATCH = "No catalog entry that passes the filters matched closely enough. ...";
/** @returns {string} Such as "strength Preferred or Permitted, tag workload-type: online". */
export function describeFilters(filters) {}
// rank, searchWith and formatResults now also take filters (default NO_FILTERS).
// scripts/catalog/commands/search.mjs gains --strength <s> and --tag <dimension:value>, each repeatable.
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/search-filters.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { matchesFilters, NO_FILTERS, parseTag, searchWith } from "./search.mjs";
import { captureIo, entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles, tempDir } from "./test-support.mjs";

const QUERY = "isolate calls to a failing dependency";

/**
 * @param {string} id
 * @param {string} strength
 * @param {string[]} values  workload-type values to tag it with.
 * @param {string} description
 * @returns {string} A pattern entry.
 */
function pattern(id, strength, values, description) {
  return entryMarkdown(
    { id, kind: "ArchitecturePattern", title: id, strength, domains: ["integration"], applicability: values.map((value) => ({ dimension: "workload-type", value })) },
    { ...POSITIVE_SECTIONS, Description: description },
  );
}

/**
 * @returns {Promise<object>} An index where three patterns answer QUERY: a Preferred circuit breaker
 *   for online workloads, a Permitted bulkhead for batch, and a Permitted queue for both.
 */
async function index() {
  return fakeIndex({
    ...searchCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": pattern("circuit-breaker", "Preferred", ["online"], "Stops calls to a failing dependency."),
    "catalog/patterns/bulkhead.md": pattern("bulkhead", "Permitted", ["batch"], "Isolates calls to each dependency in its own pool."),
    "catalog/patterns/queue-load-levelling.md": pattern("queue-load-levelling", "Permitted", ["online", "batch"], "Isolate a failing dependency behind a queue of calls."),
  });
}

/**
 * @param {object} filters
 * @returns {Promise<string[]>} The ids of the results for QUERY with the filters.
 */
async function ids(filters) {
  const { results } = await searchWith({ index: await index(), embedder: fakeEmbedder(), query: QUERY, limit: 10, filters });
  return results.map(({ record }) => record.id);
}

test("B18: with no filter, entries of every strength and tag are found", async () => {
  assert.deepEqual((await ids(NO_FILTERS)).sort(), ["bulkhead", "circuit-breaker", "queue-load-levelling"]);
});

test("B18: a strength filter returns only entries with that strength; several strengths return either", async () => {
  assert.deepEqual(await ids({ strengths: ["Preferred"], tags: [] }), ["circuit-breaker"]);
  assert.deepEqual((await ids({ strengths: ["Permitted"], tags: [] })).sort(), ["bulkhead", "queue-load-levelling"]);
  assert.deepEqual((await ids({ strengths: ["Preferred", "Permitted"], tags: [] })).length, 3);
  assert.deepEqual(await ids({ strengths: ["Prohibited"], tags: [] }), []);
});

test("B18: a tag filter returns only entries with that tag; several tags must all be present", async () => {
  const batch = { dimension: "workload-type", value: "batch" };
  const online = { dimension: "workload-type", value: "online" };
  assert.deepEqual((await ids({ strengths: [], tags: [batch] })).sort(), ["bulkhead", "queue-load-levelling"]);
  assert.deepEqual(await ids({ strengths: [], tags: [batch, online] }), ["queue-load-levelling"]);
  assert.deepEqual(await ids({ strengths: ["Preferred"], tags: [batch] }), []);
});

test("B18: with any filter, domains are not results, and the closest domains are still named when no entry passes", async () => {
  const query = "who decides on identity providers";
  const unfiltered = await searchWith({ index: await index(), embedder: fakeEmbedder(), query });
  assert.deepEqual(unfiltered.results.map(({ record }) => record.key), ["domain:identity-and-access"]);
  const filtered = await searchWith({ index: await index(), embedder: fakeEmbedder(), query, filters: { strengths: ["Preferred"], tags: [] } });
  assert.deepEqual(filtered.results, []);
  assert.equal(filtered.closestDomains[0].record.key, "domain:identity-and-access");
  assert.equal(matchesFilters({ type: "domain" }, { strengths: ["Preferred"], tags: [] }), false);
});

test("a tag is read as dimension:value, with spaces around either part ignored", () => {
  assert.deepEqual(parseTag("workload-type:batch"), { dimension: "workload-type", value: "batch" });
  assert.deepEqual(parseTag(" workload-type: batch "), { dimension: "workload-type", value: "batch" });
  assert.throws(() => parseTag("batch"), /a tag is written dimension:value, such as workload-type:batch; found "batch"/);
  assert.throws(() => parseTag("workload-type:"), /a tag is written dimension:value/);
});

test("B18: search --strength and --tag narrow the results and say so", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await index()));
  const c = captureIo({ cwd: folder });
  const code = await main(["search", QUERY, "--index", "index.json", "--strength", "Permitted", "--tag", "workload-type:online"], c.io);
  assert.equal(code, EXIT.OK);
  const lines = c.stdout().split("\n");
  assert.deepEqual(lines.slice(0, 4), [
    `Catalog revision 0123456 (local index file index.json), searched for: "${QUERY}"`,
    "Only entries with strength Permitted, tag workload-type: online",
    "",
    "1. queue-load-levelling — ArchitecturePattern, strength: Permitted",
  ]);
  assert.doesNotMatch(c.stdout(), /\n2\. /);
});

test("B18: when no entry passes the filters, search says so and names whom to ask", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await index()));
  const c = captureIo({ cwd: folder });
  assert.equal(await main(["search", QUERY, "--index", "index.json", "--strength", "Prohibited"], c.io), EXIT.OK);
  assert.match(c.stdout(), /\nNo catalog entry that passes the filters matched closely enough\. Try fewer filters, or describe what you need differently\.\nClosest guidance domains to ask:\n/);
});

test("an unknown strength or a tag without a value is a usage error", async () => {
  const strength = captureIo();
  assert.equal(await main(["search", QUERY, "--strength", "Recommended"], strength.io), EXIT.ERROR);
  assert.match(strength.stderr(), /--strength must be one of Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
  const tag = captureIo();
  assert.equal(await main(["search", QUERY, "--tag", "batch"], tag.io), EXIT.ERROR);
  assert.match(tag.stderr(), /--tag: a tag is written dimension:value/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/search-filters.test.mjs`
Expected: FAIL, with `does not provide an export named 'NO_FILTERS'`.

- [ ] **Step 3: Add the filters to the search**

File: scripts/catalog/search.mjs

```js
// The reference search (C9): entries and domains are ranked together by cosine similarity to the
// query, results below the vector set's relevance threshold are left out (B17), a domain is
// returned as a domain (B42), and when no entry passes, the closest domains are named so the
// developer knows whom to ask (B41). A search can be narrowed to entries of given strengths and
// applicability tags (B18). Results are written as plain text that states strength in words and
// names the CatalogRevision searched (B15, Q7).

import { canRun } from "./embedders/index.mjs";
import { decodeVector, dot } from "./embedders/vectors.mjs";

/** How many results a search shows unless told otherwise. */
export const DEFAULT_LIMIT = 5;

/** How many domains are named when no entry passes the relevance threshold (B41). */
export const CLOSEST_DOMAINS = 3;

/** @type {WeakMap<object, Map<string, Float32Array>>} Decoded vectors, by vector set. */
const decoded = new WeakMap();

/**
 * What a search is narrowed to (B18).
 * @typedef {object} Filters
 * @property {string[]} strengths  GuidanceStrength values; an entry must have one of them. Empty
 *   means any strength.
 * @property {{dimension: string, value: string}[]} tags  ApplicabilityTags; an entry must have
 *   every one of them. Empty means any tags.
 */

/** No filters: every entry and domain can be found. */
export const NO_FILTERS = Object.freeze({ strengths: Object.freeze([]), tags: Object.freeze([]) });

/**
 * Reads an applicability tag as the search command takes it.
 * @param {string} text  "dimension:value", such as "workload-type:batch"; spaces around either
 *   part are ignored.
 * @returns {{dimension: string, value: string}}
 * @throws {Error} When the text is not a dimension and a value separated by a colon.
 */
export function parseTag(text) {
  const at = text.indexOf(":");
  const dimension = at < 0 ? "" : text.slice(0, at).trim();
  const value = at < 0 ? "" : text.slice(at + 1).trim();
  if (dimension === "" || value === "") throw new Error(`a tag is written dimension:value, such as workload-type:batch; found "${text}"`);
  return { dimension, value };
}

/**
 * @param {Filters} filters
 * @returns {boolean} Whether any strength or tag is given.
 */
export function hasFilters(filters) {
  return filters.strengths.length > 0 || filters.tags.length > 0;
}

/**
 * Says whether a record passes the filters (B18). With no filters every record passes; with any,
 * only entries do, so domains are left out.
 * @param {object} record  An entry or domain record.
 * @param {Filters} filters
 * @returns {boolean}
 */
export function matchesFilters(record, filters) {
  if (!hasFilters(filters)) return true;
  if (record.type !== "entry") return false;
  if (filters.strengths.length > 0 && !filters.strengths.includes(record.strength)) return false;
  const tags = record.applicability ?? [];
  return filters.tags.every(({ dimension, value }) => tags.some((tag) => tag.dimension === dimension && tag.value === value));
}

/**
 * One ranked record.
 * @typedef {object} ScoredRecord
 * @property {object} record  An entry or domain record from the index.
 * @property {number} score   Its cosine similarity to the query.
 */

/**
 * What a search found.
 * @typedef {object} Ranking
 * @property {ScoredRecord[]} results         Records at or above the relevance threshold, best
 *   first, at most the limit.
 * @property {ScoredRecord[]} closestDomains  When no entry passes the threshold, the domains
 *   closest to the query, best first, at most three; otherwise [].
 * @property {object} vectorSet               The vector set searched.
 */

/**
 * @param {object} index  A SemanticIndexFile.
 * @param {string} id     A vector set's id.
 * @returns {object} The vector set.
 * @throws {Error} When the index has no vector set with that id.
 */
export function vectorSetFor(index, id) {
  const set = (index.vectorSets ?? []).find((candidate) => candidate.id === id);
  if (!set) throw new Error(`the index has no vector set "${id}"; it has: ${vectorSetIds(index)}`);
  return set;
}

/**
 * Chooses the vector set to search.
 * @param {object} index      A SemanticIndexFile.
 * @param {string} [wanted]   A vector set's id; by default, the first one this toolkit can run.
 * @returns {object} The vector set.
 * @throws {Error} When the wanted set is missing, or the index has none this toolkit can run.
 */
export function chooseVectorSet(index, wanted) {
  if (wanted !== undefined) return vectorSetFor(index, wanted);
  const set = (index.vectorSets ?? []).find((candidate) => canRun(candidate.id));
  if (!set) {
    throw new Error(
      `the index has no vector set this toolkit can search (it has: ${vectorSetIds(index)}). An index with none was published before search by meaning; otherwise pull the catalog repository for a newer toolkit`,
    );
  }
  return set;
}

/**
 * @param {object} index
 * @returns {string} The ids of the index's vector sets, or "none".
 */
function vectorSetIds(index) {
  const ids = (index.vectorSets ?? []).map((set) => set.id);
  return ids.length > 0 ? ids.join(", ") : "none";
}

/**
 * @param {object} vectorSet
 * @returns {Map<string, Float32Array>} Record key → vector, decoded once per vector set.
 */
function vectorsOf(vectorSet) {
  if (!decoded.has(vectorSet)) decoded.set(vectorSet, new Map(vectorSet.vectors.map(({ key, vector }) => [key, decodeVector(vector)])));
  return decoded.get(vectorSet);
}

/**
 * Ranks the index's records against a query vector.
 * @param {object} index            A SemanticIndexFile.
 * @param {string} vectorSetId      The vector set the query vector belongs to.
 * @param {ArrayLike<number>} queryVector  The normalised query vector, made by that set's embedder.
 * @param {{limit?: number, filters?: Filters}} [options]  limit defaults to DEFAULT_LIMIT;
 *   filters to NO_FILTERS. Filters narrow the results; the closest domains are still named when no
 *   entry passes, so the developer knows whom to ask.
 * @returns {Ranking}
 * @throws {Error} When the vector set is missing or its dimensions differ from the query's.
 */
export function rank(index, vectorSetId, queryVector, { limit = DEFAULT_LIMIT, filters = NO_FILTERS } = {}) {
  const vectorSet = vectorSetFor(index, vectorSetId);
  if (queryVector.length !== vectorSet.dimensions) {
    throw new Error(`the query has ${queryVector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = vectorsOf(vectorSet);
  const scored = index.records
    .filter((record) => vectors.has(record.key))
    .map((record) => ({ record, score: dot(queryVector, vectors.get(record.key)) }))
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key));
  const passing = scored.filter(({ record, score }) => score >= vectorSet.thresholds.relevance && matchesFilters(record, filters));
  const anyEntry = passing.some(({ record }) => record.type === "entry");
  return {
    results: passing.slice(0, limit),
    closestDomains: anyEntry ? [] : scored.filter(({ record }) => record.type === "domain").slice(0, CLOSEST_DOMAINS),
    vectorSet,
  };
}

/**
 * Embeds a query and ranks the index against it.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, query: string, limit?: number, filters?: Filters}} input
 *   The embedder must be the one that made the vector set with its id.
 * @returns {Promise<Ranking>}
 * @throws {Error} When the index has no vector set for the embedder.
 */
export async function searchWith({ index, embedder, query, limit = DEFAULT_LIMIT, filters = NO_FILTERS }) {
  const vector = await embedder.embedQuery(query);
  return rank(index, embedder.id, vector, { limit, filters });
}

/** What the search says when no entry passes the relevance threshold (B17). */
export const NO_MATCH =
  "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";

/** What the search says when no entry passing the filters is close enough (B18). */
export const NO_FILTERED_MATCH =
  "No catalog entry that passes the filters matched closely enough. Try fewer filters, or describe what you need differently.";

/**
 * @param {Filters} filters
 * @returns {string} The filters in words, such as "strength Preferred or Permitted, tag
 *   workload-type: batch".
 */
export function describeFilters(filters) {
  const parts = [];
  if (filters.strengths.length > 0) parts.push(`strength ${filters.strengths.join(" or ")}`);
  for (const { dimension, value } of filters.tags) parts.push(`tag ${dimension}: ${value}`);
  return parts.join(", ");
}

/**
 * Says who answers for a domain.
 * @param {{authority: string|null, contactRoute: string|null}} domain
 * @param {string} catalogRoute  The catalog's own contact route, for a domain with no authority (B46).
 * @returns {string} "<authority>, through <route>", "<authority>", or "no authority assigned yet;
 *   ask the catalog: <catalog route>".
 */
export function authorityText(domain, catalogRoute) {
  if (!domain.authority) return `no authority assigned yet; ask the catalog: ${catalogRoute}`;
  return domain.contactRoute ? `${domain.authority}, through ${domain.contactRoute}` : domain.authority;
}

/**
 * @param {object} record  An entry or domain record.
 * @param {number} position  Its place in the results, from 1.
 * @param {string} catalogRoute
 * @returns {string[]} The result's lines: a numbered first line, then lines indented to match.
 */
function resultLines(record, position, catalogRoute) {
  const pad = " ".repeat(`${position}. `.length);
  if (record.type === "domain") {
    const authority = authorityText(record, catalogRoute);
    return [
      `${position}. Domain: ${record.name}`,
      ...(record.description ? [`${pad}${record.description}`] : []),
      `${pad}${record.authority ? "Authority" : "Who to ask"}: ${authority}`,
      `${pad}${record.link}`,
    ];
  }
  const lines = [`${position}. ${record.title} — ${record.kind}, strength: ${record.strength}`, `${pad}id: ${record.id}`];
  if (record.summary) lines.push(`${pad}${record.summary}`);
  for (const domain of record.domains) lines.push(`${pad}Who to ask: ${domain.name} — ${authorityText(domain, catalogRoute)}`);
  if (record.alternatives?.length > 0) {
    lines.push(`${pad}Recorded alternatives: ${record.alternatives.map((alt) => `${alt.id} (${alt.strength})`).join(", ")}`);
  }
  lines.push(`${pad}${record.link}`);
  return lines;
}

/**
 * Writes a search's results as plain text (B15, B17, B18, B41, B42, Q7).
 * @param {{index: object, source: {tag?: string, indexFile?: string}, query: string, ranking: Ranking, filters?: Filters}} input
 *   source names the release the index came from, or the local index file.
 * @returns {string} Whole lines: the revision searched and the query, and on the next line the
 *   filters when there are any, then the results; when no entry passed, the no-match message and
 *   the closest domains with whom to ask.
 */
export function formatResults({ index, source, query, ranking, filters = NO_FILTERS }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const catalogRoute = index.catalog?.contactRoute ?? "";
  const heading = `Catalog revision ${revision} (${from}), searched for: "${query}"`;
  const blocks = [hasFilters(filters) ? `${heading}\nOnly entries with ${describeFilters(filters)}` : heading];
  ranking.results.forEach(({ record }, i) => blocks.push(resultLines(record, i + 1, catalogRoute).join("\n")));
  if (!ranking.results.some(({ record }) => record.type === "entry")) {
    const domains = ranking.closestDomains.map(({ record }) => `  - ${record.name}: ${authorityText(record, catalogRoute)}`);
    blocks.push([hasFilters(filters) ? NO_FILTERED_MATCH : NO_MATCH, ...(domains.length > 0 ? ["Closest guidance domains to ask:", ...domains] : [])].join("\n"));
  }
  return `${blocks.join("\n\n")}\n`;
}
```

- [ ] **Step 4: Add the options to the search subcommand**

File: scripts/catalog/commands/search.mjs

```js
// search: the reference search (C9). Fetches the latest published index and its model with the
// developer's own GitHub sign-in, embeds the query locally and prints the closest entries and
// domains as plain text (B14 to B17, B41, B42, Q7). --strength and --tag narrow it to entries of
// those strengths with those applicability tags (B18). With --index it searches a local index file.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { cacheRoot, FetchError, fetchLatestIndex } from "../fetch-index.mjs";
import { STRENGTHS } from "../model.mjs";
import { chooseVectorSet, DEFAULT_LIMIT, formatResults, parseTag, searchWith } from "../search.mjs";

/** One line for the help text. */
export const summary = "Search the latest published catalog index in your own words.";

/**
 * Runs one search.
 * @param {string[]} argv  The query, in words; options: --limit <n> (default 5); --strength <s>,
 *   repeatable, to return only entries with one of those strengths; --tag <dimension:value>,
 *   repeatable, to return only entries with every one of those tags; --index <file> and
 *   --model-dir <folder> (default .cache/model) to search a local index file instead of the latest
 *   release; --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the search ran, whether or not anything matched;
 *   EXIT.ERROR when the index could not be fetched (B16).
 * @throws {UsageError} When there is no query or an option is wrong.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(
    argv,
    {
      limit: { type: "string", default: String(DEFAULT_LIMIT) },
      index: { type: "string" },
      "model-dir": { type: "string" },
      "vector-set": { type: "string" },
      strength: { type: "string", multiple: true, default: [] },
      tag: { type: "string", multiple: true, default: [] },
    },
    { allowPositionals: true },
  );
  const query = positionals.join(" ").trim();
  if (query === "") throw new UsageError('say what you need in your own words, for example: node scripts/catalog.mjs search "stop one slow service taking my app down"');
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError("--limit must be a whole number of at least 1");
  if (values["model-dir"] !== undefined && values.index === undefined) throw new UsageError("--model-dir goes with --index");
  for (const strength of values.strength) {
    if (!STRENGTHS.includes(strength)) throw new UsageError(`--strength must be one of ${STRENGTHS.join(", ")}; found "${strength}"`);
  }
  let tags;
  try {
    tags = values.tag.map(parseTag);
  } catch (error) {
    throw new UsageError(`--tag: ${error.message}`);
  }
  const filters = { strengths: values.strength, tags };

  let index;
  let modelDir;
  let source;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
    modelDir = resolve(io.cwd, values["model-dir"] ?? ".cache/model");
    source = { indexFile: values.index };
  } else {
    try {
      const latest = fetchLatestIndex({ github: io.github, cacheDir: cacheRoot(io.env) });
      ({ index, modelDir } = latest);
      source = { tag: latest.tag };
    } catch (error) {
      if (!(error instanceof FetchError)) throw error;
      io.stderr(`Could not fetch the latest catalog index: ${error.message}\nNo results are shown.\n`);
      return EXIT.ERROR;
    }
  }
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir });
  const ranking = await searchWith({ index, embedder, query, limit, filters });
  io.stdout(formatResults({ index, source, query, ranking, filters }));
  return EXIT.OK;
}
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/search-filters.test.mjs`
Expected: PASS, 8 tests.

- [ ] **Step 6: Search the real catalog with filters**

These commands need the model in `.cache/model`. If it is missing, run
`node scripts/catalog.mjs model-fetch` first, as in Task 27.

Run: `node scripts/catalog.mjs index --repository jamiemitchellconsultants/architecture-catalog --embedder bge-small-en-v1.5-q8`
Expected: `Wrote dist/semantic-index.json: 1 entry and 2 domains at revision <commit>, with vector set bge-small-en-v1.5-q8.`

Run: `node scripts/catalog.mjs search --index dist/semantic-index.json --strength Preferred "stop one slow downstream service from taking my whole app down"`
Expected: the revision line, then `Only entries with strength Preferred`, then the circuit breaker
as result 1, and no domain among the results.

Run: `node scripts/catalog.mjs search --index dist/semantic-index.json --strength Discouraged --tag workload-type:batch "stop one slow downstream service from taking my whole app down"`
Expected: the revision line, then `Only entries with strength Discouraged, tag workload-type:
batch`, then `No catalog entry that passes the filters matched closely enough. Try fewer filters, or
describe what you need differently.`, then `Closest guidance domains to ask:` with Integration and
Identity and access.

Run: `node scripts/catalog.mjs search --index dist/semantic-index.json --strength Recommended "anything"`
Expected: exit code 1, and `catalog search: --strength must be one of Preferred, Permitted,
Discouraged, Prohibited; found "Recommended"`.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (364, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): filter search by strength and applicability"
git push
```

### Task 51: Search favours stronger guidance when matches are close

**Files:**
- Modify: `scripts/catalog/search.mjs`
- Test: `scripts/catalog/tie-margin.test.mjs`

**Interfaces:**

Consumes `rank` (Task 29, with the filters from Task 50), `STRENGTHS` (Task 3), and the tie margin
each vector set carries from `catalog/search.yml` (Task 28). Produces B23. After the results that
pass the relevance threshold and the filters are sorted by score, best first, they are walked in
runs: a run starts at a result and holds every following result whose score is less than the tie
margin below the run's first score. Within a run, results are ordered by strength, `Preferred`,
`Permitted`, `Discouraged` and then `Prohibited`, with domains after every entry, then by score,
then by key. A tie margin of 0 or less leaves the order as it is. Only results within the margin
of each other move, and the margin is small (0.02), so the reference query set still finds its
expected entries in the first five (Q3).

```js
// scripts/catalog/search.mjs (added)
/**
 * @param {ScoredRecord[]} scored  Sorted by score, best first.
 * @param {number} tieMargin  A cosine similarity; 0 or less leaves the order as it is.
 * @returns {ScoredRecord[]} A new array, the stronger guidance first within each run.
 */
export function applyTieMargin(scored, tieMargin) {}
// rank now applies the vector set's thresholds.tieMargin to the passing results.
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/tie-margin.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { applyTieMargin, searchWith } from "./search.mjs";
import { entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles } from "./test-support.mjs";

/**
 * @param {string} key
 * @param {string|null} strength  null for a domain.
 * @param {number} score
 * @returns {import("./search.mjs").ScoredRecord}
 */
function scored(key, strength, score) {
  return { record: strength ? { type: "entry", key, strength } : { type: "domain", key }, score };
}

const keys = (list) => list.map(({ record }) => record.key);

test("B23: of two entries closer than the tie margin, the Preferred one is listed first", () => {
  const results = [scored("entry:permitted", "Permitted", 0.71), scored("entry:preferred", "Preferred", 0.7)];
  assert.deepEqual(keys(applyTieMargin(results, 0.02)), ["entry:preferred", "entry:permitted"]);
});

test("B23: entries further apart than the tie margin keep the order of their scores", () => {
  const results = [scored("entry:permitted", "Permitted", 0.75), scored("entry:preferred", "Preferred", 0.5)];
  assert.deepEqual(keys(applyTieMargin(results, 0.02)), ["entry:permitted", "entry:preferred"]);
  assert.deepEqual(keys(applyTieMargin(results, 0.25)), ["entry:permitted", "entry:preferred"], "a difference equal to the margin is not less than it");
});

test("B23: within a tie, results are ordered by strength, domains after entries, then by score", () => {
  const results = [
    scored("domain:integration", null, 0.8),
    scored("entry:prohibited", "Prohibited", 0.795),
    scored("entry:permitted-a", "Permitted", 0.79),
    scored("entry:preferred", "Preferred", 0.785),
    scored("entry:permitted-b", "Permitted", 0.783),
    scored("entry:discouraged", "Discouraged", 0.6),
  ];
  assert.deepEqual(keys(applyTieMargin(results, 0.02)), [
    "entry:preferred",
    "entry:permitted-a",
    "entry:permitted-b",
    "entry:prohibited",
    "domain:integration",
    "entry:discouraged",
  ]);
  assert.deepEqual(keys(applyTieMargin(results, 0)), keys(results), "with no margin, scores alone decide");
});

test("B23: search applies the tie margin its vector set carries from catalog/search.yml", async () => {
  const index = await fakeIndex({
    ...searchCatalogFiles(),
    "catalog/patterns/fail-fast.md": entryMarkdown(
      { id: "fail-fast", kind: "ArchitecturePattern", title: "Fail fast", strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, Description: "Stop calls to a failing dependency at once." },
    ),
  });
  const query = "stop calls to a failing dependency";
  const [set] = index.vectorSets;
  set.thresholds.tieMargin = 0;
  const { results } = await searchWith({ index, embedder: fakeEmbedder(), query });
  assert.deepEqual(keys(results).slice(0, 2), ["entry:fail-fast", "entry:circuit-breaker"]);
  const gap = results[0].score - results[1].score;
  assert.ok(gap > 0);

  set.thresholds.tieMargin = gap + 0.01;
  assert.deepEqual(keys((await searchWith({ index, embedder: fakeEmbedder(), query })).results).slice(0, 2), ["entry:circuit-breaker", "entry:fail-fast"]);
  set.thresholds.tieMargin = gap / 2;
  assert.deepEqual(keys((await searchWith({ index, embedder: fakeEmbedder(), query })).results).slice(0, 2), ["entry:fail-fast", "entry:circuit-breaker"]);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/tie-margin.test.mjs`
Expected: FAIL, with `does not provide an export named 'applyTieMargin'`.

- [ ] **Step 3: Apply the tie margin in the ranking**

File: scripts/catalog/search.mjs

```js
// The reference search (C9): entries and domains are ranked together by cosine similarity to the
// query, results below the vector set's relevance threshold are left out (B17), a domain is
// returned as a domain (B42), and when no entry passes, the closest domains are named so the
// developer knows whom to ask (B41). Results whose scores differ by less than the vector set's tie
// margin are treated as equally relevant, and the stronger guidance is listed first (B23). A
// search can be narrowed to entries of given strengths and
// applicability tags (B18). Results are written as plain text that states strength in words and
// names the CatalogRevision searched (B15, Q7).

import { canRun } from "./embedders/index.mjs";
import { decodeVector, dot } from "./embedders/vectors.mjs";
import { STRENGTHS } from "./model.mjs";

/** How many results a search shows unless told otherwise. */
export const DEFAULT_LIMIT = 5;

/** How many domains are named when no entry passes the relevance threshold (B41). */
export const CLOSEST_DOMAINS = 3;

/** @type {WeakMap<object, Map<string, Float32Array>>} Decoded vectors, by vector set. */
const decoded = new WeakMap();

/**
 * What a search is narrowed to (B18).
 * @typedef {object} Filters
 * @property {string[]} strengths  GuidanceStrength values; an entry must have one of them. Empty
 *   means any strength.
 * @property {{dimension: string, value: string}[]} tags  ApplicabilityTags; an entry must have
 *   every one of them. Empty means any tags.
 */

/** No filters: every entry and domain can be found. */
export const NO_FILTERS = Object.freeze({ strengths: Object.freeze([]), tags: Object.freeze([]) });

/**
 * Reads an applicability tag as the search command takes it.
 * @param {string} text  "dimension:value", such as "workload-type:batch"; spaces around either
 *   part are ignored.
 * @returns {{dimension: string, value: string}}
 * @throws {Error} When the text is not a dimension and a value separated by a colon.
 */
export function parseTag(text) {
  const at = text.indexOf(":");
  const dimension = at < 0 ? "" : text.slice(0, at).trim();
  const value = at < 0 ? "" : text.slice(at + 1).trim();
  if (dimension === "" || value === "") throw new Error(`a tag is written dimension:value, such as workload-type:batch; found "${text}"`);
  return { dimension, value };
}

/**
 * @param {Filters} filters
 * @returns {boolean} Whether any strength or tag is given.
 */
export function hasFilters(filters) {
  return filters.strengths.length > 0 || filters.tags.length > 0;
}

/**
 * Says whether a record passes the filters (B18). With no filters every record passes; with any,
 * only entries do, so domains are left out.
 * @param {object} record  An entry or domain record.
 * @param {Filters} filters
 * @returns {boolean}
 */
export function matchesFilters(record, filters) {
  if (!hasFilters(filters)) return true;
  if (record.type !== "entry") return false;
  if (filters.strengths.length > 0 && !filters.strengths.includes(record.strength)) return false;
  const tags = record.applicability ?? [];
  return filters.tags.every(({ dimension, value }) => tags.some((tag) => tag.dimension === dimension && tag.value === value));
}

/**
 * One ranked record.
 * @typedef {object} ScoredRecord
 * @property {object} record  An entry or domain record from the index.
 * @property {number} score   Its cosine similarity to the query.
 */

/**
 * What a search found.
 * @typedef {object} Ranking
 * @property {ScoredRecord[]} results         Records at or above the relevance threshold, best
 *   first, with the stronger guidance first among those within the tie margin, at most the limit.
 * @property {ScoredRecord[]} closestDomains  When no entry passes the threshold, the domains
 *   closest to the query, best first, at most three; otherwise [].
 * @property {object} vectorSet               The vector set searched.
 */

/**
 * @param {object} index  A SemanticIndexFile.
 * @param {string} id     A vector set's id.
 * @returns {object} The vector set.
 * @throws {Error} When the index has no vector set with that id.
 */
export function vectorSetFor(index, id) {
  const set = (index.vectorSets ?? []).find((candidate) => candidate.id === id);
  if (!set) throw new Error(`the index has no vector set "${id}"; it has: ${vectorSetIds(index)}`);
  return set;
}

/**
 * Chooses the vector set to search.
 * @param {object} index      A SemanticIndexFile.
 * @param {string} [wanted]   A vector set's id; by default, the first one this toolkit can run.
 * @returns {object} The vector set.
 * @throws {Error} When the wanted set is missing, or the index has none this toolkit can run.
 */
export function chooseVectorSet(index, wanted) {
  if (wanted !== undefined) return vectorSetFor(index, wanted);
  const set = (index.vectorSets ?? []).find((candidate) => canRun(candidate.id));
  if (!set) {
    throw new Error(
      `the index has no vector set this toolkit can search (it has: ${vectorSetIds(index)}). An index with none was published before search by meaning; otherwise pull the catalog repository for a newer toolkit`,
    );
  }
  return set;
}

/**
 * @param {object} index
 * @returns {string} The ids of the index's vector sets, or "none".
 */
function vectorSetIds(index) {
  const ids = (index.vectorSets ?? []).map((set) => set.id);
  return ids.length > 0 ? ids.join(", ") : "none";
}

/**
 * @param {object} vectorSet
 * @returns {Map<string, Float32Array>} Record key → vector, decoded once per vector set.
 */
function vectorsOf(vectorSet) {
  if (!decoded.has(vectorSet)) decoded.set(vectorSet, new Map(vectorSet.vectors.map(({ key, vector }) => [key, decodeVector(vector)])));
  return decoded.get(vectorSet);
}

/**
 * @param {object} record  An entry or domain record.
 * @returns {number} Its place when scores tie: Preferred 0, Permitted 1, Discouraged 2,
 *   Prohibited 3, and a domain after every entry.
 */
function strengthRank(record) {
  const at = record.type === "entry" ? STRENGTHS.indexOf(record.strength) : -1;
  return at < 0 ? STRENGTHS.length : at;
}

/**
 * Lists the stronger guidance first among results that are equally relevant (B23). Walking the
 * results best first, each run starts at a result and holds every following result whose score
 * is less than the tie margin below the run's first score. Within a run, results are ordered by
 * strength, strongest first, and then by score.
 * @param {ScoredRecord[]} scored  Sorted by score, best first.
 * @param {number} tieMargin  A cosine similarity; 0 or less leaves the order as it is.
 * @returns {ScoredRecord[]} A new array.
 */
export function applyTieMargin(scored, tieMargin) {
  if (!(tieMargin > 0)) return [...scored];
  const ordered = [];
  let start = 0;
  while (start < scored.length) {
    let end = start + 1;
    while (end < scored.length && scored[start].score - scored[end].score < tieMargin) end += 1;
    const run = scored
      .slice(start, end)
      .sort((a, b) => strengthRank(a.record) - strengthRank(b.record) || b.score - a.score || a.record.key.localeCompare(b.record.key));
    ordered.push(...run);
    start = end;
  }
  return ordered;
}

/**
 * Ranks the index's records against a query vector.
 * @param {object} index            A SemanticIndexFile.
 * @param {string} vectorSetId      The vector set the query vector belongs to.
 * @param {ArrayLike<number>} queryVector  The normalised query vector, made by that set's embedder.
 * @param {{limit?: number, filters?: Filters}} [options]  limit defaults to DEFAULT_LIMIT;
 *   filters to NO_FILTERS. Filters narrow the results; the closest domains are still named when no
 *   entry passes, so the developer knows whom to ask.
 * @returns {Ranking}
 * @throws {Error} When the vector set is missing or its dimensions differ from the query's.
 */
export function rank(index, vectorSetId, queryVector, { limit = DEFAULT_LIMIT, filters = NO_FILTERS } = {}) {
  const vectorSet = vectorSetFor(index, vectorSetId);
  if (queryVector.length !== vectorSet.dimensions) {
    throw new Error(`the query has ${queryVector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = vectorsOf(vectorSet);
  const scored = index.records
    .filter((record) => vectors.has(record.key))
    .map((record) => ({ record, score: dot(queryVector, vectors.get(record.key)) }))
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key));
  const passing = applyTieMargin(
    scored.filter(({ record, score }) => score >= vectorSet.thresholds.relevance && matchesFilters(record, filters)),
    vectorSet.thresholds.tieMargin,
  );
  const anyEntry = passing.some(({ record }) => record.type === "entry");
  return {
    results: passing.slice(0, limit),
    closestDomains: anyEntry ? [] : scored.filter(({ record }) => record.type === "domain").slice(0, CLOSEST_DOMAINS),
    vectorSet,
  };
}

/**
 * Embeds a query and ranks the index against it.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, query: string, limit?: number, filters?: Filters}} input
 *   The embedder must be the one that made the vector set with its id.
 * @returns {Promise<Ranking>}
 * @throws {Error} When the index has no vector set for the embedder.
 */
export async function searchWith({ index, embedder, query, limit = DEFAULT_LIMIT, filters = NO_FILTERS }) {
  const vector = await embedder.embedQuery(query);
  return rank(index, embedder.id, vector, { limit, filters });
}

/** What the search says when no entry passes the relevance threshold (B17). */
export const NO_MATCH =
  "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";

/** What the search says when no entry passing the filters is close enough (B18). */
export const NO_FILTERED_MATCH =
  "No catalog entry that passes the filters matched closely enough. Try fewer filters, or describe what you need differently.";

/**
 * @param {Filters} filters
 * @returns {string} The filters in words, such as "strength Preferred or Permitted, tag
 *   workload-type: batch".
 */
export function describeFilters(filters) {
  const parts = [];
  if (filters.strengths.length > 0) parts.push(`strength ${filters.strengths.join(" or ")}`);
  for (const { dimension, value } of filters.tags) parts.push(`tag ${dimension}: ${value}`);
  return parts.join(", ");
}

/**
 * Says who answers for a domain.
 * @param {{authority: string|null, contactRoute: string|null}} domain
 * @param {string} catalogRoute  The catalog's own contact route, for a domain with no authority (B46).
 * @returns {string} "<authority>, through <route>", "<authority>", or "no authority assigned yet;
 *   ask the catalog: <catalog route>".
 */
export function authorityText(domain, catalogRoute) {
  if (!domain.authority) return `no authority assigned yet; ask the catalog: ${catalogRoute}`;
  return domain.contactRoute ? `${domain.authority}, through ${domain.contactRoute}` : domain.authority;
}

/**
 * @param {object} record  An entry or domain record.
 * @param {number} position  Its place in the results, from 1.
 * @param {string} catalogRoute
 * @returns {string[]} The result's lines: a numbered first line, then lines indented to match.
 */
function resultLines(record, position, catalogRoute) {
  const pad = " ".repeat(`${position}. `.length);
  if (record.type === "domain") {
    const authority = authorityText(record, catalogRoute);
    return [
      `${position}. Domain: ${record.name}`,
      ...(record.description ? [`${pad}${record.description}`] : []),
      `${pad}${record.authority ? "Authority" : "Who to ask"}: ${authority}`,
      `${pad}${record.link}`,
    ];
  }
  const lines = [`${position}. ${record.title} — ${record.kind}, strength: ${record.strength}`, `${pad}id: ${record.id}`];
  if (record.summary) lines.push(`${pad}${record.summary}`);
  for (const domain of record.domains) lines.push(`${pad}Who to ask: ${domain.name} — ${authorityText(domain, catalogRoute)}`);
  if (record.alternatives?.length > 0) {
    lines.push(`${pad}Recorded alternatives: ${record.alternatives.map((alt) => `${alt.id} (${alt.strength})`).join(", ")}`);
  }
  lines.push(`${pad}${record.link}`);
  return lines;
}

/**
 * Writes a search's results as plain text (B15, B17, B18, B41, B42, Q7).
 * @param {{index: object, source: {tag?: string, indexFile?: string}, query: string, ranking: Ranking, filters?: Filters}} input
 *   source names the release the index came from, or the local index file.
 * @returns {string} Whole lines: the revision searched and the query, and on the next line the
 *   filters when there are any, then the results; when no entry passed, the no-match message and
 *   the closest domains with whom to ask.
 */
export function formatResults({ index, source, query, ranking, filters = NO_FILTERS }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const catalogRoute = index.catalog?.contactRoute ?? "";
  const heading = `Catalog revision ${revision} (${from}), searched for: "${query}"`;
  const blocks = [hasFilters(filters) ? `${heading}\nOnly entries with ${describeFilters(filters)}` : heading];
  ranking.results.forEach(({ record }, i) => blocks.push(resultLines(record, i + 1, catalogRoute).join("\n")));
  if (!ranking.results.some(({ record }) => record.type === "entry")) {
    const domains = ranking.closestDomains.map(({ record }) => `  - ${record.name}: ${authorityText(record, catalogRoute)}`);
    blocks.push([hasFilters(filters) ? NO_FILTERED_MATCH : NO_MATCH, ...(domains.length > 0 ? ["Closest guidance domains to ask:", ...domains] : [])].join("\n"));
  }
  return `${blocks.join("\n\n")}\n`;
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/tie-margin.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (368, of which the five real-model tests are skipped), and the ontology
check passes.

Run: `CATALOG_MODEL_DIR=.cache/model CATALOG_INDEX=dist/semantic-index.json npm test`
Expected: every test passes, none skipped, including the reference query set (Q3) and the search
timing test (Q4).

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): list stronger guidance first among close matches"
git push
```

### Task 52: The authoring skill spots a likely duplicate

**Files:**
- Modify: `scripts/catalog/similar.mjs`
- Modify: `scripts/catalog/commands/similar.mjs`
- Modify: `.claude/skills/catalog-author/SKILL.md`
- Modify: `.agents/skills/catalog-author/SKILL.md`
- Modify: `.kiro/skills/catalog-author/SKILL.md`
- Modify: `scripts/catalog/skills.test.mjs`
- Test: `scripts/catalog/similar-duplicate.test.mjs`

**Interfaces:**

Consumes `similarWith` and `formatSimilar` (Task 36), the duplicate threshold each vector set
carries from `catalog/search.yml` (Task 28), and the authoring skill (Task 40). Produces B32:

- Each result of `similarWith` gains `duplicate`, true when its score is at or above the vector
  set's duplicate threshold.
- `similar` ends such a line with ` — likely duplicate`, and its last line says that an entry so
  marked is at or above the duplicate threshold, gives the threshold, and says to offer a change to
  that entry, keeping its id, instead of drafting a new one. Below the threshold nothing is marked
  and no advice is given.
- The authoring skill names a likely duplicate and offers to draft a change to it. If the
  maintainer chooses the change, the draft edits that entry's file and keeps its id, without `new`,
  and is proposed from a `catalog/change-<id>` branch.

The skill's step 9 now also runs `build` and then `validate --base origin/main`, so that the
maintainer sees, before proposing, what the pull request's checks would report (B27). The same file
sits in the three skill folders.

```js
// scripts/catalog/similar.mjs (changed)
/** Results now carry duplicate: score >= vectorSet.thresholds.duplicate. */
export async function similarWith({ index, embedder, text, limit }) {}
export const LIKELY_DUPLICATE = "likely duplicate";
/** Now also takes threshold, the duplicate threshold named in the advice after a likely duplicate. */
export function formatSimilar({ index, source, results, threshold }) {}
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/similar-duplicate.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { similarWith } from "./similar.mjs";
import { captureIo, fakeIndex, searchCatalogFiles, tempDir } from "./test-support.mjs";

const TEXT = "Stop calls to a failing dependency";

test("B32: an entry at the duplicate threshold is a likely duplicate, and one just below it is not", async () => {
  const index = await fakeIndex();
  const [set] = index.vectorSets;
  const first = (await similarWith({ index, embedder: fakeEmbedder(), text: TEXT })).results[0];
  assert.equal(first.record.id, "circuit-breaker");

  set.thresholds.duplicate = first.score;
  const at = (await similarWith({ index, embedder: fakeEmbedder(), text: TEXT })).results;
  assert.deepEqual(at.map(({ record, duplicate }) => [record.id, duplicate]), [["circuit-breaker", true], ["legacy-esb", false]]);

  set.thresholds.duplicate = first.score + 1e-6;
  const below = (await similarWith({ index, embedder: fakeEmbedder(), text: TEXT })).results;
  assert.deepEqual(below.map(({ duplicate }) => duplicate), [false, false]);
});

test("B32: similar marks a draft that repeats an entry as a likely duplicate and says to offer a change instead", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await fakeIndex()));
  writeFileSync(join(folder, "draft.md"), searchCatalogFiles()["catalog/patterns/circuit-breaker.md"].replace("id: circuit-breaker", "id: stop-failing-calls"));
  const c = captureIo({ cwd: folder });
  assert.equal(await main(["similar", "--file", "draft.md", "--index", "index.json"], c.io), EXIT.OK);
  const lines = c.stdout().trimEnd().split("\n");
  assert.equal(lines[1], "1.00 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred) — likely duplicate");
  assert.doesNotMatch(lines[2], /likely duplicate/);
  assert.equal(
    lines.at(-1),
    "An entry marked likely duplicate is at or above the duplicate threshold (0.90): offer to change that entry, keeping its id, instead of drafting a new one.",
  );
});

test("B32: below the threshold, nothing is marked and no advice is given", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await fakeIndex()));
  const c = captureIo({ cwd: folder });
  assert.equal(await main(["similar", "--text", TEXT, "--index", "index.json"], c.io), EXIT.OK);
  assert.doesNotMatch(c.stdout(), /likely duplicate/);
});
```

File: scripts/catalog/skills.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDocument } from "./markdown.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The folders every agent skill is kept in, one copy in each (C11, C12). */
const FOLDERS = [".claude/skills", ".agents/skills", ".kiro/skills"];

/**
 * @param {string} name  The skill's folder name.
 * @returns {string[]} The text of each copy of its SKILL.md, in FOLDERS order.
 */
function copies(name) {
  return FOLDERS.map((folder) => readFileSync(`${ROOT}${folder}/${name}/SKILL.md`, "utf8"));
}

/** Each agent skill and the component it is. */
const SKILLS = Object.freeze({ "catalog-author": "C11", "catalog-import": "C12" });

for (const [name, component] of Object.entries(SKILLS)) {
  test(`${component}: the ${name} skill is the same in all three skill folders`, () => {
    const [first, ...others] = copies(name);
    for (const other of others) assert.equal(other, first);
  });

  test(`${component}: the ${name} skill names itself and says when to use it`, () => {
    const { frontmatter, error } = parseDocument(copies(name)[0]);
    assert.equal(error, null);
    assert.equal(frontmatter.name, name);
    assert.match(frontmatter.description, /^Use when /);
  });
}

test("B28: the skill structures the description and asks for the strength and the GuidanceDomain rather than inventing them", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /node scripts\/catalog\.mjs new --kind/);
  assert.match(text, /propose "Agent considerations"/);
  assert.match(text, /confirm or change/);
});

test("B29: the skill cites what it drew on and checks every address with check-urls", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /`SourceCitation` with `title` and `url`/);
  assert.match(text, /node scripts\/catalog\.mjs check-urls --entry/);
});

test("B30: the skill finds what the catalog holds with similar, links it by id and lists the rest as candidate future entries", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /candidate future entries/);
  assert.match(text, /alternative to an existing `Discouraged` or `Prohibited` entry/);
});

test("B32: the skill names a likely duplicate and offers a change to that entry that keeps its id", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /marks an entry at or above the duplicate threshold as a likely duplicate/);
  assert.match(text, /If `similar` marks a likely duplicate, or an entry already describes the same thing, name that entry and offer to draft a change to it instead of a new entry\./);
  assert.match(text, /If the maintainer chooses the change, the draft changes that entry and keeps its id: edit its file, do not run `new`/);
});

test("B27: the skill brings the generated text into step and validates against the approved catalog before showing the draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Run `node scripts\/catalog\.mjs build` to bring the generated text into step, then `node scripts\/catalog\.mjs validate --base origin\/main`/);
});

test("B31: the skill proposes only on acceptance, through propose, and never pushes an abandoned draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/add-<id> --route StructuredAuthoring/);
  assert.match(text, /When they abandon the draft, push nothing\./);
  assert.match(text, /Never push anything for an abandoned draft\./);
});

test("B52: the import fetches with import-fetch, reads only that folder, follows no link out and never contacts Confluence", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-fetch --repository <repository>/);
  assert.match(text, /Read only the folder `import-fetch` names, and only the paths it lists\. Follow no link out of it/);
  assert.match(text, /Never contact Confluence, and never ask for a Confluence credential\./);
  assert.match(text, /say in their own words what to take/);
  assert.match(text, /Ask the maintainer to confirm or change the split/);
});

test("B52: the import asks for what the repository does not give and cites the repository, path and revision", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned/);
  assert.match(text, /add them as `confluencePageId` and `confluenceVersion`\. Do not open that page\./);
});

test("B53: a repository, revision or set of paths that cannot be used is reported and the import stops; missing paths are reported and the rest used", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /tell the maintainer which it is and why, and stop\. Draft nothing and push nothing\./);
  assert.match(text, /tell the maintainer each one, and carry on with the others/);
  assert.match(text, /If you find no architecture or tooling information there, tell the maintainer so/);
});

test("B54: the import refers to what the catalog holds by id, lists what the repository adds and offers it as a further source", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry/);
  assert.match(text, /Draft a change to that entry only if the maintainer accepts the offer or asks for a change/);
});

test("B55, B56: a re-import compares with import-compare, drafts nothing for unchanged content and overwrites nothing unchosen", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-compare --entry <id> --dir <the fetched folder>/);
  assert.match(text, /Draft nothing for that entry and open no pull request for it, even though the revision has changed\./);
  assert.match(text, /beside the entry's current text, which may hold hand edits/);
  assert.match(text, /Change only what they choose and overwrite nothing else\./);
});

test("B57: the import asks for the owner team's confirmation in the maintainer's words and proposes with it", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /once merged, anyone with read access to the catalog's repository can read these entries/);
  assert.match(text, /Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers\./);
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>\/\.git\/owner-team-confirmation\.txt/);
});

test("B31, Q5: the import discards the fetched folder, and pushes nothing for an abandoned draft", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-fetch --discard <the fetched folder>/);
  assert.match(text, /Never push anything for an abandoned draft\./);
  assert.match(text, /Never put a credential, token, password or internal host name in a draft/);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/similar-duplicate.test.mjs scripts/catalog/skills.test.mjs`
Expected: FAIL, 4 of the 20 tests: the two B32 tests in `similar-duplicate.test.mjs` that expect a
mark, and the new B32 and B27 skill tests. The other 16 pass.

- [ ] **Step 3: Mark a likely duplicate**

File: scripts/catalog/similar.mjs

```js
// Finds the entries closest to a draft (B30), so the authoring skill can refer to what the catalog
// already holds by id instead of drafting it again. The draft is embedded as a passage, the way
// publication embeds every entry, and compared with each entry's vector by cosine similarity.
// Every entry is ranked: there is no relevance threshold, because the skill judges the scores. An
// entry at or above the vector set's duplicate threshold is marked as a likely duplicate, so the
// authoring skill offers to change that entry instead of drafting a new one (B32).

import { decodeVector, dot } from "./embedders/vectors.mjs";
import { entryPassage } from "./index-builder.mjs";
import { parseDocument } from "./markdown.mjs";
import { vectorSetFor } from "./search.mjs";

/** How many entries similar shows unless told otherwise. */
export const SIMILAR_LIMIT = 5;

const GUIDANCE_LINE = /^\s*> Guidance:/;
const PLACEHOLDER = /^<[\s\S]*>$/;

/**
 * The text a draft entry is compared from: the same passage publication embeds for an entry, with
 * any template guidance left out.
 * @param {string} text  The draft file's text.
 * @returns {string} Its title, summary, description or reason, agent considerations and when to use it.
 * @throws {Error} When the draft cannot be parsed.
 */
export function draftPassage(text) {
  const doc = parseDocument(text.split("\n").filter((line) => !GUIDANCE_LINE.test(line)).join("\n"));
  if (doc.error) throw new Error(doc.error);
  const title = doc.frontmatter.title;
  const frontmatter = typeof title === "string" && PLACEHOLDER.test(title.trim()) ? { ...doc.frontmatter, title: undefined } : doc.frontmatter;
  return entryPassage({ doc: { ...doc, frontmatter } });
}

/**
 * Ranks the index's entries by similarity to a text.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, text: string, limit?: number}} input
 *   The embedder must be the one that made the vector set with its id. limit defaults to SIMILAR_LIMIT.
 * @returns {Promise<{results: (import("./search.mjs").ScoredRecord & {duplicate: boolean})[], vectorSet: object}>}
 *   Entry records only, never domains, best first, at most the limit. duplicate says whether the
 *   score is at or above the vector set's duplicate threshold.
 * @throws {Error} When the index has no vector set for the embedder, or its dimensions differ.
 */
export async function similarWith({ index, embedder, text, limit = SIMILAR_LIMIT }) {
  const vectorSet = vectorSetFor(index, embedder.id);
  const [vector] = await embedder.embedPassages([text]);
  if (vector.length !== vectorSet.dimensions) {
    throw new Error(`the text has ${vector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = new Map(vectorSet.vectors.map(({ key, vector: encoded }) => [key, encoded]));
  const results = index.records
    .filter((record) => record.type === "entry" && vectors.has(record.key))
    .map((record) => ({ record, score: dot(vector, decodeVector(vectors.get(record.key))) }))
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key))
    .slice(0, limit)
    .map((result) => ({ ...result, duplicate: result.score >= vectorSet.thresholds.duplicate }));
  return { results, vectorSet };
}

/** The mark after an entry at or above the duplicate threshold (B32). */
export const LIKELY_DUPLICATE = "likely duplicate";

/**
 * Writes the closest entries as plain text, one line each.
 * @param {{index: object, source: {tag?: string, indexFile?: string}, results: {record: object, score: number, duplicate?: boolean}[], threshold?: number}} input
 *   threshold is the duplicate threshold, named in the advice after a likely duplicate.
 * @returns {string} The revision compared against, then "<score> <id> — <title> (<kind>, strength:
 *   <strength>)" for each entry, the score to two decimal places, ending " — likely duplicate" at
 *   or above the duplicate threshold; or a line saying the index holds no entries. When any entry
 *   is a likely duplicate, a last line says to offer a change to it, keeping its id.
 */
export function formatSimilar({ index, source, results, threshold }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const lines = [`Catalog revision ${revision} (${from}), entries closest to the draft:`];
  if (results.length === 0) lines.push("The index holds no entries.");
  for (const { record, score, duplicate } of results) {
    const mark = duplicate ? ` — ${LIKELY_DUPLICATE}` : "";
    lines.push(`${score.toFixed(2)} ${record.id} — ${record.title} (${record.kind}, strength: ${record.strength})${mark}`);
  }
  if (results.some(({ duplicate }) => duplicate)) {
    const at = typeof threshold === "number" ? ` (${threshold.toFixed(2)})` : "";
    lines.push(`An entry marked ${LIKELY_DUPLICATE} is at or above the duplicate threshold${at}: offer to change that entry, keeping its id, instead of drafting a new one.`);
  }
  return `${lines.join("\n")}\n`;
}
```

File: scripts/catalog/commands/similar.mjs

```js
// similar: lists the catalog entries closest to a draft's text (B30). The authoring skill runs it to
// refer to entries the catalog already holds by id, and to spot a likely duplicate (B32). It compares
// against the latest published index, fetched with the person's own GitHub sign-in, or with --index
// against a local index file.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { cacheRoot, FetchError, fetchLatestIndex } from "../fetch-index.mjs";
import { chooseVectorSet } from "../search.mjs";
import { draftPassage, formatSimilar, SIMILAR_LIMIT, similarWith } from "../similar.mjs";

/** One line for the help text. */
export const summary = "List the catalog entries closest to a draft's text.";

/**
 * Compares a text, or a draft entry file, with every entry in the index.
 * @param {string[]} argv  Options: --text "<text>" or --file <draft.md>; --limit <n> (default 5);
 *   --index <file> and --model-dir <folder> (default .cache/model) to compare against a local index
 *   file instead of the latest release; --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the comparison ran; EXIT.ERROR when the index could not
 *   be fetched.
 * @throws {UsageError} When neither or both of --text and --file are given, or an option is wrong.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    text: { type: "string" },
    file: { type: "string" },
    limit: { type: "string", default: String(SIMILAR_LIMIT) },
    index: { type: "string" },
    "model-dir": { type: "string" },
    "vector-set": { type: "string" },
  });
  if ((values.text === undefined) === (values.file === undefined)) throw new UsageError('give either --text "<text>" or --file <draft.md>');
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError("--limit must be a whole number of at least 1");
  if (values["model-dir"] !== undefined && values.index === undefined) throw new UsageError("--model-dir goes with --index");
  const text = values.text ?? draftPassage(readFileSync(resolve(io.cwd, values.file), "utf8"));
  if (text.trim() === "") throw new UsageError("the text to compare is empty");

  let index;
  let modelDir;
  let source;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
    modelDir = resolve(io.cwd, values["model-dir"] ?? ".cache/model");
    source = { indexFile: values.index };
  } else {
    try {
      const latest = fetchLatestIndex({ github: io.github, cacheDir: cacheRoot(io.env) });
      ({ index, modelDir } = latest);
      source = { tag: latest.tag };
    } catch (error) {
      if (!(error instanceof FetchError)) throw error;
      io.stderr(`Could not fetch the latest catalog index: ${error.message}\nNo similar entries are shown.\n`);
      return EXIT.ERROR;
    }
  }
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir });
  const { results } = await similarWith({ index, embedder, text, limit });
  io.stdout(formatSimilar({ index, source, results, threshold: vectorSet.thresholds.duplicate }));
  return EXIT.OK;
}
```

- [ ] **Step 4: Offer a change in the authoring skill**

File: .claude/skills/catalog-author/SKILL.md

```md
---
name: catalog-author
description: Use when a catalog maintainer describes a pattern or technology in their own words and wants it turned into a catalog entry, structured into the required sections, with cited sources, and proposed as a pull request.
---

# Author a catalog entry

You turn a maintainer's description into a `DraftEntry` for the architecture catalog. This is the `StructuredAuthoring` route. The maintainer is in charge: you structure, relate and cite; they decide. Nothing is saved until they accept the draft.

Run every command from the root of the catalog's clone, with Node.js 24 and `npm ci` run once. The commands use the maintainer's own `gh` sign-in and Git credentials. Without Node.js, every command but `propose` also runs through Docker Compose, as `GH_TOKEN=$(gh auth token) docker compose run --rm catalog <subcommand>`. Run `propose` with Node.js, because it commits and pushes with the maintainer's own Git credentials.

## Rules

- Never invent the strength or the `GuidanceDomain`, or any other required item you cannot infer from the description. Ask for it.
- Never cite an address that `check-urls` has not confirmed responds in this session.
- Never put a credential, token, password or internal host name in a draft, a command line or a pull request.
- Never commit, push or open a pull request until the maintainer accepts the draft. If they abandon it, never push anything.
- Never change another entry's file to record a relationship. A newer entry records that it is an alternative to an older one.

## Steps

1. Take the maintainer's description in their own words. Ask a question only when a later step needs the answer.
2. Run `node scripts/catalog.mjs similar --text "<the description>"`. It lists the entries closest to the description, with their ids, kinds and strengths, from the latest published index, and marks an entry at or above the duplicate threshold as a likely duplicate. Also list `catalog/patterns/` and `catalog/technologies/`, because entries merged since that index was published are not in it. If `similar` marks a likely duplicate, or an entry already describes the same thing, name that entry and offer to draft a change to it instead of a new entry. If the maintainer chooses the change, the draft changes that entry and keeps its id: edit its file, do not run `new`, and use `catalog/change-<id>` as the branch in step 11. Otherwise go on with a new entry.
3. For a new entry, propose the kind: `ArchitecturePattern` for a way of building something, `TechnologyChoice` for a product, service, tool or library. Propose an id of lowercase letters, digits and hyphens, such as `retry-with-backoff`, and a title. Ask the maintainer to confirm them.
4. Ask for the strength: `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. Ask for the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Ask for any other required item you cannot infer. A technology's category is optional: propose one of `SaasApplication`, `TechnicalTooling`, `PlatformService` or `SoftwareComponent` only when the description makes it clear.
5. For a new entry, run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`. It creates the entry file from the template, with guidance under every section saying which entries need it.
6. Structure the description into the file. Fill in the frontmatter: strength, domains, and applicability tags only from `catalog/applicability-vocabulary.yml`. For a `Preferred` or `Permitted` entry, write "Description" and propose "Agent considerations": one bullet for each element an agentic tool working on a developer's behalf should consider, drawn from the description and the references you used. Ask the maintainer to confirm or change each bullet. For a `Discouraged` or `Prohibited` entry, write "Reason". Fill in an optional section only where the description or a cited reference supports it. Delete every line starting with "> Guidance:", every section left empty, and every frontmatter key still holding a placeholder in angle brackets.
7. Relate the draft to what the catalog holds. For each pattern, technology or alternative the description mentions:
   - if the catalog holds it, link to it by its file under "Included technology choices", "Related patterns" or "Alternative to", such as `- [Event streaming](../technologies/event-streaming.md)`;
   - if it does not, name it only as a cited external reference, and keep it on a list of candidate future entries for the maintainer.
   Where the description is an alternative to an existing `Discouraged` or `Prohibited` entry, list that entry under "Alternative to" in the draft.
8. Cite what you drew on. Add a `SourceCitation` with `title` and `url` under `sources` for each well-known pattern, technology or published pattern catalog the draft draws on. Run `node scripts/catalog.mjs check-urls --entry <the entry file>`. Replace or drop each address that failed, and run it again until every address responds.
9. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the draft against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision.
10. Show the maintainer the draft in full, the citations, and the candidate future entries. Ask them to accept it, change it, or abandon it.
11. When they accept it, run `node scripts/catalog.mjs propose --branch catalog/add-<id> --route StructuredAuthoring` (for a change, `catalog/change-<id>`). It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, listing the citations for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.
12. When they abandon the draft, push nothing. If `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first. Then run `git status`: delete each new file under `catalog/` the draft added, and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
```

Then copy it to the other two folders:

```
mkdir -p .agents/skills/catalog-author .kiro/skills/catalog-author
cp .claude/skills/catalog-author/SKILL.md .agents/skills/catalog-author/SKILL.md
cp .claude/skills/catalog-author/SKILL.md .kiro/skills/catalog-author/SKILL.md
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/similar-duplicate.test.mjs scripts/catalog/skills.test.mjs`
Expected: PASS, 20 tests.

- [ ] **Step 6: Compare with the real model**

These commands use `dist/semantic-index.json` from Task 50. If it is missing, build it as in Task
50, Step 6.

Run: `node scripts/catalog.mjs similar --index dist/semantic-index.json --file catalog/patterns/circuit-breaker.md`
Expected: the revision line, then
`1.00 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred) — likely duplicate`,
then `An entry marked likely duplicate is at or above the duplicate threshold (0.90): offer to
change that entry, keeping its id, instead of drafting a new one.`

Run: `node scripts/catalog.mjs similar --index dist/semantic-index.json --text "Retry a failed call to a remote service after a growing pause, so a brief outage does not fail the request"`
Expected: the circuit breaker, with a score of about 0.75, not marked, and no advice line.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (373, of which the five real-model tests are skipped), and the ontology
check passes, including the three skill files.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): mark likely duplicates in similar"
git push
```

### Task 53: A draft says what the import could not read

**Files:**
- Modify: `scripts/catalog/import-fetch.mjs`
- Modify: `scripts/catalog/commands/import-fetch.mjs`
- Modify: `scripts/catalog/pr-description.mjs`
- Modify: `scripts/catalog/commands/propose.mjs`
- Modify: `scripts/catalog/types.mjs`
- Modify: `catalog/catalog.yml`
- Modify: `.claude/skills/catalog-import/SKILL.md`
- Modify: `.agents/skills/catalog-import/SKILL.md`
- Modify: `.kiro/skills/catalog-import/SKILL.md`
- Modify: `scripts/catalog/import-fetch.test.mjs`
- Modify: `scripts/catalog/skills.test.mjs`
- Test: `scripts/catalog/unreadable.test.mjs`

**Interfaces:**

Consumes `fetchRepository` and `formatFetch` (Task 42), `renderDescription` (Tasks 37 and 44), the
propose subcommand (Tasks 38 and 44), `loadCatalog` and `workingTreeSource` (Task 3), and the import
skill (Task 45). Produces B58:

- `import-fetch` lists, in its manifest under `unreadable` and in its output, each file among the
  paths to read that it cannot read, with what it is: an image (`png`, `jpg`, `jpeg`, `gif`,
  `svg`), an attachment (`pdf`, `docx`, `xlsx`, `pptx`), an archive (`zip`), a diagram (`drawio`,
  `vsdx`), binary content, or a page the export marked as not converted, with the line of the mark.
  It never prints the content itself. Symbolic links are not followed.
- How the export marks unconverted content is not known yet, so the marks are regular expressions,
  matched without regard to case: by default `not converted`, `unsupported macro` and
  `attachment:`. A catalog can list its own under `import.unreadableMarkers` in
  `catalog/catalog.yml`, whose comment now says so. A list that is not regular expressions is a
  usage error.
- `propose --unreadable-file <file>` reads a JSON object whose keys are the drafts' entry ids, each
  with a list of `{"path", "reason"}` items. The description gains "Content the import could not
  read" after "Sources", listing that content under each draft. A file that is not of that shape is
  a usage error, and a file naming an entry the pull request does not add or change is refused, in
  both cases before anything is committed or pushed.
- The import skill never makes a claim that depends on that content. It lists, for each draft, the
  content the draft's subject needs but the import could not read, shows it to the maintainer with
  the draft, writes it to `<the fetched folder>/.git/unreadable.json`, and passes that file to
  `propose`. Its validation step now runs `build` and then `validate --base origin/main`, as the
  authoring skill's does, and it treats a likely duplicate from `similar` as the catalog already
  holding the pattern or technology.

```js
// scripts/catalog/import-fetch.mjs (added)
export const UNREADABLE_EXTENSIONS = Object.freeze({ png: "an image", /* ... */ vsdx: "a diagram" });
export const DEFAULT_UNREADABLE_MARKERS = Object.freeze(["not converted", "unsupported macro", "attachment:"]);
/** @returns {RegExp[]} @throws {UsageError} When import.unreadableMarkers is not a list of regular expressions. */
export function unreadableMarkers(settings) {}
/** @returns {{path: string, reason: string}[]} The files among paths the import cannot read, sorted by path. */
export function findUnreadable(dir, paths, markers) {}
// fetchRepository now also takes markers, and its manifest gains unreadable.
// formatFetch now prints "Cannot read <n> files; make no claim that depends on them:" and each one.

// scripts/catalog/pr-description.mjs (added)
export const UNREADABLE_HEADING = "## Content the import could not read";
/** @returns {Map<string, {path: string, reason: string}[]>} @throws {Error} When the text is not of that shape. */
export function parseUnreadable(text) {}
/** Now also takes unreadable: [{id, title, items}], and adds its section after "Sources". */
export function renderDescription({ route, entries, citations, fingerprint, confirmation, unreadable }) {}

// scripts/catalog/commands/propose.mjs gains --unreadable-file <file>.
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/unreadable.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { parseUnreadable, renderDescription } from "./pr-description.mjs";
import { captureIo, entryMarkdown, fakeRunner, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const REPOSITORY = { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f" };
const BULKHEAD = { id: "bulkhead", title: "Bulkhead", path: "catalog/patterns/bulkhead.md", change: "added" };
const RETRY = { id: "retry-with-backoff", title: "Retry with backoff", path: "catalog/patterns/retry-with-backoff.md", change: "added" };
const DIAGRAM = { path: "pages/bulkhead.drawio", reason: "a diagram" };
const SIZING = { path: "pages/sizing.md", reason: "marked by the export as not converted, on line 5" };

test("B58: the description lists the content the import could not read against each draft, after the sources", () => {
  const text = renderDescription({
    route: "RepositoryImport",
    entries: [BULKHEAD, RETRY],
    citations: [REPOSITORY],
    fingerprint: null,
    unreadable: [
      { id: "bulkhead", title: "Bulkhead", items: [DIAGRAM, SIZING] },
      { id: "retry-with-backoff", title: "Retry with backoff", items: [] },
    ],
  });
  assert.ok(
    text.includes(
      [
        "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
        "",
        "## Content the import could not read",
        "",
        "The import could not read this content. Each draft makes no claim that depends on the content listed under it.",
        "",
        "- Bulkhead (bulkhead):",
        "  - pages/bulkhead.drawio: a diagram",
        "  - pages/sizing.md: marked by the export as not converted, on line 5",
        "",
        "## Publication of group repository material",
      ].join("\n"),
    ),
    text,
  );
  assert.doesNotMatch(text, /^- Retry with backoff \(retry-with-backoff\):$/m, "a draft with nothing unreadable is not listed");
});

test("B58: with no unreadable content there is no such section", () => {
  assert.doesNotMatch(renderDescription({ route: "RepositoryImport", entries: [BULKHEAD], citations: [REPOSITORY], fingerprint: null }), /could not read/);
});

test("the unreadable-content file is an object of entry ids, each with a list of paths and reasons", () => {
  const parsed = parseUnreadable(JSON.stringify({ bulkhead: [DIAGRAM, { path: " pages/sizing.md ", reason: "marked by the export\nas not converted" }], "retry-with-backoff": [] }));
  assert.deepEqual([...parsed], [["bulkhead", [DIAGRAM, { path: "pages/sizing.md", reason: "marked by the export as not converted" }]]]);
  assert.throws(() => parseUnreadable("not json"), /it is not JSON/);
  assert.throws(() => parseUnreadable("[]"), /expected an object of entry ids/);
  assert.throws(() => parseUnreadable(JSON.stringify({ bulkhead: [{ path: "pages/x.png" }] })), /the items for "bulkhead" must be a list of \{"path", "reason"\} items/);
});

/**
 * A maintainer's clone with a drafted bulkhead pattern drawn from the payments repository.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin>>}
 */
async function cloneWithDraft() {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources: [REPOSITORY] },
      POSITIVE_SECTIONS,
    ),
  });
  return repo;
}

/**
 * Runs propose with a fake GitHub that records the pull request it is asked to open.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string, pulls: object[]}>}
 */
async function propose(cwd, argv) {
  const pulls = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/pulls": (args, options) => {
      pulls.push(JSON.parse(options.input));
      return { number: 8, html_url: "https://github.com/example-org/architecture-catalog/pull/8" };
    },
  });
  const c = captureIo({ cwd, runner });
  const code = await main(["propose", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr(), pulls };
}

test("B58: propose --unreadable-file lists the content against each draft in the pull request", async () => {
  const repo = await cloneWithDraft();
  const file = join(tempDir(), "unreadable.json");
  writeFileSync(file, JSON.stringify({ bulkhead: [DIAGRAM] }));
  const { code, pulls } = await propose(repo.root, ["--branch", "catalog/import-payments", "--route", "RepositoryImport", "--unreadable-file", file]);
  assert.equal(code, EXIT.OK);
  assert.match(pulls[0].body, /\n## Content the import could not read\n\n.*\n\n- Bulkhead \(bulkhead\):\n {2}- pages\/bulkhead\.drawio: a diagram\n/);
});

test("propose refuses an unreadable-content file naming an entry it does not propose, and pushes nothing", async () => {
  const repo = await cloneWithDraft();
  const file = join(tempDir(), "unreadable.json");
  writeFileSync(file, JSON.stringify({ "circuit-breaker": [DIAGRAM] }));
  const { code, stderr, pulls } = await propose(repo.root, ["--branch", "catalog/import-payments", "--unreadable-file", file]);
  assert.equal(code, EXIT.ERROR);
  assert.match(stderr, /names circuit-breaker, which this pull request does not add or change\. .*Nothing was committed or pushed\.\n$/);
  assert.equal(pulls.length, 0);
  assert.equal(repo.remote("branch", "--list", "catalog/import-payments"), "");
});

test("propose refuses a malformed unreadable-content file before changing anything", async () => {
  const repo = await cloneWithDraft();
  const file = join(tempDir(), "unreadable.json");
  writeFileSync(file, "{ bulkhead: diagram }");
  const { code, stderr } = await propose(repo.root, ["--branch", "catalog/import-payments", "--unreadable-file", file]);
  assert.equal(code, EXIT.ERROR);
  assert.match(stderr, /the unreadable-content file .*unreadable\.json: it is not JSON/);
  assert.equal(repo.run("branch", "--show-current"), "main");
});
```

File: scripts/catalog/import-fetch.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import {
  DEFAULT_UNREADABLE_MARKERS,
  fetchRepository,
  ImportProblem,
  IMPORT_PREFIX,
  readManifest,
  repositoryKey,
  resolveRepository,
  unreadableMarkers,
} from "./import-fetch.mjs";
import { captureIo, gitRepoWith, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const RESILIENCE_V1 = "# Resilience standards\n\nUse a circuit breaker on every remote call.\n";
const RESILIENCE_V2 = "# Resilience standards\n\nUse a circuit breaker and a bulkhead on every remote call.\n";

/**
 * A GroupRepository on disk: two commits, the first tagged v1, and a catalog clone beside it.
 * @returns {{source: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>, v1: string, v2: string}}
 */
function repositories() {
  const source = gitRepoWith({ "README.md": "# Payments knowledge\n", "pages/resilience.md": RESILIENCE_V1, "pages/timeouts.md": "# Timeouts\n" });
  source.run("tag", "v1");
  const v2 = source.commit({ "pages/resilience.md": RESILIENCE_V2 }, "add the bulkhead");
  return { source, catalog: gitRepoWith(minimalCatalogFiles()), v1: source.first, v2 };
}

/**
 * Runs import-fetch in the catalog clone.
 * @param {string} cwd
 * @param {string[]} argv  Arguments after "import-fetch".
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function importFetch(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-fetch", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

/**
 * @param {string} stdout  import-fetch's output.
 * @returns {string} The fetched folder it names.
 */
function fetchedDir(stdout) {
  return /^Fetched .* into (\S+)$/m.exec(stdout)[1];
}

test("B52: import-fetch clones the named repository at its current revision into a temporary folder outside the catalog's clone, and records it", async () => {
  const { source, catalog, v2 } = repositories();
  const out = join(tempDir(), "manifest.json");
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root, "--out", out]);
  assert.equal(code, EXIT.OK);
  const dir = fetchedDir(stdout);
  try {
    assert.equal(stdout, [
      `Fetched ${source.root} at ${v2} into ${dir}`,
      "Read: the whole repository",
      `Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${dir}`,
      "",
    ].join("\n"));
    assert.ok(basename(dir).startsWith(IMPORT_PREFIX));
    assert.equal(realpathSync(dirname(dir)), realpathSync(tmpdir()));
    assert.equal(readFileSync(join(dir, "pages/resilience.md"), "utf8"), RESILIENCE_V2);
    const manifest = { repository: source.root, url: source.root, revision: v2, dir, paths: [], missing: [], unreadable: [] };
    assert.deepEqual(readManifest(dir), manifest);
    assert.deepEqual(JSON.parse(readFileSync(out, "utf8")), manifest);
    assert.equal(catalog.run("status", "--porcelain"), "", "nothing is added to the catalog's clone");
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
  assert.equal(existsSync(dir), false);
});

test("B52: a named revision, given as a tag, a branch or an abbreviated commit, is pinned and recorded", async () => {
  const { source, catalog, v1, v2 } = repositories();
  const tmpRoot = tempDir("catalog-tmp-");
  for (const [revision, expected] of [["v1", v1], ["main", v2], [v1.slice(0, 7), v1]]) {
    const manifest = fetchRepository({ repository: source.root, revision, cwd: catalog.root, tmpRoot });
    assert.equal(manifest.revision, expected, revision);
    assert.equal(readFileSync(join(manifest.dir, "pages/resilience.md"), "utf8"), expected === v1 ? RESILIENCE_V1 : RESILIENCE_V2);
  }
});

test("B53: a repository that does not exist or cannot be read is reported with Git's reason, and no folder is left", async () => {
  const { catalog } = repositories();
  const missing = join(tempDir(), "no-such-repository");
  const { code, stdout, stderr } = await importFetch(catalog.root, ["--repository", missing]);
  assert.equal(code, EXIT.FAILED);
  assert.equal(stdout, "");
  assert.match(stderr, new RegExp(`^Cannot import: the repository ${missing} does not exist, or you cannot read it with your own Git access: fatal: .+\\. No draft can be made from it, and nothing was fetched or pushed\\.\\n$`));

  const tmpRoot = tempDir("catalog-tmp-");
  assert.throws(() => fetchRepository({ repository: missing, cwd: catalog.root, tmpRoot }), ImportProblem);
  assert.deepEqual(readdirSync(tmpRoot), []);
});

test("B53: a revision that does not exist is reported, and no folder is left", async () => {
  const { source, catalog } = repositories();
  const { code, stderr } = await importFetch(catalog.root, ["--repository", source.root, "--revision", "release-9"]);
  assert.equal(code, EXIT.FAILED);
  assert.match(stderr, new RegExp(`^Cannot import: revision release-9 does not exist in ${source.root}\\.`));

  const tmpRoot = tempDir("catalog-tmp-");
  assert.throws(() => fetchRepository({ repository: source.root, revision: "release-9", cwd: catalog.root, tmpRoot }), /revision release-9 does not exist/);
  assert.deepEqual(readdirSync(tmpRoot), []);
});

test("B53: each missing path is reported and the import carries on with the others; with none left, nothing is fetched", async () => {
  const { source, catalog, v2 } = repositories();
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root, "--paths", "./pages/resilience.md,pages/retries.md,diagrams/"]);
  assert.equal(code, EXIT.OK);
  const dir = fetchedDir(stdout);
  try {
    assert.match(stdout, /\nRead: pages\/resilience\.md\n/);
    assert.match(stdout, new RegExp(`\\nMissing at ${v2}: pages/retries\\.md, diagrams\\n`));
    assert.deepEqual(readManifest(dir).paths, ["pages/resilience.md"]);
    assert.deepEqual(readManifest(dir).missing, ["pages/retries.md", "diagrams"]);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }

  const tmpRoot = tempDir("catalog-tmp-");
  assert.throws(
    () => fetchRepository({ repository: source.root, paths: ["pages/retries.md"], cwd: catalog.root, tmpRoot }),
    new RegExp(`^ImportProblem: none of the named paths exists in ${source.root} at ${v2}: pages/retries\\.md$`),
  );
  assert.deepEqual(readdirSync(tmpRoot), []);
});

test("an empty repository is reported as having nothing to import", () => {
  const { catalog } = repositories();
  const bare = join(tempDir("catalog-empty-"), "empty.git");
  catalog.run("init", "-q", "--bare", bare);
  assert.throws(() => fetchRepository({ repository: bare, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }), /has no commits, so there is nothing to import/);
});

test("the fetched folder is never inside the catalog's clone", () => {
  const { source, catalog } = repositories();
  const inside = join(catalog.root, "tmp");
  mkdirSync(inside);
  assert.throws(() => fetchRepository({ repository: source.root, cwd: catalog.root, tmpRoot: inside }), /is inside the catalog's clone/);
  assert.deepEqual(readdirSync(inside), []);
});

test("Q5: owner/name is cloned from GitHub over HTTPS, other forms as given, and a URL holding a credential is refused", () => {
  assert.deepEqual(resolveRepository("example-org/payments-knowledge", "/work"), {
    repository: "example-org/payments-knowledge",
    url: "https://github.com/example-org/payments-knowledge.git",
  });
  assert.deepEqual(resolveRepository("https://github.com/example-org/payments-knowledge.git", "/work").repository, "example-org/payments-knowledge");
  assert.deepEqual(resolveRepository("git@github.com:example-org/payments-knowledge.git", "/work").repository, "example-org/payments-knowledge");
  assert.deepEqual(resolveRepository("https://git.example.com/platform/notes.git", "/work"), {
    repository: "https://git.example.com/platform/notes.git",
    url: "https://git.example.com/platform/notes.git",
  });
  assert.deepEqual(resolveRepository("../knowledge", "/work/catalog"), { repository: "/work/knowledge", url: "/work/knowledge" });
  assert.throws(() => resolveRepository("https://x-access-token:abc123@github.com/example-org/payments-knowledge.git", "/work"), /holds a user name or credential/);
  assert.throws(() => resolveRepository("payments-knowledge", "/work"), /name the repository as owner\/name, a Git URL, or a local path/);

  const key = repositoryKey("Example-Org/Payments-Knowledge", "/work");
  assert.equal(key, "github.com/example-org/payments-knowledge");
  assert.equal(repositoryKey("https://github.com/example-org/payments-knowledge.git", "/work"), key);
  assert.equal(repositoryKey("git@github.com:example-org/payments-knowledge.git", "/work"), key);
  assert.notEqual(repositoryKey("example-org/other", "/work"), key);
});

test("--discard deletes only a folder import-fetch made, and --repository is required otherwise", async () => {
  const { catalog } = repositories();
  const other = tempDir("catalog-test-");
  const refused = captureIo({ cwd: catalog.root });
  assert.equal(await main(["import-fetch", "--discard", other], refused.io), EXIT.ERROR);
  assert.match(refused.stderr(), /deletes only a folder it made/);
  assert.equal(existsSync(other), true);

  const gone = await importFetch(catalog.root, ["--discard", join(tmpdir(), `${IMPORT_PREFIX}gone`)]);
  assert.equal(gone.code, EXIT.OK);
  assert.match(gone.stdout, /does not exist; nothing to discard\.\n$/);

  const usage = captureIo({ cwd: catalog.root });
  assert.equal(await main(["import-fetch"], usage.io), EXIT.ERROR);
  assert.match(usage.stderr(), /--repository <owner\/name, Git URL or local path> is required/);
});

/**
 * A GroupRepository holding content the import cannot read, beside readable pages.
 * @returns {ReturnType<typeof gitRepoWith>}
 */
function repositoryWithAttachments() {
  return gitRepoWith({
    "pages/resilience.md": RESILIENCE_V1,
    "pages/sizing.md": "# Sizing\n\nSee the table below.\n\n[Unsupported macro: jira-issues]\n",
    "pages/flow.drawio": "<mxfile><diagram>flow</diagram></mxfile>\n",
    "pages/attachments/limits.XLSX": "spreadsheet",
    "images/logo.png": "png",
    "data/export.bin": "\u0000\u0001binary",
  });
}

test("B58: import-fetch lists the images, diagrams, attachments, binary content and pages marked as not converted that it cannot read", async () => {
  const source = repositoryWithAttachments();
  const { catalog } = repositories();
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root]);
  assert.equal(code, EXIT.OK);
  const dir = fetchedDir(stdout);
  try {
    const unreadable = [
      { path: "data/export.bin", reason: "binary content" },
      { path: "images/logo.png", reason: "an image" },
      { path: "pages/attachments/limits.XLSX", reason: "an attachment" },
      { path: "pages/flow.drawio", reason: "a diagram" },
      { path: "pages/sizing.md", reason: "marked by the export as not converted, on line 5" },
    ];
    assert.deepEqual(readManifest(dir).unreadable, unreadable);
    const listed = ["Cannot read 5 files; make no claim that depends on them:", ...unreadable.map(({ path, reason }) => `  ${path}: ${reason}`)];
    assert.ok(stdout.includes(`\n${listed.join("\n")}\nRead only that folder.`), stdout);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});

test("B58: only the paths to read are examined", () => {
  const source = repositoryWithAttachments();
  const { catalog } = repositories();
  const manifest = fetchRepository({ repository: source.root, paths: ["pages/resilience.md", "pages/flow.drawio"], cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  assert.deepEqual(manifest.unreadable, [{ path: "pages/flow.drawio", reason: "a diagram" }]);
});

test("B58: the markers of unconverted content can be set in catalog/catalog.yml", async () => {
  assert.deepEqual(unreadableMarkers({}).map((marker) => marker.source), [...DEFAULT_UNREADABLE_MARKERS]);
  assert.ok(unreadableMarkers({ import: { unreadableMarkers: ["conversion failed"] } })[0].test("CONVERSION FAILED: macro"));
  assert.throws(() => unreadableMarkers({ import: { unreadableMarkers: "not converted" } }), /catalog\/catalog\.yml: import\.unreadableMarkers must be a list/);
  assert.throws(() => unreadableMarkers({ import: { unreadableMarkers: ["(unclosed"] } }), /holds "\(unclosed", which is not a regular expression/);

  const source = repositoryWithAttachments();
  const { catalog } = repositories();
  writeFiles(catalog.root, { "catalog/catalog.yml": "name: Catalog\ncontactRoute: Ask us\nimport:\n  unreadableMarkers:\n    - see the table below\n" });
  const { code, stdout } = await importFetch(catalog.root, ["--repository", source.root, "--paths", "pages/sizing.md"]);
  assert.equal(code, EXIT.OK);
  try {
    assert.match(stdout, /\n {2}pages\/sizing\.md: marked by the export as not converted, on line 3\n/);
  } finally {
    await importFetch(catalog.root, ["--discard", fetchedDir(stdout)]);
  }
});
```

File: scripts/catalog/skills.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDocument } from "./markdown.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The folders every agent skill is kept in, one copy in each (C11, C12). */
const FOLDERS = [".claude/skills", ".agents/skills", ".kiro/skills"];

/**
 * @param {string} name  The skill's folder name.
 * @returns {string[]} The text of each copy of its SKILL.md, in FOLDERS order.
 */
function copies(name) {
  return FOLDERS.map((folder) => readFileSync(`${ROOT}${folder}/${name}/SKILL.md`, "utf8"));
}

/** Each agent skill and the component it is. */
const SKILLS = Object.freeze({ "catalog-author": "C11", "catalog-import": "C12" });

for (const [name, component] of Object.entries(SKILLS)) {
  test(`${component}: the ${name} skill is the same in all three skill folders`, () => {
    const [first, ...others] = copies(name);
    for (const other of others) assert.equal(other, first);
  });

  test(`${component}: the ${name} skill names itself and says when to use it`, () => {
    const { frontmatter, error } = parseDocument(copies(name)[0]);
    assert.equal(error, null);
    assert.equal(frontmatter.name, name);
    assert.match(frontmatter.description, /^Use when /);
  });
}

test("B28: the skill structures the description and asks for the strength and the GuidanceDomain rather than inventing them", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /node scripts\/catalog\.mjs new --kind/);
  assert.match(text, /propose "Agent considerations"/);
  assert.match(text, /confirm or change/);
});

test("B29: the skill cites what it drew on and checks every address with check-urls", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /`SourceCitation` with `title` and `url`/);
  assert.match(text, /node scripts\/catalog\.mjs check-urls --entry/);
});

test("B30: the skill finds what the catalog holds with similar, links it by id and lists the rest as candidate future entries", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /candidate future entries/);
  assert.match(text, /alternative to an existing `Discouraged` or `Prohibited` entry/);
});

test("B32: the skill names a likely duplicate and offers a change to that entry that keeps its id", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /marks an entry at or above the duplicate threshold as a likely duplicate/);
  assert.match(text, /If `similar` marks a likely duplicate, or an entry already describes the same thing, name that entry and offer to draft a change to it instead of a new entry\./);
  assert.match(text, /If the maintainer chooses the change, the draft changes that entry and keeps its id: edit its file, do not run `new`/);
});

test("B27: the skill brings the generated text into step and validates against the approved catalog before showing the draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Run `node scripts\/catalog\.mjs build` to bring the generated text into step, then `node scripts\/catalog\.mjs validate --base origin\/main`/);
});

test("B31: the skill proposes only on acceptance, through propose, and never pushes an abandoned draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/add-<id> --route StructuredAuthoring/);
  assert.match(text, /When they abandon the draft, push nothing\./);
  assert.match(text, /Never push anything for an abandoned draft\./);
});

test("B52: the import fetches with import-fetch, reads only that folder, follows no link out and never contacts Confluence", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-fetch --repository <repository>/);
  assert.match(text, /Read only the folder `import-fetch` names, and only the paths it lists\. Follow no link out of it/);
  assert.match(text, /Never contact Confluence, and never ask for a Confluence credential\./);
  assert.match(text, /say in their own words what to take/);
  assert.match(text, /Ask the maintainer to confirm or change the split/);
});

test("B52: the import asks for what the repository does not give and cites the repository, path and revision", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned/);
  assert.match(text, /add them as `confluencePageId` and `confluenceVersion`\. Do not open that page\./);
});

test("B53: a repository, revision or set of paths that cannot be used is reported and the import stops; missing paths are reported and the rest used", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /tell the maintainer which it is and why, and stop\. Draft nothing and push nothing\./);
  assert.match(text, /tell the maintainer each one, and carry on with the others/);
  assert.match(text, /If you find no architecture or tooling information there, tell the maintainer so/);
});

test("B54: the import refers to what the catalog holds by id, lists what the repository adds and offers it as a further source", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry/);
  assert.match(text, /Draft a change to that entry only if the maintainer accepts the offer or asks for a change/);
});

test("B55, B56: a re-import compares with import-compare, drafts nothing for unchanged content and overwrites nothing unchosen", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-compare --entry <id> --dir <the fetched folder>/);
  assert.match(text, /Draft nothing for that entry and open no pull request for it, even though the revision has changed\./);
  assert.match(text, /beside the entry's current text, which may hold hand edits/);
  assert.match(text, /Change only what they choose and overwrite nothing else\./);
});

test("B57: the import asks for the owner team's confirmation in the maintainer's words and proposes with it", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /once merged, anyone with read access to the catalog's repository can read these entries/);
  assert.match(text, /Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers\./);
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>\/\.git\/owner-team-confirmation\.txt/);
});

test("B58: the import makes no claim that depends on content it cannot read, and lists that content against each draft and in the pull request", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read/);
  assert.match(text, /Write the lists to `<the fetched folder>\/\.git\/unreadable\.json` as one object: its keys are the drafts' entry ids/);
  assert.match(text, /Show the maintainer each draft in full, with its citations and the content it could not read/);
  assert.match(text, /--unreadable-file <the fetched folder>\/\.git\/unreadable\.json/);
});

test("B31, Q5: the import discards the fetched folder, and pushes nothing for an abandoned draft", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-fetch --discard <the fetched folder>/);
  assert.match(text, /Never push anything for an abandoned draft\./);
  assert.match(text, /Never put a credential, token, password or internal host name in a draft/);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/import-fetch.test.mjs scripts/catalog/unreadable.test.mjs scripts/catalog/skills.test.mjs`
Expected: FAIL: `import-fetch.test.mjs` with `does not provide an export named
'DEFAULT_UNREADABLE_MARKERS'`, `unreadable.test.mjs` with `does not provide an export named
'parseUnreadable'`, and the B58 skill test. The other 17 skill tests pass.

- [ ] **Step 3: List the content import-fetch cannot read**

File: scripts/catalog/import-fetch.mjs

```js
// The fetch step of a RepositoryImport (B52, B53, C12). It clones the GroupRepository a maintainer
// names, read-only and with their own Git access, into a new temporary folder outside the catalog's
// clone, so nothing from it can be committed except what the maintainer accepts into a draft. It
// pins one revision and records it, with the paths to read and the paths that do not exist, in a
// manifest. It also lists the content it cannot read, such as images, diagrams, attachments and
// pages the export marked as not converted, so no draft makes a claim that depends on it (B58). It
// never contacts Confluence and never stores a credential (Q5).

import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { UsageError } from "./cli.mjs";
import { git, pathExistsAt } from "./git.mjs";
import { FILES } from "./paths.mjs";

/** Every fetched folder's name starts with this, and only such folders are ever discarded. */
export const IMPORT_PREFIX = "catalog-import-";

/** Where the manifest is kept, inside the clone's .git folder so it is not part of what is read. */
export const MANIFEST_PATH = ".git/catalog-import.json";

/** A repository, revision or set of paths that cannot be imported (B53). */
export class ImportProblem extends Error {
  /** @param {string} message  Which of these it is and why. */
  constructor(message) {
    super(message);
    this.name = "ImportProblem";
  }
}

/** Each kind of file the import cannot read, by its extension, and what it is (B58). */
export const UNREADABLE_EXTENSIONS = Object.freeze({
  png: "an image",
  jpg: "an image",
  jpeg: "an image",
  gif: "an image",
  svg: "an image",
  pdf: "an attachment",
  docx: "an attachment",
  xlsx: "an attachment",
  pptx: "an attachment",
  zip: "an archive",
  drawio: "a diagram",
  vsdx: "a diagram",
});

/**
 * The lines that mark content an export could not convert, unless catalog/catalog.yml lists its
 * own under import.unreadableMarkers. Each is a regular expression matched without regard to case.
 */
export const DEFAULT_UNREADABLE_MARKERS = Object.freeze(["not converted", "unsupported macro", "attachment:"]);

/**
 * One file the import cannot read.
 * @typedef {object} UnreadableContent
 * @property {string} path    Repository-relative path.
 * @property {string} reason  What it is, such as "a diagram", or where the export marked it.
 */

/**
 * What import-fetch recorded.
 * @typedef {object} ImportManifest
 * @property {string} repository  The repository as the citation names it: owner/name for GitHub,
 *   the URL for another host, or the absolute path for a local repository.
 * @property {string} url         What was cloned.
 * @property {string} revision    The full commit the clone is pinned to.
 * @property {string} dir         The fetched folder: the clone itself.
 * @property {string[]} paths     The named paths that exist at the revision; empty when the whole
 *   repository is to be read.
 * @property {string[]} missing   The named paths that do not exist at the revision.
 * @property {UnreadableContent[]} unreadable  The files among the paths to read that the import
 *   cannot read, sorted by path (B58).
 */

/** A GitHub repository named as owner/name. */
const OWNER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;
/** A URL with a scheme, such as https:// or ssh://. */
const SCHEME_URL = /^[a-z][a-z0-9+.-]*:\/\//i;
/** Git's short SSH form, such as git@github.com:owner/name.git. */
const SCP_FORM = /^[^\s/@]+@([^\s:/]+):(\S+)$/;

/**
 * @param {string} path
 * @returns {string} The path without a trailing .git or slash.
 */
function withoutGitSuffix(path) {
  return path.replace(/\/+$/, "").replace(/\.git$/, "");
}

/**
 * Works out what to clone from what the maintainer named.
 * @param {string} text  owner/name, a Git URL, or a local path that is absolute or starts ./ or ../.
 * @param {string} cwd   The folder a relative path is resolved from.
 * @returns {{repository: string, url: string}} repository as a citation names it; url to clone.
 * @throws {UsageError} When the text is none of these, or a URL holds a user name or password,
 *   which would put a credential in the manifest and the citation (Q5).
 */
export function resolveRepository(text, cwd) {
  const name = text.trim();
  if (OWNER_NAME.test(name) && !name.startsWith(".")) {
    const repository = withoutGitSuffix(name);
    return { repository, url: `https://github.com/${repository}.git` };
  }
  if (SCHEME_URL.test(name)) {
    let url;
    try {
      url = new URL(name);
    } catch {
      throw new UsageError(`${name} is not a URL Git can clone`);
    }
    if (url.password !== "" || (url.username !== "" && /^https?:$/.test(url.protocol))) {
      throw new UsageError("the repository URL holds a user name or credential; name it without one, and Git will use your own access");
    }
    if (url.hostname === "github.com") {
      return { repository: withoutGitSuffix(url.pathname.slice(1)), url: name };
    }
    return { repository: name, url: name };
  }
  const scp = SCP_FORM.exec(name);
  if (scp) {
    return { repository: scp[1] === "github.com" ? withoutGitSuffix(scp[2]) : name, url: name };
  }
  if (isAbsolute(name) || name.startsWith("./") || name.startsWith("../")) {
    const path = resolve(cwd, name);
    return { repository: path, url: path };
  }
  throw new UsageError(`name the repository as owner/name, a Git URL, or a local path starting / or ./; found "${text}"`);
}

/**
 * A key under which two ways of naming one repository compare equal: owner/name, its https URL
 * and its SSH URL all give "github.com/<owner>/<name>", in lower case.
 * @param {string} text  A repository as a citation or a manifest names it.
 * @param {string} cwd   The folder a relative local path is resolved from.
 * @returns {string|null} The key, or null when the text names no repository.
 */
export function repositoryKey(text, cwd) {
  let url;
  try {
    ({ url } = resolveRepository(text, cwd));
  } catch {
    return null;
  }
  let key;
  if (SCHEME_URL.test(url)) {
    const parsed = new URL(url);
    key = parsed.protocol === "file:" ? withoutGitSuffix(parsed.pathname) : `${parsed.hostname.toLowerCase()}${withoutGitSuffix(parsed.pathname)}`;
  } else {
    const scp = SCP_FORM.exec(url);
    key = scp ? `${scp[1].toLowerCase()}/${withoutGitSuffix(scp[2])}` : withoutGitSuffix(url);
  }
  return key.startsWith("github.com/") ? key.toLowerCase() : key;
}

/**
 * @param {string[]} args     The git arguments that failed.
 * @param {string} message    The GitError's message: the command, then git's own explanation.
 * @returns {string} The last line of git's own explanation, which holds its reason.
 */
function gitReason(args, message) {
  return message.slice(`git ${args.join(" ")} failed: `.length).trim().split("\n").at(-1).trim();
}

/**
 * @param {string} cwd
 * @returns {string} The real path of the Git clone holding cwd, or of cwd when it is not in one.
 */
function cloneRoot(cwd) {
  try {
    return realpathSync(git(["rev-parse", "--show-toplevel"], { cwd }).trim());
  } catch {
    return realpathSync(cwd);
  }
}

/**
 * @param {string} folder
 * @param {string} root
 * @returns {boolean} Whether folder is root or inside it.
 */
function isInside(folder, root) {
  const path = relative(root, folder);
  return path === "" || (!path.startsWith("..") && !isAbsolute(path));
}

/**
 * Pins the clone to the named revision: a branch, a tag or a commit.
 * @param {string} dir
 * @param {string} revision
 * @returns {boolean} Whether the revision exists.
 */
function checkOut(dir, revision) {
  const run = (...args) => git(args, { cwd: dir, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
  for (const candidate of [revision, `origin/${revision}`]) {
    try {
      run("checkout", "--quiet", "--detach", run("rev-parse", "--verify", "--quiet", `${candidate}^{commit}`));
      return true;
    } catch {
      // Not this form; try the next.
    }
  }
  try {
    run("fetch", "--quiet", "--no-tags", "origin", revision);
    run("checkout", "--quiet", "--detach", run("rev-parse", "--verify", "--quiet", "FETCH_HEAD^{commit}"));
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} path  A path as the maintainer named it.
 * @returns {string} The path without a leading ./ or a trailing slash.
 */
function normalisePath(path) {
  return path.trim().replace(/^(\.\/)+/, "").replace(/\/+$/, "");
}

/**
 * Reads the markers of unconverted content from the catalog's settings.
 * @param {{import?: {unreadableMarkers?: unknown}}} settings  catalog/catalog.yml, as the catalog
 *   model reads it.
 * @returns {RegExp[]} One case-insensitive expression for each marker; the defaults when the
 *   settings list none.
 * @throws {UsageError} When import.unreadableMarkers is not a list of valid regular expressions.
 */
export function unreadableMarkers(settings) {
  const listed = settings?.import?.unreadableMarkers;
  const markers = listed === undefined || listed === null ? DEFAULT_UNREADABLE_MARKERS : listed;
  if (!Array.isArray(markers) || markers.some((marker) => typeof marker !== "string" || marker.trim() === "")) {
    throw new UsageError(`${FILES.settings}: import.unreadableMarkers must be a list of regular expressions written as text`);
  }
  return markers.map((marker) => {
    try {
      return new RegExp(marker, "i");
    } catch (error) {
      throw new UsageError(`${FILES.settings}: import.unreadableMarkers holds "${marker}", which is not a regular expression: ${error.message}`);
    }
  });
}

/**
 * Lists the files the import cannot read (B58): files whose extension UNREADABLE_EXTENSIONS names,
 * files with binary content, and text files with a line matching one of the markers. Symbolic
 * links are not followed.
 * @param {string} dir         The fetched folder, checked out at the pinned revision.
 * @param {string[]} paths     The paths to read; empty for the whole repository.
 * @param {RegExp[]} markers   From unreadableMarkers.
 * @returns {UnreadableContent[]} Sorted by path.
 */
export function findUnreadable(dir, paths, markers) {
  const listed = git(["ls-tree", "-r", "-z", "--name-only", "HEAD", "--", ...paths], { cwd: dir }).split("\0").filter(Boolean);
  const found = [];
  for (const path of listed) {
    const extension = path.includes(".") ? path.slice(path.lastIndexOf(".") + 1).toLowerCase() : "";
    if (Object.hasOwn(UNREADABLE_EXTENSIONS, extension)) {
      found.push({ path, reason: UNREADABLE_EXTENSIONS[extension] });
      continue;
    }
    const file = join(dir, path);
    if (!lstatSync(file).isFile()) continue;
    const content = readFileSync(file);
    if (content.includes(0)) {
      found.push({ path, reason: "binary content" });
      continue;
    }
    const lines = content.toString("utf8").split(/\r?\n/);
    const at = lines.findIndex((line) => markers.some((marker) => marker.test(line)));
    if (at >= 0) found.push({ path, reason: `marked by the export as not converted, on line ${at + 1}` });
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Clones the named repository into a new folder under tmpRoot and pins one revision.
 * @param {{repository: string, revision?: string, paths?: string[], cwd: string, tmpRoot?: string, markers?: RegExp[]}} input
 *   repository as resolveRepository takes it; revision to pin (default the default branch's
 *   head); paths to focus on (default the whole repository); cwd inside the catalog's clone;
 *   tmpRoot the folder to create the clone in (default the system's temporary folder); markers of
 *   unconverted content (default the DEFAULT_UNREADABLE_MARKERS).
 * @returns {ImportManifest} Also written to MANIFEST_PATH inside the clone.
 * @throws {ImportProblem} When the repository cannot be cloned, the revision does not exist, the
 *   repository has no commits, or none of the named paths exists. No folder is left behind.
 * @throws {UsageError} When the repository is not named in a form resolveRepository takes.
 * @throws {Error} When tmpRoot is inside the catalog's clone; nothing is cloned.
 */
export function fetchRepository({ repository, revision, paths = [], cwd, tmpRoot = tmpdir(), markers = unreadableMarkers({}) }) {
  const { repository: name, url } = resolveRepository(repository, cwd);
  const root = cloneRoot(cwd);
  if (isInside(realpathSync(tmpRoot), root)) {
    throw new Error(`the temporary folder ${tmpRoot} is inside the catalog's clone ${root}, so the import could be committed with it; set TMPDIR to a folder outside the clone`);
  }
  const dir = mkdtempSync(join(tmpRoot, IMPORT_PREFIX));
  const fail = (message) => {
    rmSync(dir, { recursive: true, force: true });
    throw new ImportProblem(message);
  };
  const clone = ["clone", "--quiet", "--no-tags", url, dir];
  try {
    git(clone, { env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  } catch (error) {
    fail(`the repository ${name} does not exist, or you cannot read it with your own Git access: ${gitReason(clone, error.message)}`);
  }
  if (revision !== undefined && !checkOut(dir, revision)) fail(`revision ${revision} does not exist in ${name}`);
  let pinned;
  try {
    pinned = git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], { cwd: dir }).trim();
  } catch {
    fail(`${name} has no commits, so there is nothing to import`);
  }
  const named = [...new Set(paths.map(normalisePath))].filter((path) => path !== "" && path !== ".");
  const found = named.filter((path) => pathExistsAt(pinned, path, dir));
  const missing = named.filter((path) => !found.includes(path));
  if (named.length > 0 && found.length === 0) fail(`none of the named paths exists in ${name} at ${pinned}: ${missing.join(", ")}`);
  /** @type {ImportManifest} */
  const manifest = { repository: name, url, revision: pinned, dir, paths: found, missing, unreadable: findUnreadable(dir, found, markers) };
  writeFileSync(join(dir, MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/**
 * Reads the manifest of a folder that import-fetch made.
 * @param {string} dir
 * @returns {ImportManifest}
 * @throws {Error} When the folder holds no manifest.
 */
export function readManifest(dir) {
  const path = join(dir, MANIFEST_PATH);
  if (!existsSync(path)) throw new Error(`${dir} was not made by import-fetch: it has no ${MANIFEST_PATH}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * Deletes a fetched folder, and nothing else.
 * @param {string} dir
 * @param {string} [tmpRoot]  Defaults to the system's temporary folder.
 * @returns {"discarded"|"missing"} "missing" when the folder no longer exists.
 * @throws {Error} When the folder's name does not start with IMPORT_PREFIX or it is not directly
 *   inside tmpRoot.
 */
export function discardFetched(dir, tmpRoot = tmpdir()) {
  const path = resolve(dir);
  const real = (folder) => (existsSync(folder) ? realpathSync(folder) : resolve(folder));
  if (!basename(path).startsWith(IMPORT_PREFIX) || real(dirname(path)) !== real(tmpRoot)) {
    throw new Error(`import-fetch --discard deletes only a folder it made: one named ${IMPORT_PREFIX}* directly inside ${tmpRoot}; ${dir} is not one`);
  }
  if (!existsSync(path)) return "missing";
  rmSync(path, { recursive: true, force: true });
  return "discarded";
}

/**
 * @param {ImportManifest} manifest
 * @returns {string} What was fetched, what to read, what is missing, what cannot be read, and how
 *   to discard it.
 */
export function formatFetch(manifest) {
  const lines = [
    `Fetched ${manifest.repository} at ${manifest.revision} into ${manifest.dir}`,
    `Read: ${manifest.paths.length === 0 ? "the whole repository" : manifest.paths.join(", ")}`,
  ];
  if (manifest.missing.length > 0) lines.push(`Missing at ${manifest.revision}: ${manifest.missing.join(", ")}`);
  const unreadable = manifest.unreadable ?? [];
  if (unreadable.length > 0) {
    const files = unreadable.length === 1 ? "1 file" : `${unreadable.length} files`;
    lines.push(`Cannot read ${files}; make no claim that depends on them:`, ...unreadable.map(({ path, reason }) => `  ${path}: ${reason}`));
  }
  lines.push(`Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${manifest.dir}`);
  return `${lines.join("\n")}\n`;
}
```

File: scripts/catalog/commands/import-fetch.mjs

```js
// import-fetch: the deterministic start of a RepositoryImport (B52, B53). The catalog-import skill
// runs it, then reads only the folder it names, makes no claim that depends on the content it lists
// as unreadable (B58), and discards that folder when the import is done.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { discardFetched, fetchRepository, formatFetch, ImportProblem, unreadableMarkers } from "../import-fetch.mjs";
import { loadCatalog } from "../model.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Clone a group repository at one revision into a temporary folder for an import.";

/**
 * Fetches a repository, or discards a fetched folder.
 * @param {string[]} argv  Options: --repository <owner/name|Git URL|local path> (required unless
 *   --discard); --revision <branch, tag or commit>; --paths <a,b>; --out <manifest.json>, a copy of
 *   the manifest; or --discard <folder> alone.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the repository was fetched, even with some paths
 *   missing, or the folder discarded; EXIT.FAILED when the repository, the revision or every named
 *   path cannot be used, with no folder left behind.
 * @throws {UsageError} When an option is missing or not allowed, or catalog/catalog.yml lists
 *   markers of unconverted content that are not regular expressions.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    repository: { type: "string" },
    revision: { type: "string" },
    paths: { type: "string" },
    out: { type: "string" },
    discard: { type: "string" },
  });
  if (values.discard !== undefined) {
    if (Object.keys(values).length > 1) throw new UsageError("--discard <folder> takes no other option");
    const outcome = discardFetched(values.discard);
    io.stdout(outcome === "discarded" ? `Discarded ${values.discard}\n` : `${values.discard} does not exist; nothing to discard.\n`);
    return EXIT.OK;
  }
  if (values.repository === undefined) throw new UsageError("--repository <owner/name, Git URL or local path> is required");
  const markers = unreadableMarkers(loadCatalog(workingTreeSource(io.cwd)).settings);
  let manifest;
  try {
    manifest = fetchRepository({
      repository: values.repository,
      revision: values.revision,
      paths: values.paths === undefined ? [] : values.paths.split(","),
      cwd: io.cwd,
      markers,
    });
  } catch (error) {
    if (!(error instanceof ImportProblem)) throw error;
    io.stderr(`Cannot import: ${error.message}. No draft can be made from it, and nothing was fetched or pushed.\n`);
    return EXIT.FAILED;
  }
  if (values.out !== undefined) writeFileSync(resolve(io.cwd, values.out), `${JSON.stringify(manifest, null, 2)}\n`);
  io.stdout(formatFetch(manifest));
  return EXIT.OK;
}
```

File: scripts/catalog/types.mjs

```js
// Shared JSDoc type definitions for the catalog toolkit. This module exports nothing at run time;
// other modules refer to these types as import("./types.mjs").<Name>.

/**
 * One problem found while reading or validating the catalog. Every finding names the file, the
 * item and what is expected.
 * @typedef {object} Finding
 * @property {"error"|"warning"} severity  Errors fail the check; warnings are reported and pass.
 * @property {string} rule     Id of the rule that raised it, for example "required-content".
 * @property {string} file     Repository-relative path of the file concerned.
 * @property {string} item     The field, section or value concerned, for example "strength".
 * @property {string} message  What is wrong and what is expected.
 */

/**
 * One level-2 section of a Markdown document.
 * @typedef {object} Section
 * @property {string} heading  Heading text without the leading "## ".
 * @property {string} text     Section content, trimmed, without the heading line.
 * @property {string[]} items  Top-level bullet items, trimmed, without the "- " or "* " marker.
 */

/**
 * One parsed Markdown document.
 * @typedef {object} ParsedDocument
 * @property {Record<string, any>} frontmatter  Parsed YAML frontmatter; {} when there is none.
 * @property {string} body        Everything after the closing frontmatter line.
 * @property {Section[]} sections Level-2 sections in file order.
 * @property {string|null} error  Why the document could not be parsed, or null.
 */

/**
 * One catalog entry file.
 * @typedef {object} EntryFile
 * @property {string} path  Repository-relative path.
 * @property {string} id    Derived from the file name.
 * @property {"ArchitecturePattern"|"TechnologyChoice"} kind  Derived from the folder.
 * @property {ParsedDocument} doc
 * @property {{includedChoices: string[], relatedPatterns: string[], alternativeTo: string[]}} links
 */

/**
 * One guidance domain file.
 * @typedef {object} DomainFile
 * @property {string} path
 * @property {string} id
 * @property {ParsedDocument} doc
 */

/**
 * The whole catalog at one point: a working tree or a Git revision.
 * @typedef {object} Catalog
 * @property {EntryFile[]} entries   Every entry, sorted by path.
 * @property {DomainFile[]} domains  Every domain, sorted by path.
 * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
 * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}}} settings
 *   catalog/catalog.yml; import.unreadableMarkers is optional (B58).
 * @property {Record<string, any>|null} search
 * @property {string[]} files        Every path under catalog/, sorted.
 * @property {Finding[]} problems    Files that could not be read or are out of place.
 */

/**
 * One changed path between base and head.
 * @typedef {object} Change
 * @property {"A"|"M"|"D"|"R"} status
 * @property {string} path            The path at head (for D, the deleted path).
 * @property {string|null} oldPath    For R, the path at base; otherwise null.
 */

/**
 * Everything a validation rule needs.
 * @typedef {object} RuleContext
 * @property {Catalog} head
 * @property {Catalog|null} base
 * @property {Change[]} changes
 * @property {Date} now
 */

/**
 * The io every subcommand receives.
 * @typedef {object} Io
 * @property {(text: string) => void} stdout
 * @property {(text: string) => void} stderr
 * @property {string} cwd
 * @property {Record<string, string|undefined>} env
 * @property {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 */

export {};
```

File: catalog/catalog.yml

```yaml
# The catalog's own settings. contactRoute is the first port of call when a guidance domain has no
# authority yet (B46). Who staffs it is catalog content (U38), changed by pull request.
name: Architecture catalog
contactRoute: Raise an issue in the architecture-catalog repository
# Optional, for the catalog-import skill (B58): import.unreadableMarkers lists the regular
# expressions, matched without regard to case, that mark a line of content an export could not
# convert. import-fetch lists each file with such a line, so no draft makes a claim that depends on
# it. Without the setting, import-fetch uses "not converted", "unsupported macro" and "attachment:".
```

- [ ] **Step 4: List it in the pull request description**

File: scripts/catalog/pr-description.mjs

```js
// The description of a catalog pull request (B29, B26): the contribution route, each entry added
// or changed, every source those entries cite, for the reviewer, the content an import could not
// read, against each draft (B58), the publication statement with the maintainer's confirmation
// when an entry draws on a GroupRepository (B57), and the
// AI-Fingerprint footer that AGENTS.md asks every pull request to carry. Catalog content pull
// requests carry no Narrative sections (superpowers plan, global constraints).

import { isRepositoryCitation } from "./rules/citations.mjs";

/** The ContributionRoute values, as the ontology spells them. */
export const ROUTES = Object.freeze(["DirectAuthoring", "StructuredAuthoring", "RepositoryImport"]);

/**
 * One entry the pull request adds or changes.
 * @typedef {object} DescribedEntry
 * @property {string} id
 * @property {string} title
 * @property {string} path    Repository-relative path of the entry file.
 * @property {"added"|"changed"} change
 */

/**
 * Collects the sources the entries cite, each once.
 * @param {import("./types.mjs").EntryFile[]} entries
 * @returns {object[]} Every SourceCitation in the entries' frontmatter, in entry and file order,
 *   without repeats. Items that are not objects are left out; the validation rules report them.
 */
export function citationsOf(entries) {
  const seen = new Set();
  const citations = [];
  for (const entry of entries) {
    const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
    for (const source of sources) {
      if (source === null || typeof source !== "object") continue;
      const key = JSON.stringify(source);
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push(source);
    }
  }
  return citations;
}

/**
 * Writes one SourceCitation as a bullet.
 * @param {object} citation
 * @returns {string} "- [title](url)" for an external reference; for a repository citation,
 *   "- <title>: <repository>, <path> at <revision>" (the title only when it has one), followed by
 *   " (Confluence page <id>, version <n>)" when the original page is recorded.
 */
export function citationLine(citation) {
  if (typeof citation.url === "string") return `- [${citation.title ?? citation.url}](${citation.url})`;
  const title = citation.title ? `${citation.title}: ` : "";
  let line = `- ${title}${citation.repository}, ${citation.path} at ${citation.revision}`;
  if (citation.confluencePageId !== undefined) {
    const version = citation.confluenceVersion !== undefined ? `, version ${citation.confluenceVersion}` : "";
    line += ` (Confluence page ${citation.confluencePageId}${version})`;
  }
  return line;
}

/** The heading of the section listing the content an import could not read (B58). */
export const UNREADABLE_HEADING = "## Content the import could not read";

/**
 * The content an import could not read, for one draft entry (B58).
 * @typedef {object} UnreadableForEntry
 * @property {string} id     The entry's id.
 * @property {string} title  The entry's title.
 * @property {{path: string, reason: string}[]} items  Each file and what it is.
 */

/**
 * Reads the file in which the import skill lists, for each draft, the content it could not read.
 * @param {string} text  JSON: an object whose keys are entry ids and whose values are lists of
 *   {"path": "<file in the repository>", "reason": "<what it is>"}, as import-fetch listed them.
 * @returns {Map<string, {path: string, reason: string}[]>} Entry id → its items, leaving out entries
 *   with none.
 * @throws {Error} When the text is not JSON of that shape.
 */
export function parseUnreadable(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`it is not JSON: ${error.message}`);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error('expected an object of entry ids, each with a list of {"path", "reason"} items');
  }
  const result = new Map();
  for (const [id, items] of Object.entries(value)) {
    const valid = Array.isArray(items) && items.every((item) => item !== null && typeof item === "object" && typeof item.path === "string" && item.path.trim() !== "" && typeof item.reason === "string" && item.reason.trim() !== "");
    if (!valid) throw new Error(`the items for "${id}" must be a list of {"path", "reason"} items, each with text`);
    if (items.length > 0) result.set(id, items.map(({ path, reason }) => ({ path: path.trim(), reason: reason.replace(/\s+/g, " ").trim() })));
  }
  return result;
}

/** The heading of the publication section (B57). */
export const PUBLICATION_HEADING = "## Publication of group repository material";

/** What the publication section states (B57, B11). */
export const PUBLICATION_STATEMENT = "Once merged, anyone with read access to the catalog's repository can read these entries.";

/** The start of the line that records the maintainer's confirmation. */
export const CONFIRMATION_LABEL = "Owner team confirmation:";

/** What the confirmation line says when the maintainer gave none. */
export const NOT_RECORDED = "not recorded";

/**
 * Turns the maintainer's words into the one line the description records.
 * @param {string} text  The confirmation as the maintainer gave it, on one or more lines.
 * @returns {string|null} The words on one line, or null when there are none.
 */
export function confirmationLine(text) {
  const line = text.replace(/\s+/g, " ").trim();
  return line === "" ? null : line;
}

/**
 * Says whether a pull request description records the owner team's confirmation (B57).
 * @param {string|null} body  The description, or null when it is not known.
 * @returns {boolean} Whether a line starts with CONFIRMATION_LABEL and records something other
 *   than NOT_RECORDED.
 */
export function recordsConfirmation(body) {
  if (body === null) return false;
  return body.split(/\r?\n/).some((line) => {
    if (!line.startsWith(CONFIRMATION_LABEL)) return false;
    const words = line.slice(CONFIRMATION_LABEL.length).trim();
    return words !== "" && words.toLowerCase() !== NOT_RECORDED;
  });
}

/**
 * Renders a catalog pull request's description.
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[]}} input
 *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
 *   leave the footer out, for a dry run; confirmation is the maintainer's confirmation that the
 *   GroupRepository's owner team allows publication, from confirmationLine, or null; unreadable is
 *   the content an import could not read, for each draft that has some.
 * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
 *   citation, then, when there is unreadable content, its section with each draft and the files
 *   under it, then, when any citation is a repository citation, the publication section with the
 *   statement and the confirmation line, then the footer "---" and
 *   "AI-Fingerprint: sha256:<fingerprint>".
 * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
 */
export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [] }) {
  if (!ROUTES.includes(route)) throw new Error(`the contribution route must be one of ${ROUTES.join(", ")}`);
  if (fingerprint !== null && !/^[0-9a-f]{12}$/.test(fingerprint)) throw new Error("the AI-Fingerprint must be 12 lowercase hexadecimal characters");
  const lines = ["## Change", "", `Contribution route: ${route}`, ""];
  if (entries.length === 0) lines.push("- No entry is added or changed; see the files changed.");
  for (const entry of entries) lines.push(`- ${entry.change === "added" ? "Added" : "Changed"} ${entry.title} (${entry.id}): ${entry.path}`);
  lines.push("", "## Sources", "");
  if (citations.length === 0) lines.push("No source is cited.");
  for (const citation of citations) lines.push(citationLine(citation));
  const unread = unreadable.filter((entry) => entry.items.length > 0);
  if (unread.length > 0) {
    lines.push("", UNREADABLE_HEADING, "", "The import could not read this content. Each draft makes no claim that depends on the content listed under it.", "");
    for (const entry of unread) {
      lines.push(`- ${entry.title} (${entry.id}):`, ...entry.items.map(({ path, reason }) => `  - ${path}: ${reason}`));
    }
  }
  if (citations.some(isRepositoryCitation)) {
    lines.push("", PUBLICATION_HEADING, "", PUBLICATION_STATEMENT, "", `${CONFIRMATION_LABEL} ${confirmation ?? NOT_RECORDED}`);
  }
  if (fingerprint !== null) lines.push("", "---", "", `AI-Fingerprint: sha256:${fingerprint}`);
  return `${lines.join("\n")}\n`;
}
```

File: scripts/catalog/commands/propose.mjs

```js
// propose: saves a draft the maintainer has accepted (B31). It puts the catalog changes on a new
// branch, brings the generated text into step, runs the validation rules against the base, and
// only when they pass commits, pushes and opens the pull request through REST, with a description
// that lists the sources for the reviewer, lists the content an import could not read against
// each draft (B58), states who can read entries drawn from a group repository with the
// maintainer's confirmation (B57), and carries the AI-Fingerprint (B29, B26).
// It uses the maintainer's own Git credentials and gh sign-in, and stores neither (Q5).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { computeFingerprint, git } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { CATALOG_DIR, classifyPath } from "../paths.mjs";
import { citationsOf, confirmationLine, parseUnreadable, renderDescription, ROUTES } from "../pr-description.mjs";
import { formatFindings } from "../report.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";
import { run as build } from "./build.mjs";

/** One line for the help text. */
export const summary = "Save an accepted draft: new branch, generated text and validation, then commit, push and open the pull request.";

/** What propose says when validation fails. */
export const NOTHING_SAVED = "Nothing was committed or pushed. Fix the findings and run propose again.";

/**
 * @param {string} output  Git output with one path per line.
 * @returns {string[]} The paths that are not under catalog/.
 */
function outsideCatalog(output) {
  return output.split("\n").filter((path) => path !== "" && !path.startsWith(`${CATALOG_DIR}/`));
}

/**
 * Describes the entries a change adds or changes.
 * @param {import("../types.mjs").Catalog} head  The catalog in the working tree.
 * @param {import("../types.mjs").Change[]} changes  The changes from the base.
 * @returns {{entries: import("../pr-description.mjs").DescribedEntry[], files: import("../types.mjs").EntryFile[]}}
 *   entries for the description, and the entry files themselves, in path order. Deleted entries
 *   are left out.
 */
export function changedEntries(head, changes) {
  const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
  const files = changes
    .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry" && byPath.has(change.path))
    .map((change) => ({ change, entry: byPath.get(change.path) }));
  return {
    entries: files.map(({ change, entry }) => ({
      id: entry.id,
      title: typeof entry.doc.frontmatter.title === "string" ? entry.doc.frontmatter.title : entry.id,
      path: entry.path,
      change: change.status === "A" ? "added" : "changed",
    })),
    files: files.map(({ entry }) => entry),
  };
}

/**
 * @param {import("../pr-description.mjs").DescribedEntry[]} entries
 * @returns {string} "Add <title> to the catalog" or "Change <title> in the catalog" for one entry;
 *   "Add or change <n> catalog entries" for several; "Change the catalog" for none.
 */
export function defaultTitle(entries) {
  if (entries.length === 1) {
    const [entry] = entries;
    return entry.change === "added" ? `Add ${entry.title} to the catalog` : `Change ${entry.title} in the catalog`;
  }
  return entries.length === 0 ? "Change the catalog" : `Add or change ${entries.length} catalog entries`;
}

/**
 * Proposes the catalog changes in the working tree as a pull request.
 * @param {string[]} argv  Options: --branch <name> (required); --title <title> (default from the
 *   entries); --message <commit message> (default the title); --route DirectAuthoring|
 *   StructuredAuthoring|RepositoryImport (default DirectAuthoring); --base <branch> (default main),
 *   the branch the pull request merges into; --confirmation-file <file>, the maintainer's
 *   confirmation, in their own words, that the owner team of each GroupRepository the entries cite
 *   allows the catalog's readers to read what was taken; --unreadable-file <file>, JSON listing for
 *   each draft entry's id the content the import could not read, as parseUnreadable describes;
 *   --dry-run, which stops after validation, on the current branch, and prints the description.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
 *   EXIT.FAILED when validation fails, with nothing committed or pushed; EXIT.ERROR when propose
 *   refuses to start, or the pull request could not be opened after the push.
 * @throws {UsageError} When an option is missing or not allowed, the confirmation file is empty,
 *   or the unreadable-content file is not JSON of the expected shape.
 * @throws {import("../git.mjs").GitError} When fetching, committing or pushing fails.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    branch: { type: "string" },
    title: { type: "string" },
    message: { type: "string" },
    route: { type: "string", default: "DirectAuthoring" },
    base: { type: "string", default: "main" },
    "confirmation-file": { type: "string" },
    "unreadable-file": { type: "string" },
    "dry-run": { type: "boolean", default: false },
  });
  if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
  if (!ROUTES.includes(values.route)) throw new UsageError(`--route must be one of ${ROUTES.join(", ")}`);
  let confirmation = null;
  if (values["confirmation-file"] !== undefined) {
    confirmation = confirmationLine(readFileSync(resolve(io.cwd, values["confirmation-file"]), "utf8"));
    if (confirmation === null) throw new UsageError(`the confirmation file ${values["confirmation-file"]} is empty; write the maintainer's confirmation in it`);
  }
  let unreadableById = new Map();
  if (values["unreadable-file"] !== undefined) {
    try {
      unreadableById = parseUnreadable(readFileSync(resolve(io.cwd, values["unreadable-file"]), "utf8"));
    } catch (error) {
      throw new UsageError(`the unreadable-content file ${values["unreadable-file"]}: ${error.message}`);
    }
  }
  const cwd = io.cwd;
  const run = (...args) => git(args, { cwd });
  try {
    run("check-ref-format", "--branch", values.branch);
  } catch {
    throw new UsageError(`--branch ${values.branch} is not a valid branch name`);
  }

  const staged = outsideCatalog(run("diff", "--cached", "--name-only"));
  if (staged.length > 0) {
    io.stderr(`propose saves only catalog/ files, and these other files are staged:\n${staged.map((path) => `  ${path}`).join("\n")}\nUnstage them with: git restore --staged <file>\n`);
    return EXIT.ERROR;
  }
  run("fetch", "--quiet", "origin", values.base);
  const baseRef = `origin/${values.base}`;
  const mergeBase = run("merge-base", baseRef, "HEAD").trim();
  const committed = outsideCatalog(run("diff", "--name-only", mergeBase, "HEAD"));
  if (committed.length > 0) {
    io.stderr(`propose saves only catalog/ files, and this branch already has commits changing others:\n${committed.map((path) => `  ${path}`).join("\n")}\nStart from ${baseRef}, with only the catalog changes.\n`);
    return EXIT.ERROR;
  }
  const onBranch = run("branch", "--show-current").trim() === values.branch;
  const local = run("branch", "--list", values.branch).trim() !== "";
  if (!onBranch && local) {
    io.stderr(`A branch named ${values.branch} already exists. Choose another name with --branch.\n`);
    return EXIT.ERROR;
  }
  if (run("ls-remote", "--heads", "origin", `refs/heads/${values.branch}`).trim() !== "") {
    io.stderr(`A branch named ${values.branch} already exists on origin. Choose another name with --branch.\n`);
    return EXIT.ERROR;
  }
  if (changesBetween(mergeBase, null, cwd).length === 0) {
    io.stderr(`Nothing under ${CATALOG_DIR}/ differs from ${baseRef}, so there is nothing to propose.\n`);
    return EXIT.ERROR;
  }

  if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
  await build([], io);
  const changes = changesBetween(mergeBase, null, cwd);
  const head = loadCatalog(workingTreeSource(cwd));
  const result = validateCatalog({ head, base: loadCatalog(gitSource(mergeBase, cwd)), changes });
  io.stdout(formatFindings("Validation rules", result));
  if (result.errors.length > 0) {
    io.stdout(`${NOTHING_SAVED}\n`);
    return EXIT.FAILED;
  }
  const { entries, files } = changedEntries(head, changes);
  const unknown = [...unreadableById.keys()].filter((id) => !entries.some((entry) => entry.id === id));
  if (unknown.length > 0) {
    io.stderr(`The unreadable-content file names ${unknown.join(", ")}, which this pull request does not add or change. Name each draft by its entry's id and run propose again. Nothing was committed or pushed.\n`);
    return EXIT.ERROR;
  }
  const unreadable = entries.filter((entry) => unreadableById.has(entry.id)).map((entry) => ({ id: entry.id, title: entry.title, items: unreadableById.get(entry.id) }));
  const citations = citationsOf(files);
  const title = values.title ?? defaultTitle(entries);
  const describe = (fingerprint) => renderDescription({ route: values.route, entries, citations, fingerprint, confirmation, unreadable });
  if (values["dry-run"]) {
    io.stdout(`\nTitle: ${title}\n\n${describe(null)}\nDry run: nothing was committed or pushed.\n`);
    return EXIT.OK;
  }

  run("add", "--all", "--", `${CATALOG_DIR}/`);
  run("commit", "--quiet", "--message", values.message ?? title);
  run("push", "--quiet", "--set-upstream", "origin", values.branch);
  const body = describe(computeFingerprint(cwd, baseRef));
  let pull;
  try {
    pull = io.github.json("repos/{owner}/{repo}/pulls", {
      method: "POST",
      body: { title, head: values.branch, base: values.base, body, draft: false },
    });
  } catch (error) {
    io.stderr(`Pushed ${values.branch}, but the pull request could not be opened: ${error.message}\nOpen it on GitHub with the title "${title}" and this description:\n\n${body}`);
    return EXIT.ERROR;
  }
  io.stdout(`Pushed ${values.branch} and opened pull request ${pull.html_url}\n`);
  return EXIT.OK;
}
```

- [ ] **Step 5: Make no claim on it in the import skill**

File: .claude/skills/catalog-import/SKILL.md

```md
---
name: catalog-import
description: Use when a catalog maintainer names a group repository and wants the architecture or tooling information in it drafted as catalog entries, or wants entries drawn from it brought up to date, and proposed as a pull request.
---

# Import a group repository into the catalog

You draft catalog entries from a `GroupRepository` that a maintainer names. This is the `RepositoryImport` route. The maintainer is in charge: they say what to take and how to split it, and they decide every change. Nothing is saved until they accept a draft.

Run every command from the root of the catalog's clone, with Node.js 24 and `npm ci` run once. Run them with Node.js, not through Docker Compose: `import-fetch` clones with the maintainer's own Git access into a folder that must outlive the command, and `propose` pushes with their own Git credentials.

## Rules

- Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
- Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
- Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
- Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
- Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
- Never put a credential, token, password or internal host name in a draft, a command line or a pull request.
- Never commit, push or open a pull request until the maintainer accepts a draft. If they abandon it, never push anything.

## Steps

### Fetch

1. Ask the maintainer to name the repository, as owner/name, a Git URL or a local path, optionally with a revision and the paths to focus on, and to say in their own words what to take, such as "any architecture or tooling information".
2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
   - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
   - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

### First import

4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page.

### Re-import

9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
11. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository to the revision `import-fetch` pinned.

### Propose

12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

### Finish

16. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
```

Then copy it to the other two folders:

```
mkdir -p .agents/skills/catalog-import .kiro/skills/catalog-import
cp .claude/skills/catalog-import/SKILL.md .agents/skills/catalog-import/SKILL.md
cp .claude/skills/catalog-import/SKILL.md .kiro/skills/catalog-import/SKILL.md
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/import-fetch.test.mjs scripts/catalog/unreadable.test.mjs scripts/catalog/skills.test.mjs`
Expected: PASS, 36 tests.

- [ ] **Step 7: Fetch a repository with content the import cannot read**

```
src=$(mktemp -d)
git -C "$src" init -q -b main
printf '# Resilience standards\n\nUse a circuit breaker on every remote call.\n\n[attachment: retry-flow.drawio, not converted]\n' > "$src/resilience.md"
printf 'x' > "$src/context.png"
git -C "$src" add -A
git -C "$src" -c user.name=Try -c user.email=try@example.com commit -qm "add the resilience standards"
node scripts/catalog.mjs import-fetch --repository "$src"
```

Expected: exit code 0, and:

```
Fetched <src> at <commit> into <tmp>/catalog-import-<x>
Read: the whole repository
Cannot read 2 files; make no claim that depends on them:
  context.png: an image
  resilience.md: marked by the export as not converted, on line 5
Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard <tmp>/catalog-import-<x>
```

Run: `node scripts/catalog.mjs import-fetch --discard <the folder it printed>`
Expected: `Discarded <the folder>`, and `git status` shows only the files this task changed.

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (383, of which the five real-model tests are skipped), and the ontology
check passes, including the three skill files.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): list content an import could not read"
git push
```

### Task 54: Maintainers can validate before pushing

**Files:**
- Create: `scripts/catalog/secret-scan.mjs`
- Modify: `scripts/catalog/commands/validate.mjs`
- Modify: `scripts/catalog/commands/build.mjs`
- Modify: Dockerfile
- Modify: `scripts/catalog/changes.test.mjs`
- Modify: `scripts/catalog/docker.test.mjs`
- Test: `scripts/catalog/commands/validate.test.mjs`

**Interfaces:**

Consumes the validate subcommand (Tasks 6 and 14), `outOfStepFiles` and the build subcommand (Task
25), `resolveCommit` (Task 3), the gitleaks version `.github/actions/install-gitleaks` installs (Task
11), and the Docker image (Tasks 11 and 34). Produces B27. The pull request runs three checks on the
catalog: the validation rules (`catalog-validation`), the generated text (`catalog-generated-text`)
and the secret scan (`catalog-secret-scan`). `validate` now runs all three by default, each under its
own heading, and exits 2 when any fails:

- "Validation rules": as before. With `--base`, the rules that compare with what is approved use
  the catalog at that commit, which is resolved once.
- "Generated text": what `build --check` reports, through `checkGeneratedText`, which both now use.
- "Secret scan": where gitleaks is on the PATH, it runs `gitleaks dir` over `catalog/`, the files as
  they are, committed or not, and with `--base` also `gitleaks git` over the commits since it, as
  the pull request's job does. It scans `catalog/` rather than the whole clone, so that installed
  packages are not scanned. Every run redacts secrets and shows each finding, and a finding fails
  the check with what gitleaks reported. Where gitleaks is not installed, the scan is skipped and
  says so, and the check still passes, because the pull request runs it.

`--only` takes `all`, `rules`, `generated-text` or `secret-scan`. The pull request's jobs and the
publish workflow already run `validate --only rules`, so they do not change. The changes test that
calls `validate --base` now runs `--only rules`, as Task 46 did for the pull request tests. The
Docker image now installs gitleaks at the same version, checked against a pinned SHA-256 for each
architecture, so a maintainer who works through Docker Compose gets the same scan.

The tests run a stand-in gitleaks, a shell script on a PATH made for the test, so they need no
gitleaks; those two tests are skipped on Windows. One more test runs the real gitleaks over an entry
holding a token made at run time, and is skipped where gitleaks is not installed.

```js
// scripts/catalog/secret-scan.mjs
export const SKIPPED = "Secret scan: skipped, gitleaks is not installed. The pull request runs it.";
export const GITLEAKS_OPTIONS = Object.freeze(["--redact", "--no-banner", "--no-color", "--verbose"]);
/** @returns {string|null} The program's full path, or null when it is not on env's PATH. */
export function findOnPath(name, env) {}
/** @returns {string[][]} gitleaks arguments: dir over catalog/, then with a base git over base..HEAD. */
export function scanCommands(base) {}
/** @returns {{ok: boolean, skipped: boolean, text: string}} */
export function scanSecrets({ cwd, env, base }) {}

// scripts/catalog/commands/build.mjs (added)
/** @returns {{ok: boolean, text: string}} Whether the generated text is in step, and what build --check prints. */
export function checkGeneratedText(cwd) {}

// scripts/catalog/commands/validate.mjs (changed)
export const ONLY = Object.freeze(["all", "rules", "generated-text", "secret-scan"]);
/** --only (default all), --format text|github, --base <ref>. EXIT.OK when every check run passes. */
export async function run(argv, io) {}
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/commands/validate.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { findOnPath, SKIPPED } from "../secret-scan.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";

function treeWith(files) {
  const root = tempDir();
  writeFiles(root, files);
  return root;
}

/**
 * @param {Record<string, string>} files
 * @returns {Promise<string>} A folder holding the files, with the generated text brought into step.
 */
async function builtTree(files) {
  const root = treeWith(files);
  assert.equal(await main(["build"], captureIo({ cwd: root }).io), EXIT.OK);
  return root;
}

const BAD = {
  ...minimalCatalogFiles(),
  "catalog/technologies/old-ftp.md": entryMarkdown(
    { id: "old-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Banned", domains: ["integration"] },
    { Reason: "Clear text." },
  ),
};

/** Shell scripts cannot stand in for gitleaks on Windows. */
const NO_SHELL = process.platform === "win32";

/**
 * Puts a fake gitleaks on a PATH of its own. It records its arguments, one run per line, and
 * reports a leak when told to.
 * @param {{leak?: boolean}} [options]
 * @returns {{env: Record<string, string>, runs: () => string[]}}
 */
function fakeGitleaks({ leak = false } = {}) {
  const folder = tempDir("catalog-bin-");
  const log = join(folder, "runs.log");
  writeFileSync(log, "");
  writeFileSync(
    join(folder, "gitleaks"),
    `#!/bin/sh\nprintf '%s\\n' "$*" >> "${log}"\n${leak ? 'echo "Finding:     token: REDACTED"\necho "File:        catalog/x.md"\nexit 1\n' : "exit 0\n"}`,
  );
  chmodSync(join(folder, "gitleaks"), 0o755);
  return { env: { PATH: folder }, runs: () => readFileSync(log, "utf8").split("\n").filter(Boolean) };
}

test("B7: a valid catalog passes the validation rules and says so", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("a failing catalog exits 2 and prints each finding with file, item and what is expected", async () => {
  const c = captureIo({ cwd: treeWith(BAD) });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.FAILED);
  const lines = c.stdout().trimEnd().split("\n");
  assert.equal(lines[0], "Validation rules: 1 error, 0 warnings");
  assert.match(lines[1], /^error {3}catalog\/technologies\/old-ftp\.md {2}strength: expected one of Preferred/);
});

test("--format github adds an annotation for each finding", async () => {
  const c = captureIo({ cwd: treeWith(BAD) });
  assert.equal(await main(["validate", "--only", "rules", "--format", "github"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^::error file=catalog\/technologies\/old-ftp\.md,title=strength::expected one of/m);
});

test("B27: by default validate runs every check the pull request runs, each under its own heading, and says when it skipped the secret scan", async () => {
  const c = captureIo({ cwd: await builtTree(minimalCatalogFiles()) });
  assert.equal(await main(["validate"], c.io), EXIT.OK);
  assert.equal(c.stdout(), ["Validation rules: 0 errors, 0 warnings", "", "Generated text: in step with the catalog", "", SKIPPED, ""].join("\n"));
  assert.equal(SKIPPED, "Secret scan: skipped, gitleaks is not installed. The pull request runs it.");
});

test("B27: generated text out of step fails validate as it fails the pull request, though every rule passes", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Validation rules: 0 errors, 0 warnings\n\nGenerated text: 3 files out of step with the catalog\n/);
  assert.match(c.stdout(), /\nrun: node scripts\/catalog\.mjs build\n\nSecret scan: skipped/);
});

test("B27: with gitleaks installed, validate scans the catalog, and with --base the commits since it, as the pull request does", { skip: NO_SHELL }, async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  const gitleaks = fakeGitleaks();
  const c = captureIo({ cwd: repo.root, env: gitleaks.env });
  assert.equal(await main(["validate", "--base", "main"], c.io), EXIT.OK);
  assert.ok(c.stdout().endsWith("\nSecret scan: no secrets found in catalog/ and the commits since main\n"));
  assert.deepEqual(gitleaks.runs(), [
    "dir --redact --no-banner --no-color --verbose catalog",
    "git --redact --no-banner --no-color --verbose --log-opts=main..HEAD .",
  ]);
});

test("B27: a secret gitleaks finds fails validate, with what gitleaks reported", { skip: NO_SHELL }, async () => {
  const gitleaks = fakeGitleaks({ leak: true });
  const c = captureIo({ cwd: await builtTree(minimalCatalogFiles()), env: gitleaks.env });
  assert.equal(await main(["validate"], c.io), EXIT.FAILED);
  assert.match(
    c.stdout(),
    /\nSecret scan: failed in catalog\/; remove each secret gitleaks reports\n {2}gitleaks dir --redact --no-banner --no-color --verbose catalog\n {4}Finding: {5}token: REDACTED\n {4}File: {8}catalog\/x\.md\n$/,
  );
});

test("B27, Q5: the real gitleaks, where installed, finds a token in an entry", { skip: !findOnPath("gitleaks", process.env) }, async () => {
  const token = ["ghp", "_", randomBytes(27).toString("base64").replace(/[^A-Za-z0-9]/g, "A").slice(0, 36)].join("");
  const root = await builtTree(minimalCatalogFiles());
  writeFileSync(join(root, "catalog/patterns/circuit-breaker.md"), `${readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8")}\nToken: ${token}\n`);
  const c = captureIo({ cwd: root, env: process.env });
  assert.equal(await main(["validate", "--only", "secret-scan"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Secret scan: failed in catalog\/;/);
  assert.match(c.stdout(), /catalog\/patterns\/circuit-breaker\.md/);
  assert.doesNotMatch(c.stdout(), new RegExp(token), "the secret is redacted");
});

test("--only runs one check: rules, generated-text or secret-scan", async () => {
  const root = treeWith(minimalCatalogFiles());
  const generated = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "generated-text"], generated.io), EXIT.FAILED);
  assert.match(generated.stdout(), /^Generated text: 3 files out of step/);
  const scan = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "secret-scan"], scan.io), EXIT.OK);
  assert.equal(scan.stdout(), `${SKIPPED}\n`);
});

test("an unknown --only value is a usage error", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate", "--only", "everything"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--only must be one of all, rules, generated-text, secret-scan/);
});
```

File: scripts/catalog/changes.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesBetween, parseNameStatus } from "./changes.mjs";
import { EXIT, main } from "./cli.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS, writeFiles } from "./test-support.mjs";

const BULKHEAD = entryMarkdown(
  { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
  POSITIVE_SECTIONS,
);
const ESB = "catalog/technologies/legacy-esb.md";

function renamedEsb() {
  return minimalCatalogFiles()[ESB].replace("id: legacy-esb", "id: old-esb");
}

test("parseNameStatus reads added, modified, deleted and renamed paths", () => {
  assert.deepEqual(parseNameStatus("A\tcatalog/a.md\nM\tcatalog/b.md\nD\tcatalog/c.md\nR087\tcatalog/d.md\tcatalog/e.md\n"), [
    { status: "A", path: "catalog/a.md", oldPath: null },
    { status: "M", path: "catalog/b.md", oldPath: null },
    { status: "D", path: "catalog/c.md", oldPath: null },
    { status: "R", path: "catalog/e.md", oldPath: "catalog/d.md" },
  ]);
});

test("the changes between two commits include a rename", () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const head = repo.commit({ [ESB]: null, "catalog/technologies/old-esb.md": renamedEsb(), "catalog/patterns/bulkhead.md": BULKHEAD });
  assert.deepEqual(changesBetween(repo.first, head, repo.root), [
    { status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null },
    { status: "R", path: "catalog/technologies/old-esb.md", oldPath: ESB },
  ]);
});

test("the changes against the working tree include uncommitted and untracked files, and leave Git's index alone", () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const circuitBreaker = minimalCatalogFiles()["catalog/patterns/circuit-breaker.md"];
  writeFiles(repo.root, {
    [ESB]: null,
    "catalog/technologies/old-esb.md": renamedEsb(),
    "catalog/patterns/bulkhead.md": BULKHEAD,
    "catalog/patterns/circuit-breaker.md": `${circuitBreaker}\n## When to use\n\nAlways.\n`,
  });
  assert.deepEqual(changesBetween(repo.first, null, repo.root), [
    { status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null },
    { status: "M", path: "catalog/patterns/circuit-breaker.md", oldPath: null },
    { status: "R", path: "catalog/technologies/old-esb.md", oldPath: ESB },
  ]);
  assert.equal(repo.run("diff", "--cached", "--name-only"), "");
});

test("validate --base reads the base catalog and passes a valid change", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": BULKHEAD });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("validate --base with a ref that names no commit is a usage error", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--base", "no-such-branch"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--base no-such-branch is not a commit in this repository/);
});
```

File: scripts/catalog/docker.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const text = (path) => readFileSync(`${ROOT}${path}`, "utf8");

test("the image runs Node.js 24 with git and installs the locked dependencies", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^FROM node:24-bookworm-slim$/m);
  assert.match(dockerfile, /git/);
  assert.match(dockerfile, /npm ci --omit=dev/);
});

test("the image carries gh from GitHub's apt repository, with the repository's signing key pinned by hash", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^ARG GH_KEYRING_SHA256=[0-9a-f]{64}$/m);
  assert.match(dockerfile, /curl -fsSL -o \/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg https:\/\/cli\.github\.com\/packages\/githubcli-archive-keyring\.gpg/);
  assert.match(dockerfile, /echo "\$\{GH_KEYRING_SHA256\}  \/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg" \| sha256sum -c -/);
  assert.match(dockerfile, /signed-by=\/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg\] https:\/\/cli\.github\.com\/packages stable main/);
  assert.match(dockerfile, /apt-get install -y --no-install-recommends gh/);
  assert.ok(dockerfile.indexOf("sha256sum -c -") < dockerfile.indexOf("install -y --no-install-recommends gh"), "the key is checked before gh is installed");
});

test("B27: the image carries gitleaks at the version the pull request's scan installs, checked against a pinned SHA-256", () => {
  const dockerfile = text("Dockerfile");
  const action = parse(text(".github/actions/install-gitleaks/action.yml"));
  assert.match(dockerfile, new RegExp(`^ARG GITLEAKS_VERSION=${action.inputs.version.default.replace(/\./g, "\\.")}$`, "m"));
  assert.match(dockerfile, /^ARG GITLEAKS_SHA256_AMD64=[0-9a-f]{64}$/m);
  assert.match(dockerfile, /^ARG GITLEAKS_SHA256_ARM64=[0-9a-f]{64}$/m);
  assert.ok(dockerfile.indexOf('sha256sum -c - \\\n && tar -xzf /tmp/gitleaks.tar.gz') > 0, "the archive is checked before it is unpacked");
});

test("the catalog service mounts the clone, hides the host's node_modules and keeps a cache volume", () => {
  const compose = parse(text("compose.yaml"));
  const service = compose.services.catalog;
  assert.ok(service.volumes.includes(".:/workspace"));
  assert.ok(service.volumes.includes("/workspace/node_modules"));
  assert.ok(service.volumes.includes("catalog-cache:/cache"));
  assert.equal(service.environment.CATALOG_CACHE_DIR, "/cache");
  assert.ok("catalog-cache" in compose.volumes);
});

test("Q5: the service takes the GitHub token from the developer's environment at run time", () => {
  const service = parse(text("compose.yaml")).services.catalog;
  assert.equal(service.environment.GH_TOKEN, "${GH_TOKEN:-}");
});

test("the entrypoint refuses to run on a stale image and keeps Unix line endings", () => {
  assert.match(text("docker/entrypoint.sh"), /docker compose build catalog/);
  assert.match(text(".gitattributes"), /^docker\/entrypoint\.sh text eol=lf$/m);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/commands/validate.test.mjs scripts/catalog/changes.test.mjs scripts/catalog/docker.test.mjs`
Expected: FAIL: `validate.test.mjs` with `Cannot find module` for `../secret-scan.mjs`, and the B27
Docker test. The 5 changes tests and the other 5 Docker tests pass.

- [ ] **Step 3: Write the secret scan**

File: scripts/catalog/secret-scan.mjs

```js
// The secret scan, run on a maintainer's machine (B27, Q5). The pull request's catalog-secret-scan
// job runs gitleaks on the pull request's commits. Locally the same gitleaks scans the catalog's
// files as they are, committed or not, and with a base also the commits since it, as the pull
// request does. gitleaks is optional on a laptop: without it the scan is skipped and says so.

import { spawnSync } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, join } from "node:path";
import { CATALOG_DIR } from "./paths.mjs";

/** What the scan says when gitleaks is not installed. */
export const SKIPPED = "Secret scan: skipped, gitleaks is not installed. The pull request runs it.";

/** The options every local gitleaks run takes: findings shown, secrets redacted, no colour. */
export const GITLEAKS_OPTIONS = Object.freeze(["--redact", "--no-banner", "--no-color", "--verbose"]);

/**
 * Finds a program on the PATH, as a shell would.
 * @param {string} name  The program's name, such as "gitleaks".
 * @param {Record<string, string|undefined>} env  The environment whose PATH (and, on Windows,
 *   PATHEXT) is searched.
 * @returns {string|null} The program's full path, or null when it is not on the PATH.
 */
export function findOnPath(name, env) {
  const folders = (env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean);
  const extensions = process.platform === "win32" ? ["", ...(env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";")] : [""];
  for (const folder of folders) {
    for (const extension of extensions) {
      const candidate = join(folder, `${name}${extension}`);
      try {
        if (!statSync(candidate).isFile()) continue;
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // Not here; look further.
      }
    }
  }
  return null;
}

/**
 * The gitleaks commands a local scan runs.
 * @param {string|null} base  The commit the branch is compared with, or null.
 * @returns {string[][]} gitleaks arguments: the catalog's files, then, with a base, the commits
 *   from the base to HEAD, as the pull request's job scans them.
 */
export function scanCommands(base) {
  const commands = [["dir", ...GITLEAKS_OPTIONS, CATALOG_DIR]];
  if (base) commands.push(["git", ...GITLEAKS_OPTIONS, `--log-opts=${base}..HEAD`, "."]);
  return commands;
}

/**
 * @param {string} text
 * @returns {string[]} The text's lines, indented by four spaces, without trailing blank lines.
 */
function indented(text) {
  return text.replace(/\s+$/, "").split(/\r?\n/).map((line) => `    ${line}`);
}

/**
 * Runs the secret scan.
 * @param {{cwd: string, env: Record<string, string|undefined>, base?: string|null}} input
 *   cwd is the root of the catalog's clone; env the environment gitleaks is looked for in and run
 *   with; base the commit to scan commits from, or null.
 * @returns {{ok: boolean, skipped: boolean, text: string}} ok is false when gitleaks found a secret
 *   or could not run; text is whole lines: the result, and for each failed command, the command
 *   and what gitleaks printed.
 */
export function scanSecrets({ cwd, env, base = null }) {
  const gitleaks = findOnPath("gitleaks", env);
  if (!gitleaks) return { ok: true, skipped: true, text: `${SKIPPED}\n` };
  const failed = [];
  for (const args of scanCommands(base)) {
    const result = spawnSync(gitleaks, args, { cwd, env, encoding: "utf8" });
    if (result.status !== 0) {
      const output = `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? result.error.message : ""}`;
      failed.push(`  gitleaks ${args.join(" ")}`, ...indented(output));
    }
  }
  const scanned = base ? `${CATALOG_DIR}/ and the commits since ${base}` : `${CATALOG_DIR}/`;
  if (failed.length === 0) return { ok: true, skipped: false, text: `Secret scan: no secrets found in ${scanned}\n` };
  return { ok: false, skipped: false, text: `Secret scan: failed in ${scanned}; remove each secret gitleaks reports\n${failed.join("\n")}\n` };
}
```

- [ ] **Step 4: Share the generated-text check**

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
 * Checks that the generated text in the working tree is in step with the catalog, writing nothing.
 * The catalog-generated-text job runs this through build --check, and validate runs it locally.
 * @param {string} cwd  The root of the catalog's clone.
 * @returns {{ok: boolean, text: string}} Whether it is in step, and whole lines saying so, or
 *   naming each file out of step and the command that brings it into step.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function checkGeneratedText(cwd) {
  const source = workingTreeSource(cwd);
  const stale = outOfStepFiles(loadCatalog(source), source);
  if (stale.length === 0) return { ok: true, text: "Generated text: in step with the catalog\n" };
  const lines = stale.map(({ path, exists }) => `  ${path}${exists ? "" : " (missing)"}`);
  return { ok: false, text: `Generated text: ${files(stale.length)} out of step with the catalog\n${lines.join("\n")}\nrun: ${BUILD_COMMAND}\n` };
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
  if (values.check) {
    const { ok, text } = checkGeneratedText(io.cwd);
    io.stdout(text);
    return ok ? EXIT.OK : EXIT.FAILED;
  }
  const source = workingTreeSource(io.cwd);
  const stale = outOfStepFiles(loadCatalog(source), source);
  for (const { path, text } of stale) {
    mkdirSync(dirname(join(io.cwd, path)), { recursive: true });
    writeFileSync(join(io.cwd, path), text);
    io.stdout(`Updated ${path}\n`);
  }
  io.stdout(stale.length === 0 ? "Generated text: already in step; nothing to write\n" : `Generated text: ${files(stale.length)} updated\n`);
  return EXIT.OK;
}
```

- [ ] **Step 5: Run every check in validate**

File: scripts/catalog/commands/validate.mjs

```js
// validate: checks the catalog in the working tree as the pull request's required checks do (C3,
// C5, B27). By default it runs every check, each under its own heading: the validation rules, the
// generated text, and the secret scan when gitleaks is installed. --only runs one of them; the
// catalog-validation job runs --only rules. With --base, the rules that compare with what is
// already approved use the catalog at that commit, and the secret scan also scans the commits
// since it, as the pull request's checks do.

import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { scanSecrets } from "../secret-scan.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";
import { checkGeneratedText } from "./build.mjs";

/** One line for the help text. */
export const summary = "Check the catalog as the pull request does: validation rules, generated text and secret scan.";

/** The values --only takes: every check, or one of them. */
export const ONLY = Object.freeze(["all", "rules", "generated-text", "secret-scan"]);

const FORMATS = ["text", "github"];

/**
 * Resolves the base given with --base.
 * @param {string} ref  A branch, tag or commit.
 * @param {string} cwd  Repository folder.
 * @returns {string} The commit.
 * @throws {UsageError} When the ref names no commit.
 */
function resolveBase(ref, cwd) {
  try {
    return resolveCommit(ref, cwd);
  } catch {
    throw new UsageError(`--base ${ref} is not a commit in this repository`);
  }
}

/**
 * Runs the validation rules over the working tree's catalog.
 * @param {{cwd: string, revision: string|null, format: "text"|"github"}} input  revision is the
 *   base commit, whose catalog and changes the rules compare with, or null.
 * @returns {{ok: boolean, text: string}} Whether no rule fails, and the findings as whole lines.
 */
function checkRules({ cwd, revision, format }) {
  const base = revision === null ? null : loadCatalog(gitSource(revision, cwd));
  const changes = revision === null ? [] : changesBetween(revision, null, cwd);
  const result = validateCatalog({ head: loadCatalog(workingTreeSource(cwd)), base, changes });
  return { ok: result.errors.length === 0, text: formatFindings("Validation rules", result, format) };
}

/**
 * Runs the checks.
 * @param {string[]} argv  Options: --only all|rules|generated-text|secret-scan (default all);
 *   --format text|github, where github adds annotations to the rules' findings; --base <ref>.
 * @param {import("../types.mjs").Io} io  The secret scan looks for gitleaks on io.env's PATH.
 * @returns {Promise<number>} EXIT.OK when every check run passes, a skipped secret scan included;
 *   EXIT.FAILED when any fails.
 * @throws {UsageError} When an option value is not allowed or the base names no commit.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    only: { type: "string", default: "all" },
    format: { type: "string", default: "text" },
    base: { type: "string" },
  });
  if (!ONLY.includes(values.only)) throw new UsageError(`--only must be one of ${ONLY.join(", ")}`);
  if (!FORMATS.includes(values.format)) throw new UsageError(`--format must be one of ${FORMATS.join(", ")}`);
  const revision = values.base === undefined ? null : resolveBase(values.base, io.cwd);
  const wanted = (check) => values.only === "all" || values.only === check;
  const results = [];
  if (wanted("rules")) results.push(checkRules({ cwd: io.cwd, revision, format: values.format }));
  if (wanted("generated-text")) results.push(checkGeneratedText(io.cwd));
  if (wanted("secret-scan")) results.push(scanSecrets({ cwd: io.cwd, env: io.env, base: values.base ?? null }));
  io.stdout(results.map(({ text }) => text).join("\n"));
  return results.every(({ ok }) => ok) ? EXIT.OK : EXIT.FAILED;
}
```

- [ ] **Step 6: Add gitleaks to the Docker image**

File: Dockerfile

```
# The catalog toolkit in a container (C15). Dependencies are installed at the image's root, so the
# mounted clone's own node_modules (built for the host) is never used; Node.js finds /node_modules
# when /workspace/node_modules is empty. gh, from GitHub's own apt repository, lets the search
# fetch the latest index with the GH_TOKEN given at run time. gitleaks, at the version the pull
# request's secret scan installs, lets validate run that scan too (B27). Rebuild with
# "docker compose build catalog" after the lockfile changes.
FROM node:24-bookworm-slim

# SHA-256 of the GitHub CLI apt repository's signing keyring. If GitHub replaces the key, the build
# stops here: check the new keyring's source at https://cli.github.com/packages before changing it.
ARG GH_KEYRING_SHA256=6084d5d7bd8e288441e0e94fc6275570895da18e6751f70f057485dc2d1a811b

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl \
 && mkdir -p -m 755 /etc/apt/keyrings \
 && curl -fsSL -o /etc/apt/keyrings/githubcli-archive-keyring.gpg https://cli.github.com/packages/githubcli-archive-keyring.gpg \
 && echo "${GH_KEYRING_SHA256}  /etc/apt/keyrings/githubcli-archive-keyring.gpg" | sha256sum -c - \
 && chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/* \
 && git config --system --add safe.directory /workspace

# gitleaks, pinned to the version .github/actions/install-gitleaks installs, with the SHA-256 of
# its release archive for each architecture Docker Desktop runs on Windows and Mac laptops.
ARG GITLEAKS_VERSION=8.21.2
ARG GITLEAKS_SHA256_AMD64=5bc41815076e6ed6ef8fbecc9d9b75bcae31f39029ceb55da08086315316e3ba
ARG GITLEAKS_SHA256_ARM64=654c935542c89f565aabe7bf7c6c500830f116c114f0aeb509d2460c1ac2e6da

RUN case "$(dpkg --print-architecture)" in \
      amd64) asset=x64; sum="${GITLEAKS_SHA256_AMD64}" ;; \
      arm64) asset=arm64; sum="${GITLEAKS_SHA256_ARM64}" ;; \
      *) echo "no pinned gitleaks for $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac \
 && curl -fsSL -o /tmp/gitleaks.tar.gz "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_${asset}.tar.gz" \
 && echo "${sum}  /tmp/gitleaks.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/gitleaks.tar.gz -C /usr/local/bin gitleaks \
 && rm /tmp/gitleaks.tar.gz \
 && gitleaks version

COPY package.json package-lock.json /
RUN cd / && npm ci --omit=dev --no-audit --no-fund

COPY docker/entrypoint.sh /usr/local/bin/catalog-entrypoint
RUN chmod 0755 /usr/local/bin/catalog-entrypoint

WORKDIR /workspace
ENV CATALOG_CACHE_DIR=/cache
ENTRYPOINT ["/usr/local/bin/catalog-entrypoint"]
CMD ["help"]
```

- [ ] **Step 7: Run the tests and see them pass**

Run: `node --test scripts/catalog/commands/validate.test.mjs scripts/catalog/changes.test.mjs scripts/catalog/docker.test.mjs`
Expected: PASS, 21 tests, of which the real gitleaks test is skipped unless gitleaks is installed.

- [ ] **Step 8: Validate as the pull request does**

Run: `node scripts/catalog.mjs validate`
Expected, where gitleaks is not installed: exit code 0, and:

```
Validation rules: 0 errors, 0 warnings

Generated text: in step with the catalog

Secret scan: skipped, gitleaks is not installed. The pull request runs it.
```

Where gitleaks is installed, the last line is `Secret scan: no secrets found in catalog/`.

Run: `node scripts/catalog.mjs validate --only secret-sweep`
Expected: exit code 1, and `catalog validate: --only must be one of all, rules, generated-text,
secret-scan`.

Run: `docker compose build catalog && docker compose run --rm catalog validate`
Expected: the image builds, and its gitleaks step checks the archive's SHA-256 and prints the
version, `8.21.2`, which `docker compose build --progress plain catalog` shows. Then validate exits 0
with the same three sections, the last reading `Secret scan: no secrets found in catalog/`.

- [ ] **Step 9: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (389, of which the five real-model tests and the real gitleaks test are
skipped), and the ontology check passes.

Run: `CATALOG_MODEL_DIR=.cache/model CATALOG_INDEX=dist/semantic-index.json npm test`
Expected: every test passes, and only the real gitleaks test is skipped, unless gitleaks is
installed.

- [ ] **Step 10: Commit and push**

```
git add -A
git commit -m "feat(catalog): run every pull request check in local validate"
git push
```

## End of increment 7

When Task 54 is pushed and CI is green on the branch, the build is complete: every task of
increments 1 to 7 is committed and pushed, and every behaviour id in the overview's increment table
is delivered.

1. Check that the build pull request from `feature/shared-architecture-catalog/dev-build` is still
   open as a draft. No required check changes in this increment, so there is no owner action. Once
   this work is merged, a maintainer who works through Docker Compose runs
   `docker compose build catalog` once, so the image carries gitleaks.
2. Post the increment handoff on issue #1 with
   `node scripts/feature.mjs handoff --feature 1 --body-file <file>`, saying: increment 7 is done
   (B9, B18, B23, B27, B32, B44, B47, B58, B59), and with it the build; deleting an approved entry
   now fails validation; a stale authority is warned about; the directory shows the domains with no
   authority; the index carries every source in full; the search takes `--strength` and `--tag` and
   lists stronger guidance first among close matches; `similar` and the authoring skill spot a likely
   duplicate; the import lists what it could not read; and `validate` runs every check the pull
   request runs. Say also that the marks of unconverted content are a first guess, to be checked
   against a real export and set under `import.unreadableMarkers` in `catalog/catalog.yml` if they
   differ, and that the real gitleaks test runs only where gitleaks is installed.
3. Finish the build step as the feature-dev skill describes (build step 4): tick the build criteria
   on the [Dev] Build sub-issue, mark the build pull request ready for review, with a description
   that closes [Dev] Build, and post the handoff to the user. The next skill is feature-user, which
   writes the runbook and user guide and runs acceptance, where the maintainers judge Q9.
4. Stop. Pencils down.
