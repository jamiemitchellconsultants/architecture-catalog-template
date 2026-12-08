# 02 — One command clears a copy (Tasks 7–11)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

Delivers B9, B10, B11, B12, B13, B15, B16, B17, B23, B24, B26, B27 and B32. Depends on increment 1
(`template-state.mjs`, `seed.mjs`, `template-test-support.mjs`, the frozen acceptance baseline).
When it is done, `npm run init-catalog -- --name … --contact-route … --steward …` turns a copy
into an empty catalog owned by its stewards, and that copy's own tests pass. Respect Q1 and Q2:
every refusal happens before any write, and nothing touches the network. B17, B26 and B27 are P2;
they are lines of the commands this increment builds.

### Task 7: An empty reference query set

**Files:**
- Modify: `scripts/catalog/quality.mjs`, `scripts/catalog/commands/quality.mjs`
- Test: `scripts/catalog/quality.test.mjs`

**Interfaces:**

```js
/**
 * @param {string} text  reference-queries.yml.
 * @returns {{query: string, expect: string}[]} The queries; empty for `queries: []` (U7).
 * @throws {Error} When there is no queries list, or a query has no text or a malformed expect.
 */
export function readQueries(text) {}
/** renderQualityReport with no outcomes says there are no reference queries, with no percentage. */
```

- [ ] **Step 1: Write the failing test.** In `scripts/catalog/quality.test.mjs`, **Edit**. Replace:

```js
  assert.throws(() => readQueries("queries: []\n"), /has no queries/);
```

With:

```js
  assert.deepEqual(readQueries("queries: []\n"), []);
  assert.throws(() => readQueries("other: 1\n"), /has no queries list/);
```

and append:

```js
test("U7: a catalog with no reference queries gets a report that says so, with no percentage", async () => {
  const index = await fakeIndex();
  const report = renderQualityReport({ index, vectorSet: index.vectorSets[0], outcomes: [], found: 0 });
  assert.match(report, /^Reference queries: 0\. There are no reference queries to measure; add some to catalog\/reference-queries\.yml\.$/m);
  assert.doesNotMatch(report, /NaN/);
});
```

(Import `renderQualityReport` and `fakeIndex` if the file does not already. Use the index's first
vector set the way the file's other report tests do; if they build `vectorSet` differently, copy
their form.)

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/catalog/quality.test.mjs` — Expected: both changed tests FAIL.

- [ ] **Step 3: Write the code**

In `readQueries`, replace the first check with
`if (!Array.isArray(queries)) throw new Error("the reference query set has no queries list");`
and update its `@throws`.

In `renderQualityReport`, when `total === 0` return:

```js
  return [
    "# Search quality report",
    "",
    `Catalog revision ${index.catalogRevision}, vector set ${vectorSet.id}, relevance threshold ${vectorSet.thresholds.relevance}.`,
    "",
    "Reference queries: 0. There are no reference queries to measure; add some to catalog/reference-queries.yml.",
    "",
    inForce,
    "",
  ].join("\n");
```

(compute `inForce` first, as the function already does). In `commands/quality.mjs`, when
`outcomes.length === 0` write the report and print
`Search quality: no reference queries to measure. Wrote ${values.out}.\n` instead of the percentage
line.

- [ ] **Step 4: Run it and see it pass.** `node --test scripts/catalog/quality.test.mjs`, then
`npm test` and `node scripts/check-ontology-terms.mjs` — all pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "fix(quality): a catalog with no reference queries publishes with a report that says so (#13)"
git push
```

### Task 8: `init-catalog` arguments and refusals

**Files:**
- Create: `scripts/init-catalog.mjs`, `scripts/init-catalog.test.mjs`
- Modify: `scripts/template-test-support.mjs` (add `scratchCopy`), `package.json`

**Interfaces:**

```js
// scripts/template-test-support.mjs
/**
 * Copies every tracked file of this repository into a new scratch folder, initialises Git there
 * with the given origin, and links node_modules, so init-catalog and the copy's own tests can run.
 * @param {string} [origin]  The origin remote URL; defaults to https://github.com/acme/catalog.git.
 * @returns {string} The scratch root.
 */
export function scratchCopy(origin = "https://github.com/acme/catalog.git") {}

// scripts/init-catalog.mjs
export const templateHistory = ["docs/superpowers", "docs/detailed-implementations"];
export const templateOnlyTests = [
  "scripts/template.test.mjs",
  "scripts/init-catalog.test.mjs",
  "scripts/acceptance/deployed.acceptance.mjs",
  "scripts/acceptance/contract-snapshot.deployed.acceptance.mjs",
];
/** The usage line every argument refusal ends with (B16). */
export const USAGE = "usage: npm run init-catalog -- --name <text> --contact-route <text> --steward <login> [--steward <login>]...";
/** The refusal when the copy is already initialised (B15). */
export const ALREADY_INITIALISED = "init-catalog refuses: this copy is already initialised (scripts/template.test.mjs is gone).";
/**
 * @param {string[]} argv
 * @param {{root?: string}} [options]
 * @returns {Promise<{name: string, contactRoute: string, stewards: string[], removed: string[], kept: string[]}>}
 * @throws {Error} Every argument problem and USAGE (B16); ALREADY_INITIALISED (B15); or each kept
 *   file that would not validate (B24). Nothing is written when it throws (Q1).
 */
export async function initCatalog(argv, options = {}) {}
```

- [ ] **Step 1: Add `scratchCopy` to `scripts/template-test-support.mjs`**

```js
import { execFileSync } from "node:child_process";
import { symlinkSync } from "node:fs";  // add to the existing fs import
import { dirname } from "node:path";    // add to the existing path import

export function scratchCopy(origin = "https://github.com/acme/catalog.git") {
  const root = tempDir("template-copy-");
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  for (const path of tracked) {
    if (!existsSync(join(ROOT, path))) continue;
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(join(ROOT, path), join(root, path));
  }
  symlinkSync(join(ROOT, "node_modules"), join(root, "node_modules"), "dir");
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "template-test@example.com");
  git("config", "user.name", "Template Test");
  git("config", "commit.gpgsign", "false");
  git("remote", "add", "origin", origin);
  git("add", "-A");
  git("commit", "-q", "-m", "copy");
  return root;
}
```

(`existsSync` joins the existing `node:fs` import.)

- [ ] **Step 2: Write the failing test**

**File:** `scripts/init-catalog.test.mjs`

```js
// Template-only (removed by init-catalog): npm run init-catalog on scratch copies (B9–B16, B23,
// B24, B26, B32; B13 in its own test).

import { test } from "node:test";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { entryMarkdown, POSITIVE_SECTIONS, writeFiles } from "./catalog/test-support.mjs";
import { ALREADY_INITIALISED, initCatalog, USAGE } from "./init-catalog.mjs";
import { TEMPLATE_MARKER } from "./template-state.mjs";
import { scratchCopy, treeSnapshot } from "./template-test-support.mjs";

const ARGS = ["--name", "Acme catalog", "--contact-route", "Raise an issue in acme/catalog", "--steward", "acme-architects"];

async function refuses(root, argv, pattern) {
  const before = treeSnapshot(root);
  await assert.rejects(initCatalog(argv, { root }), pattern);
  assert.deepEqual(treeSnapshot(root), before, "no file changed");
}

test("B16: requires --name, --contact-route and a --steward, naming each and the usage, and changes no file", async () => {
  const root = scratchCopy();
  await refuses(root, [], (error) => /--name is required/.test(error.message) && /--contact-route is required/.test(error.message) && /at least one --steward is required/.test(error.message) && error.message.includes(USAGE));
});

test("B16: refuses an unknown option, an empty value and a malformed login", async () => {
  const root = scratchCopy();
  await refuses(root, [...ARGS, "--colour", "blue"], /unknown option --colour/);
  await refuses(root, ["--name", " ", "--contact-route", "x", "--steward", "a"], /--name is required/);
  await refuses(root, ["--name", "n", "--contact-route", "x", "--steward", "not a login"], /"not a login" is not a GitHub login or org\/team/);
});

test("B15: refuses when the copy is already initialised", async () => {
  const root = scratchCopy();
  rmSync(join(root, TEMPLATE_MARKER));
  await refuses(root, ARGS, { message: ALREADY_INITIALISED });
});

test("B24: refuses, naming the file and the sample id it depends on, when a team entry is in a sample domain", async () => {
  const root = scratchCopy();
  writeFiles(root, {
    "catalog/patterns/team-pattern.md": entryMarkdown({ id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS),
  });
  await refuses(root, ARGS, (error) => /catalog\/patterns\/team-pattern\.md/.test(error.message) && /integration/.test(error.message));
});
```

- [ ] **Step 3: Run it and see it fail.** `node --test scripts/init-catalog.test.mjs` — Expected:
FAIL, `Cannot find module` for `./init-catalog.mjs`.

- [ ] **Step 4: Write `scripts/init-catalog.mjs` (arguments, refusals, plan)**

Start with the comment:
`// npm run init-catalog: turns a copy of the template into an empty catalog owned by its stewards, once (ADR 0011). It plans every change in memory and writes only when every check passes (Q1).`

```js
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseDocument } from "yaml";
import { loadCatalog } from "./catalog/model.mjs";
import { workingTreeSource } from "./catalog/sources.mjs";
import { validateCatalog } from "./catalog/validate.mjs";
import { isInitialised, sampleIds } from "./template-state.mjs";

export const templateHistory = [/* as in the interface */];
export const templateOnlyTests = [/* as in the interface */];
export const USAGE = "…as in the interface…";
export const ALREADY_INITIALISED = "…as in the interface…";

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\/[A-Za-z0-9._-]+)?$/;

/** @returns {{name: string, contactRoute: string, stewards: string[]}} @throws {Error} every problem, then USAGE */
function parseArguments(argv) {
  const problems = [];
  let name = "";
  let contactRoute = "";
  const stewards = [];
  for (let at = 0; at < argv.length; at += 2) {
    const option = argv[at];
    const value = argv[at + 1];
    if (!["--name", "--contact-route", "--steward"].includes(option)) {
      problems.push(`unknown option ${option}`);
      continue;
    }
    if (value === undefined || value.startsWith("--")) {
      problems.push(`${option} needs a value`);
      at -= 1;
      continue;
    }
    if (option === "--name") name = value.trim();
    else if (option === "--contact-route") contactRoute = value.trim();
    else {
      const login = value.trim().replace(/^@/, "");
      if (LOGIN.test(login)) stewards.push(login);
      else problems.push(`"${value}" is not a GitHub login or org/team`);
    }
  }
  if (!name) problems.push("--name is required");
  if (!contactRoute) problems.push("--contact-route is required");
  if (stewards.length === 0 && !problems.some((p) => p.includes("is not a GitHub login"))) problems.push("at least one --steward is required");
  if (problems.length > 0) throw new Error(`init-catalog refuses:\n- ${problems.join("\n- ")}\n${USAGE}`);
  return { name, contactRoute, stewards };
}

/**
 * The catalog files as they will be after initialisation: sample entries and domains removed,
 * catalog.yml carrying the new name and contact route, and no reference queries.
 * @returns {{files: Record<string, string>, removed: string[], kept: string[]}}
 */
function plannedCatalog(root, { name, contactRoute }) {
  const { entries, domains } = sampleIds();
  const source = workingTreeSource(root);
  const files = {};
  const removed = [];
  const kept = [];
  for (const path of source.list()) {
    const match = path.match(/^catalog\/(patterns|technologies|domains)\/([^/]+)\.md$/);
    if (match && match[2] !== "README") {
      const sample = match[1] === "domains" ? domains.has(match[2]) : entries.has(match[2]);
      (sample ? removed : kept).push(path);
      if (sample) continue;
    }
    files[path] = source.read(path);
  }
  const settings = parseDocument(files["catalog/catalog.yml"] ?? "");
  settings.set("name", name);
  settings.set("contactRoute", contactRoute);
  files["catalog/catalog.yml"] = String(settings);
  const comments = (files["catalog/reference-queries.yml"] ?? "").split("\n").filter((line) => line.startsWith("#"));
  files["catalog/reference-queries.yml"] = `${[...comments, "queries: []"].join("\n")}\n`;
  return { files, removed, kept };
}

/** @returns {string[]} One line per validation error, each naming its file. */
function planProblems(files) {
  const catalog = loadCatalog({ description: "the planned catalog", list: () => Object.keys(files).sort(), read: (path) => files[path] });
  return [...catalog.problems, ...validateCatalog({ head: catalog }).errors].map((finding) => `${finding.path}: ${finding.message}`);
}
```

Then `initCatalog`, for this task only up to the plan check:

```js
export async function initCatalog(argv, options = {}) {
  const root = resolve(options.root ?? process.cwd());
  const settings = parseArguments(argv);
  if (isInitialised(root)) throw new Error(ALREADY_INITIALISED);
  const plan = plannedCatalog(root, settings);
  const problems = planProblems(plan.files);
  if (problems.length > 0) {
    throw new Error(`init-catalog refuses: your own entries would not validate once the SampleCatalog is removed. Move them out of the sample's domains or add the domains they name, then run it again.\n- ${problems.join("\n- ")}`);
  }
  // Task 9 writes here.
  return { ...settings, removed: plan.removed, kept: plan.kept };
}
```

Check the finding shape before relying on it: open `scripts/catalog/findings.mjs` and use the
field names it gives a finding's file and message (the code above assumes `path` and `message`).
The B24 test needs the error to name `catalog/patterns/team-pattern.md` and `integration`.

Add to `package.json`, after the `seed` script: `"init-catalog": "node scripts/init-catalog.mjs"`.

- [ ] **Step 5: Run it and see it pass.** `node --test scripts/init-catalog.test.mjs` — Expected:
4 tests pass. Then `npm test` and `node scripts/check-ontology-terms.mjs` — both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(template): init-catalog checks its arguments and the planned catalog before writing (#13)"
git push
```

### Task 9: `init-catalog` writes

**Files:**
- Modify: `scripts/init-catalog.mjs`
- Test: `scripts/init-catalog.test.mjs`

**Interfaces:**

```js
/** The compiled narrative for zero fragments, so the copy passes the Narrative check (B11). */
export const EMPTY_NARRATIVE = `<!-- GENERATED BY PROJECT NARRATIVE. Edit fragments, not this file. -->

# Project Narrative

This document records what was asked, what was decided, why, and what followed.

## Index

| # | Date | Title | Kind | Decision summary |
|---|---|---|---|---|


---

`;
/** What init-catalog prints after it finishes, about releases published while the team tried the sample out (B26). */
export const SAMPLE_RELEASE_NOTE = "If this copy published releases while you tried the sample out, those releases hold sample content. The first publication after you merge this change becomes the latest release. To delete the sample releases: gh release list --json tagName --jq '.[].tagName' | xargs -n1 gh release delete --cleanup-tag --yes";
/**
 * @param {string} text  CODEOWNERS.
 * @param {string[]} stewards  Logins or org/team, without @.
 * @returns {string} Every rule line's owners replaced by the stewards; comments and blank lines kept (B10).
 */
export function rewriteCodeOwners(text, stewards) {}
```

- [ ] **Step 1: Write the failing tests.** Append to `scripts/init-catalog.test.mjs` (add
`existsSync`, `readdirSync`, `readFileSync` to the `node:fs` import, `spawnSync` from
`node:child_process`, and `EMPTY_NARRATIVE`, `rewriteCodeOwners`, `SAMPLE_RELEASE_NOTE`,
`templateHistory`, `templateOnlyTests` to the `./init-catalog.mjs` import):

```js
const read = (root, path) => readFileSync(join(root, path), "utf8");

test("B9: writes the name and contact route, removes the sample, empties the queries, keeps templates, vocabulary and search settings", async () => {
  const root = scratchCopy();
  const vocabulary = read(root, "catalog/applicability-vocabulary.yml");
  const search = read(root, "catalog/search.yml");
  await initCatalog(ARGS, { root });
  assert.match(read(root, "catalog/catalog.yml"), /^name: Acme catalog$/m);
  assert.match(read(root, "catalog/catalog.yml"), /^contactRoute: Raise an issue in acme\/catalog$/m);
  assert.match(read(root, "catalog/catalog.yml"), /^# Optional, for the catalog-import skill/m, "comments are kept");
  for (const folder of ["patterns", "technologies"]) assert.deepEqual(existsSync(join(root, "catalog", folder)) ? readdirSync(join(root, "catalog", folder)) : [], []);
  assert.deepEqual(readdirSync(join(root, "catalog/domains")), ["README.md"]);
  assert.match(read(root, "catalog/reference-queries.yml"), /^queries: \[\]$/m);
  assert.equal(read(root, "catalog/applicability-vocabulary.yml"), vocabulary);
  assert.equal(read(root, "catalog/search.yml"), search);
  assert.ok(existsSync(join(root, "catalog/templates/pattern.md")));
});

test("B23: keeps a team's own entries and domains, removes edited sample entries, and lists both", async () => {
  const root = scratchCopy();
  writeFiles(root, {
    "catalog/domains/payments.md": "---\nid: payments\nname: Payments\ndescription: How applications take and refund payments.\n---\n",
    "catalog/patterns/team-pattern.md": entryMarkdown({ id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["payments"] }, POSITIVE_SECTIONS),
    "catalog/patterns/circuit-breaker.md": read(root, "catalog/patterns/circuit-breaker.md").replace("title: Circuit breaker", "title: Edited breaker"),
  });
  const { removed, kept } = await initCatalog(ARGS, { root });
  assert.ok(removed.includes("catalog/patterns/circuit-breaker.md"));
  assert.deepEqual(kept.sort(), ["catalog/domains/payments.md", "catalog/patterns/team-pattern.md"]);
  assert.ok(existsSync(join(root, "catalog/patterns/team-pattern.md")));
  assert.equal(existsSync(join(root, "catalog/patterns/circuit-breaker.md")), false);
});

test("B10: rewrites code owners and keeps comments and blank lines", () => {
  const text = "# Default owner\n* @old-owner\n\n# Catalog content\n/catalog/ @old-owner @another\n";
  assert.equal(rewriteCodeOwners(text, ["acme-architects", "acme/reviewers"]), "# Default owner\n* @acme-architects @acme/reviewers\n\n# Catalog content\n/catalog/ @acme-architects @acme/reviewers\n");
});

test("B10, B11: the copy's CODEOWNERS names the stewards and its narrative is empty", async () => {
  const root = scratchCopy();
  await initCatalog([...ARGS, "--steward", "@acme/reviewers"], { root });
  const owners = read(root, ".github/CODEOWNERS").split("\n").filter((line) => line.trim() && !line.startsWith("#"));
  for (const line of owners) assert.match(line, / @acme-architects @acme\/reviewers$/);
  assert.equal(read(root, "Narrative.md"), EMPTY_NARRATIVE);
  assert.deepEqual(readdirSync(join(root, "narrative/entries")), [".gitkeep"]);
});

test("B12: removes the planning history and the template-only tests, and keeps the SampleCatalog, feature documents and ADRs", async () => {
  const root = scratchCopy();
  await initCatalog(ARGS, { root });
  for (const path of [...templateHistory, ...templateOnlyTests]) assert.equal(existsSync(join(root, path)), false, path);
  for (const path of ["test/fixtures/sample-catalog/catalog.yml", "docs/features/sample-catalog/feature.md", "docs/adr/0012-sample-fixture-and-frozen-acceptance-baseline.md"]) assert.ok(existsSync(join(root, path)), path);
});

test("B32: the README, the AGENTS.md line and the narrative title name the new catalog", async () => {
  const root = scratchCopy();
  const schema = read(root, "schemas/semantic-index.v1.schema.json");
  await initCatalog(ARGS, { root });
  assert.match(read(root, "README.md"), /^# Acme catalog\n\nAcme catalog is an architecture catalog made from \[architecture-catalog-template\]/);
  assert.doesNotMatch(read(root, "README.md"), /^# Architecture Catalog Template/m);
  assert.match(read(root, "AGENTS.md"), /^Acme catalog: an architecture catalog made from architecture-catalog-template\.$/m);
  assert.doesNotMatch(read(root, "AGENTS.md"), /^architecture-catalog-template: a GitHub template/m);
  assert.equal(JSON.parse(read(root, ".project-narrative.json")).title, "Acme catalog — Project Narrative");
  assert.equal(read(root, "schemas/semantic-index.v1.schema.json"), schema);
});

test("B26: the command prints what it removed and kept, and the sample-release note", () => {
  const root = scratchCopy();
  const result = spawnSync(process.execPath, ["scripts/init-catalog.mjs", ...ARGS], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Initialised Acme catalog for @acme-architects\./m);
  assert.match(result.stdout, /^Removed 9 SampleCatalog file\(s\); kept 0 of your own\.$/m);
  assert.ok(result.stdout.includes(SAMPLE_RELEASE_NOTE));
});
```

- [ ] **Step 2: Run it and see it fail.** `node --test scripts/init-catalog.test.mjs` — Expected:
the new tests FAIL.

- [ ] **Step 3: Write the code.** In `scripts/init-catalog.mjs` add the constants above and:

```js
export function rewriteCodeOwners(text, stewards) {
  const owners = stewards.map((login) => `@${login}`).join(" ");
  return text.split("\n").map((line) => (!line.trim() || line.trimStart().startsWith("#") ? line : `${line.trim().split(/\s+/)[0]} ${owners}`)).join("\n");
}

/** Replaces everything before the README's first "## " heading (all of it when there is none). */
function readmeIntro(text, name) {
  const intro = `# ${name}\n\n${name} is an architecture catalog made from [architecture-catalog-template](https://github.com/jamiemitchellconsultants/architecture-catalog-template). Its catalog content is in \`catalog/\`; the toolkit that validates, indexes and publishes it came with the template.\n\nThis repository uses Pencils Down. See [AGENTS.md](AGENTS.md) for the feature lifecycle and\n[the ontology](docs/ontology.md) for catalog terminology.\n\n`;
  const at = text.search(/^## /m);
  return at === -1 ? intro : intro + text.slice(at);
}

/** Replaces the paragraph under "## What this repository is". */
function agentsLine(text, name) {
  return text.replace(/(## What this repository is\n\n)[^\n]+(?:\n[^\n#][^\n]*)*/, `$1${name}: an architecture catalog made from architecture-catalog-template.`);
}
```

Replace the `// Task 9 writes here.` line with these writes, in this order (imports: add
`mkdirSync`, `rmSync`, `writeFileSync` from `node:fs`, `dirname` from `node:path`, and
`run as runBuild` from `./catalog/commands/build.mjs`):

1. For each `plan.removed` path, `rmSync(join(root, path))`.
2. Write `catalog/catalog.yml` and `catalog/reference-queries.yml` from `plan.files`.
3. `.github/CODEOWNERS` ← `rewriteCodeOwners(…, settings.stewards)`.
4. Delete every `*.md` in `narrative/entries/`, write `narrative/entries/.gitkeep` as `""`, write
   `Narrative.md` ← `EMPTY_NARRATIVE`.
5. `README.md` ← `readmeIntro(…, settings.name)`; `AGENTS.md` ← `agentsLine(…, settings.name)`;
   `.project-narrative.json` ← its JSON with `title` set to `` `${settings.name} — Project Narrative` ``,
   written with `JSON.stringify(value, null, 2) + "\n"`.
6. `rmSync(join(root, path), { recursive: true, force: true })` for every `templateHistory` and
   `templateOnlyTests` path.
7. `await runBuild([], { cwd: root, stdout: () => {}, stderr: () => {}, env: {} })`.

Then the command line, at the end of the file:

```js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { name, stewards, removed, kept } = await initCatalog(process.argv.slice(2));
    console.log(`Initialised ${name} for ${stewards.map((login) => `@${login}`).join(" ")}.`);
    console.log(`Removed ${removed.length} SampleCatalog file(s); kept ${kept.length} of your own.`);
    for (const path of kept) console.log(`  kept ${path}`);
    console.log("Review the changes, commit them on a branch and open a pull request.");
    console.log(SAMPLE_RELEASE_NOTE);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
```

The B26 test expects 9 removed files: six entries and three domains.

- [ ] **Step 4: Run it and see it pass.** `node --test scripts/init-catalog.test.mjs` — Expected:
all pass. Then `npm test` and `node scripts/check-ontology-terms.mjs` — both pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(template): init-catalog clears the SampleCatalog and gives the copy its own identity (#13)"
git push
```

### Task 10: The deployed layer in a copy

**Files:**
- Modify: `scripts/acceptance/run.mjs`, `scripts/acceptance/support.mjs`, `scripts/acceptance/fixtures.test.mjs`

**Interfaces:**

```js
// support.mjs
/** The deployed catalog's repository: CATALOG_ACCEPTANCE_REPOSITORY, else this checkout's origin, else the template (B27). */
export const DEPLOYED_REPOSITORY = process.env.CATALOG_ACCEPTANCE_REPOSITORY ?? originRepository(REPO_ROOT) ?? TEMPLATE_REPOSITORY;
// run.mjs
/** The message the deployed run prints when the copy has no deployed acceptance tests (B17). */
export const NO_DEPLOYED_TESTS = "There are no deployed acceptance tests in this catalog: init-catalog removed the template's, which check its own published sample.";
```

- [ ] **Step 1: Write the failing test.** In `scripts/acceptance/fixtures.test.mjs`, **Edit**. Replace:

```js
  const deployed = plan(["deployed"], {});
  assert.deepEqual(deployed.files.map((file) => file.split(/[\\/]/).pop()), ["contract-snapshot.deployed.acceptance.mjs", "deployed.acceptance.mjs"]);
  assert.equal(deployed.env.CATALOG_ACCEPTANCE_DEPLOYED, "1");
```

With:

```js
  const deployed = plan(["deployed"], {});
  for (const file of deployed.files) assert.match(file, /(^|[\\/])(deployed|[a-z0-9-]+\.deployed)\.acceptance\.mjs$/);
  assert.equal(deployed.env.CATALOG_ACCEPTANCE_DEPLOYED, "1");
  assert.ok(deployed.env.CATALOG_ACCEPTANCE_REPOSITORY, "B27: the deployed run always names a repository");
```

and append:

```js
test("B17: the deployed run with no deployed files says so and succeeds", () => {
  assert.equal(deployedSummary([]), NO_DEPLOYED_TESTS);
  assert.equal(deployedSummary(["x.deployed.acceptance.mjs"]), null);
});
```

importing `deployedSummary` and `NO_DEPLOYED_TESTS` from `./run.mjs`.

- [ ] **Step 2: Run it and see it fail.** `node --test scripts/acceptance/fixtures.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Write the code.** In `run.mjs`: export `NO_DEPLOYED_TESTS` and
`export function deployedSummary(files) { return files.length === 0 ? NO_DEPLOYED_TESTS : null; }`
(with JSDoc). In `plan`'s deployed branch, default the repository to
`values.repository ?? env.CATALOG_ACCEPTANCE_REPOSITORY ?? originRepository(ROOT) ?? TEMPLATE_REPOSITORY`
(import both from `../template-state.mjs`). In the main block, after `plan`, when `positionals` asked
for `deployed` and `deployedSummary(files)` is not null, print it and set `process.exitCode = 0`
without spawning. In `support.mjs`, change `DEPLOYED_REPOSITORY` as the interface shows.

- [ ] **Step 4: Run it and see it pass.** `node --test scripts/acceptance/fixtures.test.mjs`, then
`npm test`, `npm run acceptance` and `node scripts/check-ontology-terms.mjs` — all pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(acceptance): the deployed layer checks the copy's own repository, or says it has none (#13)"
git push
```

### Task 11: The copy passes its own tests

**Files:**
- Test: `scripts/init-catalog.test.mjs`

- [ ] **Step 1: Write the test.** Append:

```js
test("B13: a copy just initialised passes its own unit tests, and its local acceptance when asked", { timeout: 600_000 }, async () => {
  const root = scratchCopy();
  await initCatalog(ARGS, { root });
  const unit = spawnSync(process.execPath, ["--test", "scripts/**/*.test.mjs"], { cwd: root, encoding: "utf8", env: { ...process.env, GITHUB_REPOSITORY: "" } });
  assert.equal(unit.status, 0, unit.stdout.slice(-4000));
  if (process.env.CATALOG_COPY_ACCEPTANCE === "1") {
    const acceptance = spawnSync(process.execPath, ["scripts/acceptance/run.mjs", "local"], { cwd: root, encoding: "utf8" });
    assert.equal(acceptance.status, 0, acceptance.stdout.slice(-4000));
  }
});
```

- [ ] **Step 2: Run it.** `node --test --test-name-pattern=B13 scripts/init-catalog.test.mjs` —
Expected: PASS. If it fails, the failure is a test that still reads the live `catalog/` or the
copy's removed files: fix that test the way Task 4 did, not this one. Then run it once with
`CATALOG_COPY_ACCEPTANCE=1` and see it pass.

- [ ] **Step 3: Run everything.** `npm test`, `npm run acceptance` and
`node scripts/check-ontology-terms.mjs` — all pass.

- [ ] **Step 4: Commit and push**

```
git add -A
git commit -m "test(template): an initialised copy passes its own tests (#13)"
git push
```

**End of increment 2.** Wait for CI to be green, then post the handoff on #13: increment 2 done
(B9–B13, B15–B17, B23, B24, B26, B27, B32), next is increment 3 (`03-readme.md`). Stop.
