# 02 — Rules against the base and between entries (Tasks 14–20)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B5, B6, B8, B10, B20, B25, B37 and B45, and respects Q1 and Q7. It depends
on increment 1. When it is done the `catalog-validation` check compares each pull request with its
base: vocabulary values and guidance domains still in use cannot be removed, ids stay unique and
unchanged, every link between entries and every domain an entry names resolves, and a template copy
with its guidance text left in place fails. Maintainers can start an entry from a template with the
`new` subcommand. Nothing new is published: the index from increment 1 is unchanged.

Every code block that holds a whole file is introduced by a `File:` line naming its path. Write
the file with exactly that content. When a task shows a file that already exists, replace the whole
file.

### Task 14: Validate against the pull request's base

**Files:**
- Create: `scripts/catalog/changes.mjs`
- Modify: `scripts/catalog/git.mjs`
- Modify: `scripts/catalog/commands/validate.mjs`
- Modify: `.github/workflows/catalog-check.yml`
- Test: `scripts/catalog/changes.test.mjs`
- Test: `scripts/catalog/catalog-check-workflow.test.mjs`

**Interfaces:**

Consumes `git` and `resolveCommit` (Task 3), `gitSource` and `workingTreeSource` (Task 3) and the
validate subcommand (Task 6). Produces the changes between a base and a head that the base rules
in Tasks 15 to 18 and increment 7 read, and `validate --base <ref>`.

```js
// scripts/catalog/git.mjs (changed: git() takes an env option)
/**
 * Runs git and returns its standard output.
 * @param {string[]} args  Arguments after "git".
 * @param {{cwd?: string, input?: string, env?: Record<string, string|undefined>}} [options]
 *   Working directory, standard input and the environment git runs with (defaults to the process's).
 * @returns {string} Standard output, unchanged.
 * @throws {GitError} When git exits non-zero.
 */
export function git(args, options) {}

// scripts/catalog/changes.mjs
/**
 * Reads `git diff --name-status -M` output.
 * @param {string} output
 * @returns {import("./types.mjs").Change[]} One change per line, in the order given.
 */
export function parseNameStatus(output) {}
/**
 * Lists the changed paths under catalog/ between a base commit and a head.
 * @param {string} base  A commit.
 * @param {string|null} head  A commit, or null for the working tree, including untracked files.
 * @param {string} cwd  Repository folder.
 * @returns {import("./types.mjs").Change[]} Sorted by path. Renames are detected.
 * @throws {import("./git.mjs").GitError} When a commit does not exist.
 */
export function changesBetween(base, head, cwd) {}

// scripts/catalog/commands/validate.mjs (changed)
/**
 * Options: --only rules; --format text|github; --base <ref>, which loads the catalog at that
 * commit as the base and the changes from it to the working tree.
 * @returns {Promise<number>} EXIT.OK, EXIT.FAILED when any rule fails, EXIT.ERROR on bad usage.
 */
export async function run(argv, io) {}
```

- [ ] **Step 1: Write the failing test**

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
  assert.equal(await main(["validate", "--base", "main"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("validate --base with a ref that names no commit is a usage error", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--base", "no-such-branch"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--base no-such-branch is not a commit in this repository/);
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

Run: `node --test scripts/catalog/changes.test.mjs scripts/catalog/catalog-check-workflow.test.mjs`
Expected: FAIL, with `Cannot find module` for `./changes.mjs`, and the Q1 workflow test failing
because the validation step has no `--base`.

- [ ] **Step 3: Let git run with its own environment**

File: scripts/catalog/git.mjs

```js
// Runs git for the toolkit. Every git call goes through here so failures read the same way.

import { execFileSync } from "node:child_process";

/** A git command that failed. */
export class GitError extends Error {
  /** @param {string} message  The command and git's own explanation. */
  constructor(message) {
    super(message);
    this.name = "GitError";
  }
}

/**
 * Runs git and returns its standard output.
 * @param {string[]} args  Arguments after "git".
 * @param {{cwd?: string, input?: string, env?: Record<string, string|undefined>}} [options]
 *   Working directory, standard input, and the environment git runs with (defaults to the
 *   process's own).
 * @returns {string} Standard output, unchanged.
 * @throws {GitError} When git exits non-zero.
 */
export function git(args, { cwd, input, env } = {}) {
  try {
    return execFileSync("git", args, {
      cwd,
      input,
      env,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (error) {
    throw new GitError(`git ${args.join(" ")} failed: ${String(error.stderr ?? error.message).trim()}`);
  }
}

/**
 * Resolves a ref to a full commit.
 * @param {string} ref   A branch, tag, commit or expression such as HEAD.
 * @param {string} cwd   Repository folder.
 * @returns {string} The 40-character commit.
 * @throws {GitError} When the ref names no commit.
 */
export function resolveCommit(ref, cwd) {
  return git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { cwd }).trim();
}

/**
 * Says whether a file exists at a revision.
 * @param {string} revision  A commit.
 * @param {string} path      Repository-relative path.
 * @param {string} cwd       Repository folder.
 * @returns {boolean}
 */
export function pathExistsAt(revision, path, cwd) {
  try {
    git(["cat-file", "-e", `${revision}:${path}`], { cwd });
    return true;
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Write the changes module**

File: scripts/catalog/changes.mjs

```js
// The changed paths under catalog/ between a pull request's base and its head, with renames
// detected, for the rules that compare with what is already approved (B6, B8, B9, B45).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "./git.mjs";
import { CATALOG_DIR } from "./paths.mjs";

/**
 * Reads `git diff --name-status -M` output.
 * @param {string} output  Lines of status, tab, path (and, for a rename, tab, new path).
 * @returns {import("./types.mjs").Change[]} One change per line, in the order given. Copies are
 *   read as additions; any other status letter is read as a modification.
 */
export function parseNameStatus(output) {
  const changes = [];
  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const [code, first, second] = line.split("\t");
    const letter = code[0];
    if (letter === "R") changes.push({ status: "R", path: second, oldPath: first });
    else if (letter === "C") changes.push({ status: "A", path: second, oldPath: null });
    else if (letter === "A" || letter === "D") changes.push({ status: letter, path: first, oldPath: null });
    else changes.push({ status: "M", path: first, oldPath: null });
  }
  return changes;
}

/**
 * Lists the changed paths under catalog/ between a base commit and a head.
 * For the working tree, the head's catalog/ is staged into a temporary index, so untracked files
 * count and renames are detected, without touching the repository's own index.
 * @param {string} base  A commit.
 * @param {string|null} head  A commit, or null for the working tree.
 * @param {string} cwd  Repository folder.
 * @returns {import("./types.mjs").Change[]} Sorted by path.
 * @throws {import("./git.mjs").GitError} When a commit does not exist.
 */
export function changesBetween(base, head, cwd) {
  let output;
  if (head) {
    output = git(["diff", "--name-status", "-M", base, head, "--", `${CATALOG_DIR}/`], { cwd });
  } else {
    const folder = mkdtempSync(join(tmpdir(), "catalog-index-"));
    const env = { ...process.env, GIT_INDEX_FILE: join(folder, "index") };
    try {
      git(["read-tree", base], { cwd, env });
      git(["add", "--all", "--", `${CATALOG_DIR}/`], { cwd, env });
      output = git(["diff", "--cached", "--name-status", "-M", base, "--", `${CATALOG_DIR}/`], { cwd, env });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
  return parseNameStatus(output).sort((a, b) => a.path.localeCompare(b.path));
}
```

- [ ] **Step 5: Give validate a base**

File: scripts/catalog/commands/validate.mjs

```js
// validate: checks the catalog in the working tree against every validation rule (C3, C5).
// With --base, the rules that compare with what is already approved use the catalog at that commit.

import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";

/** One line for the help text. */
export const summary = "Check the catalog against every validation rule.";

const ONLY = ["rules"];
const FORMATS = ["text", "github"];

/**
 * Loads the base catalog and the changes from it to the working tree.
 * @param {string} ref  The base, as a branch, tag or commit.
 * @param {string} cwd  Repository folder.
 * @returns {{base: import("../types.mjs").Catalog, changes: import("../types.mjs").Change[]}}
 * @throws {UsageError} When the ref names no commit.
 */
function loadBase(ref, cwd) {
  let revision;
  try {
    revision = resolveCommit(ref, cwd);
  } catch {
    throw new UsageError(`--base ${ref} is not a commit in this repository`);
  }
  return { base: loadCatalog(gitSource(revision, cwd)), changes: changesBetween(revision, null, cwd) };
}

/**
 * Runs the validation rules over the working tree's catalog.
 * @param {string[]} argv  Options: --only rules; --format text|github; --base <ref>.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when no rule fails, EXIT.FAILED when any does.
 * @throws {UsageError} When an option value is not allowed.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    only: { type: "string", default: "rules" },
    format: { type: "string", default: "text" },
    base: { type: "string" },
  });
  if (!ONLY.includes(values.only)) throw new UsageError(`--only must be one of ${ONLY.join(", ")}`);
  if (!FORMATS.includes(values.format)) throw new UsageError(`--format must be one of ${FORMATS.join(", ")}`);
  const { base, changes } = values.base === undefined ? { base: null, changes: [] } : loadBase(values.base, io.cwd);
  const head = loadCatalog(workingTreeSource(io.cwd));
  const result = validateCatalog({ head, base, changes });
  io.stdout(formatFindings("Validation rules", result, values.format));
  return result.errors.length > 0 ? EXIT.FAILED : EXIT.OK;
}
```

- [ ] **Step 6: Validate pull requests against their base**

File: .github/workflows/catalog-check.yml

```yaml
# The catalog's pull request check (C13). catalog-validation and catalog-secret-scan are required
# checks; with code-owner review a pull request cannot merge without them (B26). They run on every
# pull request, with no path filter, because a required check that does not run blocks the merge.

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

Run: `node --test scripts/catalog/changes.test.mjs scripts/catalog/catalog-check-workflow.test.mjs`
Expected: PASS, 12 tests.

Run: `node scripts/catalog.mjs validate --base origin/main`
Expected: `Validation rules: 0 errors, 0 warnings`, exit code 0.

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): validate a pull request against its base"
git push
```

### Task 15: Vocabulary changes

**Files:**
- Create: `scripts/catalog/rules/vocabulary.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Test: `scripts/catalog/rules/vocabulary.test.mjs`

**Interfaces:**

Consumes the rule shape (Task 4), the base catalog (Task 14) and the controlled-values rule
(Task 5), which already validates every tag against the vocabulary at head (B5). Produces the
B6 rule.

```js
// scripts/catalog/rules/vocabulary.mjs
/**
 * B6: a dimension and value removed from the ApplicabilityVocabulary since the base, while an
 * entry at head still uses it, fails at the vocabulary file and names each entry using it.
 * Without a base it finds nothing.
 */
export const vocabularyRule = { id: "vocabulary", check(context) {} };
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/rules/vocabulary.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const VOCABULARY = "catalog/applicability-vocabulary.yml";

function tagged(id, dimension, value) {
  return entryMarkdown(
    { id, kind: "TechnologyChoice", title: id, strength: "Preferred", domains: ["integration"], applicability: [{ dimension, value }] },
    POSITIVE_SECTIONS,
  );
}

function vocabulary(dimensions) {
  const lines = ["dimensions:"];
  for (const [name, values] of Object.entries(dimensions)) {
    lines.push(`  ${name}:`, "    values:", ...values.map((value) => `      - ${value}`));
  }
  return `${lines.join("\n")}\n`;
}

test("B5: a value added to the vocabulary and an entry using it in the same pull request pass together", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [VOCABULARY]: vocabulary({ "workload-type": ["online", "batch"], "data-classification": ["restricted"] }),
    "catalog/technologies/vault.md": tagged("vault", "data-classification", "restricted"),
  });
  assert.deepEqual(validateCatalog({ head, base }).errors, []);
});

test("B6: removing a value still in use fails at the vocabulary file and names each entry using it", () => {
  const files = {
    ...minimalCatalogFiles(),
    "catalog/technologies/batch-runner.md": tagged("batch-runner", "workload-type", "batch"),
    "catalog/technologies/scheduler.md": tagged("scheduler", "workload-type", "batch"),
  };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [VOCABULARY]: vocabulary({ "workload-type": ["online"] }) });
  const errors = validateCatalog({ head, base }).errors.filter((f) => f.file === VOCABULARY);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].item, "workload-type: batch");
  assert.match(errors[0].message, /catalog\/technologies\/batch-runner\.md, catalog\/technologies\/scheduler\.md/);
});

test("B6: removing a whole dimension still in use fails the same way", () => {
  const files = { ...minimalCatalogFiles(), "catalog/technologies/batch-runner.md": tagged("batch-runner", "workload-type", "batch") };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [VOCABULARY]: vocabulary({ region: ["eu"] }) });
  const errors = validateCatalog({ head, base }).errors.filter((f) => f.file === VOCABULARY);
  assert.deepEqual(errors.map((f) => f.item), ["workload-type: batch"]);
});

test("B6: removing a value that no entry uses passes", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [VOCABULARY]: vocabulary({ "workload-type": ["online"] }) });
  assert.deepEqual(validateCatalog({ head, base }).errors, []);
});

test("without a base the rule finds nothing", () => {
  const head = catalogFrom({ ...minimalCatalogFiles(), [VOCABULARY]: vocabulary({ "workload-type": ["online"] }) });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/rules/vocabulary.test.mjs`
Expected: FAIL: the three B6 tests find no error at the vocabulary file.

- [ ] **Step 3: Write the rule and register it**

File: scripts/catalog/rules/vocabulary.mjs

```js
// Vocabulary changes (B5, B6). Every tag is checked against the vocabulary at head by the
// controlled-values rule, so a value added in the same pull request as the entry using it passes
// (B5). This rule catches a value removed while an entry at head still uses it (B6).

import { finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";
import { FILES } from "../paths.mjs";

const RULE = "vocabulary";

/**
 * @param {{dimensions?: unknown}|null} vocabulary
 * @returns {Set<string>} Every allowed pair, written "dimension: value".
 */
function pairsOf(vocabulary) {
  const pairs = new Set();
  const dimensions = vocabulary?.dimensions;
  if (dimensions === null || typeof dimensions !== "object" || Array.isArray(dimensions)) return pairs;
  for (const [name, definition] of Object.entries(dimensions)) {
    for (const value of Array.isArray(definition?.values) ? definition.values : []) pairs.add(`${name}: ${value}`);
  }
  return pairs;
}

/** B6: a vocabulary value removed while still in use fails, naming each entry using it. */
export const vocabularyRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head, base }) {
    if (!base) return [];
    const before = pairsOf(base.vocabulary);
    const after = pairsOf(head.vocabulary);
    const findings = [];
    for (const pair of [...before].filter((item) => !after.has(item)).sort()) {
      const users = readableEntries(head)
        .filter((entry) => {
          const tags = entry.doc.frontmatter.applicability;
          return Array.isArray(tags) && tags.some((tag) => tag && `${tag.dimension}: ${tag.value}` === pair);
        })
        .map((entry) => entry.path);
      if (users.length > 0) {
        findings.push(
          finding(
            RULE,
            FILES.vocabulary,
            pair,
            `this value was removed from the ApplicabilityVocabulary but is still used by ${users.join(", ")}; keep the value, or change those entries in the same pull request`,
          ),
        );
      }
    }
    return findings;
  },
};
```

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { controlledValuesRule } from "./controlled-values.mjs";
import { identityRule } from "./identity.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [identityRule, requiredContentRule, controlledValuesRule, vocabularyRule];
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/rules/vocabulary.test.mjs`
Expected: PASS, 5 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): reject removing a vocabulary value that is still in use"
git push
```

### Task 16: Ids unique and stable

**Files:**
- Create: `scripts/catalog/rules/ids.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Test: `scripts/catalog/rules/ids.test.mjs`

**Interfaces:**

Consumes the rule shape (Task 4), `classifyPath` (Task 3) and the changes (Task 14). Produces the
B8 rule.

```js
// scripts/catalog/rules/ids.mjs
/**
 * B8: an id used by two entries of either kind fails on the later file and names the other; a
 * renamed approved entry (a rename whose old path is an entry at the base) fails and names the old
 * and new ids.
 */
export const idsRule = { id: "ids", check(context) {} };
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/rules/ids.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { validateCatalog } from "../validate.mjs";
import {
  captureIo,
  catalogFrom,
  entryMarkdown,
  gitRepoWith,
  minimalCatalogFiles,
  POSITIVE_SECTIONS,
  writeFiles,
} from "../test-support.mjs";

const ESB = "catalog/technologies/legacy-esb.md";
const OLD_ESB = "catalog/technologies/old-esb.md";

function renamedEsb() {
  return minimalCatalogFiles()[ESB].replace("id: legacy-esb", "id: old-esb");
}

test("B8: an id already used by an entry of the other kind fails and names both files", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/legacy-esb.md": entryMarkdown(
      { id: "legacy-esb", kind: "ArchitecturePattern", title: "Hub and spoke", strength: "Permitted", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  const errors = validateCatalog({ head }).errors.filter((f) => f.rule === "ids");
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, ESB);
  assert.match(errors[0].message, /already used by catalog\/patterns\/legacy-esb\.md/);
});

test("B8: changing the id of an approved entry fails and names the old and new ids", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [ESB]: null, [OLD_ESB]: renamedEsb() });
  const changes = [{ status: "R", path: OLD_ESB, oldPath: ESB }];
  const errors = validateCatalog({ head, base, changes }).errors;
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, OLD_ESB);
  assert.match(errors[0].message, /cannot change: "legacy-esb" became "old-esb"/);
});

test("B8: a rename found by Git in a pull request fails validate --base", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { [ESB]: null, [OLD_ESB]: renamedEsb() });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--base", "main"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /old-esb\.md {2}id: the id of an approved entry cannot change/);
});

test("a new entry with a new id passes", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const path = "catalog/patterns/bulkhead.md";
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [path]: entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  assert.deepEqual(validateCatalog({ head, base, changes: [{ status: "A", path, oldPath: null }] }).errors, []);
});

test("renaming a file that was never approved passes", () => {
  const files = { ...minimalCatalogFiles(), [ESB]: null };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [OLD_ESB]: renamedEsb() });
  const changes = [{ status: "R", path: OLD_ESB, oldPath: ESB }];
  assert.deepEqual(validateCatalog({ head, base, changes }).errors, []);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/rules/ids.test.mjs`
Expected: FAIL: the first three tests find no ids error.

- [ ] **Step 3: Write the rule and register it**

File: scripts/catalog/rules/ids.mjs

```js
// Ids unique and stable (B8): an id is unique across both kinds and never changes once merged.

import { finding } from "../findings.mjs";
import { classifyPath } from "../paths.mjs";

const RULE = "ids";

/** B8: unique ids across both kinds, and no renamed approved entry. */
export const idsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head, base, changes }) {
    const findings = [];
    /** @type {Map<string, import("../types.mjs").EntryFile[]>} */
    const byId = new Map();
    for (const entry of head.entries) byId.set(entry.id, [...(byId.get(entry.id) ?? []), entry]);
    for (const [id, entries] of byId) {
      for (const later of entries.slice(1)) {
        findings.push(
          finding(RULE, later.path, "id", `id "${id}" is already used by ${entries[0].path}; an id must be unique across patterns and technologies`),
        );
      }
    }
    if (!base) return findings;
    const approved = new Set(base.entries.map((entry) => entry.path));
    for (const change of changes) {
      if (change.status !== "R" || !approved.has(change.oldPath)) continue;
      const before = classifyPath(change.oldPath);
      const after = classifyPath(change.path);
      const newId = after.type === "entry" ? after.id : change.path;
      if (after.type === "entry" && after.id === before.id) continue;
      findings.push(
        finding(
          RULE,
          change.path,
          "id",
          `the id of an approved entry cannot change: "${before.id}" became "${newId}" (renamed from ${change.oldPath}); keep the original file name and id`,
        ),
      );
    }
    return findings;
  },
};
```

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { controlledValuesRule } from "./controlled-values.mjs";
import { identityRule } from "./identity.mjs";
import { idsRule } from "./ids.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [identityRule, requiredContentRule, controlledValuesRule, vocabularyRule, idsRule];
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/rules/ids.test.mjs`
Expected: PASS, 5 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): keep entry ids unique and unchanged"
git push
```

### Task 17: References between entries resolve

**Files:**
- Create: `scripts/catalog/rules/references.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Test: `scripts/catalog/rules/references.test.mjs`

**Interfaces:**

Consumes the rule shape (Task 4), `LINK_SECTIONS`, `entryMap` and `domainMap` (Task 3) and
`parseLink` (Task 2). Produces the B10 rule, including the unknown-domain half of B45. Because a
link must point at the entry's real file, every link between entries also opens in the GitHub web
view (Q7).

```js
// scripts/catalog/rules/references.mjs
/**
 * B10: every item of a link section is a Markdown link to an existing entry's file; Included
 * technology choices name a TechnologyChoice and Related patterns an ArchitecturePattern; those
 * two sections appear only on an ArchitecturePattern; every id in domains names an existing
 * GuidanceDomain. Each finding names the entry and the missing or wrong id.
 */
export const referencesRule = { id: "references", check(context) {} };
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/rules/references.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const BULKHEAD = "catalog/patterns/bulkhead.md";
const STREAMING = "catalog/technologies/event-streaming.md";

function pattern(sections, frontmatter = {}) {
  return entryMarkdown(
    { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], ...frontmatter },
    { ...POSITIVE_SECTIONS, ...sections },
  );
}

function technology(sections, frontmatter = {}) {
  return entryMarkdown(
    { id: "event-streaming", kind: "TechnologyChoice", title: "Event streaming", strength: "Preferred", domains: ["integration"], ...frontmatter },
    { ...POSITIVE_SECTIONS, ...sections },
  );
}

function referenceErrors(files) {
  return validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), ...files }) }).errors.filter((f) => f.rule === "references");
}

test("B10: links between existing entries of the right kinds pass", () => {
  const errors = referenceErrors({
    [BULKHEAD]: pattern({
      "Included technology choices": "- [Event streaming](../technologies/event-streaming.md)",
      "Related patterns": "- [Circuit breaker](circuit-breaker.md) — protects each compartment's calls",
    }),
    [STREAMING]: technology({ "Alternative to": "- [Legacy ESB](legacy-esb.md)" }),
  });
  assert.deepEqual(errors, []);
});

test("B10: an included technology choice that does not exist fails and names the entry and the missing id", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Included technology choices": "- [Kafka](../technologies/kafka.md)" }) });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, BULKHEAD);
  assert.equal(errors[0].item, "Included technology choices");
  assert.match(errors[0].message, /"kafka"/);
});

test("B10: a related pattern and an alternative that do not exist each fail", () => {
  const errors = referenceErrors({
    [BULKHEAD]: pattern({ "Related patterns": "- [Retry](retry-with-backoff.md)", "Alternative to": "- [Old pool](../technologies/old-pool.md)" }),
  });
  assert.deepEqual(errors.map((f) => f.item).sort(), ["Alternative to", "Related patterns"]);
  assert.match(errors.map((f) => f.message).join("\n"), /"retry-with-backoff"[\s\S]*"old-pool"|"old-pool"[\s\S]*"retry-with-backoff"/);
});

test("B10: an included technology choice that is a pattern fails", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Included technology choices": "- [Circuit breaker](circuit-breaker.md)" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /must link to a TechnologyChoice; "circuit-breaker" is an ArchitecturePattern/);
});

test("B10: a link that names an entry but points at the wrong file fails, so every link opens on GitHub", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Related patterns": "- [Circuit breaker](../technologies/circuit-breaker.md)" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /link to circuit-breaker\.md/);
});

test("B10: a link section item that is not a link fails", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({ "Related patterns": "- Circuit breaker" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /each item in Related patterns must be a link to another entry's file/);
});

test("Included technology choices and Related patterns are for patterns only", () => {
  const errors = referenceErrors({
    [STREAMING]: technology({ "Related patterns": "- [Circuit breaker](../patterns/circuit-breaker.md)" }),
  });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].item, "Related patterns");
  assert.match(errors[0].message, /only an ArchitecturePattern/);
});

test("an entry cannot be an alternative to itself", () => {
  const errors = referenceErrors({ [STREAMING]: technology({ "Alternative to": "- [Event streaming](event-streaming.md)" }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /itself/);
});

test("B10, B45: a GuidanceDomain that does not exist fails and names the entry and the domain", () => {
  const errors = referenceErrors({ [BULKHEAD]: pattern({}, { domains: ["integration", "payments"] }) });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, BULKHEAD);
  assert.equal(errors[0].item, "domains");
  assert.match(errors[0].message, /"payments"[\s\S]*catalog\/domains\/payments\.md/);
});

test("B20: a SaasApplication technology choice that no pattern includes passes", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/status-page.md": entryMarkdown(
      { id: "status-page", kind: "TechnologyChoice", title: "Hosted status page", strength: "Permitted", category: "SaasApplication", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  assert.deepEqual(validateCatalog({ head }).errors, []);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/rules/references.test.mjs`
Expected: FAIL: every test that expects a references error finds none.

- [ ] **Step 3: Write the rule and register it**

File: scripts/catalog/rules/references.mjs

```js
// References between entries resolve (B10): link sections hold links to existing entries of the
// right kind, and every GuidanceDomain an entry names exists (B45). A link must point at the
// entry's real file, relative to the linking entry, so it also opens in the GitHub web view (Q7).

import { basename, posix } from "node:path";
import { describeValue, finding } from "../findings.mjs";
import { findSection, parseLink } from "../markdown.mjs";
import { domainMap, entryMap, LINK_SECTIONS, readableEntries } from "../model.mjs";
import { domainPath } from "../paths.mjs";

const RULE = "references";

/** The kind each link section must name; null means either kind. */
const EXPECTED_KIND = Object.freeze({ includedChoices: "TechnologyChoice", relatedPatterns: "ArchitecturePattern", alternativeTo: null });

/** Link sections only an ArchitecturePattern has. */
const PATTERN_ONLY = Object.freeze(["includedChoices", "relatedPatterns"]);

/**
 * @param {string} kind
 * @returns {string} The kind with its article, for messages.
 */
function aKind(kind) {
  return kind === "ArchitecturePattern" ? "an ArchitecturePattern" : "a TechnologyChoice";
}

/**
 * Checks one link section of one entry.
 * @param {import("../types.mjs").EntryFile} entry
 * @param {string} key      Key of LINK_SECTIONS.
 * @param {import("../types.mjs").Section} section
 * @param {Map<string, import("../types.mjs").EntryFile>} entries
 * @param {(item: string, message: string) => void} add
 * @returns {void}
 */
function checkLinkSection(entry, key, section, entries, add) {
  const heading = section.heading;
  if (entry.kind === "TechnologyChoice" && PATTERN_ONLY.includes(key)) {
    add(heading, `only an ArchitecturePattern has a ${heading} section; a TechnologyChoice links to other entries only under Alternative to`);
    return;
  }
  const folder = posix.dirname(entry.path);
  for (const item of section.items) {
    const link = parseLink(item);
    if (!link) {
      add(heading, `each item in ${heading} must be a link to another entry's file, such as [Legacy ESB](../technologies/legacy-esb.md); found "${item}"`);
      continue;
    }
    const id = basename(link.target).replace(/\.md$/, "");
    const target = entries.get(id);
    if (!target) {
      add(heading, `links to "${id}", but no entry has that id; link to an entry in catalog/patterns/ or catalog/technologies/`);
      continue;
    }
    if (target.id === entry.id) {
      add(heading, "an entry cannot link to itself");
      continue;
    }
    const wanted = EXPECTED_KIND[key];
    if (wanted && target.kind !== wanted) {
      add(heading, `${heading} must link to ${aKind(wanted)}; "${id}" is ${aKind(target.kind)}`);
      continue;
    }
    const resolved = posix.normalize(posix.join(folder, link.target));
    if (resolved !== target.path) {
      add(heading, `the link to "${id}" points to ${resolved}, which is not its file; link to ${posix.relative(folder, target.path)}`);
    }
  }
}

/** B10: links and domains resolve at head. */
export const referencesRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    const entries = entryMap(head);
    const domains = domainMap(head);
    const known = [...domains.keys()].sort().join(", ") || "none yet";
    for (const entry of readableEntries(head)) {
      const add = (item, message) => findings.push(finding(RULE, entry.path, item, message));
      const named = entry.doc.frontmatter.domains;
      for (const id of Array.isArray(named) ? named : []) {
        if (typeof id !== "string") {
          add("domains", `each GuidanceDomain is named by its id; found ${describeValue(id)}`);
        } else if (!domains.has(id)) {
          add("domains", `names GuidanceDomain "${id}", but there is no ${domainPath(id)}; expected one of ${known}`);
        }
      }
      for (const [key, heading] of Object.entries(LINK_SECTIONS)) {
        const section = findSection(entry.doc, heading);
        if (section) checkLinkSection(entry, key, section, entries, add);
      }
    }
    return findings;
  },
};
```

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { controlledValuesRule } from "./controlled-values.mjs";
import { identityRule } from "./identity.mjs";
import { idsRule } from "./ids.mjs";
import { referencesRule } from "./references.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [identityRule, requiredContentRule, controlledValuesRule, vocabularyRule, idsRule, referencesRule];
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/rules/references.test.mjs`
Expected: PASS, 10 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): check that links between entries and domains resolve"
git push
```

### Task 18: Guidance domains

**Files:**
- Create: `scripts/catalog/rules/domains.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Test: `scripts/catalog/rules/domains.test.mjs`

**Interfaces:**

Consumes the rule shape (Task 4), the base catalog (Task 14) and `readableDomains` (Task 3).
Produces the rest of B45; Task 17 already fails an entry that names a domain the catalog does not
list. Increment 7 adds the stale-authority warning (B44) to this rule's file.

```js
// scripts/catalog/rules/domains.mjs
/**
 * B45: a GuidanceDomain needs a name and a description; an authority needs a contact route;
 * lastConfirmed, when present, is a YYYY-MM-DD date; a domain removed since the base while an entry
 * at head still names it fails, naming the domain and each entry. No authority is valid.
 */
export const domainsRule = { id: "domains", check(context) {} };
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/rules/domains.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, domainMarkdown, minimalCatalogFiles } from "../test-support.mjs";

const PAYMENTS = "catalog/domains/payments.md";
const INTEGRATION = "catalog/domains/integration.md";

function domainErrors(frontmatter) {
  const head = catalogFrom({ ...minimalCatalogFiles(), [PAYMENTS]: domainMarkdown({ id: "payments", ...frontmatter }) });
  return validateCatalog({ head }).errors.filter((f) => f.rule === "domains");
}

test("B45: a domain with no authority yet passes", () => {
  assert.deepEqual(domainErrors({ name: "Payments", description: "Taking and refunding payments." }), []);
});

test("B45: a domain with an authority, a contact route and a confirmation date passes", () => {
  const errors = domainErrors({
    name: "Payments",
    description: "Taking and refunding payments.",
    authority: "Payments design authority",
    contactRoute: "#payments-design-authority on Slack",
    lastConfirmed: "2026-11-30",
  });
  assert.deepEqual(errors, []);
});

test("B45: an authority with no contact route fails and names the file, the domain and what is wrong", () => {
  const errors = domainErrors({ name: "Payments", description: "Taking and refunding payments.", authority: "Payments design authority" });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, PAYMENTS);
  assert.equal(errors[0].item, "contactRoute");
  assert.match(errors[0].message, /names an authority, "Payments design authority", so it needs a contactRoute/);
});

test("B45: a domain needs a name and a description", () => {
  const errors = domainErrors({ description: "   " });
  assert.deepEqual(errors.map((f) => f.item), ["description", "name"]);
});

test("lastConfirmed must be a real date written YYYY-MM-DD", () => {
  const base = { name: "Payments", description: "Taking and refunding payments." };
  assert.deepEqual(domainErrors({ ...base, lastConfirmed: "2026-02-30" }).map((f) => f.item), ["lastConfirmed"]);
  assert.deepEqual(domainErrors({ ...base, lastConfirmed: "30/11/2026" }).map((f) => f.item), ["lastConfirmed"]);
});

test("B45: removing a domain that an entry still names fails and names the domain and each entry", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [INTEGRATION]: null });
  const errors = validateCatalog({ head, base }).errors.filter((f) => f.rule === "domains");
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, INTEGRATION);
  assert.match(errors[0].message, /"integration" was removed[\s\S]*catalog\/patterns\/circuit-breaker\.md, catalog\/technologies\/legacy-esb\.md/);
});

test("removing a domain that no entry names passes", () => {
  const files = { ...minimalCatalogFiles(), [PAYMENTS]: domainMarkdown({ id: "payments", name: "Payments", description: "Payments." }) };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [PAYMENTS]: null });
  assert.deepEqual(validateCatalog({ head, base }).errors, []);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/rules/domains.test.mjs`
Expected: FAIL: every test that expects a domains error finds none.

- [ ] **Step 3: Write the rule and register it**

File: scripts/catalog/rules/domains.mjs

```js
// Guidance domains (B45): each GuidanceDomain is well formed, may have no authority yet, and
// cannot be removed while an entry still names it. An entry naming a domain that does not exist
// is the references rule's finding (B10).

import { describeValue, finding } from "../findings.mjs";
import { readableDomains, readableEntries } from "../model.mjs";

const RULE = "domains";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {unknown} value
 * @returns {boolean} Whether the value is non-blank text.
 */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether a field was given at all.
 */
function isGiven(value) {
  return value !== undefined && value !== null && value !== "";
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether the value is a real calendar date written YYYY-MM-DD.
 */
function isDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** B45: domains are well formed, and one in use cannot be removed. */
export const domainsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head, base }) {
    const findings = [];
    for (const domain of readableDomains(head)) {
      const { name, description, authority, contactRoute, lastConfirmed } = domain.doc.frontmatter;
      const add = (item, message) => findings.push(finding(RULE, domain.path, item, message));
      if (!isText(name)) add("name", `every GuidanceDomain needs a name: a short display name in the name field; found ${describeValue(name)}`);
      if (!isText(description)) {
        add("description", `every GuidanceDomain needs a description: a sentence saying which questions it covers; found ${describeValue(description)}`);
      }
      if (isGiven(authority) && !isText(authority)) add("authority", `expected the authority's name as text; found ${describeValue(authority)}`);
      if (isGiven(contactRoute) && !isText(contactRoute)) add("contactRoute", `expected how to reach the authority, as text; found ${describeValue(contactRoute)}`);
      if (isText(authority) && !isGiven(contactRoute)) {
        add(
          "contactRoute",
          `GuidanceDomain "${domain.id}" names an authority, "${authority}", so it needs a contactRoute saying how to reach them; or remove the authority until one is confirmed`,
        );
      }
      if (isGiven(lastConfirmed) && !isDate(lastConfirmed)) {
        add("lastConfirmed", `expected the date the authority was last confirmed, written YYYY-MM-DD; found ${describeValue(lastConfirmed)}`);
      }
    }
    if (!base) return findings;
    const current = new Set(head.domains.map((domain) => domain.id));
    for (const removed of base.domains.filter((domain) => !current.has(domain.id))) {
      const users = readableEntries(head)
        .filter((entry) => Array.isArray(entry.doc.frontmatter.domains) && entry.doc.frontmatter.domains.includes(removed.id))
        .map((entry) => entry.path);
      if (users.length > 0) {
        findings.push(
          finding(
            RULE,
            removed.path,
            "id",
            `GuidanceDomain "${removed.id}" was removed but is still named by ${users.join(", ")}; keep the domain, or move those entries to another domain in the same pull request`,
          ),
        );
      }
    }
    return findings;
  },
};
```

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { controlledValuesRule } from "./controlled-values.mjs";
import { domainsRule } from "./domains.mjs";
import { identityRule } from "./identity.mjs";
import { idsRule } from "./ids.mjs";
import { referencesRule } from "./references.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [identityRule, requiredContentRule, controlledValuesRule, vocabularyRule, idsRule, referencesRule, domainsRule];
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/rules/domains.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): validate guidance domains"
git push
```

### Task 19: Templates, leftover guidance and the new subcommand

**Files:**
- Create: `catalog/templates/pattern.md`
- Create: `catalog/templates/technology.md`
- Create: `scripts/catalog/rules/guidance-text.mjs`
- Create: `scripts/catalog/commands/new.mjs`
- Modify: `scripts/catalog/rules/index.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/templates.test.mjs`
- Test: `scripts/catalog/commands/new.test.mjs`

**Interfaces:**

Consumes `classifyPath` (Task 3), which already reads `catalog/templates/` as templates and not as
entries, the rule shape (Task 4) and the subcommand shape (Task 1). Produces the two templates
(B25), the rule that fails a copy with guidance left in it, and `new`. The structured authoring
skill in increment 5 starts its drafts from the same templates.

```js
// scripts/catalog/rules/guidance-text.mjs
/**
 * B25: one finding for each section that still holds a body line starting "> Guidance:", and one
 * for each frontmatter field whose value, or any text inside it, starts with "<" and ends with ">".
 */
export const guidanceTextRule = { id: "guidance-text", check(context) {} };

// scripts/catalog/commands/new.mjs
/** One line for the help text. */
export const summary = "Start a new entry from the template for its kind.";
/**
 * Copies catalog/templates/<kind>.md to catalog/<folder>/<id>.md with the id, and the title when
 * given, filled in.
 * @param {string[]} argv  Options: --kind pattern|technology; --id <id>; --title <title>.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the file is written.
 * @throws {import("../cli.mjs").UsageError} When the kind or id is missing or not allowed.
 * @throws {Error} When an entry with that id exists, or the template is missing.
 */
export async function run(argv, io) {}
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/templates.test.mjs

```js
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
const MARKS = /^(Required for every entry|Required for a Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)\b/;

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
```

File: scripts/catalog/commands/new.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "../cli.mjs";
import { parseDocument } from "../markdown.mjs";
import { captureIo, minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function treeWithTemplates() {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    "catalog/templates/pattern.md": readFileSync(`${ROOT}catalog/templates/pattern.md`, "utf8"),
    "catalog/templates/technology.md": readFileSync(`${ROOT}catalog/templates/technology.md`, "utf8"),
  });
  return root;
}

test("new copies the pattern template with the id and title filled in, and says what to do next", async () => {
  const root = treeWithTemplates();
  const c = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "pattern", "--id", "bulkhead", "--title", "Bulkhead: isolate pools"], c.io), EXIT.OK);
  assert.equal(
    c.stdout(),
    "Created catalog/patterns/bulkhead.md\nFill in each section, then run: node scripts/catalog.mjs validate\n",
  );
  const doc = parseDocument(readFileSync(join(root, "catalog/patterns/bulkhead.md"), "utf8"));
  assert.equal(doc.frontmatter.id, "bulkhead");
  assert.equal(doc.frontmatter.kind, "ArchitecturePattern");
  assert.equal(doc.frontmatter.title, "Bulkhead: isolate pools");
});

test("new puts a technology choice in catalog/technologies/", async () => {
  const root = treeWithTemplates();
  const c = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "technology", "--id", "event-streaming"], c.io), EXIT.OK);
  const doc = parseDocument(readFileSync(join(root, "catalog/technologies/event-streaming.md"), "utf8"));
  assert.equal(doc.frontmatter.kind, "TechnologyChoice");
  assert.match(doc.frontmatter.title, /^<Required for every entry/);
});

test("B25: a new entry fails validation until its guidance is replaced", async () => {
  const root = treeWithTemplates();
  await main(["new", "--kind", "pattern", "--id", "bulkhead"], captureIo({ cwd: root }).io);
  const c = captureIo({ cwd: root });
  assert.equal(await main(["validate"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /bulkhead\.md {2}Description: this section still holds the template's guidance text/);
  assert.match(c.stdout(), /bulkhead\.md {2}title: this field still holds the template's placeholder/);
});

test("new refuses an id that any entry already has, and leaves the file alone", async () => {
  const root = treeWithTemplates();
  const before = readFileSync(join(root, "catalog/technologies/legacy-esb.md"), "utf8");
  const c = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "pattern", "--id", "legacy-esb"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /catalog\/technologies\/legacy-esb\.md already exists/);
  assert.equal(readFileSync(join(root, "catalog/technologies/legacy-esb.md"), "utf8"), before);
});

test("new refuses an id that is not a lowercase id, and an unknown kind", async () => {
  const root = treeWithTemplates();
  const badId = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "pattern", "--id", "Bulkhead"], badId.io), EXIT.ERROR);
  assert.match(badId.stderr(), /--id must be a lowercase id/);
  const badKind = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "recipe", "--id", "bulkhead"], badKind.io), EXIT.ERROR);
  assert.match(badKind.stderr(), /--kind must be one of pattern, technology/);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/templates.test.mjs scripts/catalog/commands/new.test.mjs`
Expected: FAIL: `ENOENT` for `catalog/templates/pattern.md`, and `unknown subcommand "new"`.

- [ ] **Step 3: Write the templates**

Both templates keep the generated who-to-ask markers that increment 3 fills in. Placeholders in
the body never use angle brackets, because GitHub hides text written like an HTML tag (Q7).

File: catalog/templates/pattern.md

```md
---
id: "<Required for every entry: the file name without .md; the new subcommand fills it in>"
kind: ArchitecturePattern
title: "<Required for every entry: a short name for the pattern, such as Circuit breaker>"
strength: "<Required for every entry: Preferred, Permitted, Discouraged or Prohibited>"
domains:
  - "<Required for every entry: the id of a guidance domain in catalog/domains/; add a line for each further domain>"
owner: "<Optional: the team or person who maintains this entry's text>"
applicability:
  - dimension: "<Optional: a dimension from catalog/applicability-vocabulary.yml>"
    value: "<One of that dimension's values; add a dimension and value pair for each further tag>"
sources:
  - title: "<Optional: the name of a published reference this entry draws on>"
    url: "<The reference's address, starting https://>"
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

> Guidance: Required for a Preferred or Permitted entry. Describe the pattern for an application developer: what it does and why the organisation recommends it. Optional otherwise.

## Agent considerations

> Guidance: Required for a Preferred or Permitted entry. One bullet for each element that an agentic tool working on a developer's behalf should consider when it applies the pattern, at least one. Optional otherwise.

## Reason

> Guidance: Required for a Discouraged or Prohibited entry. Say in a sentence or two why the pattern is discouraged or prohibited. Optional otherwise.

## Problem

> Guidance: Optional. The problem the pattern solves.

## Context

> Guidance: Optional. The situation in which the problem arises.

## Solution

> Guidance: Optional. How the pattern solves the problem.

## When to use

> Guidance: Optional. One bullet for each situation that suits the pattern.

## When not to use

> Guidance: Optional. One bullet for each situation in which the pattern is the wrong choice.

## Trade-offs

> Guidance: Optional. One bullet for each cost or risk the pattern brings.

## Included technology choices

> Guidance: Optional. One bullet for each technology choice the pattern includes, each a link to its file, such as - [Event streaming](../technologies/event-streaming.md).

## Related patterns

> Guidance: Optional. One bullet for each related pattern, each a link to its file, such as - [Circuit breaker](circuit-breaker.md).

## Alternative to

> Guidance: Optional. One bullet for each entry this pattern is an alternative to, each a link to its file, such as - [Legacy ESB](../technologies/legacy-esb.md). Record it here, in the newer entry, so the older entry's file need not change.
```

File: catalog/templates/technology.md

```md
---
id: "<Required for every entry: the file name without .md; the new subcommand fills it in>"
kind: TechnologyChoice
title: "<Required for every entry: a short name for the technology, such as Event streaming>"
strength: "<Required for every entry: Preferred, Permitted, Discouraged or Prohibited>"
domains:
  - "<Required for every entry: the id of a guidance domain in catalog/domains/; add a line for each further domain>"
category: "<Optional: SaasApplication, TechnicalTooling, PlatformService or SoftwareComponent>"
owner: "<Optional: the team or person who maintains this entry's text>"
applicability:
  - dimension: "<Optional: a dimension from catalog/applicability-vocabulary.yml>"
    value: "<One of that dimension's values; add a dimension and value pair for each further tag>"
sources:
  - title: "<Optional: the name of a published reference this entry draws on>"
    url: "<The reference's address, starting https://>"
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

> Guidance: Required for a Preferred or Permitted entry. Describe the technology for an application developer: what it is and why the organisation recommends it. Optional otherwise.

## Agent considerations

> Guidance: Required for a Preferred or Permitted entry. One bullet for each element that an agentic tool working on a developer's behalf should consider when it uses the technology, at least one. Optional otherwise.

## Reason

> Guidance: Required for a Discouraged or Prohibited entry. Say in a sentence or two why the technology is discouraged or prohibited. Optional otherwise.

## Role

> Guidance: Optional. The part the technology plays in a solution.

## When to use

> Guidance: Optional. One bullet for each situation that suits the technology.

## When not to use

> Guidance: Optional. One bullet for each situation in which the technology is the wrong choice.

## Trade-offs

> Guidance: Optional. One bullet for each cost or risk the technology brings.

## Alternative to

> Guidance: Optional. One bullet for each entry this technology is an alternative to, each a link to its file, such as - [Legacy ESB](legacy-esb.md). Record it here, in the newer entry, so the older entry's file need not change.
```

- [ ] **Step 4: Write the guidance-text rule and register it**

File: scripts/catalog/rules/guidance-text.mjs

```js
// Leftover template guidance (B25): a copy of a template submitted with any guidance still in
// place fails, with one finding for each section or field to complete or remove.

import { finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";

const RULE = "guidance-text";
const GUIDANCE_LINE = /^\s*> Guidance:/;

/**
 * @param {unknown} value  A frontmatter value.
 * @returns {boolean} Whether it, or any text inside it, is a template placeholder: text that
 *   starts with "<" and ends with ">".
 */
function holdsPlaceholder(value) {
  if (typeof value === "string") return /^<[\s\S]*>$/.test(value.trim());
  if (Array.isArray(value)) return value.some(holdsPlaceholder);
  if (value !== null && typeof value === "object") return Object.values(value).some(holdsPlaceholder);
  return false;
}

/**
 * @param {string} text
 * @returns {boolean} Whether any line of the text is a guidance line.
 */
function holdsGuidance(text) {
  return text.split("\n").some((line) => GUIDANCE_LINE.test(line));
}

/** B25: no template guidance or placeholder is left in an entry. */
export const guidanceTextRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    for (const entry of readableEntries(head)) {
      const add = (item, message) => findings.push(finding(RULE, entry.path, item, message));
      for (const [key, value] of Object.entries(entry.doc.frontmatter)) {
        if (holdsPlaceholder(value)) {
          add(key, "this field still holds the template's placeholder; replace it with this entry's value, or remove the field if it is optional");
        }
      }
      if (holdsGuidance(entry.doc.body.split(/^## /m)[0])) {
        add("body", "the text before the first section still holds the template's guidance text; remove it");
      }
      for (const section of entry.doc.sections) {
        if (holdsGuidance(section.text)) {
          add(
            section.heading,
            "this section still holds the template's guidance text; replace the guidance line with the section's content, or remove the section if it is optional and does not apply",
          );
        }
      }
    }
    return findings;
  },
};
```

File: scripts/catalog/rules/index.mjs

```js
// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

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
];
```

- [ ] **Step 5: Write the new subcommand and register it**

File: scripts/catalog/commands/new.mjs

```js
// new: starts an entry from the template for its kind (B25), so a maintainer authoring by hand
// begins with every section and its guidance in place.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { CATALOG_DIR, entryPath, ID_PATTERN, KIND_FOLDERS } from "../paths.mjs";

/** One line for the help text. */
export const summary = "Start a new entry from the template for its kind.";

/** The --kind values, each with the entry kind it makes. */
const KINDS = Object.freeze({ pattern: "ArchitecturePattern", technology: "TechnologyChoice" });

/**
 * Copies the template for a kind to the new entry's file.
 * @param {string[]} argv  Options: --kind pattern|technology; --id <id>; --title <title>.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the file is written.
 * @throws {UsageError} When the kind or id is missing or not allowed.
 * @throws {Error} When an entry with that id exists, or the template is missing.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    kind: { type: "string" },
    id: { type: "string" },
    title: { type: "string" },
  });
  if (!Object.hasOwn(KINDS, values.kind ?? "")) throw new UsageError(`--kind must be one of ${Object.keys(KINDS).join(", ")}`);
  if (values.id === undefined || !ID_PATTERN.test(values.id)) {
    throw new UsageError("--id must be a lowercase id of letters, digits and hyphens, starting with a letter, such as event-streaming");
  }
  for (const kind of Object.keys(KIND_FOLDERS)) {
    const existing = entryPath(kind, values.id);
    if (existsSync(join(io.cwd, existing))) throw new Error(`${existing} already exists; ids are unique across both kinds, so choose another id or edit that file`);
  }
  const templatePath = `${CATALOG_DIR}/templates/${values.kind}.md`;
  if (!existsSync(join(io.cwd, templatePath))) throw new Error(`${templatePath} is missing; run this from the catalog repository's root`);
  let text = readFileSync(join(io.cwd, templatePath), "utf8").replace(/^id: .*$/m, `id: ${values.id}`);
  if (values.title !== undefined) text = text.replace(/^title: .*$/m, `title: ${JSON.stringify(values.title)}`);
  const target = entryPath(KINDS[values.kind], values.id);
  mkdirSync(dirname(join(io.cwd, target)), { recursive: true });
  writeFileSync(join(io.cwd, target), text, { flag: "wx" });
  io.stdout(`Created ${target}\nFill in each section, then run: node scripts/catalog.mjs validate\n`);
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
  index: () => import("./index.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/templates.test.mjs scripts/catalog/commands/new.test.mjs`
Expected: PASS, 12 tests.

Run: `node scripts/catalog.mjs new --kind pattern --id bulkhead && node scripts/catalog.mjs validate`
Expected: `Created catalog/patterns/bulkhead.md`, then the validation lists each field and section
of `catalog/patterns/bulkhead.md` still holding guidance, with exit code 2. Then delete the file:
`rm catalog/patterns/bulkhead.md`.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, including "the repository's own catalog validates" with the templates
in place, and the ontology check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): add entry templates and the new subcommand"
git push
```

### Task 20: A whole pull request against its base, at full size

**Files:**
- Test: `scripts/catalog/pull-request.test.mjs`

**Interfaces:**

Consumes `validate --base` (Task 14) and every rule from Tasks 4, 5 and 15 to 19. Produces no new
code: it proves B37, proves B7 end to end for a pull request that touches every rule, and holds
the rules to Q1's budget at 1,000 entries. Q1 allows 5 minutes for the whole check, including
checkout and `npm ci`; the rules get 60 seconds of it.

- [ ] **Step 1: Write the test**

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
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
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
  for (const rule of ["vocabulary", "ids", "references", "domains", "guidance-text"]) assert.ok(rules.has(rule), `${rule} reports`);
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

- [ ] **Step 2: Run the test and see it pass**

Run: `node --test scripts/catalog/pull-request.test.mjs`
Expected: PASS, 4 tests. The Q1 test takes a few seconds; if it is near the budget, find the slow
rule or source before going on, because CI runners are slower than a laptop.

- [ ] **Step 3: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 4: Commit and push**

```
git add -A
git commit -m "test(catalog): validate a whole pull request against its base at full size"
git push
```

## End of increment 2

When Task 20 is pushed and CI is green on the branch:

1. Check that the build pull request from `feature/shared-architecture-catalog/dev-build` is still
   open as a draft, and that its `catalog-validation` check now passes against the base.
2. Post the increment handoff on issue #1 with
   `node scripts/feature.mjs handoff --feature 1 --body-file <file>`, saying: increment 2 is done
   (B5, B6, B8, B10, B20, B25, B37, B45); maintainers can now start an entry with
   `node scripts/catalog.mjs new`; and the next increment is
   [03 — Who to ask, and how entries connect](03-who-to-ask-and-connections.md).
3. Stop. Pencils down.
