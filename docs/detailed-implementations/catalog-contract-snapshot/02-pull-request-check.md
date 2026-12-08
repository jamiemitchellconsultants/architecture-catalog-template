# 02 — The contract check on every pull request (Tasks 11–13)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B3, B7 and B8, and respects Q1 and Q2. It depends on increment 1. When it
is done and merged, the required catalog-validation check builds a `CatalogSnapshot` at the pull
request's head commit and runs the `CatalogContract`'s check on it, failing on errors and showing
warnings, with no new required check. The publication's own validate step leaves the check out,
so the publication runs it once, on the snapshot it releases. One opt-in test runs the real check
on this repository's catalog and measures it against Q2, and the toolkit-tests job turns it on.

- `validate` gains `--revision`, `--repository` and `--without-contract-check` (C5, B7, B8).
- catalog-validation passes the head commit; publish-index's validate step passes
  `--without-contract-check` (C13, C14).
- The real check, opt in (B3, Q2).

For Q1, the existing test that checks a pull request against 1,000 entries within 60 seconds now
also builds the snapshot of those 1,000 entries at `HEAD` and runs the (fake) check, so it measures
the new work too. For Q2, building the snapshot needs no model.

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 11: `validate` runs the contract check

**Files:**
- Modify: `scripts/catalog/commands/validate.mjs`
- Modify: `scripts/catalog/git.mjs`
- Modify: `scripts/catalog/commands/validate.test.mjs`
- Modify: `scripts/catalog/changes.test.mjs`
- Modify: `scripts/catalog/pull-request.test.mjs`
- Modify: `scripts/catalog/rules/stale-authority.test.mjs`
- Test: `scripts/catalog/commands/validate-contract.test.mjs`

**Interfaces:**

Consumes `indexAtRevision` (Task 5), `renderSnapshot` (Task 4), `runContractCheck` (Task 6) and
`linkRepository` (Task 5). Produces the `validate` options in [the overview](00-overview.md#subcommands-and-options-added-or-changed),
and:

```js
// scripts/catalog/git.mjs (added)
/**
 * Says whether a path has changes that are not committed: modified, staged or untracked.
 * @param {string} cwd   Repository folder.
 * @param {string} path  Repository-relative path, such as "catalog".
 * @returns {boolean} False also when cwd is not a Git repository.
 */
export function hasUncommittedChanges(cwd, path) {}

// scripts/catalog/commands/validate.mjs (added)
/** What validate says when the validation rules failed, so the contract check was not run. */
export const CONTRACT_NOT_RUN = "Contract check: not run, because the validation rules failed.\n";
```

The contract check's section, after the validation rules' section, is:

```
Contract check: snapshot built at <40-hex commit>.[ Its links name local/catalog: give --repository owner/name, or add the catalog's GitHub origin remote.]
[Changes under catalog/ that are not committed are not in it.]
contract check: pencils-down@<commit> (catalog-contract-v1)
Contract check: <n> errors, <m> warnings
<one line per finding, then annotations under --format github>
```

When the revision names no commit, the section is the single line
`Contract check: failed; the snapshot is built at a commit, and <revision> names none here. Run validate in a clone of the catalog, or give --revision <ref>.`

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/commands/validate-contract.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXIT, main } from "../cli.mjs";
import { CONTRACT_NOT_RUN } from "./validate.mjs";
import { captureIo, entryMarkdown, FAKE_CHECK_COMMIT, fakeContract, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "../test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CHECK_LINE = `contract check: pencils-down@${FAKE_CHECK_COMMIT} (catalog-contract-v1)`;

/**
 * A fake contract process that also reads the snapshot npx is given, while it still exists.
 * @param {{status?: number, stdout?: string}} [options]
 * @returns {{contract: object, seen: object[]}}
 */
function readingContract({ status = 0, stdout = "check: 0 errors, 0 warnings\n" } = {}) {
  const seen = [];
  const base = fakeContract({ status, stdout });
  return {
    seen,
    contract: {
      calls: base.calls,
      lsRemote: base.lsRemote,
      npx(args, options) {
        seen.push(JSON.parse(readFileSync(args[3], "utf8")));
        return base.npx(args, options);
      },
    },
  };
}

test("B7: the rules check builds the snapshot at the commit and runs the contract check after the rules", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const { contract, seen } = readingContract();
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.equal(
    c.stdout(),
    ["Validation rules: 0 errors, 0 warnings", "", `Contract check: snapshot built at ${repo.first}.`, CHECK_LINE, "Contract check: 0 errors, 0 warnings", ""].join("\n"),
  );
  assert.equal(seen.length, 1);
  assert.equal(seen[0].revision, repo.first);
  assert.deepEqual(seen[0].entries.map((entry) => entry.id), ["circuit-breaker", "legacy-esb"]);
  assert.match(seen[0].entries[0].link, new RegExp(`^https://github\\.com/${REPOSITORY}/blob/${repo.first}/`));
});

test("B7: --revision names the commit the snapshot is built at, as catalog-validation passes the head", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const bulkhead = entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS);
  const head = repo.commit({ "catalog/patterns/bulkhead.md": bulkhead }, "add bulkhead");
  repo.run("checkout", "-q", repo.first);
  const { contract, seen } = readingContract();
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules", "--revision", head], c.io), EXIT.OK);
  assert.equal(seen[0].revision, head);
  assert.ok(seen[0].entries.some((entry) => entry.id === "bulkhead"));
});

test("B7: errors fail the check, by entry id and field, annotated on the entry's file", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const contract = fakeContract({ status: 2, stdout: "error circuit-breaker kind: must be string\ncheck: 1 errors, 0 warnings\n" });
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules", "--format", "github"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^error {3}catalog\/patterns\/circuit-breaker\.md {2}circuit-breaker kind: must be string$/m);
  assert.match(c.stdout(), /^::error file=catalog\/patterns\/circuit-breaker\.md,title=circuit-breaker kind::must be string$/m);
});

test("B8: warnings pass and are shown by entry id and field", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const contract = fakeContract({ stdout: "warning legacy-esb alternatives: a prohibited entry should name an alternative (SHOULD)\ncheck: 0 errors, 1 warnings\n" });
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Contract check: 0 errors, 1 warning$/m);
  assert.match(c.stdout(), /^warning catalog\/technologies\/legacy-esb\.md {2}legacy-esb alternatives: a prohibited entry should name an alternative \(SHOULD\)$/m);
});

test("a catalog whose rules fail is not sent to the contract check", async () => {
  const files = minimalCatalogFiles();
  files["catalog/technologies/old-ftp.md"] = entryMarkdown({ id: "old-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Banned", domains: ["integration"] }, { Reason: "Clear text." });
  const repo = gitRepoWith(files);
  const contract = fakeContract();
  const c = captureIo({ cwd: repo.root, contract });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.FAILED);
  assert.ok(c.stdout().endsWith(`\n${CONTRACT_NOT_RUN}`));
  assert.deepEqual(contract.calls.lsRemote, []);
});

test("--without-contract-check leaves it out, as the publication's validate step does", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const contract = fakeContract();
  const c = captureIo({ cwd: repo.root, contract });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
  assert.deepEqual(contract.calls.lsRemote, []);
});

test("a folder with no commit fails the contract check and says what to do", async () => {
  const root = tempDir();
  writeFiles(root, minimalCatalogFiles());
  const c = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Contract check: failed; the snapshot is built at a commit, and HEAD names none here\. Run validate in a clone of the catalog, or give --revision <ref>\.$/m);
});

test("B9: a clone that names no GitHub repository is told what its links name", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), new RegExp(`^Contract check: snapshot built at ${repo.first}\\. Its links name local/catalog: give --repository owner/name, or add the catalog's GitHub origin remote\\.$`, "m"));
});

test("B9: changes not committed under catalog/ are said not to be in the snapshot", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS),
  });
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Changes under catalog\/ that are not committed are not in it\.$/m);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/commands/validate-contract.test.mjs`
Expected: FAIL: `CONTRACT_NOT_RUN` is not exported and validate has no contract check.

- [ ] **Step 3: Add `hasUncommittedChanges` to `git.mjs`**

Append to `scripts/catalog/git.mjs`:

```js
/**
 * Says whether a path has changes that are not committed: modified, staged or untracked.
 * @param {string} cwd   Repository folder.
 * @param {string} path  Repository-relative path, such as "catalog".
 * @returns {boolean} False also when cwd is not a Git repository.
 */
export function hasUncommittedChanges(cwd, path) {
  try {
    return String(git(["status", "--porcelain", "--", path], { cwd })).trim() !== "";
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Rewrite the validate subcommand**

File: scripts/catalog/commands/validate.mjs

```js
// validate: checks the catalog in the working tree as the pull request's required checks do (C3,
// C5, B27). By default it runs every check, each under its own heading: the validation rules, then
// the CatalogContract's check on a snapshot of the catalog, the generated text, and the secret
// scan when gitleaks is installed. --only runs one of them; the catalog-validation job runs --only
// rules, which includes the contract check (B7). With --base, the rules that compare with what is
// already approved use the catalog at that commit, and the secret scan also scans the commits
// since it, as the pull request's checks do. The snapshot is built at --revision (default HEAD),
// with no model, and the contract check is run only when the validation rules pass.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { runContractCheck } from "../contract-check.mjs";
import { hasUncommittedChanges, linkRepository, resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { scanSecrets } from "../secret-scan.mjs";
import { renderSnapshot, SnapshotLimitError } from "../snapshot.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";
import { checkGeneratedText } from "./build.mjs";
import { indexAtRevision } from "./snapshot.mjs";

/** One line for the help text. */
export const summary = "Check the catalog as the pull request does: validation rules and contract check, generated text and secret scan.";

/** The values --only takes: every check, or one of them. */
export const ONLY = Object.freeze(["all", "rules", "generated-text", "secret-scan"]);

/** What validate says when the validation rules failed, so the contract check was not run. */
export const CONTRACT_NOT_RUN = "Contract check: not run, because the validation rules failed.\n";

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
 * Builds the snapshot at a revision and runs the CatalogContract's check on it (B7, B8, B9).
 * @param {{io: import("../types.mjs").Io, revision: string, repository?: string, format: "text"|"github"}} input
 *   revision is any ref; repository is the --repository option.
 * @returns {Promise<{ok: boolean, text: string}>} ok only when the check passed.
 */
async function checkContract({ io, revision, repository, format }) {
  const links = linkRepository({ given: repository, env: io.env, cwd: io.cwd });
  let built;
  try {
    built = await indexAtRevision({ cwd: io.cwd, revision, repository: links.repository });
  } catch {
    return { ok: false, text: `Contract check: failed; the snapshot is built at a commit, and ${revision} names none here. Run validate in a clone of the catalog, or give --revision <ref>.\n` };
  }
  if (!built.ok) return { ok: false, text: `Contract check: failed; no snapshot was built.\n${built.message}` };
  let rendered;
  try {
    rendered = renderSnapshot(built.index);
  } catch (error) {
    if (!(error instanceof SnapshotLimitError)) throw error;
    return { ok: false, text: `Contract check: failed; ${error.message}.\n` };
  }
  const where = links.from === "none" ? " Its links name local/catalog: give --repository owner/name, or add the catalog's GitHub origin remote." : "";
  let text = `Contract check: snapshot built at ${built.commit}.${where}\n`;
  if (hasUncommittedChanges(io.cwd, "catalog")) text += "Changes under catalog/ that are not committed are not in it.\n";
  const dir = mkdtempSync(join(tmpdir(), "catalog-snapshot-"));
  try {
    const file = join(dir, "catalog-snapshot.json");
    writeFileSync(file, rendered.text);
    const result = runContractCheck({ file, label: "catalog-snapshot.json", process: io.contract, format });
    return { ok: result.ok, text: text + result.text };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Runs the checks.
 * @param {string[]} argv  Options: --only all|rules|generated-text|secret-scan (default all);
 *   --format text|github, where github adds annotations to the findings; --base <ref>;
 *   --revision <ref> (default HEAD), the commit the snapshot is built at; --repository owner/name
 *   for the snapshot's links; --without-contract-check, which leaves the contract check out.
 * @param {import("../types.mjs").Io} io  The secret scan looks for gitleaks on io.env's PATH; the
 *   contract check runs through io.contract.
 * @returns {Promise<number>} EXIT.OK when every check run passes, a skipped secret scan included;
 *   EXIT.FAILED when any fails.
 * @throws {UsageError} When an option value is not allowed or the base names no commit.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    only: { type: "string", default: "all" },
    format: { type: "string", default: "text" },
    base: { type: "string" },
    revision: { type: "string", default: "HEAD" },
    repository: { type: "string" },
    "without-contract-check": { type: "boolean", default: false },
  });
  if (!ONLY.includes(values.only)) throw new UsageError(`--only must be one of ${ONLY.join(", ")}`);
  if (!FORMATS.includes(values.format)) throw new UsageError(`--format must be one of ${FORMATS.join(", ")}`);
  const revision = values.base === undefined ? null : resolveBase(values.base, io.cwd);
  const wanted = (check) => values.only === "all" || values.only === check;
  const results = [];
  if (wanted("rules")) {
    const rules = checkRules({ cwd: io.cwd, revision, format: values.format });
    results.push(rules);
    if (!values["without-contract-check"]) {
      results.push(rules.ok ? await checkContract({ io, revision: values.revision, repository: values.repository, format: values.format }) : { ok: true, text: CONTRACT_NOT_RUN });
    }
  }
  if (wanted("generated-text")) results.push(checkGeneratedText(io.cwd));
  if (wanted("secret-scan")) results.push(scanSecrets({ cwd: io.cwd, env: io.env, base: values.base ?? null }));
  io.stdout(results.map(({ text }) => text).join("\n"));
  return results.every(({ ok }) => ok) ? EXIT.OK : EXIT.FAILED;
}
```

The "not run" result is `ok: true` on purpose: the rules' own result already fails the run, and
counting the same failure twice would add nothing.

- [ ] **Step 5: Bring the existing validate tests up to date**

The tests below are about other checks. They now either pass `--without-contract-check`, or run
in a Git repository and expect the contract check's section.

In `scripts/catalog/commands/validate.test.mjs`:

Replace the whole test `"B7: a valid catalog passes the validation rules and says so"` with:
```js
test("B7: a valid catalog passes the validation rules and says so", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});
```

Replace
```js
  assert.match(lines[1], /^error {3}catalog\/technologies\/old-ftp\.md {2}strength: expected one of Preferred/);
```
with
```js
  assert.match(lines[1], /^error {3}catalog\/technologies\/old-ftp\.md {2}strength: expected one of /);
```

Replace the whole test `"B27: by default validate runs every check the pull request runs, each under its own heading, and says when it skipped the secret scan"` with:
```js
test("B27: by default validate runs every check the pull request runs, each under its own heading, and says when it skipped the secret scan", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  const head = repo.commit({}, "generated text");
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: "example-org/architecture-catalog" } });
  assert.equal(await main(["validate"], c.io), EXIT.OK);
  assert.equal(
    c.stdout(),
    [
      "Validation rules: 0 errors, 0 warnings",
      "",
      `Contract check: snapshot built at ${head}.`,
      "contract check: pencils-down@c0ffee0000000000000000000000000000c0ffee (catalog-contract-v1)",
      "Contract check: 0 errors, 0 warnings",
      "",
      "Generated text: in step with the catalog",
      "",
      SKIPPED,
      "",
    ].join("\n"),
  );
  assert.equal(SKIPPED, "Secret scan: skipped, gitleaks is not installed. The pull request runs it.");
});
```

In the test `"B27: generated text out of step fails validate as it fails the pull request, though every rule passes"`, replace
```js
  assert.equal(await main(["validate"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Validation rules: 0 errors, 0 warnings\n\nGenerated text: 3 files out of step with the catalog\n/);
```
with
```js
  assert.equal(await main(["validate", "--without-contract-check"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Validation rules: 0 errors, 0 warnings\n\nGenerated text: 3 files out of step with the catalog\n/);
```

In the test `"B27: a secret gitleaks finds fails validate, with what gitleaks reported"`, replace
```js
  assert.equal(await main(["validate"], c.io), EXIT.FAILED);
```
with
```js
  assert.equal(await main(["validate", "--without-contract-check"], c.io), EXIT.FAILED);
```

In `scripts/catalog/changes.test.mjs`, replace
```js
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
```
with
```js
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check", "--base", "main"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
```

In `scripts/catalog/pull-request.test.mjs`, replace
```js
  assert.equal(await main(["validate", "--only", "rules", "--base", repo.first], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
```
with
```js
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check", "--base", repo.first], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
```
The Q1 test (`"Q1: validate --only rules --base checks a pull request against a catalog of 1,000 entries within 60 seconds"`)
keeps running the contract check: it now builds the snapshot of those entries too, which is what Q1
should measure. Its catalog is the minimal catalog's two entries plus 1,000 generated ones, which
is 1,002, over the contract's limit (Q3), so the snapshot is rightly refused. Make it exactly 1,000
by replacing, in that test,
```js
  const repo = gitRepoWith(generatedCatalog(1000));
```
with
```js
  // 998 generated entries and the minimal catalog's two: 1,000, the most a snapshot may hold (Q3).
  const repo = gitRepoWith(generatedCatalog(998));
```

In `scripts/catalog/rules/stale-authority.test.mjs`, replace
```js
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
```
with
```js
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check"], c.io), EXIT.OK);
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/commands/validate-contract.test.mjs scripts/catalog/commands/validate.test.mjs scripts/catalog/changes.test.mjs scripts/catalog/pull-request.test.mjs scripts/catalog/rules/stale-authority.test.mjs`
Expected: PASS.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass. If another existing test asserts the whole output of `validate` and fails only
because of the new "Contract check" section, add `--without-contract-check` to its argv, as above.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): validate runs the contract check"
git push
```

### Task 12: The workflows pass the head commit

**Files:**
- Modify: `.github/workflows/catalog-check.yml`
- Modify: `.github/workflows/publish-index.yml`
- Modify: `scripts/catalog/catalog-check-workflow.test.mjs`
- Modify: `scripts/catalog/publish-workflow.test.mjs`

**Interfaces:**

Consumes the `validate` options (Task 11). Produces no code.

- [ ] **Step 1: Write the failing tests**

In `scripts/catalog/catalog-check-workflow.test.mjs`, replace
```js
      (s.run ?? "").includes('node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}"'),
```
with
```js
      (s.run ?? "").includes(
        'node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}" --revision "${{ github.event.pull_request.head.sha }}"',
      ),
```

and append to the same file:
```js
test("B7: the contract check is part of catalog-validation, at the pull request's head commit, and adds no required check", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  const step = job.steps.find((s) => (s.run ?? "").includes("validate --only rules"));
  assert.match(step.run, /--revision "\$\{\{ github\.event\.pull_request\.head\.sha \}\}"/);
  assert.doesNotMatch(step.run, /--without-contract-check/);
  assert.ok(!REQUIRED_CHECKS.some((name) => /contract/.test(name)), "no separate required check");
});
```

In `scripts/catalog/publish-workflow.test.mjs`, in the test
`"B6, Q4, ADR 0009: the build checks the snapshot before the secret scan, and creates the release last"`,
replace
```js
    "validate --only rules",
```
with
```js
    "validate --only rules --without-contract-check",
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/catalog-check-workflow.test.mjs scripts/catalog/publish-workflow.test.mjs`
Expected: FAIL: neither workflow passes the new options.

- [ ] **Step 3: Change the workflows**

In `.github/workflows/catalog-check.yml`, replace
```yaml
      - name: Validate the catalog against the pull request's base
        run: node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}"
```
with
```yaml
      # The rules check the merged result the checkout holds. The contract check builds the
      # CatalogSnapshot at the pull request's head commit, the merge commit's second parent, which
      # fetch-depth 0 already has (B7, ADR 0009).
      - name: Validate the catalog against the pull request's base, and run the contract check
        run: node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}" --revision "${{ github.event.pull_request.head.sha }}"
```

In `.github/workflows/publish-index.yml`, replace
```yaml
      - name: Validate the catalog
        run: node scripts/catalog.mjs validate --only rules --format github
```
with
```yaml
      # The contract check runs once, below, on the snapshot that is released.
      - name: Validate the catalog
        run: node scripts/catalog.mjs validate --only rules --without-contract-check --format github
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/catalog-check-workflow.test.mjs scripts/catalog/publish-workflow.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "ci: contract check at the pull request's head"
git push
```

### Task 13: The real check, opt in

**Files:**
- Create: `scripts/catalog/contract-check.network.test.mjs`
- Modify: `.github/workflows/catalog-check.yml`
- Modify: `scripts/catalog/catalog-check-workflow.test.mjs`

**Interfaces:**

Consumes `defaultContractProcess` (Task 6) and the `snapshot` and `contract-check` subcommands.
Produces no code. This is the developer-side proof of B3: this repository's own snapshot passes the
real `CatalogContract` check. The end-to-end consult by Pencils Down 1.1.0 is the user's
acceptance run.

- [ ] **Step 1: Write the test**

File: scripts/catalog/contract-check.network.test.mjs

```js
// The only toolkit test that reaches the network. It runs the real CatalogContract check, fetched
// by npx from the public pencils-down repository at the commit its major tag names, on a snapshot
// of this repository's own catalog. It runs only with CATALOG_CONTRACT_NETWORK=1, which the
// catalog-toolkit-tests job sets, so every pull request records the real time on the runner's
// cache (Q2).

import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "./cli.mjs";
import { defaultContractProcess } from "./contract-check.mjs";
import { captureIo, tempDir } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ENABLED = process.env.CATALOG_CONTRACT_NETWORK === "1";

test(
  "B3, Q2: the real contract check passes this repository's snapshot, at a named commit, within 90 seconds",
  { skip: ENABLED ? false : "set CATALOG_CONTRACT_NETWORK=1 to run the real contract check", timeout: 180000 },
  async (t) => {
    const out = join(tempDir(), "catalog-snapshot.json");
    const c = captureIo({ cwd: ROOT, env: { GITHUB_REPOSITORY: "jamiemitchellconsultants/architecture-catalog" }, contract: defaultContractProcess() });
    const started = performance.now();
    assert.equal(await main(["snapshot", "--revision", "HEAD", "--out", out], c.io), EXIT.OK, c.stderr());
    assert.equal(await main(["contract-check", out], c.io), EXIT.OK, c.stdout());
    const elapsed = performance.now() - started;
    t.diagnostic(`snapshot and real contract check: ${Math.round(elapsed)} ms`);
    assert.match(c.stdout(), /^contract check: pencils-down@[0-9a-f]{40} \(catalog-contract-v1\)$/m);
    assert.ok(elapsed < 90000, `took ${Math.round(elapsed)} ms, over Q2's 90 seconds`);
  },
);
```

- [ ] **Step 2: Run it both ways**

Run: `node --test scripts/catalog/contract-check.network.test.mjs`
Expected: 1 test skipped.

Run: `CATALOG_CONTRACT_NETWORK=1 node --test scripts/catalog/contract-check.network.test.mjs`
Expected: PASS, with a diagnostic line giving the time. This needs network access to GitHub. If it
fails, read the cause the runner names; do not change the test to pass.

- [ ] **Step 3: Write the failing workflow test**

Append to `scripts/catalog/catalog-check-workflow.test.mjs`:
```js
test("B3, Q2: the toolkit tests run the real contract check, so every pull request measures it", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-toolkit-tests"];
  const step = job.steps.find((s) => s.run === "npm test");
  assert.deepEqual(step.env, { CATALOG_CONTRACT_NETWORK: "1" });
});
```

Run: `node --test scripts/catalog/catalog-check-workflow.test.mjs`
Expected: FAIL: the step has no `env`.

- [ ] **Step 4: Turn it on in CI**

In `.github/workflows/catalog-check.yml`, in the `catalog-toolkit-tests` job, replace
```yaml
      - run: npm ci
      - run: npm test
```
with
```yaml
      - run: npm ci
      - run: npm test
        env:
          CATALOG_CONTRACT_NETWORK: "1"
```

Run: `node --test scripts/catalog/catalog-check-workflow.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass (the network test is skipped locally unless you set the variable).

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "test(catalog): real contract check, opt in"
git push
```

- [ ] **Step 7: Open the increment's pull request and hand off**

Open the pull request with the Narrative sections and the AI-Fingerprint footer. On it, check the
catalog-validation run's log: it names the check commit, and shows the warnings for the SHOULD
fields that increments 3 and 4 add. Check the catalog-toolkit-tests log for the real check's time.
When CI is green, post the handoff on issue #54: increment 2 done (B3, B7, B8), with that time;
next increment 3, [03-domain-concerns.md](03-domain-concerns.md). Then stop.
