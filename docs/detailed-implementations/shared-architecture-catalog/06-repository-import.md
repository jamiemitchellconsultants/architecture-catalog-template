# 06 — Repository import (Tasks 41–45)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B52, B53, B54, B55, B56 and B57, and respects Q5 and Q9. It depends on
increment 5. When it is done, a maintainer names a `GroupRepository` to their agentic tool and says
in their own words what to take from it. The `catalog-import` skill runs the new `import-fetch`
subcommand, which clones the repository with the maintainer's own Git access into a temporary
folder outside the catalog's clone, pins one revision, and reports a repository, revision or path
that cannot be used. The skill reads only that folder, drafts entries as the maintainer directs,
refers to what the catalog already holds by id with `similar`, asks for the strength and the
`GuidanceDomain`, and cites the repository, path and revision of everything it drew on, which the
new citations rule checks. On a re-import, the new `import-compare` subcommand compares each cited
path's content at the cited revision with its content now: unchanged content needs no pull request,
and changed content becomes a change to the existing entry, shown beside its current text with any
hand edits. Before `propose` opens the `RepositoryImport` pull request, the skill records the
maintainer's confirmation that the repository's owner team allows the catalog's readers to read what
was taken. The description states who will be able to read the entries and records the
confirmation, and the reviewer notice shows the statement and whether the confirmation is there.

Q9 is judged by maintainers in the user phase's acceptance walkthroughs. This increment serves it by
keeping the route to one skill: the maintainer names the repository and says what to take, and the
fixed steps before and after their judgement are single commands. For Q5, nothing here stores a
credential or contacts Confluence. `import-fetch` uses the maintainer's own Git access, never
prompts for a password, and refuses a URL that carries a user name or credential, so none can reach
the manifest, a citation or a pull request. The notice job reads the pull request's description only
through an environment variable. No test touches the network: every repository in the tests is a
local one on disk.

Every code block that holds a whole file is introduced by a `File:` line naming its path. Write
the file with exactly that content. When a task shows a file that already exists, replace the whole
file.

### Task 41: Source citations have one of two shapes

**Files:**
- Create: `scripts/catalog/rules/citations.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Modify: `scripts/catalog/pull-request.test.mjs`
- Test: `scripts/catalog/rules/citations.test.mjs`

**Interfaces:**

Consumes `finding` and `describeValue` (Task 3), `readableEntries` (Task 3), `validateCatalog`
(Task 4), and `catalogFrom`, `entryMarkdown`, `minimalCatalogFiles` and `POSITIVE_SECTIONS` (Task
3). Produces the check behind B52's citations: each `SourceCitation` is either an external
reference, with a title and an `https://` address, or a repository citation, with the
`GroupRepository`, the path and the revision it drew on, and the original Confluence page's id and
version where the repository records them. Anything else fails, naming the item's place in the list
and what is expected, so a draft cannot cite a repository without the revision it read. A revision
is 7 to 40 lowercase hexadecimal characters; one that YAML read as a number gets a message saying to
quote it. A citation still holding the template's placeholders is left to the guidance-text rule,
so it is reported once. `isRepositoryCitation` is the one test the description, the notice and
`import-compare` use to tell the two shapes apart. As every increment that adds a rule does, this
task adds a fixture for the new rule to B7's test, so "a valid pull request passes" keeps covering
every rule.

```js
// scripts/catalog/rules/citations.mjs
/** The fields of an external reference: title and url. */
export const EXTERNAL_FIELDS = Object.freeze(["title", "url"]);
/** The fields of a repository citation; repository, path and revision are required. */
export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion"]);
/** A commit, abbreviated to at least 7 hexadecimal characters or written in full. */
export const REVISION_PATTERN = /^[0-9a-f]{7,40}$/;
/** @returns {boolean} Whether the item is an object with a repository field. */
export function isRepositoryCitation(source) {}
/**
 * B52, B29. Findings have the item "sources", or "sources item <n>" counting from 1.
 * @type {{id: "citations", check: (context: RuleContext) => Finding[]}}
 */
export const citationsRule = {};
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/rules/citations.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const PATH = "catalog/patterns/bulkhead.md";
const EXTERNAL = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };
const REPOSITORY = { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f" };

/**
 * @param {unknown} sources  The entry's sources, as YAML would give them.
 * @returns {import("../types.mjs").Finding[]} The citations rule's errors for a bulkhead entry.
 */
function errorsFor(sources) {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources },
      POSITIVE_SECTIONS,
    ),
  });
  return validateCatalog({ head }).errors.filter((error) => error.rule === "citations");
}

test("B52: an external reference and a repository citation with its Confluence page pass", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown(
      {
        id: "bulkhead",
        kind: "ArchitecturePattern",
        title: "Bulkhead",
        strength: "Permitted",
        domains: ["integration"],
        sources: [
          EXTERNAL,
          { ...REPOSITORY, title: "Resilience standards", confluencePageId: "123456", confluenceVersion: 7 },
          { repository: "https://git.example.com/platform/notes.git", path: "docs", revision: "3f2a9c1", confluenceVersion: "7.2" },
        ],
      },
      POSITIVE_SECTIONS,
    ),
  });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});

test("B52: a repository citation needs its repository, path and revision, and names the item that lacks them", () => {
  const errors = errorsFor([EXTERNAL, { repository: "example-org/payments-knowledge", path: "pages/resilience.md" }]);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, PATH);
  assert.equal(errors[0].item, "sources item 2");
  assert.match(errors[0].message, /expected revision to be the commit the content was taken from, 7 to 40 lowercase hexadecimal characters; found nothing/);
});

test("B52: a revision that is not a commit, or that YAML read as a number, fails with what to write", () => {
  const [short] = errorsFor([{ ...REPOSITORY, revision: "main" }]);
  assert.match(short.message, /found "main"/);
  const [number] = errorsFor([{ ...REPOSITORY, revision: 1234567 }]);
  assert.match(number.message, /write it in quotes, as revision: "1234567"/);
});

test("B52: the Confluence page id is text and the version a whole number or text", () => {
  const errors = errorsFor([{ ...REPOSITORY, confluencePageId: 123456, confluenceVersion: 7.5 }]);
  assert.deepEqual(
    errors.map((error) => error.message.split(";")[0]),
    ["expected confluencePageId to be text", "expected confluenceVersion to be a whole number or text"],
  );
});

test("B29: an external reference needs a title and an address starting https://", () => {
  const errors = errorsFor([{ title: "", url: "http://example.com/bulkhead" }]);
  assert.equal(errors.length, 2);
  assert.match(errors[0].message, /an external reference needs a title/);
  assert.match(errors[1].message, /expected url to be an address starting https:\/\/; found "http:\/\/example\.com\/bulkhead"/);
});

test("a citation that mixes the two shapes, has neither, or has an unknown field fails with what is expected", () => {
  const [mixed] = errorsFor([{ ...EXTERNAL, ...REPOSITORY }]);
  assert.match(mixed.message, /^has both url and repository fields; a SourceCitation is either an external reference \(title and url\) or a repository citation \(repository, path and revision\)$/);
  const [neither] = errorsFor([{ title: "Bulkhead" }]);
  assert.match(neither.message, /^has neither url nor repository/);
  const [unknown] = errorsFor([{ ...REPOSITORY, revison: "3f2a9c1" }]);
  assert.match(unknown.message, /^unknown field revison; a repository citation has only repository, path, revision, title, confluencePageId, confluenceVersion$/);
});

test("sources that are not a list, or an item that is not a citation, fail", () => {
  const [notList] = errorsFor("https://example.com/bulkhead");
  assert.equal(notList.item, "sources");
  assert.match(notList.message, /^expected a list of SourceCitations/);
  const [notItem] = errorsFor(["https://example.com/bulkhead"]);
  assert.equal(notItem.item, "sources item 1");
  assert.match(notItem.message, /found "https:\/\/example\.com\/bulkhead"$/);
});

test("a citation still holding the template's placeholders is left to the guidance-text rule", () => {
  assert.deepEqual(errorsFor([{ title: "<Optional: the name of a published reference>", url: "<The reference's address, starting https://>" }]), []);
});
```

B7's test gains a repository citation with its Confluence page, and the test that one run reports
every rule gains a citation whose revision is a branch name.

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

test("B7: a pull request that adds a domain, a vocabulary value and linked entries passes validate --base", async () => {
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
  assert.equal(await main(["validate", "--base", repo.first], c.io), EXIT.OK);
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
  });
  const result = validateCatalog({
    head: loadCatalog(workingTreeSource(repo.root)),
    base: loadCatalog(gitSource(repo.first, repo.root)),
    changes: changesBetween(repo.first, null, repo.root),
  });
  const rules = new Set(result.errors.map((f) => f.rule));
  for (const rule of ["vocabulary", "ids", "references", "domains", "guidance-text", "citations"]) assert.ok(rules.has(rule), `${rule} reports`);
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

test("Q1: validate --base checks a pull request against a catalog of 1,000 entries within 60 seconds", async () => {
  const repo = gitRepoWith(generatedCatalog(1000));
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Entry 0](entry-0000.md)" },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  const started = performance.now();
  assert.equal(await main(["validate", "--base", "main"], c.io), EXIT.OK, c.stdout());
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 60000, `took ${Math.round(elapsed)} ms`);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/rules/citations.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: FAIL, 7 of the 12 tests: the six citation tests that expect a finding get none, and "one
run reports every rule a pull request breaks" says `citations reports`. The two citation tests that
expect no finding, and the other three pull request tests, pass.

- [ ] **Step 3: Write the rule**

File: scripts/catalog/rules/citations.mjs

```js
// Source citations (B52, B29): each SourceCitation is either an external reference, with a title
// and an https:// address, or a repository citation, with the GroupRepository, the path and the
// revision it drew on, and the original Confluence page where the repository records one. A
// citation that is neither fails, naming its place in the list and what is expected.

import { describeValue, finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";

const RULE = "citations";

/** The fields of an external reference. */
export const EXTERNAL_FIELDS = Object.freeze(["title", "url"]);

/** The fields of a repository citation; repository, path and revision are required. */
export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion"]);

/** A commit, abbreviated to at least 7 hexadecimal characters or written in full. */
export const REVISION_PATTERN = /^[0-9a-f]{7,40}$/;

/** What every citation message says is expected. */
const EXPECTED =
  "a SourceCitation is either an external reference (title and url) or a repository citation (repository, path and revision)";

/**
 * @param {unknown} source  One item of an entry's sources.
 * @returns {boolean} Whether it is a repository citation: an object with a repository field.
 */
export function isRepositoryCitation(source) {
  return source !== null && typeof source === "object" && !Array.isArray(source) && Object.hasOwn(source, "repository");
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether the value is text with something other than spaces in it.
 */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * @param {object} source
 * @returns {boolean} Whether any field still holds a template placeholder, which the guidance-text
 *   rule reports, so this rule leaves the item alone.
 */
function holdsPlaceholder(source) {
  return Object.values(source).some((value) => typeof value === "string" && /^<[\s\S]*>$/.test(value.trim()));
}

/**
 * Checks one external reference.
 * @param {object} source
 * @param {(message: string) => void} add
 * @returns {void}
 */
function checkExternal(source, add) {
  if (!isText(source.title)) add(`an external reference needs a title; found ${describeValue(source.title)}`);
  if (typeof source.url !== "string" || !/^https:\/\/\S+$/.test(source.url)) {
    add(`expected url to be an address starting https://; found ${describeValue(source.url)}`);
  }
}

/**
 * Checks one repository citation.
 * @param {object} source
 * @param {(message: string) => void} add
 * @returns {void}
 */
function checkRepository(source, add) {
  if (!isText(source.repository)) {
    add(`expected repository to name the GroupRepository, such as example-org/payments-knowledge; found ${describeValue(source.repository)}`);
  }
  if (!isText(source.path) || source.path.startsWith("/")) {
    add(`expected path to be a path inside the repository, such as pages/resilience.md; found ${describeValue(source.path)}`);
  }
  if (typeof source.revision === "number") {
    add(`expected revision to be text; write it in quotes, as revision: "${source.revision}"`);
  } else if (typeof source.revision !== "string" || !REVISION_PATTERN.test(source.revision)) {
    add(`expected revision to be the commit the content was taken from, 7 to 40 lowercase hexadecimal characters; found ${describeValue(source.revision)}`);
  }
  if (source.title !== undefined && !isText(source.title)) add(`expected title to be text; found ${describeValue(source.title)}`);
  if (source.confluencePageId !== undefined && !isText(source.confluencePageId)) {
    add(`expected confluencePageId to be text; write it in quotes, as confluencePageId: "123456"; found ${describeValue(source.confluencePageId)}`);
  }
  const version = source.confluenceVersion;
  if (version !== undefined && !Number.isInteger(version) && !isText(version)) {
    add(`expected confluenceVersion to be a whole number or text; found ${describeValue(version)}`);
  }
}

/** B52, B29: each SourceCitation has one of the two shapes. */
export const citationsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    for (const entry of readableEntries(head)) {
      const { sources } = entry.doc.frontmatter;
      if (sources === undefined || sources === null) continue;
      if (!Array.isArray(sources)) {
        findings.push(finding(RULE, entry.path, "sources", `expected a list of SourceCitations; ${EXPECTED}`));
        continue;
      }
      sources.forEach((source, index) => {
        const item = `sources item ${index + 1}`;
        const add = (message) => findings.push(finding(RULE, entry.path, item, message));
        if (source === null || typeof source !== "object" || Array.isArray(source)) {
          add(`expected a SourceCitation; ${EXPECTED}; found ${describeValue(source)}`);
          return;
        }
        if (holdsPlaceholder(source)) return;
        const external = Object.hasOwn(source, "url");
        const repository = REPOSITORY_FIELDS.slice(0, 3).some((field) => Object.hasOwn(source, field));
        if (external && repository) {
          add(`has both url and repository fields; ${EXPECTED}`);
          return;
        }
        if (!external && !repository) {
          add(`has neither url nor repository; ${EXPECTED}`);
          return;
        }
        const allowed = external ? EXTERNAL_FIELDS : REPOSITORY_FIELDS;
        for (const field of Object.keys(source)) {
          if (!allowed.includes(field)) {
            add(`unknown field ${field}; ${external ? "an external reference" : "a repository citation"} has only ${allowed.join(", ")}`);
          }
        }
        if (external) checkExternal(source, add);
        else checkRepository(source, add);
      });
    }
    return findings;
  },
};
```

- [ ] **Step 4: Add it to the rules**

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { citationsRule } from "./citations.mjs";
import { controlledValuesRule } from "./controlled-values.mjs";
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
];
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/rules/citations.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: PASS, 12 tests.

Run: `node scripts/catalog.mjs validate`
Expected: `Validation rules: 0 errors, 0 warnings`, because the seed entry's two external references
have the right shape.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (306, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): check that each source citation has one of the two shapes"
git push
```

### Task 42: The import-fetch subcommand

**Files:**
- Create: `scripts/catalog/import-fetch.mjs`
- Create: `scripts/catalog/commands/import-fetch.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/import-fetch.test.mjs`

**Interfaces:**

Consumes `git` and `pathExistsAt` (Task 3), `parseOptions`, `EXIT` and the usage error class (Task
1), and `captureIo`, `gitRepoWith`, `minimalCatalogFiles` and `tempDir` (Task 3). Produces the
deterministic start of a `RepositoryImport` (B52, B53, C12):

1. Work out what to clone. `owner/name` is a GitHub repository, cloned over HTTPS; a URL or Git's
   short SSH form is cloned as given; a path that is absolute or starts `./` or `../` is a local
   repository. An HTTP or HTTPS URL with a user name or password is refused, because the name it is
   given under goes into the manifest and the citations (Q5).
2. Refuse, cloning nothing, when the system's temporary folder is inside the catalog's clone,
   because then the import could be committed with the catalog.
3. Clone with `git clone --quiet --no-tags` into a new folder named `catalog-import-*` in the
   system's temporary folder, with the maintainer's own Git access and terminal prompts switched
   off, so a missing credential fails at once instead of waiting for a password. When the clone
   fails, report that the repository does not exist or cannot be read with their access, with Git's
   own reason, and leave no folder.
4. Pin the named revision: a branch, a tag (fetched on its own, since the clone has no tags) or a
   commit, full or abbreviated. When it does not exist, say so and leave no folder. Record the full
   commit.
5. Check each named path at that commit. Report each missing one and carry on with the rest; when
   none is left, or the repository has no commits, say so and leave no folder.
6. Write the manifest inside the clone's `.git` folder, where it is not part of what the skill
   reads, and print what was fetched and how to discard it.

`import-fetch --discard <folder>` deletes a fetched folder, and only a folder named
`catalog-import-*` directly inside the system's temporary folder. `repositoryKey` lets
`import-compare` (Task 43) match a citation to the fetched repository however each names it.
Increment 7 adds the content the import cannot read to the manifest (B58).

```js
// scripts/catalog/import-fetch.mjs
/** Every fetched folder's name starts with this: "catalog-import-". */
export const IMPORT_PREFIX = "catalog-import-";
/** Where the manifest is kept: ".git/catalog-import.json" inside the clone. */
export const MANIFEST_PATH = ".git/catalog-import.json";
/** A repository, revision or set of paths that cannot be imported (B53). */
export class ImportProblem extends Error {}
/**
 * @typedef {object} ImportManifest
 * @property {string} repository  owner/name for GitHub, the URL for another host, or the absolute
 *   path for a local repository: what a citation's repository field holds.
 * @property {string} url         What was cloned.
 * @property {string} revision    The full commit the clone is pinned to.
 * @property {string} dir         The fetched folder: the clone itself.
 * @property {string[]} paths     The named paths that exist; empty when the whole repository is read.
 * @property {string[]} missing   The named paths that do not exist at the revision.
 */
/**
 * @param {string} text  owner/name, a Git URL, or a local path that is absolute or starts ./ or ../.
 * @returns {{repository: string, url: string}}
 * @throws {UsageError} For any other text, or an HTTP(S) URL holding a user name or password.
 */
export function resolveRepository(text, cwd) {}
/** @returns {string|null} "github.com/<owner>/<name>" in lower case for a GitHub repository named any
 *   way; host and path for another URL; the absolute path for a local one; null for no repository. */
export function repositoryKey(text, cwd) {}
/**
 * @param {{repository: string, revision?: string, paths?: string[], cwd: string, tmpRoot?: string}} input
 * @returns {ImportManifest}
 * @throws {ImportProblem} When the repository, the revision or every named path cannot be used, or
 *   the repository has no commits. No folder is left behind.
 * @throws {Error} When tmpRoot is inside the catalog's clone.
 */
export function fetchRepository(input) {}
/** @returns {ImportManifest} @throws {Error} When the folder was not made by import-fetch. */
export function readManifest(dir) {}
/** @returns {"discarded"|"missing"} @throws {Error} When the folder is not one import-fetch made. */
export function discardFetched(dir, tmpRoot) {}
/** @returns {string} What was fetched, what to read, what is missing, and how to discard it. */
export function formatFetch(manifest) {}

// scripts/catalog/commands/import-fetch.mjs
export const summary = "Clone a group repository at one revision into a temporary folder for an import.";
/**
 * --repository <owner/name|Git URL|local path> [--revision <rev>] [--paths <a,b>] [--out <file>],
 * or --discard <folder> alone.
 * @returns {Promise<number>} EXIT.OK when fetched, even with some paths missing, or discarded;
 *   EXIT.FAILED when the repository, the revision or every named path cannot be used.
 */
export async function run(argv, io) {}
```

A fetch with one missing path prints, for example:

```
Fetched example-org/payments-knowledge at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f into /tmp/catalog-import-Xb3kQz
Read: pages/resilience.md
Missing at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f: pages/retries.md
Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard /tmp/catalog-import-Xb3kQz
```

- [ ] **Step 1: Write the failing test**

Each test makes a `GroupRepository` on disk with two commits, the first tagged `v1`, and a catalog
clone beside it. The tests that check no folder is left behind give `fetchRepository` its own
temporary folder, so tests running at the same time cannot disturb them.

File: scripts/catalog/import-fetch.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository, ImportProblem, IMPORT_PREFIX, readManifest, repositoryKey, resolveRepository } from "./import-fetch.mjs";
import { captureIo, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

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
    const manifest = { repository: source.root, url: source.root, revision: v2, dir, paths: [], missing: [] };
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
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/import-fetch.test.mjs`
Expected: FAIL, with `Cannot find module` for `./import-fetch.mjs`.

- [ ] **Step 3: Write the fetch**

File: scripts/catalog/import-fetch.mjs

```js
// The fetch step of a RepositoryImport (B52, B53, C12). It clones the GroupRepository a maintainer
// names, read-only and with their own Git access, into a new temporary folder outside the catalog's
// clone, so nothing from it can be committed except what the maintainer accepts into a draft. It
// pins one revision and records it, with the paths to read and the paths that do not exist, in a
// manifest. It never contacts Confluence and never stores a credential (Q5).

import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { UsageError } from "./cli.mjs";
import { git, pathExistsAt } from "./git.mjs";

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
 * Clones the named repository into a new folder under tmpRoot and pins one revision.
 * @param {{repository: string, revision?: string, paths?: string[], cwd: string, tmpRoot?: string}} input
 *   repository as resolveRepository takes it; revision to pin (default the default branch's
 *   head); paths to focus on (default the whole repository); cwd inside the catalog's clone;
 *   tmpRoot the folder to create the clone in (default the system's temporary folder).
 * @returns {ImportManifest} Also written to MANIFEST_PATH inside the clone.
 * @throws {ImportProblem} When the repository cannot be cloned, the revision does not exist, the
 *   repository has no commits, or none of the named paths exists. No folder is left behind.
 * @throws {UsageError} When the repository is not named in a form resolveRepository takes.
 * @throws {Error} When tmpRoot is inside the catalog's clone; nothing is cloned.
 */
export function fetchRepository({ repository, revision, paths = [], cwd, tmpRoot = tmpdir() }) {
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
  const manifest = { repository: name, url, revision: pinned, dir, paths: found, missing };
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
 * @returns {string} What was fetched, what to read, what is missing, and how to discard it.
 */
export function formatFetch(manifest) {
  const lines = [
    `Fetched ${manifest.repository} at ${manifest.revision} into ${manifest.dir}`,
    `Read: ${manifest.paths.length === 0 ? "the whole repository" : manifest.paths.join(", ")}`,
  ];
  if (manifest.missing.length > 0) lines.push(`Missing at ${manifest.revision}: ${manifest.missing.join(", ")}`);
  lines.push(`Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${manifest.dir}`);
  return `${lines.join("\n")}\n`;
}
```

- [ ] **Step 4: Add the import-fetch subcommand**

File: scripts/catalog/commands/import-fetch.mjs

```js
// import-fetch: the deterministic start of a RepositoryImport (B52, B53). The catalog-import skill
// runs it, then reads only the folder it names, and discards that folder when the import is done.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { discardFetched, fetchRepository, formatFetch, ImportProblem } from "../import-fetch.mjs";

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
 * @throws {UsageError} When an option is missing or not allowed.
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
  let manifest;
  try {
    manifest = fetchRepository({
      repository: values.repository,
      revision: values.revision,
      paths: values.paths === undefined ? [] : values.paths.split(","),
      cwd: io.cwd,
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

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  "import-fetch": () => import("./import-fetch.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  notice: () => import("./notice.mjs"),
  propose: () => import("./propose.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/import-fetch.test.mjs`
Expected: PASS, 9 tests.

- [ ] **Step 6: Fetch a repository on disk**

Make a small repository to stand in for a `GroupRepository`, then fetch one path that exists and one
that does not:

```
src=$(mktemp -d)
git -C "$src" init -q -b main
printf '# Resilience standards\n\nUse a circuit breaker on every remote call.\n' > "$src/resilience.md"
git -C "$src" add -A
git -C "$src" -c user.name=Try -c user.email=try@example.com commit -qm "add the resilience standards"
node scripts/catalog.mjs import-fetch --repository "$src" --paths resilience.md,diagrams
```

Expected: exit code 0, and four lines: `Fetched <src> at <commit> into <tmp>/catalog-import-<x>`,
`Read: resilience.md`, `Missing at <commit>: diagrams`, and the discard command. `git status` shows
nothing new in the catalog's clone.

Run: `node scripts/catalog.mjs import-fetch --discard <the folder it printed>`
Expected: `Discarded <the folder>`.

Run: `node scripts/catalog.mjs import-fetch --repository "$src-missing"`
Expected: exit code 2, and `Cannot import: the repository <src>-missing does not exist, or you
cannot read it with your own Git access: fatal: repository '<src>-missing' does not exist. No draft
can be made from it, and nothing was fetched or pushed.`

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (315, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): add import-fetch to clone a group repository at one revision"
git push
```

### Task 43: The import-compare subcommand

**Files:**
- Create: `scripts/catalog/import-compare.mjs`
- Create: `scripts/catalog/commands/import-compare.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/import-compare.test.mjs`

**Interfaces:**

Consumes `git` and `resolveCommit` (Task 3), `loadCatalog`, `entryMap` and `workingTreeSource`
(Task 3), `isRepositoryCitation` (Task 41), and `fetchRepository`, `readManifest` and
`repositoryKey` (Task 42). Produces the comparison behind a re-import (B55, B56). For each path the
entry cites from the fetched repository, it compares the Git object at the cited revision with the
one at the fetched revision, so only content counts: a new revision id with the same content is not
a change, whatever else changed in the repository (U50). Each cited path is `unchanged`, `changed`,
`missing-now` (it no longer exists), `missing-at-cited-revision` (it did not exist when cited) or
`cited-revision-missing` (the repository no longer holds that revision). When every path is
unchanged, it says no pull request is needed. Otherwise it prints `git diff <cited> <fetched> --
<path>` for each changed path, names the entry's file to compare the differences against, since
that file may hold hand edits made since the content was cited (U18), and says which revision the
citations move to. Citations of other repositories and external references are left out. The skill
decides what to draft; the subcommand never changes the entry.

```js
// scripts/catalog/import-compare.mjs
/**
 * @typedef {object} CitedPathComparison
 * @property {string} path
 * @property {string} citedRevision
 * @property {"unchanged"|"changed"|"missing-now"|"missing-at-cited-revision"|"cited-revision-missing"} status
 * @property {string} diff  The git diff when changed or missing-now; "" otherwise.
 */
/**
 * @typedef {object} EntryComparison
 * @property {string} entry  @property {string} path  @property {string} repository
 * @property {string} revision  The fetched revision.
 * @property {boolean} changed  Whether any cited path is not unchanged.
 * @property {CitedPathComparison[]} citations  In the order the entry cites them.
 */
/**
 * @param {{entry: EntryFile, manifest: ImportManifest, cwd: string}} input
 * @returns {EntryComparison}
 * @throws {Error} When the entry cites nothing from the fetched repository.
 */
export function compareEntry(input) {}
/** "The cited content has not changed since it was cited. No pull request is needed." */
export const NOTHING_CHANGED = "...";
/** @returns {string} Each cited path and its status, then NOTHING_CHANGED, or the differences and
 *   what to draft. */
export function formatComparison(result) {}

// scripts/catalog/commands/import-compare.mjs
export const summary = "Compare the content an entry cites from a repository with a fetched revision of it.";
/**
 * --entry <id> --dir <fetched folder> [--json]
 * @returns {Promise<number>} EXIT.OK when the comparison ran, whatever it found.
 */
export async function run(argv, io) {}
```

For an entry whose cited page changed, it prints:

```
Comparing circuit-breaker (catalog/patterns/circuit-breaker.md) with example-org/payments-knowledge at <r2>:
- pages/resilience.md, cited at <r1>: changed

Differences in pages/resilience.md from <r1> to <r2>:

diff --git a/pages/resilience.md b/pages/resilience.md
...
-Use a circuit breaker on every remote call.
+Use a circuit breaker and a bulkhead on every remote call.

Compare each difference with the entry's current text in catalog/patterns/circuit-breaker.md, which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen.
Draft a change to circuit-breaker; update each citation's revision to <r2>.
```

- [ ] **Step 1: Write the failing test**

Each test makes a `GroupRepository` on disk and a catalog clone whose circuit breaker cites one of
its pages at its first revision, beside an external reference and another repository's page, with a
description edited by hand since. The test then commits to the repository, fetches it, and compares.

File: scripts/catalog/import-compare.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const ENTRY_PATH = "catalog/patterns/circuit-breaker.md";
const RESILIENCE_V1 = "# Resilience standards\n\nUse a circuit breaker on every remote call.\n";
const RESILIENCE_V2 = "# Resilience standards\n\nUse a circuit breaker and a bulkhead on every remote call.\n";

/**
 * A GroupRepository on disk, and a catalog clone whose circuit breaker cites one of its paths at
 * its first revision, beside an external reference and another repository's page. The entry's
 * description has been edited by hand since it was drawn from the repository.
 * @param {(r1: string) => object[]} [extra]  Further citations of the repository, as {path,
 *   revision}, given its first revision.
 * @returns {{source: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>, r1: string}}
 */
function setUp(extra = () => []) {
  const source = gitRepoWith({ "pages/resilience.md": RESILIENCE_V1, "pages/timeouts.md": "# Timeouts\n" });
  const sources = [
    { title: "Circuit Breaker pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker" },
    { repository: source.root, path: "pages/resilience.md", revision: source.first },
    { repository: "example-org/other-knowledge", path: "pages/resilience.md", revision: "1234567" },
    ...extra(source.first).map((citation) => ({ repository: source.root, ...citation })),
  ];
  const catalog = gitRepoWith({
    ...minimalCatalogFiles(),
    [ENTRY_PATH]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"], sources },
      {
        Description: "Stops calls to a failing dependency. Edited by hand: the breaker opens after five failures.",
        "Agent considerations": "- Wrap each outbound call to a remote dependency in a breaker.",
      },
    ),
  });
  return { source, catalog, r1: source.first };
}

/**
 * Fetches the source at its current revision and runs import-compare for the circuit breaker.
 * @param {{source: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>}} repos
 * @param {string[]} [extra]  Further arguments.
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function compare({ source, catalog }, extra = []) {
  const { dir } = fetchRepository({ repository: source.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  const c = captureIo({ cwd: catalog.root });
  const code = await main(["import-compare", "--entry", "circuit-breaker", "--dir", dir, ...extra], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B56: content unchanged since it was cited needs no pull request, whatever else changed and whatever the revision id", async () => {
  const repos = setUp();
  repos.source.commit({ "pages/timeouts.md": "# Timeouts\n\nThirty seconds at most.\n" }, "change another page");
  const r2 = repos.source.commit({}, "an empty commit");
  const { code, stdout } = await compare(repos);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      `Comparing circuit-breaker (${ENTRY_PATH}) with ${repos.source.root} at ${r2}:`,
      `- pages/resilience.md, cited at ${repos.r1}: unchanged`,
      "",
      "The cited content has not changed since it was cited. No pull request is needed.",
      "",
    ].join("\n"),
  );
});

test("B55: changed content is shown as differences, with the entry to compare them against and the revision to cite", async () => {
  const repos = setUp();
  const r2 = repos.source.commit({ "pages/resilience.md": RESILIENCE_V2 }, "add the bulkhead");
  const { code, stdout } = await compare(repos);
  assert.equal(code, EXIT.OK);
  assert.match(stdout, new RegExp(`^Comparing circuit-breaker \\(${ENTRY_PATH}\\) with .* at ${r2}:\\n- pages/resilience\\.md, cited at ${repos.r1}: changed\\n\\n`));
  assert.match(stdout, new RegExp(`\\nDifferences in pages/resilience\\.md from ${repos.r1} to ${r2}:\\n\\ndiff --git a/pages/resilience\\.md b/pages/resilience\\.md\\n`));
  assert.match(stdout, /\n-Use a circuit breaker on every remote call\.\n\+Use a circuit breaker and a bulkhead on every remote call\.\n/);
  assert.ok(
    stdout.endsWith(
      `\nCompare each difference with the entry's current text in ${ENTRY_PATH}, which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen.\nDraft a change to circuit-breaker; update each citation's revision to ${r2}.\n`,
    ),
  );
  assert.doesNotMatch(stdout, /other-knowledge/, "citations of other repositories are left out");
});

test("B55: a path that no longer exists, did not exist when cited, or was cited at a revision the repository lacks is reported", async () => {
  const repos = setUp((r1) => [
    { path: "pages/timeouts.md", revision: r1 },
    { path: "pages/retries.md", revision: r1 },
    { path: "pages/resilience.md", revision: "deadbeefdeadbeef" },
  ]);
  const r2 = repos.source.commit({ "pages/timeouts.md": null, "pages/retries.md": "# Retries\n" }, "replace timeouts with retries");
  const { code, stdout } = await compare(repos);
  assert.equal(code, EXIT.OK);
  const lines = stdout.split("\n");
  assert.deepEqual(lines.slice(1, 5), [
    `- pages/resilience.md, cited at ${repos.r1}: unchanged`,
    `- pages/timeouts.md, cited at ${repos.r1}: no longer exists at ${r2}`,
    `- pages/retries.md, cited at ${repos.r1}: did not exist at the cited revision, so it cannot be compared`,
    `- pages/resilience.md, cited at deadbeefdeadbeef: the cited revision is not in ${repos.source.root}, so it cannot be compared`,
  ]);
  assert.match(stdout, /\nDifferences in pages\/timeouts\.md from [0-9a-f]{40} to [0-9a-f]{40}:\n\ndiff --git .*\ndeleted file mode/);
  assert.match(stdout, /\nDraft a change to circuit-breaker; update each citation's revision to [0-9a-f]{40}\.\n$/);
});

test("import-compare --json gives the comparison as data", async () => {
  const repos = setUp();
  const r2 = repos.source.commit({ "pages/resilience.md": RESILIENCE_V2 }, "add the bulkhead");
  const { stdout } = await compare(repos, ["--json"]);
  const result = JSON.parse(stdout);
  assert.deepEqual({ ...result, citations: undefined }, {
    entry: "circuit-breaker",
    path: ENTRY_PATH,
    repository: repos.source.root,
    revision: r2,
    changed: true,
    citations: undefined,
  });
  assert.deepEqual(result.citations.map(({ path, citedRevision, status }) => ({ path, citedRevision, status })), [
    { path: "pages/resilience.md", citedRevision: repos.r1, status: "changed" },
  ]);
  assert.match(result.citations[0].diff, /^diff --git a\/pages\/resilience\.md b\/pages\/resilience\.md\n/);
});

test("import-compare needs an entry that cites the repository, and a folder import-fetch made", async () => {
  const repos = setUp();
  const { dir } = fetchRepository({ repository: repos.source.root, cwd: repos.catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  const run = async (argv) => {
    const c = captureIo({ cwd: repos.catalog.root });
    return { code: await main(["import-compare", ...argv], c.io), stderr: c.stderr() };
  };
  const unknown = await run(["--entry", "bulkhead", "--dir", dir]);
  assert.equal(unknown.code, EXIT.ERROR);
  assert.match(unknown.stderr, /no entry has the id bulkhead/);
  const uncited = await run(["--entry", "legacy-esb", "--dir", dir]);
  assert.match(uncited.stderr, new RegExp(`legacy-esb cites nothing from ${repos.source.root}, so there is nothing to compare`));
  const notFetched = await run(["--entry", "circuit-breaker", "--dir", tempDir()]);
  assert.match(notFetched.stderr, /was not made by import-fetch: it has no \.git\/catalog-import\.json/);
  const usage = await run(["--entry", "circuit-breaker"]);
  assert.match(usage.stderr, /--entry <id> and --dir <fetched folder> are both required/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/import-compare.test.mjs`
Expected: FAIL, 5 tests, because `import-compare` is not a subcommand yet: each run returns 1 with
`unknown subcommand "import-compare"` on standard error.

- [ ] **Step 3: Write the comparison**

File: scripts/catalog/import-compare.mjs

```js
// The comparison behind a re-import (B55, B56). For each path an entry cites from a GroupRepository,
// it compares the path's content at the cited revision with its content at the revision just
// fetched. Only content counts: a new revision id with the same content is not a change (U50). The
// catalog-import skill drafts a change to the entry only when something changed, and shows the
// maintainer each difference beside the entry's current text, hand edits included (U18).

import { isRepositoryCitation } from "./rules/citations.mjs";
import { git, resolveCommit } from "./git.mjs";
import { repositoryKey } from "./import-fetch.mjs";

/**
 * One cited path, compared.
 * @typedef {object} CitedPathComparison
 * @property {string} path            The path the entry cites.
 * @property {string} citedRevision   The revision the entry cites it at.
 * @property {"unchanged"|"changed"|"missing-now"|"missing-at-cited-revision"|"cited-revision-missing"} status
 *   missing-now: the path no longer exists; missing-at-cited-revision: it did not exist at the cited
 *   revision; cited-revision-missing: the repository no longer holds that revision.
 * @property {string} diff  `git diff <cited> <current> -- <path>` when changed or missing-now; "" otherwise.
 */

/**
 * One entry, compared with a fetched repository.
 * @typedef {object} EntryComparison
 * @property {string} entry        The entry's id.
 * @property {string} path         The entry's file.
 * @property {string} repository   The repository as the manifest names it.
 * @property {string} revision     The revision fetched.
 * @property {boolean} changed     Whether any cited path is not unchanged.
 * @property {CitedPathComparison[]} citations  In the order the entry cites them.
 */

/**
 * @param {string} dir       The fetched clone.
 * @param {string} revision
 * @param {string} path
 * @returns {string|null} The id of the blob or tree at that path, or null when there is none.
 */
function objectAt(dir, revision, path) {
  try {
    return git(["rev-parse", "--verify", "--quiet", `${revision}:${path}`], { cwd: dir }).trim();
  } catch {
    return null;
  }
}

/**
 * Compares one cited path.
 * @param {string} dir
 * @param {string} current  The fetched revision.
 * @param {{path: string, revision: string}} citation
 * @returns {CitedPathComparison}
 */
function comparePath(dir, current, { path, revision }) {
  const result = { path, citedRevision: revision, status: "unchanged", diff: "" };
  let cited;
  try {
    cited = resolveCommit(revision, dir);
  } catch {
    return { ...result, status: "cited-revision-missing" };
  }
  const before = objectAt(dir, cited, path);
  if (before === null) return { ...result, status: "missing-at-cited-revision" };
  const after = objectAt(dir, current, path);
  if (after === before) return result;
  const diff = git(["diff", "--no-color", "--no-ext-diff", cited, current, "--", path], { cwd: dir });
  return { ...result, status: after === null ? "missing-now" : "changed", diff };
}

/**
 * Compares every path an entry cites from the fetched repository.
 * @param {{entry: import("./types.mjs").EntryFile, manifest: import("./import-fetch.mjs").ImportManifest, cwd: string}} input
 *   entry from the catalog's working tree; manifest from readManifest; cwd the catalog's clone,
 *   which a relative local repository path is resolved from.
 * @returns {EntryComparison}
 * @throws {Error} When the entry cites nothing from the fetched repository.
 */
export function compareEntry({ entry, manifest, cwd }) {
  const key = repositoryKey(manifest.repository, cwd);
  const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
  const cited = sources.filter((source) => isRepositoryCitation(source) && repositoryKey(String(source.repository), cwd) === key);
  if (cited.length === 0) {
    throw new Error(`${entry.id} cites nothing from ${manifest.repository}, so there is nothing to compare`);
  }
  const citations = cited.map((source) => comparePath(manifest.dir, manifest.revision, { path: String(source.path), revision: String(source.revision) }));
  return {
    entry: entry.id,
    path: entry.path,
    repository: manifest.repository,
    revision: manifest.revision,
    changed: citations.some((citation) => citation.status !== "unchanged"),
    citations,
  };
}

/** What each status says after the path and its cited revision. */
const STATUS_TEXT = Object.freeze({
  unchanged: () => "unchanged",
  changed: () => "changed",
  "missing-now": (result) => `no longer exists at ${result.revision}`,
  "missing-at-cited-revision": () => "did not exist at the cited revision, so it cannot be compared",
  "cited-revision-missing": (result) => `the cited revision is not in ${result.repository}, so it cannot be compared`,
});

/** What import-compare says when every cited path is unchanged (B56). */
export const NOTHING_CHANGED = "The cited content has not changed since it was cited. No pull request is needed.";

/**
 * @param {EntryComparison} result
 * @returns {string} Each cited path with its status, the differences, and what to do next.
 */
export function formatComparison(result) {
  const lines = [`Comparing ${result.entry} (${result.path}) with ${result.repository} at ${result.revision}:`];
  for (const citation of result.citations) {
    lines.push(`- ${citation.path}, cited at ${citation.citedRevision}: ${STATUS_TEXT[citation.status](result)}`);
  }
  lines.push("");
  if (!result.changed) {
    lines.push(NOTHING_CHANGED);
    return `${lines.join("\n")}\n`;
  }
  for (const citation of result.citations.filter((item) => item.diff !== "")) {
    lines.push(`Differences in ${citation.path} from ${citation.citedRevision} to ${result.revision}:`, "", citation.diff.trimEnd(), "");
  }
  lines.push(
    `Compare each difference with the entry's current text in ${result.path}, which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen.`,
    `Draft a change to ${result.entry}; update each citation's revision to ${result.revision}.`,
  );
  return `${lines.join("\n")}\n`;
}
```

- [ ] **Step 4: Add the import-compare subcommand**

File: scripts/catalog/commands/import-compare.mjs

```js
// import-compare: the comparison step of a re-import (B55, B56). The catalog-import skill runs it
// after import-fetch, for each entry that cites the fetched repository.

import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { compareEntry, formatComparison } from "../import-compare.mjs";
import { readManifest } from "../import-fetch.mjs";
import { entryMap, loadCatalog } from "../model.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Compare the content an entry cites from a repository with a fetched revision of it.";

/**
 * Compares an entry's cited paths with a folder import-fetch made.
 * @param {string[]} argv  Options: --entry <id> (required); --dir <fetched folder> (required);
 *   --json, which prints the EntryComparison as JSON.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the comparison ran, whatever it found.
 * @throws {UsageError} When an option is missing or the entry does not exist.
 * @throws {Error} When the folder was not made by import-fetch, or the entry cites nothing from it.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    entry: { type: "string" },
    dir: { type: "string" },
    json: { type: "boolean", default: false },
  });
  if (values.entry === undefined || values.dir === undefined) throw new UsageError("--entry <id> and --dir <fetched folder> are both required");
  const manifest = readManifest(values.dir);
  const entry = entryMap(loadCatalog(workingTreeSource(io.cwd))).get(values.entry);
  if (entry === undefined) throw new UsageError(`no entry has the id ${values.entry}`);
  const result = compareEntry({ entry, manifest, cwd: io.cwd });
  io.stdout(values.json ? `${JSON.stringify(result, null, 2)}\n` : formatComparison(result));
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
  "check-urls": () => import("./check-urls.mjs"),
  "import-compare": () => import("./import-compare.mjs"),
  "import-fetch": () => import("./import-fetch.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  notice: () => import("./notice.mjs"),
  propose: () => import("./propose.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/import-compare.test.mjs`
Expected: PASS, 5 tests.

Fetch the repository from Task 42's Step 6 again with
`node scripts/catalog.mjs import-fetch --repository "$src"`, then run
`node scripts/catalog.mjs import-compare --entry circuit-breaker --dir <the folder it printed>`.
Expected: exit code 1 and `catalog import-compare: circuit-breaker cites nothing from <src>, so
there is nothing to compare`, because the seed entry cites only external references. Then discard
the folder with `node scripts/catalog.mjs import-fetch --discard <the folder>`.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (320, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): add import-compare to compare cited content on a re-import"
git push
```

### Task 44: The publication statement and the owner team's confirmation

**Files:**
- Modify: `scripts/catalog/pr-description.mjs`
- Modify: `scripts/catalog/commands/propose.mjs`
- Modify: `scripts/catalog/notice.mjs`
- Modify: `scripts/catalog/commands/notice.mjs`
- Modify: `.github/workflows/catalog-check.yml`
- Modify: `scripts/catalog/pr-description.test.mjs`
- Modify: `scripts/catalog/catalog-check-workflow.test.mjs`
- Test: `scripts/catalog/publication.test.mjs`

**Interfaces:**

Consumes `renderDescription` (Task 37), the propose subcommand (Task 38), `buildNotice` and the
notice subcommand (Task 39), `isRepositoryCitation` (Task 41), and `gitRepoWithOrigin` (Task 37).
Produces B57. When any entry a pull request adds or changes cites a `GroupRepository`, whose owner
team controls who can read it and whose readers may be fewer than the catalog's:

- `propose --confirmation-file <file>` reads the maintainer's confirmation, in their own words, that
  the owner team allows what was taken to be read by the catalog's readers, and puts it on one line.
  An empty file is refused before anything changes.
- The description gains "Publication of group repository material" after "Sources": the statement
  "Once merged, anyone with read access to the catalog's repository can read these entries." and
  the line `Owner team confirmation: <their words>`, or `Owner team confirmation: not recorded`.
- The reviewer notice gains a section naming each such entry and its repositories, with the same
  statement and whether the description records the confirmation: a line starting
  `Owner team confirmation:` that records something other than `not recorded`. A missing
  confirmation is shown, not blocked, because the reviewer decides (U53). The notice still applies
  to positive entries as before, and the comment now holds whichever sections apply.

The job reads the description from a file that a shell step writes from an environment variable,
because the description is text a person wrote, and text put straight into a script could run as
commands. `catalog-check` already runs on `edited`, so a maintainer who adds the confirmation to the
description afterwards sees the notice change.

```js
// scripts/catalog/pr-description.mjs (added)
export const PUBLICATION_HEADING = "## Publication of group repository material";
export const PUBLICATION_STATEMENT = "Once merged, anyone with read access to the catalog's repository can read these entries.";
export const CONFIRMATION_LABEL = "Owner team confirmation:";
export const NOT_RECORDED = "not recorded";
/** @returns {string|null} The maintainer's words on one line, or null when there are none. */
export function confirmationLine(text) {}
/** @param {string|null} body @returns {boolean} Whether the description records the confirmation. */
export function recordsConfirmation(body) {}
/** Now also takes confirmation (string or null), and adds the publication section after "Sources"
 *  when any citation is a repository citation. */
export function renderDescription({ route, entries, citations, fingerprint, confirmation }) {}

// scripts/catalog/notice.mjs (changed)
/** Now also takes body, the pull request's description or null, and returns the positive-entry
 *  section, the publication section, or both, under one NOTICE_MARKER; null when neither applies. */
export function buildNotice({ head, changes, body }) {}

// scripts/catalog/commands/propose.mjs gains --confirmation-file <file>.
// scripts/catalog/commands/notice.mjs gains --body-file <file>.
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/publication.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { buildNotice, NOTICE_MARKER } from "./notice.mjs";
import { recordsConfirmation, renderDescription } from "./pr-description.mjs";
import { captureIo, catalogFrom, entryMarkdown, fakeRunner, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const REPOSITORY = { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f" };
const EXTERNAL = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };
const ENTRY = { id: "bulkhead", title: "Bulkhead", path: "catalog/patterns/bulkhead.md", change: "added" };
const CONFIRMED = "The payments architecture team allows publication of this material to everyone who can read the catalog.";

/**
 * @param {Record<string, unknown>} [changes]  Frontmatter to change.
 * @returns {string} A valid Permitted bulkhead drawn from the payments repository.
 */
function bulkhead(changes = {}) {
  return entryMarkdown(
    { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources: [REPOSITORY], ...changes },
    POSITIVE_SECTIONS,
  );
}

test("B57: a description citing a group repository states who will read the entries and records the maintainer's confirmation", () => {
  const text = renderDescription({ route: "RepositoryImport", entries: [ENTRY], citations: [REPOSITORY], fingerprint: "0123456789ab", confirmation: CONFIRMED });
  assert.ok(
    text.endsWith(
      [
        "## Sources",
        "",
        "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
        "",
        "## Publication of group repository material",
        "",
        "Once merged, anyone with read access to the catalog's repository can read these entries.",
        "",
        `Owner team confirmation: ${CONFIRMED}`,
        "",
        "---",
        "",
        "AI-Fingerprint: sha256:0123456789ab",
        "",
      ].join("\n"),
    ),
  );
});

test("B57: without a confirmation the description says it is not recorded, and with only external references there is no publication section", () => {
  const unconfirmed = renderDescription({ route: "RepositoryImport", entries: [ENTRY], citations: [EXTERNAL, REPOSITORY], fingerprint: null });
  assert.match(unconfirmed, /\nOwner team confirmation: not recorded\n$/);
  const external = renderDescription({ route: "StructuredAuthoring", entries: [ENTRY], citations: [EXTERNAL], fingerprint: null, confirmation: CONFIRMED });
  assert.doesNotMatch(external, /Publication|Owner team confirmation/);
});

test("B57: a description records the confirmation only on a line that starts with the label and gives one", () => {
  assert.equal(recordsConfirmation(`## Change\r\n\r\nOwner team confirmation: ${CONFIRMED}\r\n`), true);
  assert.equal(recordsConfirmation("Owner team confirmation: not recorded\n"), false);
  assert.equal(recordsConfirmation("Owner team confirmation:   \n"), false);
  assert.equal(recordsConfirmation("The owner team confirmation: yes\n"), false);
  assert.equal(recordsConfirmation(null), false);
});

/**
 * A maintainer's clone with main pushed to a bare origin and its generated text in step.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin>>}
 */
async function catalogClone() {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  return repo;
}

test("B57: propose --confirmation-file records the maintainer's own words in the pull request", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const confirmation = join(tempDir(), "confirmation.txt");
  writeFileSync(confirmation, "The payments architecture team allows publication\nof this material to everyone who can read the catalog.\n");
  const pulls = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/pulls": (args, options) => {
      pulls.push(JSON.parse(options.input));
      return { number: 8, html_url: "https://github.com/example-org/architecture-catalog/pull/8" };
    },
  });
  const c = captureIo({ cwd: repo.root, runner });
  const code = await main(["propose", "--branch", "catalog/add-bulkhead", "--route", "RepositoryImport", "--confirmation-file", confirmation], c.io);
  assert.equal(code, EXIT.OK, c.stderr());
  assert.match(pulls[0].body, /^## Change\n\nContribution route: RepositoryImport\n/);
  assert.match(pulls[0].body, new RegExp(`\\n## Publication of group repository material\\n\\nOnce merged, anyone with read access to the catalog's repository can read these entries\\.\\n\\nOwner team confirmation: ${CONFIRMED.replace(/\./g, "\\.")}\\n\\n---\\n`));
});

test("B57: propose refuses an empty confirmation file before changing anything", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const empty = join(tempDir(), "confirmation.txt");
  writeFileSync(empty, "\n  \n");
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["propose", "--branch", "catalog/add-bulkhead", "--confirmation-file", empty], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /the confirmation file .* is empty; write the maintainer's confirmation in it/);
  assert.equal(repo.run("branch", "--show-current"), "main");
});

/**
 * @param {Record<string, string|null>} files  Changes to the minimal catalog.
 * @param {import("./types.mjs").Change[]} changes
 * @param {string|null} body
 * @returns {string|null} The notice.
 */
function noticeFor(files, changes, body) {
  return buildNotice({ head: catalogFrom({ ...minimalCatalogFiles(), ...files }), changes, body });
}

const ADDED = [{ status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null }];

test("B57: the reviewer sees the statement and that the description records the confirmation", () => {
  const notice = noticeFor({ "catalog/patterns/bulkhead.md": bulkhead() }, ADDED, `## Change\n\nOwner team confirmation: ${CONFIRMED}\n`);
  assert.equal(
    notice,
    [
      NOTICE_MARKER,
      "**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:",
      "",
      "- Bulkhead (bulkhead), strength: Permitted",
      "",
      "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
      "",
      "**Publication of group repository material.** This pull request adds or changes entries drawn from a group repository, whose owner team controls who can read it:",
      "",
      "- Bulkhead (bulkhead), from example-org/payments-knowledge",
      "",
      'Once merged, anyone with read access to the catalog\'s repository can read these entries. The description records the maintainer\'s confirmation that each repository\'s owner team allows this, on its "Owner team confirmation" line.',
      "",
    ].join("\n"),
  );
});

test("B57: a missing confirmation is shown to the reviewer, not blocked, for negative entries too", () => {
  const negative = bulkhead({ strength: "Discouraged" }).replace(/## Description[\s\S]*$/, "## Reason\n\nSuperseded by the service mesh's own isolation.\n");
  for (const body of [null, "Owner team confirmation: not recorded\n"]) {
    const notice = noticeFor({ "catalog/patterns/bulkhead.md": negative }, ADDED, body);
    assert.match(notice, /^<!-- catalog-reviewer-notice -->\n\*\*Publication of group repository material\.\*\*/);
    assert.match(notice, /The description does not record the maintainer's confirmation that each repository's owner team allows this\. Decide whether to approve without it\.\n$/);
  }
  assert.equal(noticeFor({}, [{ status: "D", path: "catalog/patterns/bulkhead.md", oldPath: null }], null), null);
});

test("B57: notice --body-file reads the description it judges", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const bodyFile = join(tempDir(), "body.md");
  writeFileSync(bodyFile, `Owner team confirmation: ${CONFIRMED}\n`);
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["notice", "--base", repo.first, "--print", "--body-file", bodyFile], c.io), EXIT.OK);
  assert.match(c.stdout(), /The description records the maintainer's confirmation/);
  const d = captureIo({ cwd: repo.root });
  await main(["notice", "--base", repo.first, "--print"], d.io);
  assert.match(d.stdout(), /The description does not record the maintainer's confirmation/);
});
```

The description test from Task 37 cites a repository, so its expected text gains the publication
section with `not recorded`.

File: scripts/catalog/pr-description.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { computeFingerprint } from "./git.mjs";
import { citationsOf, renderDescription } from "./pr-description.mjs";
import { catalogFrom, entryMarkdown, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const AZURE = { title: "Circuit Breaker pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker" };
const REPOSITORY = {
  repository: "example-org/payments-knowledge",
  path: "pages/resilience.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  confluencePageId: "123456",
  confluenceVersion: 7,
};

test("B29: the description names the route and each entry, lists every citation for the reviewer and ends with the fingerprint", () => {
  const text = renderDescription({
    route: "StructuredAuthoring",
    entries: [
      { id: "circuit-breaker", title: "Circuit breaker", path: "catalog/patterns/circuit-breaker.md", change: "added" },
      { id: "legacy-esb", title: "Legacy ESB", path: "catalog/technologies/legacy-esb.md", change: "changed" },
    ],
    citations: [AZURE, REPOSITORY, { repository: "example-org/payments-knowledge", path: "pages/timeouts.md", revision: "3f2a9c1" }],
    fingerprint: "0123456789ab",
  });
  assert.equal(
    text,
    [
      "## Change",
      "",
      "Contribution route: StructuredAuthoring",
      "",
      "- Added Circuit breaker (circuit-breaker): catalog/patterns/circuit-breaker.md",
      "- Changed Legacy ESB (legacy-esb): catalog/technologies/legacy-esb.md",
      "",
      "## Sources",
      "",
      "- [Circuit Breaker pattern, Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)",
      "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f (Confluence page 123456, version 7)",
      "- example-org/payments-knowledge, pages/timeouts.md at 3f2a9c1",
      "",
      "## Publication of group repository material",
      "",
      "Once merged, anyone with read access to the catalog's repository can read these entries.",
      "",
      "Owner team confirmation: not recorded",
      "",
      "---",
      "",
      "AI-Fingerprint: sha256:0123456789ab",
      "",
    ].join("\n"),
  );
});

test("a description with no entry and no source says so, and a dry run leaves the footer out", () => {
  const text = renderDescription({ route: "DirectAuthoring", entries: [], citations: [], fingerprint: null });
  assert.equal(
    text,
    "## Change\n\nContribution route: DirectAuthoring\n\n- No entry is added or changed; see the files changed.\n\n## Sources\n\nNo source is cited.\n",
  );
});

test("the route must be a ContributionRoute value and the fingerprint 12 hexadecimal characters", () => {
  assert.throws(() => renderDescription({ route: "ConfluenceImport", entries: [], citations: [], fingerprint: null }), /DirectAuthoring, StructuredAuthoring, RepositoryImport/);
  assert.throws(() => renderDescription({ route: "DirectAuthoring", entries: [], citations: [], fingerprint: "XYZ" }), /12 lowercase hexadecimal/);
});

test("each citation is listed once, however many entries cite it", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"], sources: [AZURE, REPOSITORY] },
      POSITIVE_SECTIONS,
    ),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"], sources: [REPOSITORY, "not a citation"] },
      POSITIVE_SECTIONS,
    ),
  });
  // Entries are in path order, so the bulkhead's citations come first.
  assert.deepEqual(citationsOf(catalog.entries), [REPOSITORY, AZURE]);
});

test("the AI-Fingerprint is the one AGENTS.md describes, whatever the person's Git settings", () => {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  repo.run("switch", "-q", "-c", "catalog/bulkhead");
  repo.commit({ "catalog/patterns/bulkhead.md": "---\nid: bulkhead\n---\n" }, "add bulkhead");
  repo.commit({ "catalog/catalog.yml": "name: Catalog\ncontactRoute: Ask us\n" }, "rename the catalog");
  const mergeBase = repo.run("merge-base", "origin/main", "HEAD");
  const diff = execFileSync("git", ["diff", mergeBase, "HEAD"], { cwd: repo.root });
  const expected = createHash("sha256").update(diff).digest("hex").slice(0, 12);
  assert.equal(computeFingerprint(repo.root), expected);
  repo.run("config", "diff.noprefix", "true");
  repo.run("config", "color.ui", "always");
  assert.equal(computeFingerprint(repo.root), expected);
});
```

The workflow test checks the description reaches the notice through an environment variable, and
that no job puts a pull request's description or title in a script.

File: scripts/catalog/catalog-check-workflow.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { REQUIRED_CHECKS } from "./required-checks.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => parse(readFileSync(`${ROOT}${path}`, "utf8"));

test("catalog-check runs on every pull request, including when its description is edited", () => {
  const workflow = read(".github/workflows/catalog-check.yml");
  assert.equal(workflow.name, "catalog-check");
  assert.deepEqual(workflow.on.pull_request.types, ["opened", "synchronize", "reopened", "edited"]);
  assert.equal(workflow.on.pull_request.paths, undefined, "a required check must run on every pull request");
});

test("catalog-check reads contents only, unless a job says otherwise", () => {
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

test("B51: the reviewer-notice job posts the notice with write access to pull requests only, and is not a required check", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-reviewer-notice"];
  assert.deepEqual(job.permissions, { contents: "read", "pull-requests": "write" });
  assert.equal(job.env.GH_TOKEN, "${{ github.token }}");
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  assert.ok(
    job.steps.some((s) =>
      (s.run ?? "").includes('node scripts/catalog.mjs notice --base "${{ github.event.pull_request.base.sha }}" --pr "${{ github.event.pull_request.number }}"'),
    ),
  );
  assert.ok(!REQUIRED_CHECKS.includes("catalog-reviewer-notice"));
  for (const [id, other] of Object.entries(read(".github/workflows/catalog-check.yml").jobs)) {
    if (id !== "catalog-reviewer-notice") assert.equal(other.permissions, undefined, `${id} keeps read-only contents`);
  }
});

test("B57: the reviewer-notice job reads the description through an environment variable, never in the script itself", () => {
  const { jobs } = read(".github/workflows/catalog-check.yml");
  const step = jobs["catalog-reviewer-notice"].steps.find((s) => /scripts\/catalog\.mjs notice/.test(s.run ?? ""));
  assert.equal(step.env.PR_BODY, "${{ github.event.pull_request.body }}");
  assert.match(step.run, /^printf '%s' "\$PR_BODY" > "\$RUNNER_TEMP\/pull-request-body\.md"\n/);
  assert.match(step.run, / --body-file "\$RUNNER_TEMP\/pull-request-body\.md"\n$/);
  for (const [id, job] of Object.entries(jobs)) {
    for (const s of job.steps) assert.doesNotMatch(s.run ?? "", /github\.event\.pull_request\.(body|title)/, `${id} keeps text a person wrote out of its scripts`);
  }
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

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/publication.test.mjs scripts/catalog/pr-description.test.mjs scripts/catalog/catalog-check-workflow.test.mjs`
Expected: FAIL: `publication.test.mjs` with `does not provide an export named 'recordsConfirmation'`,
the description test from Task 37, and the B57 workflow test. The other 13 tests pass.

- [ ] **Step 3: Add the publication section to the description**

File: scripts/catalog/pr-description.mjs

```js
// The description of a catalog pull request (B29, B26): the contribution route, each entry added
// or changed, every source those entries cite, for the reviewer, the publication statement with
// the maintainer's confirmation when an entry draws on a GroupRepository (B57), and the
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
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null}} input
 *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
 *   leave the footer out, for a dry run; confirmation is the maintainer's confirmation that the
 *   GroupRepository's owner team allows publication, from confirmationLine, or null.
 * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
 *   citation, then, when any citation is a repository citation, the publication section with the
 *   statement and the confirmation line, then the footer "---" and
 *   "AI-Fingerprint: sha256:<fingerprint>".
 * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
 */
export function renderDescription({ route, entries, citations, fingerprint, confirmation = null }) {
  if (!ROUTES.includes(route)) throw new Error(`the contribution route must be one of ${ROUTES.join(", ")}`);
  if (fingerprint !== null && !/^[0-9a-f]{12}$/.test(fingerprint)) throw new Error("the AI-Fingerprint must be 12 lowercase hexadecimal characters");
  const lines = ["## Change", "", `Contribution route: ${route}`, ""];
  if (entries.length === 0) lines.push("- No entry is added or changed; see the files changed.");
  for (const entry of entries) lines.push(`- ${entry.change === "added" ? "Added" : "Changed"} ${entry.title} (${entry.id}): ${entry.path}`);
  lines.push("", "## Sources", "");
  if (citations.length === 0) lines.push("No source is cited.");
  for (const citation of citations) lines.push(citationLine(citation));
  if (citations.some(isRepositoryCitation)) {
    lines.push("", PUBLICATION_HEADING, "", PUBLICATION_STATEMENT, "", `${CONFIRMATION_LABEL} ${confirmation ?? NOT_RECORDED}`);
  }
  if (fingerprint !== null) lines.push("", "---", "", `AI-Fingerprint: sha256:${fingerprint}`);
  return `${lines.join("\n")}\n`;
}
```

- [ ] **Step 4: Let propose take the confirmation**

File: scripts/catalog/commands/propose.mjs

```js
// propose: saves a draft the maintainer has accepted (B31). It puts the catalog changes on a new
// branch, brings the generated text into step, runs the validation rules against the base, and
// only when they pass commits, pushes and opens the pull request through REST, with a description
// that lists the sources for the reviewer, states who can read entries drawn from a group
// repository with the maintainer's confirmation (B57), and carries the AI-Fingerprint (B29, B26).
// It uses the maintainer's own Git credentials and gh sign-in, and stores neither (Q5).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { computeFingerprint, git } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { CATALOG_DIR, classifyPath } from "../paths.mjs";
import { citationsOf, confirmationLine, renderDescription, ROUTES } from "../pr-description.mjs";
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
 *   allows the catalog's readers to read what was taken; --dry-run, which stops after validation,
 *   on the current branch, and prints the description.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
 *   EXIT.FAILED when validation fails, with nothing committed or pushed; EXIT.ERROR when propose
 *   refuses to start, or the pull request could not be opened after the push.
 * @throws {UsageError} When an option is missing or not allowed, or the confirmation file is empty.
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
    "dry-run": { type: "boolean", default: false },
  });
  if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
  if (!ROUTES.includes(values.route)) throw new UsageError(`--route must be one of ${ROUTES.join(", ")}`);
  let confirmation = null;
  if (values["confirmation-file"] !== undefined) {
    confirmation = confirmationLine(readFileSync(resolve(io.cwd, values["confirmation-file"]), "utf8"));
    if (confirmation === null) throw new UsageError(`the confirmation file ${values["confirmation-file"]} is empty; write the maintainer's confirmation in it`);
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
  const citations = citationsOf(files);
  const title = values.title ?? defaultTitle(entries);
  if (values["dry-run"]) {
    io.stdout(`\nTitle: ${title}\n\n${renderDescription({ route: values.route, entries, citations, fingerprint: null, confirmation })}\nDry run: nothing was committed or pushed.\n`);
    return EXIT.OK;
  }

  run("add", "--all", "--", `${CATALOG_DIR}/`);
  run("commit", "--quiet", "--message", values.message ?? title);
  run("push", "--quiet", "--set-upstream", "origin", values.branch);
  const body = renderDescription({ route: values.route, entries, citations, fingerprint: computeFingerprint(cwd, baseRef), confirmation });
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

- [ ] **Step 5: Add the publication section to the notice**

File: scripts/catalog/notice.mjs

```js
// The reviewer notice (B51, B57): one comment on the pull request gives the reviewer what they
// need to judge it. When the pull request adds or changes a positive entry, it tells them to reject
// the entry if they judge it too thin to act on; validation never measures length, so the judgement
// is the reviewer's (U46). When it adds or changes an entry drawn from a GroupRepository, it states
// who will be able to read the entry and whether the description records the maintainer's
// confirmation that the repository's owner team allows it; a missing confirmation is shown, not
// blocked (U53). The comment carries a marker, so each run updates the same comment instead of
// adding another.

import { classifyPath } from "./paths.mjs";
import { isPositive } from "./model.mjs";
import { PUBLICATION_STATEMENT, recordsConfirmation } from "./pr-description.mjs";
import { isRepositoryCitation } from "./rules/citations.mjs";

/** The hidden line that marks the reviewer notice comment. */
export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";

/** What the comment says once no notice applies, for example after the entry became negative. */
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a Preferred or Permitted entry, or an entry drawn from a group repository.\n`;

/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string} "<title> (<id>)".
 */
function named(entry) {
  return `${entry.doc.frontmatter.title ?? entry.id} (${entry.id})`;
}

/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string[]} The GroupRepositories the entry cites, each once, in file order.
 */
function citedRepositories(entry) {
  const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
  return [...new Set(sources.filter(isRepositoryCitation).map((source) => String(source.repository)))];
}

/**
 * Builds the reviewer notice for a pull request.
 * @param {{head: import("./types.mjs").Catalog, changes: import("./types.mjs").Change[], body?: string|null}} input
 *   head is the catalog at the pull request's head; changes are its changes from the base; body is
 *   the pull request's description, or null when it is not known.
 * @returns {string|null} The comment's Markdown, starting with NOTICE_MARKER: the instructions for
 *   each Preferred or Permitted entry added or changed, then the publication statement for each
 *   entry added or changed that cites a GroupRepository, with whether the description records the
 *   owner team's confirmation. Null when neither applies.
 */
export function buildNotice({ head, changes, body = null }) {
  const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
  const changed = changes
    .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry")
    .map((change) => byPath.get(change.path))
    .filter((entry) => entry !== undefined);
  const blocks = [];
  const positive = changed.filter((entry) => isPositive(entry.doc.frontmatter.strength));
  if (positive.length > 0) {
    blocks.push([
      "**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:",
      "",
      ...positive.map((entry) => `- ${named(entry)}, strength: ${entry.doc.frontmatter.strength}`),
      "",
      "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
    ]);
  }
  const drawn = changed.filter((entry) => citedRepositories(entry).length > 0);
  if (drawn.length > 0) {
    blocks.push([
      "**Publication of group repository material.** This pull request adds or changes entries drawn from a group repository, whose owner team controls who can read it:",
      "",
      ...drawn.map((entry) => `- ${named(entry)}, from ${citedRepositories(entry).join(", ")}`),
      "",
      `${PUBLICATION_STATEMENT} ${
        recordsConfirmation(body)
          ? 'The description records the maintainer\'s confirmation that each repository\'s owner team allows this, on its "Owner team confirmation" line.'
          : "The description does not record the maintainer's confirmation that each repository's owner team allows this. Decide whether to approve without it."
      }`,
    ]);
  }
  if (blocks.length === 0) return null;
  return [NOTICE_MARKER, ...blocks.flatMap((block, i) => (i === 0 ? block : ["", ...block])), ""].join("\n");
}

/**
 * Finds the reviewer notice comment on a pull request, reading every page of its comments.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} pr  The pull request's number.
 * @returns {{id: number, body: string}|null} The first comment whose body holds NOTICE_MARKER.
 * @throws {import("./github.mjs").GitHubError} When the comments cannot be read.
 */
export function findNoticeComment(github, pr) {
  for (let page = 1; ; page += 1) {
    const comments = github.json(`repos/{owner}/{repo}/issues/${pr}/comments?per_page=100&page=${page}`) ?? [];
    const found = comments.find((comment) => String(comment.body ?? "").includes(NOTICE_MARKER));
    if (found) return { id: found.id, body: found.body };
    if (comments.length < 100) return null;
  }
}

/**
 * Posts the notice, updates the existing one, or does nothing, so the pull request has at most one.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} pr
 * @param {string|null} notice  From buildNotice.
 * @returns {"posted"|"updated"|"unchanged"|"none"} What was done: "none" when no notice applies and
 *   the pull request has none.
 * @throws {import("./github.mjs").GitHubError} When a call fails.
 */
export function publishNotice(github, pr, notice) {
  const existing = findNoticeComment(github, pr);
  if (notice === null && existing === null) return "none";
  const body = notice ?? NO_NOTICE;
  if (existing === null) {
    github.json(`repos/{owner}/{repo}/issues/${pr}/comments`, { method: "POST", body: { body } });
    return "posted";
  }
  if (existing.body === body) return "unchanged";
  github.json(`repos/{owner}/{repo}/issues/comments/${existing.id}`, { method: "PATCH", body: { body } });
  return "updated";
}
```

File: scripts/catalog/commands/notice.mjs

```js
// notice: posts or updates the reviewer notice on a pull request (B51, B57). The
// catalog-reviewer-notice job runs it on every pull request, and again whenever the description is
// edited, passing the description in a file; with --print it shows the notice and posts nothing.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { buildNotice, publishNotice } from "../notice.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Post or update the reviewer notice on a pull request.";

/** What each outcome of publishNotice prints. */
const OUTCOMES = Object.freeze({
  posted: (pr) => `Posted the reviewer notice on pull request #${pr}.`,
  updated: (pr) => `Updated the reviewer notice on pull request #${pr}.`,
  unchanged: (pr) => `The reviewer notice on pull request #${pr} is already up to date.`,
  none: (pr) => `No reviewer notice applies to pull request #${pr}; nothing was posted.`,
});

/**
 * Compares the working tree with the base and posts the notice the change calls for.
 * @param {string[]} argv  Options: --base <ref> (required), the pull request's base commit; --pr
 *   <number>, the pull request (required unless --print); --body-file <file>, the pull request's
 *   description, read for the owner team's confirmation (without it, none is recorded); --print,
 *   which writes the notice to standard output and posts nothing.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK; the notice never fails a pull request.
 * @throws {UsageError} When an option is missing or not allowed.
 * @throws {import("../github.mjs").GitHubError} When GitHub cannot be read or written.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    base: { type: "string" },
    pr: { type: "string" },
    "body-file": { type: "string" },
    print: { type: "boolean", default: false },
  });
  if (values.base === undefined) throw new UsageError("--base <ref> is required: the pull request's base commit");
  if (!values.print && !/^[1-9]\d*$/.test(values.pr ?? "")) throw new UsageError("--pr <number> is required unless --print is given");
  let base;
  try {
    base = resolveCommit(values.base, io.cwd);
  } catch {
    throw new UsageError(`--base ${values.base} is not a commit in this repository`);
  }
  const body = values["body-file"] === undefined ? null : readFileSync(resolve(io.cwd, values["body-file"]), "utf8");
  const notice = buildNotice({ head: loadCatalog(workingTreeSource(io.cwd)), changes: changesBetween(base, null, io.cwd), body });
  if (values.print) {
    io.stdout(notice ?? "No reviewer notice applies.\n");
    return EXIT.OK;
  }
  const outcome = publishNotice(io.github, Number(values.pr), notice);
  io.stdout(`${OUTCOMES[outcome](values.pr)}\n`);
  return EXIT.OK;
}
```

- [ ] **Step 6: Pass the description to the notice job**

File: .github/workflows/catalog-check.yml

```yaml
# The catalog's pull request check (C13). catalog-validation, catalog-secret-scan and
# catalog-generated-text are required checks; with code-owner review a pull request cannot merge
# without them (B26). They run on every pull request, with no path filter, because a required
# check that does not run blocks the merge. catalog-reviewer-notice is not required: it posts the
# reviewer instructions for positive entries (B51) and the publication statement for entries drawn
# from a group repository (B57), and has nothing to fail on. It runs again when the description is
# edited, so the notice shows whether the description records the owner team's confirmation. The
# description is text a person wrote, so it reaches the script only through an environment variable.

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

  catalog-reviewer-notice:
    name: catalog-reviewer-notice
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      pull-requests: write
    env:
      GH_REPO: ${{ github.repository }}
      GH_TOKEN: ${{ github.token }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Post or update the reviewer notice
        env:
          PR_BODY: ${{ github.event.pull_request.body }}
        run: |
          printf '%s' "$PR_BODY" > "$RUNNER_TEMP/pull-request-body.md"
          node scripts/catalog.mjs notice --base "${{ github.event.pull_request.base.sha }}" --pr "${{ github.event.pull_request.number }}" --body-file "$RUNNER_TEMP/pull-request-body.md"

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

- [ ] **Step 7: Run the tests and see them pass**

Run: `node --test scripts/catalog/publication.test.mjs scripts/catalog/pr-description.test.mjs scripts/catalog/catalog-check-workflow.test.mjs scripts/catalog/notice.test.mjs scripts/catalog/commands/propose.test.mjs`
Expected: PASS, 36 tests.

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (329, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): state who can read imported entries and record the owner team's confirmation"
git push
```

### Task 45: The catalog-import skill

**Files:**
- Create: `.claude/skills/catalog-import/SKILL.md`
- Create: `.agents/skills/catalog-import/SKILL.md`
- Create: `.kiro/skills/catalog-import/SKILL.md`
- Modify: `scripts/catalog/skills.test.mjs`

**Interfaces:**

Consumes the `import-fetch` (Task 42), `import-compare` (Task 43), `similar` (Task 36), `new` (Task
19), `validate` (Tasks 6 and 14) and `propose` (Tasks 38 and 44) subcommands. Produces C12, the
repository import skill (ADR 0006). The maintainer names the repository and says in their own words
what to take; the skill fetches it, reads only the fetched folder, follows no link out of it and
never contacts Confluence, and splits what it finds into drafts as the maintainer decides (B52). A
repository, revision or set of paths that cannot be used, or a repository with nothing to take, is
reported and the import stops, while missing paths among others are reported and the rest used
(B53). What the catalog holds is referred to by id, with what the repository adds and an offer to
cite it as a further source (B54). A re-import compares with `import-compare`: unchanged content
needs nothing (B56), and changed content is a change to the entry that overwrites nothing the
maintainer has not chosen (B55). Before proposing, it asks the maintainer to confirm in their own
words that the owner team allows publication, and proposes with that confirmation (B57). It
discards the fetched folder at the end. The import commands run with Node.js, not through Docker
Compose, because the fetched folder must outlive each command and the clone uses the maintainer's
own Git access. The same file sits in the three skill folders, and the skill test now checks both
skills' copies with one loop.

```js
// No code interface. The skill is Markdown with name and description frontmatter.
// scripts/catalog/skills.test.mjs checks the copies of both skills agree and carry the required steps.
```

- [ ] **Step 1: Write the failing test**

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

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/skills.test.mjs`
Expected: FAIL, 9 of the 15 tests, each with `ENOENT` for `.claude/skills/catalog-import/SKILL.md`.
The six catalog-author tests pass.

- [ ] **Step 3: Write the skill**

Write the same text to all three files. Only the first is shown.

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
- Never put a credential, token, password or internal host name in a draft, a command line or a pull request.
- Never commit, push or open a pull request until the maintainer accepts a draft. If they abandon it, never push anything.

## Steps

### Fetch

1. Ask the maintainer to name the repository, as owner/name, a Git URL or a local path, optionally with a revision and the paths to focus on, and to say in their own words what to take, such as "any architecture or tooling information".
2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read and each named path that is missing.
   - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
   - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

### First import

4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page.

### Re-import

9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
11. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository to the revision `import-fetch` pinned.

### Propose

12. Run `node scripts/catalog.mjs validate` and fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations, and ask them to accept it, change it, or abandon it.
13. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
14. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt`, leaving out `--confirmation-file` only when they could not confirm. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

### Finish

15. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
```

Then copy it to the other two folders:

```
mkdir -p .agents/skills/catalog-import .kiro/skills/catalog-import
cp .claude/skills/catalog-import/SKILL.md .agents/skills/catalog-import/SKILL.md
cp .claude/skills/catalog-import/SKILL.md .kiro/skills/catalog-import/SKILL.md
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/skills.test.mjs`
Expected: PASS, 15 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (338, of which the five real-model tests are skipped), and the ontology
check passes, including the three new skill files.

Run: `CATALOG_MODEL_DIR=.cache/model CATALOG_INDEX=dist/semantic-index.json npm test`
Expected: every test passes, none skipped.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the catalog-import skill"
git push
```

## End of increment 6

When Task 45 is pushed and CI is green on the branch:

1. Check that the build pull request from `feature/shared-architecture-catalog/dev-build` is still
   open as a draft. The `catalog-reviewer-notice` job now reads its description, and still posts
   only the positive-entry instructions, because the seed entry cites no `GroupRepository`. No
   required check changes, so there is no owner action in this increment.
2. Post the increment handoff on issue #1 with
   `node scripts/feature.mjs handoff --feature 1 --body-file <file>`, saying: increment 6 is done
   (B52, B53, B54, B55, B56, B57); once this work is merged, a maintainer asks their agentic tool to
   import from a group repository they can read, saying what to take, and the `catalog-import`
   skill fetches it with `import-fetch`, drafts entries as they direct, links what the catalog holds,
   compares cited content with `import-compare` on a re-import, and opens the pull request with the
   owner team's confirmation recorded; the import commands run with Node.js on the maintainer's own
   machine, not through Docker Compose; Q9 is for the maintainers to judge in the user phase's
   acceptance walkthroughs; and the next increment is [07 — Refinements](07-refinements.md).
3. Stop. Pencils down.
