// Template-only (removed by init-catalog): npm run init-catalog on scratch copies (B9–B16, B23,
// B24, B26, B32; B13 in its own test).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { entryMarkdown, POSITIVE_SECTIONS, tempDir, writeFiles } from "./catalog/test-support.mjs";
import { ALREADY_INITIALISED, EMPTY_NARRATIVE, initCatalog, rewriteCodeOwners, SAMPLE_RELEASE_NOTE, templateHistory, templateOnlyTests, USAGE } from "./init-catalog.mjs";
import { TEMPLATE_MARKER } from "./template-state.mjs";
import { nestedTestEnv, pencilsDownExample, scratchCopy, treeSnapshot } from "./template-test-support.mjs";

const ARGS = ["--name", "Acme catalog", "--contact-route", "Raise an issue in acme/catalog", "--steward", "acme-architects"];

test("treeSnapshot leaves out .git and node_modules, so a scratch copy's snapshot holds only its own files", () => {
  const root = tempDir("snapshot-");
  writeFiles(root, { "a.md": "a", ".git/HEAD": "ref", "node_modules/pkg/index.js": "x" });
  assert.deepEqual(Object.keys(treeSnapshot(root)), ["a.md"]);
});

test("nestedTestEnv lets a nested node --test fail, so B13 can see a copy's failing test", () => {
  const root = tempDir("nested-");
  writeFiles(root, { "fails.test.mjs": 'import { test } from "node:test";\ntest("fails", () => { throw new Error("boom"); });\n' });
  const result = spawnSync(process.execPath, ["--test", "fails.test.mjs"], { cwd: root, encoding: "utf8", env: nestedTestEnv() });
  assert.notEqual(result.status, 0, result.stdout);
});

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

test("Q1: refuses, naming the file, and changes no file when a file it rewrites is missing or unreadable", async () => {
  for (const [path, damage] of [[".github/CODEOWNERS", null], ["README.md", null], ["AGENTS.md", null], [".project-narrative.json", "not json"]]) {
    const root = scratchCopy();
    if (damage === null) rmSync(join(root, path));
    else writeFiles(root, { [path]: damage });
    await refuses(root, ARGS, (error) => error.message.startsWith("init-catalog refuses:") && error.message.includes(path));
  }
});

const read = (root, path) => readFileSync(join(root, path), "utf8");

test("B9: writes the name and contact route, removes the sample, empties the queries, keeps templates, vocabulary and search settings", async () => {
  const root = scratchCopy();
  const vocabulary = read(root, "catalog/applicability-vocabulary.yml");
  const search = read(root, "catalog/search.yml");
  await initCatalog(ARGS, { root });
  assert.match(read(root, "catalog/catalog.yml"), /^name: Acme catalog$/m);
  assert.match(read(root, "catalog/catalog.yml"), /^contactRoute: Raise an issue in acme\/catalog$/m);
  assert.match(read(root, "catalog/catalog.yml"), /^# Optional, for the catalog-import skill/m, "comments are kept");
  assert.match(read(root, "catalog/catalog.yml"), /^# The catalog's own settings\.$/m);
  assert.doesNotMatch(read(root, "catalog/catalog.yml"), /SampleCatalog|invented/, "the copy no longer says it is the sample");
  for (const folder of ["patterns", "technologies"]) assert.deepEqual(existsSync(join(root, "catalog", folder)) ? readdirSync(join(root, "catalog", folder)) : [], []);
  assert.deepEqual(readdirSync(join(root, "catalog/domains")), ["README.md"]);
  assert.match(read(root, "catalog/reference-queries.yml"), /^queries: \[\]$/m);
  assert.equal(read(root, "catalog/applicability-vocabulary.yml"), vocabulary);
  assert.equal(read(root, "catalog/search.yml"), search);
  assert.ok(existsSync(join(root, "catalog/templates/pattern.md")));
});

test("B21: removes every ExtractRecord in catalog/evidence/ with the rest of the sample", async () => {
  const root = scratchCopy();
  assert.ok(existsSync(join(root, "catalog/evidence/sample-org-booking-knowledge.yml")), "the seeded copy holds the sample's record");
  await initCatalog(ARGS, { root });
  assert.deepEqual(existsSync(join(root, "catalog/evidence")) ? readdirSync(join(root, "catalog/evidence")) : [], []);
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

test("B10: keeps inline comments, escaped spaces and ownerless rules", () => {
  const text = "* @old # default owner\n/path\\ with\\ space/ @old\n/generated/\n/vendor/ # nobody owns this\n\\#notes @old\n";
  assert.equal(rewriteCodeOwners(text, ["acme"]), "* @acme # default owner\n/path\\ with\\ space/ @acme\n/generated/\n/vendor/ # nobody owns this\n\\#notes @acme\n");
});

test("B10: writes a steward named twice only once", () => {
  assert.equal(rewriteCodeOwners("* @old\n", ["acme", "acme", "Acme", "acme/reviewers"]), "* @acme @acme/reviewers\n");
});

test("B10: a repeated --steward is reported once", async () => {
  const root = scratchCopy();
  const { stewards } = await initCatalog([...ARGS, "--steward", "@acme-architects"], { root });
  assert.deepEqual(stewards, ["acme-architects"]);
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
  assert.doesNotMatch(read(root, "README.md"), /^## (Start a catalog from this template|See it with sample data)$/m);
  assert.doesNotMatch(read(root, "README.md"), /npm run (init-catalog|seed)/, "no command that now refuses");
  assert.match(read(root, "README.md"), /^## Next steps$/m);
  assert.deepEqual(pencilsDownExample(read(root, "README.md")), pencilsDownExample(read(scratchCopy(), "README.md")), "the same example as the template's README");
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

test("B13: a copy just initialised passes its own unit tests, and its local acceptance when asked", { timeout: 600_000 }, async () => {
  const root = scratchCopy();
  await initCatalog(ARGS, { root });
  const unit = spawnSync(process.execPath, ["--test", "scripts/**/*.test.mjs"], { cwd: root, encoding: "utf8", env: nestedTestEnv({ GITHUB_REPOSITORY: "" }) });
  assert.equal(unit.status, 0, unit.stdout.slice(-4000));
  if (process.env.CATALOG_COPY_ACCEPTANCE === "1") {
    const acceptance = spawnSync(process.execPath, ["scripts/acceptance/run.mjs", "local"], { cwd: root, encoding: "utf8", env: nestedTestEnv() });
    assert.equal(acceptance.status, 0, acceptance.stdout.slice(-4000));
  }
});
