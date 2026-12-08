// Acceptance, local layer, for the sample catalog and init-catalog (feature #13,
// docs/features/sample-catalog/feature.md, User section). Each test runs one walkthrough's
// scenario as a person runs it: npm run seed and npm run init-catalog in a scratch copy of this
// repository, and search over an index of the SampleCatalog. Nothing here reaches GitHub, which is
// simulated where publication would write to it.
//
// The walkthroughs that start from a copy that has not been initialised skip in an initialised
// copy: init-catalog has already run there, and seed refuses by design (B28).

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { STRENGTHS } from "../catalog/model.mjs";
import { readQueries } from "../catalog/quality.mjs";
import { domainMarkdown, entryMarkdown, fakeRunner, gitRepoWithOrigin, POSITIVE_SECTIONS, tempDir, writeFiles } from "../catalog/test-support.mjs";
import { SAMPLE_RELEASE_NOTE, USAGE } from "../init-catalog.mjs";
import { SEED_REFUSAL, seedCatalog } from "../seed.mjs";
import { isInitialised, sampleFiles, sampleIds, TEMPLATE_MARKER, TEMPLATE_REPOSITORY } from "../template-state.mjs";
import { nestedTestEnv, scratchCopy } from "../template-test-support.mjs";
import { NO_DEPLOYED_TESTS } from "./run.mjs";
import { approvedCatalogFiles, buildLocalIndex, catalog, commitAll, DEPLOYED_REPOSITORY, MODEL_DIR, NEEDS_MODEL, REPO_ROOT, resultTitles, searchLocal } from "./support.mjs";

const NEEDS_FRESH_COPY = isInitialised(REPO_ROOT) ? "this walkthrough starts from a copy that has not been initialised; this one has been" : false;
const TEMPLATE_ORIGIN = `https://github.com/${TEMPLATE_REPOSITORY}.git`;
const ARGS = ["--name", "Acme catalog", "--contact-route", "Raise an issue in acme/catalog", "--steward", "acme-architects"];
const SNAPSHOT = "dist/catalog-snapshot.json";

const TEAM_DOMAIN = ["catalog/domains/payments.md", domainMarkdown({ id: "payments", name: "Payments", description: "How applications take and refund payments." })];
const TEAM_ENTRY = [
  "catalog/patterns/team-pattern.md",
  entryMarkdown({ id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["payments"] }, POSITIVE_SECTIONS),
];

/**
 * Runs a command in a folder, as a person types it.
 * @param {string} cwd
 * @param {string} command  npm, node or git.
 * @param {string[]} args
 * @param {Record<string, string>} [env]  Added to the environment, which nestedTestEnv makes safe
 *   for a nested node --test.
 * @returns {{code: number|null, out: string, err: string}}
 */
function sh(cwd, command, args, env = {}) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", env: nestedTestEnv(env), maxBuffer: 64 * 1024 * 1024 });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

/** @returns {string} git status --porcelain in the folder (Q1). */
const status = (root) => execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
const read = (root, path) => readFileSync(join(root, path), "utf8");

/**
 * Makes a clone whose catalog/ holds the SampleCatalog, written by seed and committed, with the
 * fake embedder's search settings, so it can be indexed and searched.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin> & {read: (path: string) => string}>}
 */
async function sampleClone() {
  const base = Object.fromEntries(Object.entries(approvedCatalogFiles()).filter(([path]) => path.startsWith("catalog/templates/") || path === "catalog/search.yml"));
  const clone = gitRepoWithOrigin({ ...base, [TEMPLATE_MARKER]: "" });
  await seedCatalog({ root: clone.root });
  commitAll(clone, "seed the SampleCatalog");
  return { ...clone, read: (path) => read(clone.root, path) };
}

/** @returns {Promise<any>} The snapshot built from the clone's local index. */
async function buildSnapshot(clone) {
  const result = await catalog(clone.root, ["snapshot", "--index", "dist/semantic-index.json", "--repository", DEPLOYED_REPOSITORY, "--out", SNAPSHOT]);
  assert.equal(result.code, 0, result.err);
  return JSON.parse(clone.read(SNAPSHOT));
}

/** The SampleCatalog's reference queries. */
const QUERIES = readQueries(sampleFiles()["catalog/reference-queries.yml"]);
/** The first reference query that expects the Required entry (B2, U13). */
const REQUIRED_QUERY = QUERIES.find(({ expect }) => expect === "entry:house-identity-provider");

// Outcome 1: the template publishes a working synthetic catalog

test("B1: an index and snapshot of the SampleCatalog hold every sample entry and domain, every strength, and both kinds", async () => {
  const clone = await sampleClone();
  const { index } = await buildLocalIndex(clone.root);
  const ids = sampleIds();
  const keys = new Set(index.records.map((record) => record.key));
  for (const id of ids.entries) assert.ok(keys.has(`entry:${id}`), `entry:${id}`);
  for (const id of ids.domains) assert.ok(keys.has(`domain:${id}`), `domain:${id}`);
  const snapshot = await buildSnapshot(clone);
  assert.deepEqual(snapshot.entries.map((entry) => entry.id).sort(), [...ids.entries].sort());
  assert.deepEqual([...new Set(snapshot.entries.map((entry) => entry.strength))].sort(), STRENGTHS.map((s) => s.toLowerCase()).sort());
  assert.deepEqual([...new Set(snapshot.entries.map((entry) => entry.kind))].sort(), ["pattern", "technology"]);
});

test("B2: the reviewed reference query finds the Required entry among the first five, shown as Required", { skip: NEEDS_MODEL }, async () => {
  assert.ok(REQUIRED_QUERY, "a reference query expects the Required entry");
  const clone = await sampleClone();
  await buildLocalIndex(clone.root, { real: true });
  const { code, out, err } = await searchLocal(clone.root, [REQUIRED_QUERY.query], { real: true });
  assert.equal(code, 0, err);
  assert.ok(resultTitles(out).slice(0, 5).includes("House identity provider"), out);
  assert.match(out, /House identity provider — TechnologyChoice, strength: Required/);
});

test("B2: narrowed to Required, search returns only Required entries, and the Prohibited entry names its Required alternative", async () => {
  const clone = await sampleClone();
  await buildLocalIndex(clone.root);
  const required = await searchLocal(clone.root, ["house identity provider sign in", "--strength", "Required"]);
  assert.equal(required.code, 0, required.err);
  const strengths = [...required.out.matchAll(/, strength: (\w+)$/gm)].map((m) => m[1]);
  assert.ok(strengths.length > 0, required.out);
  assert.deepEqual([...new Set(strengths)], ["Required"]);
  const prohibited = await searchLocal(clone.root, ["local user accounts usernames passwords"]);
  assert.match(prohibited.out, /Recorded alternatives: .*house-identity-provider \(Required\)/, prohibited.out);
});

test("B3: every sample entry's domain names an invented authority or contact route, from at least three domains", async () => {
  const clone = await sampleClone();
  await buildLocalIndex(clone.root);
  const snapshot = await buildSnapshot(clone);
  const domains = new Set(snapshot.entries.map((entry) => entry.domain?.name).filter(Boolean));
  assert.ok(domains.size >= 3, [...domains].join(", "));
  for (const entry of snapshot.entries) {
    const who = `${entry.domain?.authority ?? ""} ${entry.domain?.contactRoute ?? snapshot.contact}`;
    assert.match(who, /\(invented\)/, entry.id);
  }
  const ids = sampleIds().domains;
  for (const id of ["identity-and-access", "integration"]) assert.ok(ids.has(id), id);
  const search = await searchLocal(clone.root, ["circuit breaker slow downstream service"]);
  assert.match(search.out, /^ {3}(Who to ask|Authority): .*\(invented\)/m, search.out);
});

test("B4: filtered by stack or hosting, search returns only entries carrying that tag", async () => {
  const clone = await sampleClone();
  await buildLocalIndex(clone.root);
  const snapshot = await buildSnapshot(clone);
  for (const dimension of ["stack", "hosting"]) {
    const tagged = snapshot.entries.find((entry) => entry.applicability.some((tag) => tag.startsWith(`${dimension}:`)));
    assert.ok(tagged, `an entry carries a ${dimension} tag`);
    const tag = tagged.applicability.find((t) => t.startsWith(`${dimension}:`));
    const { code, out, err } = await searchLocal(clone.root, [tagged.title, "--tag", tag]);
    assert.equal(code, 0, err);
    const ids = [...out.matchAll(/^ {3}id: ([a-z0-9-]+)$/gm)].map((m) => m[1]);
    assert.ok(ids.includes(tagged.id), out);
    for (const id of ids) assert.ok(snapshot.entries.find((entry) => entry.id === id).applicability.includes(tag), `${id} carries ${tag}`);
  }
  assert.deepEqual(Object.keys(parse(clone.read("catalog/applicability-vocabulary.yml")).dimensions).sort(), ["hosting", "stack", "workload-type"]);
});

test("B5: measured at publication, every reference query names a SampleCatalog record, and the quality report is written", { skip: NEEDS_MODEL }, async () => {
  const clone = await sampleClone();
  const { index } = await buildLocalIndex(clone.root, { real: true });
  const keys = new Set(index.records.map((record) => record.key));
  for (const { expect } of QUERIES) assert.ok(keys.has(expect), expect);
  const { code, err } = await catalog(clone.root, ["quality", "--index", "dist/semantic-index.json", "--model-dir", MODEL_DIR, "--out", "dist/quality-report.md"]);
  assert.equal(code, 0, err);
  assert.match(clone.read("dist/quality-report.md"), new RegExp(`Reference queries: ${QUERIES.length}\\. Found in the first 5 results: \\d+`));
});

// Outcome 2: the sample stays synthetic

/**
 * A scratch copy whose origin is the template. scratchCopy commits its node_modules link, which a
 * real checkout never tracks, so it is untracked here before the guard lists the tracked files.
 */
function templateCopy() {
  const root = scratchCopy(TEMPLATE_ORIGIN);
  sh(root, "git", ["rm", "-q", "--cached", "node_modules"]);
  writeFileSync(join(root, ".git/info/exclude"), "node_modules\n");
  sh(root, "git", ["commit", "-q", "-m", "untrack node_modules"]);
  return root;
}

/** Runs the guard test in a copy, as CI does in the given repository. */
const guard = (root, repository) => sh(root, process.execPath, ["--test", "scripts/template.test.mjs"], { GITHUB_REPOSITORY: repository });

test("B6: in the template, an edited catalog file fails npm test, naming the file and npm run seed", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = templateCopy();
  writeFileSync(join(root, "catalog/patterns/circuit-breaker.md"), read(root, "catalog/patterns/circuit-breaker.md").replace("title: Circuit breaker", "title: Edited breaker"));
  const result = guard(root, TEMPLATE_REPOSITORY);
  assert.notEqual(result.code, 0);
  assert.match(result.out, /catalog\/patterns\/circuit-breaker\.md/);
  assert.match(result.out, /npm run seed/);
});

test("B7: in the template, a kept file naming a listed organisation fails npm test, naming the file, the line and the name", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = templateCopy();
  const name = read(root, "test/fixtures/real-organisations.txt").split("\n").map((line) => line.trim()).find((line) => line && !line.startsWith("#"));
  writeFiles(root, { "docs/team-note.md": `# Note\n\nWe copied this from ${name.toLowerCase()}.\n` });
  sh(root, "git", ["add", "docs/team-note.md"]);
  const result = guard(root, TEMPLATE_REPOSITORY);
  assert.notEqual(result.code, 0);
  assert.ok(result.out.includes(`docs/team-note.md:3: ${name}`), result.out);
});

test("B8: in the template, a fixture README that no longer says the content is invented fails npm test", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = templateCopy();
  writeFileSync(join(root, "test/fixtures/sample-catalog/README.md"), "# Sample catalog\n");
  const result = guard(root, TEMPLATE_REPOSITORY);
  assert.notEqual(result.code, 0);
  assert.match(result.out, /B8: the SampleCatalog's README says it is invented/);
});

test("B25: in a copy being tried out, with its own trial entry, the guard tests skip, saying they apply only in the template", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  writeFiles(root, Object.fromEntries([TEAM_DOMAIN, TEAM_ENTRY]));
  const result = guard(root, "acme/catalog");
  assert.equal(result.code, 0, result.out);
  assert.equal((result.out.match(/# applies only in the template repository/g) ?? []).length, 3, result.out);
});

// Outcome 3: starting a catalog takes one command

const init = (root, args = ARGS) => sh(root, "npm", ["run", "--silent", "init-catalog", "--", ...args]);

test("B9, B10, B11, B12, B23, B26, B32: one init-catalog in a copy with a team's trial entry gives an empty catalog owned by its stewards", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  writeFiles(root, Object.fromEntries([TEAM_DOMAIN, TEAM_ENTRY]));
  writeFileSync(join(root, "catalog/patterns/circuit-breaker.md"), read(root, "catalog/patterns/circuit-breaker.md").replace("title: Circuit breaker", "title: Edited breaker"));
  const vocabulary = read(root, "catalog/applicability-vocabulary.yml");
  const result = init(root, [...ARGS, "--steward", "@acme/reviewers"]);
  assert.equal(result.code, 0, result.err);

  const settings = parse(read(root, "catalog/catalog.yml"));
  assert.equal(settings.name, "Acme catalog");
  assert.equal(settings.contactRoute, "Raise an issue in acme/catalog");
  assert.deepEqual(readdirSync(join(root, "catalog/patterns")), ["team-pattern.md"]);
  assert.deepEqual(existsSync(join(root, "catalog/technologies")) ? readdirSync(join(root, "catalog/technologies")) : [], []);
  assert.deepEqual(readdirSync(join(root, "catalog/domains")).sort(), ["README.md", "payments.md"]);
  assert.match(read(root, "catalog/reference-queries.yml"), /^queries: \[\]$/m);
  assert.equal(read(root, "catalog/applicability-vocabulary.yml"), vocabulary);
  assert.ok(existsSync(join(root, "catalog/templates/pattern.md")));
  assert.equal(sh(root, process.execPath, ["scripts/catalog.mjs", "build", "--check"]).code, 0, "generated text is in step");

  for (const line of read(root, ".github/CODEOWNERS").split("\n").filter((l) => l.trim() && !l.startsWith("#"))) assert.match(line, / @acme-architects @acme\/reviewers$/);
  assert.deepEqual(readdirSync(join(root, "narrative/entries")), [".gitkeep"]);
  for (const path of ["docs/superpowers", "docs/detailed-implementations", "scripts/template.test.mjs", "scripts/init-catalog.test.mjs", "scripts/acceptance/deployed.acceptance.mjs", "scripts/acceptance/contract-snapshot.deployed.acceptance.mjs"]) {
    assert.equal(existsSync(join(root, path)), false, `${path} is removed`);
  }
  for (const path of ["test/fixtures/sample-catalog/catalog.yml", "docs/features/sample-catalog/feature.md", "docs/adr/0011-one-time-initialiser-and-template-state.md"]) assert.ok(existsSync(join(root, path)), `${path} stays`);

  assert.match(read(root, "README.md"), /^# Acme catalog\n\nAcme catalog is an architecture catalog made from \[architecture-catalog-template\]/);
  assert.match(read(root, "AGENTS.md"), /^Acme catalog: an architecture catalog made from architecture-catalog-template\.$/m);
  assert.equal(JSON.parse(read(root, ".project-narrative.json")).title, "Acme catalog — Project Narrative");

  assert.match(result.out, /^Removed 9 SampleCatalog file\(s\); kept 2 of your own\.$/m, "counts the removed sample files, the edited one among them");
  assert.match(result.out, /^ {2}kept catalog\/domains\/payments\.md$/m);
  assert.match(result.out, /^ {2}kept catalog\/patterns\/team-pattern\.md$/m);
  assert.ok(result.out.includes(SAMPLE_RELEASE_NOTE), result.out);
  assert.match(result.out, /gh release /, "gives the gh command that deletes the sample releases");
});

/** Runs a refusal and checks it changes no file (Q1). */
function refuses(root, run, pattern) {
  const before = status(root);
  const result = run();
  assert.notEqual(result.code, 0);
  assert.match(`${result.out}${result.err}`, pattern);
  assert.equal(status(root), before, "git status --porcelain is unchanged");
}

test("B24, Q1: init-catalog refuses a kept entry in a sample domain, naming the file and the sample id, and changes no file", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  writeFiles(root, { "catalog/patterns/team-pattern.md": entryMarkdown({ id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS) });
  refuses(root, () => init(root), /catalog\/patterns\/team-pattern\.md[\s\S]*integration/);
});

test("B15, Q1: init-catalog refuses in a copy already initialised, and changes no file", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  rmSync(join(root, TEMPLATE_MARKER));
  execFileSync("git", ["-C", root, "commit", "-q", "-am", "initialised"]);
  refuses(root, () => init(root), /already initialised/);
});

test("B16, Q1: init-catalog refuses missing, empty and unknown arguments, naming each problem and the usage, and changes no file", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  const usage = new RegExp(USAGE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  refuses(root, () => init(root, []), /--name is required[\s\S]*--contact-route is required[\s\S]*at least one --steward is required/);
  refuses(root, () => init(root, []), usage);
  refuses(root, () => init(root, ["--name", " ", "--contact-route", "x", "--steward", "a"]), /--name is required/);
  refuses(root, () => init(root, [...ARGS, "--colour", "blue"]), /unknown option --colour/);
});

/** One copy, initialised and committed, shared by B13, B17 and B33. */
let initialised;
function initialisedCopy() {
  if (initialised) return initialised;
  const root = scratchCopy();
  assert.equal(init(root).code, 0);
  sh(root, "git", ["add", "-A"]);
  sh(root, "git", ["commit", "-q", "-m", "init-catalog"]);
  initialised = root;
  return root;
}

test("B13, B33: a copy just initialised passes npm test and npm run acceptance, with an empty catalog/", { skip: NEEDS_FRESH_COPY, timeout: 900_000 }, () => {
  const root = initialisedCopy();
  const unit = sh(root, "npm", ["test"], { GITHUB_REPOSITORY: "" });
  assert.equal(unit.code, 0, unit.out.slice(-4000));
  const acceptance = sh(root, "npm", ["run", "acceptance"], { CATALOG_MODEL_DIR: "" });
  assert.equal(acceptance.code, 0, acceptance.out.slice(-4000));
});

test("B17: in an initialised copy, npm run acceptance:deployed says there are no deployed acceptance tests and exits 0", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = initialisedCopy();
  const result = sh(root, "npm", ["run", "--silent", "acceptance:deployed"]);
  assert.equal(result.code, 0, result.err);
  assert.equal(result.out.trim(), NO_DEPLOYED_TESTS);
});

test("B27: in a copy not yet initialised, the deployed run checks the copy's own repository, from its origin", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, async () => {
  const root = scratchCopy("git@github.com:acme/catalog.git");
  const { plan } = await import(pathToFileURL(join(root, "scripts/acceptance/run.mjs")).href);
  const env = { ...process.env };
  delete env.CATALOG_ACCEPTANCE_REPOSITORY;
  assert.equal(plan(["deployed"], env).env.CATALOG_ACCEPTANCE_REPOSITORY, "acme/catalog");
});

test("B30: publishing a catalog with sample entries says how many in the release description; one without says nothing", async () => {
  const describe = async (clone) => {
    await buildLocalIndex(clone.root);
    await buildSnapshot(clone);
    let body;
    const upload = "https://uploads.github.com/repos/o/r/releases/9/assets";
    const { runner } = fakeRunner({
      "POST repos/{owner}/{repo}/releases": (args, options) => {
        body = JSON.parse(options.input).body;
        return { id: 9, tag_name: "index-x", upload_url: `${upload}{?name,label}`, assets: [] };
      },
      [`POST ${upload}?name=catalog-snapshot.json`]: "{}",
      [`POST ${upload}?name=semantic-index.json`]: "{}",
    });
    const revision = clone.run("rev-parse", "HEAD");
    const result = await catalog(clone.root, ["publish", "create", "--revision", revision, "--dir", "dist", "--contract-commit", "4f711add33108434004a6a8fe0068a5b89d6716d"], { runner });
    assert.equal(result.code, 0, result.err);
    return body;
  };
  const sample = await sampleClone();
  const count = sampleIds().entries.size;
  assert.match(await describe(sample), new RegExp(`Sample content: ${count} entries in this release are invented sample content from architecture-catalog-template`));

  const base = Object.fromEntries(Object.entries(approvedCatalogFiles()).filter(([path]) => path.startsWith("catalog/templates/") || path === "catalog/search.yml"));
  const ownRepo = gitRepoWithOrigin({ ...base, "catalog/catalog.yml": "name: Acme catalog\ncontactRoute: Raise an issue in acme/catalog\n", "catalog/applicability-vocabulary.yml": sample.read("catalog/applicability-vocabulary.yml"), "catalog/reference-queries.yml": "queries: []\n", ...Object.fromEntries([TEAM_DOMAIN, TEAM_ENTRY]) });
  const own = { ...ownRepo, read: (path) => read(ownRepo.root, path) };
  assert.equal((await catalog(own.root, ["build"])).code, 0);
  commitAll(own, "build");
  assert.doesNotMatch(await describe(own), /Sample content/);
});

test("B31: the SampleCatalog's name and contact route, as the snapshot shows them, say it is an invented sample", async () => {
  const clone = await sampleClone();
  await buildLocalIndex(clone.root);
  const snapshot = await buildSnapshot(clone);
  assert.match(snapshot.name, /sample/i);
  assert.match(snapshot.name, /invented/i);
  assert.match(snapshot.contact, /invented/i);
});

test("B18: following the README's steps in a fresh copy, its init-catalog command initialises it", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  const readme = read(root, "README.md");
  const section = readme.slice(readme.indexOf("## Start a catalog from this template"), readme.indexOf("## See it with sample data"));
  const command = section.split("\n").map((line) => line.trim()).find((line) => line.startsWith("npm run init-catalog"));
  assert.ok(command, "the README gives the init-catalog command");
  const result = sh(root, "bash", ["-c", command]);
  assert.equal(result.code, 0, result.err);
  assert.equal(parse(read(root, "catalog/catalog.yml")).name, "Your catalog");
  for (const text of ["Use this template", "protect `main`", "required-checks --apply", ".pencils-down/catalog.json"]) assert.ok(section.includes(text), text);
  assert.match(sh(REPO_ROOT, process.execPath, ["scripts/catalog.mjs", "help"]).out, /required-checks .*--apply/);
});

// Outcome 4: the sample can always be seen again

test("B22: the README points at the template's releases, and npm run seed loads the sample into a checkout not yet initialised", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  const readme = read(root, "README.md");
  const section = readme.slice(readme.indexOf("## See it with sample data"));
  assert.ok(section.includes(`https://github.com/${TEMPLATE_REPOSITORY}/releases`));
  rmSync(join(root, "catalog/patterns"), { recursive: true });
  const result = sh(root, "npm", ["run", "--silent", "seed"]);
  assert.equal(result.code, 0, result.err);
  assert.ok(existsSync(join(root, "catalog/patterns/circuit-breaker.md")));
});

test("B29: npm run seed restores an edited sample file, keeps a team's entry, and a second run changes nothing", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  const original = read(root, "catalog/patterns/circuit-breaker.md");
  writeFiles(root, { "catalog/patterns/circuit-breaker.md": original.replace("title: Circuit breaker", "title: Edited breaker"), ...Object.fromEntries([TEAM_DOMAIN, TEAM_ENTRY]) });
  assert.equal(sh(root, "npm", ["run", "--silent", "seed"]).code, 0);
  assert.equal(read(root, "catalog/patterns/circuit-breaker.md"), original);
  assert.ok(existsSync(join(root, TEAM_ENTRY[0])));
  const after = status(root);
  assert.equal(sh(root, "npm", ["run", "--silent", "seed"]).code, 0);
  assert.equal(status(root), after);
});

test("B28, Q1: npm run seed refuses in an initialised copy, pointing at the template's releases, and changes no file", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = scratchCopy();
  rmSync(join(root, TEMPLATE_MARKER));
  execFileSync("git", ["-C", root, "commit", "-q", "-am", "initialised"]);
  refuses(root, () => sh(root, "npm", ["run", "--silent", "seed"]), new RegExp(SEED_REFUSAL.slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

// Quality attributes

test("Q2: seed and init-catalog each finish in under 60 seconds with every network connection refused", { skip: NEEDS_FRESH_COPY, timeout: 300_000 }, () => {
  const blocker = join(tempDir("no-network-"), "block.mjs");
  writeFileSync(
    blocker,
    'import net from "node:net";\nnet.Socket.prototype.connect = function () { throw new Error("network blocked by acceptance Q2"); };\nglobalThis.fetch = () => { throw new Error("network blocked by acceptance Q2"); };\n',
  );
  const root = scratchCopy();
  rmSync(join(root, "catalog/patterns"), { recursive: true });
  for (const args of [["scripts/seed.mjs"], ["scripts/init-catalog.mjs", ...ARGS]]) {
    const started = Date.now();
    const result = sh(root, process.execPath, ["--import", pathToFileURL(blocker).href, ...args]);
    const took = Date.now() - started;
    assert.equal(result.code, 0, `${args[0]}: ${result.err}`);
    assert.ok(took < 60_000, `${args[0]} took ${took} ms`);
  }
});

test("Q3: in the template, the guard tests add under 5 seconds to npm test", { skip: NEEDS_FRESH_COPY, timeout: 120_000 }, () => {
  const root = templateCopy();
  const started = Date.now();
  const result = guard(root, TEMPLATE_REPOSITORY);
  const took = Date.now() - started;
  assert.equal(result.code, 0, result.out);
  assert.ok(took < 5_000, `the guard tests took ${took} ms`);
});
