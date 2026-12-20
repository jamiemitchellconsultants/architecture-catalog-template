// Acceptance, local layer, for Repository export import (feature #44,
// docs/features/repository-export-import/feature.md, User section). Each test runs one
// walkthrough's scenario as a maintainer or their agent runs it: import-fetch of a GroupRepository
// whose content/_repository/ holds a code extract, import-cite, the validation rules, build, index,
// snapshot, propose --dry-run and import-compare, in a temporary clone of the approved catalog.
// The GroupRepository is a local Git repository holding the extract fixtures that
// confluence-ontology-import's renderer wrote. Nothing here reaches GitHub or a SourceRepository.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { readManifest } from "../catalog/import-fetch.mjs";
import { entryMarkdown, extractFiles, fakeRunner, gitRepoWith, POSITIVE_SECTIONS } from "../catalog/test-support.mjs";
import { sampleFiles } from "../template-state.mjs";
import { acceptanceClone, buildLocalIndex, catalog, CHECK, commitAll, DEPLOYED_REPOSITORY, entryRecord, REPO_ROOT } from "./support.mjs";

/** The SourceRepository both fixture exports read. */
const SOURCE = "https://github.com/example-org/fare-engine";
/** The commit the first export read. */
const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const STORAGE = "content/_repository/storage-01.md";
const ENTRY = "catalog/technologies/fare-cache.md";

/**
 * Makes a GroupRepository whose first commit holds a Confluence page and the v1 extract.
 * @returns {ReturnType<typeof gitRepoWith> & {reexport: () => string}} reexport commits the v2
 *   extract, as a later Repository export does, and returns the new commit.
 */
function groupRepository() {
  const group = gitRepoWith({ "pages/fares.md": "# Fares\n\nFares are priced nightly.\n", ...extractFiles("v1") });
  const reexport = () => {
    for (const [path, text] of Object.entries(extractFiles("v2"))) writeFileSync(join(group.root, path), text);
    group.run("add", "-A");
    group.run("-c", "user.email=acceptance@example.com", "-c", "user.name=Acceptance", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "Re-export");
    return group.run("rev-parse", "HEAD");
  };
  return { ...group, reexport };
}

/**
 * Runs import-fetch, as step 2 of the catalog-import skill does.
 * @param {string} cwd  The catalog clone.
 * @param {string[]} args  Options after "import-fetch".
 * @returns {Promise<{code: number, out: string, err: string, dir: string}>}
 */
async function importFetch(cwd, args) {
  const result = await catalog(cwd, ["import-fetch", ...args]);
  return { ...result, dir: /^Fetched .* into (\S+)$/m.exec(result.out)?.[1] };
}

/**
 * Writes the fare cache entry with the given sources, as a draft would hold them.
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @param {object[]} sources
 */
function writeEntry(clone, sources) {
  clone.write({
    [ENTRY]: entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
}

/** @returns {string} The catalog-import skill, as the Claude copy holds it. */
const skill = () => readFileSync(join(REPO_ROOT, ".claude/skills/catalog-import/SKILL.md"), "utf8");

test("#44 B1: fetching a group repository with an extract names the SourceRepository, its commit and each page with its facts in force", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const { code, out, dir } = await importFetch(clone.root, ["--repository", group.root]);
  try {
    assert.equal(code, 0);
    assert.match(out, new RegExp(`Code extract of ${SOURCE} at ${V1}: evidence of practice, never a recommendation or a strength\\.`));
    assert.match(out, /content\/_repository\/storage-01\.md \(storage\): 2 facts in force; 2 superseded/);
    assert.match(out, /content\/_repository\/messaging-01\.md \(messaging\): 1 fact in force/);
    assert.match(out, /content\/_repository\/identity-01\.md \(identity\): 0 facts in force; a knowledge gap/);
    assert.match(out, /Cite a fact with: node scripts\/catalog\.mjs import-cite --dir \S+ --fact <id>/);
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

test("#44 B2: fetching paths that leave out the extract behaves as before, with no extract reported or recorded", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const { code, out, dir } = await importFetch(clone.root, ["--repository", group.root, "--paths", "pages"]);
  try {
    assert.equal(code, 0);
    assert.doesNotMatch(out, /Code extract/);
    assert.equal(Object.hasOwn(readManifest(dir), "extract"), false);
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

test("#44 B5, B6, Q2: a page with a line the format lacks, or another commit in its header, is listed as unreadable and the rest is still read", async () => {
  const clone = acceptanceClone();
  const files = extractFiles("v1");
  files["content/_repository/messaging-01.md"] = files["content/_repository/messaging-01.md"].replace("- Confirmation:", "- Strength: required\n- Confirmation:");
  files["content/_repository/identity-01.md"] = files["content/_repository/identity-01.md"].replace(V1, "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a");
  const group = gitRepoWith({ "pages/fares.md": "# Fares\n", ...files });
  const { code, out, dir } = await importFetch(clone.root, ["--repository", group.root]);
  try {
    assert.equal(code, 0);
    assert.match(out, /content\/_repository\/messaging-01\.md: an extract page the toolkit cannot read: line \d+: expected /);
    assert.match(out, /content\/_repository\/identity-01\.md: an extract page for \S+ at 1d2c3b4a\S+, but the extract's manifest names \S+ at 07e5c3a1\S+/);
    assert.match(out, /content\/_repository\/storage-01\.md \(storage\): 2 facts in force/);
    assert.doesNotMatch(out, /messaging-01\.md \(messaging\)/);
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

test("#44 B9, B10, Q3: import-cite prints a fact's whole citation the same every time, and refuses superseded and unknown facts", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const { dir } = await importFetch(clone.root, ["--repository", group.root]);
  try {
    const first = await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F3"]);
    assert.equal(first.code, 0, first.err);
    assert.deepEqual(await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F3"]), first);
    const [citation] = parse(first.out);
    assert.deepEqual(citation, {
      repository: readManifest(dir).repository,
      path: STORAGE,
      revision: group.first,
      fact: "F3",
      sourceRepository: SOURCE,
      sourceCommit: V1,
      sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }],
    });
    const replaced = await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F2"]);
    assert.notEqual(replaced.code, 0);
    assert.match(replaced.err, /F2 is superseded.*F3/s);
    const gone = await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F4"]);
    assert.notEqual(gone.code, 0);
    assert.match(gone.err, /F4 is superseded/);
    const unknown = await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F99"]);
    assert.notEqual(unknown.code, 0);
    assert.match(unknown.err, /F99/);
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

test("#44 B11, B12, B22: a pasted fact citation passes the check; a short commit, a missing location and fact fields elsewhere fail, naming the field", async () => {
  const clone = acceptanceClone();
  const unchanged = await catalog(clone.root, CHECK);
  assert.equal(unchanged.code, 0, unchanged.out + unchanged.err);
  const group = groupRepository();
  const { dir } = await importFetch(clone.root, ["--repository", group.root]);
  try {
    const [citation] = parse((await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F3"])).out);
    writeEntry(clone, [citation]);
    assert.equal((await catalog(clone.root, ["build"])).code, 0);
    const passing = await catalog(clone.root, CHECK);
    assert.equal(passing.code, 0, passing.out + passing.err);

    writeEntry(clone, [{ ...citation, sourceCommit: V1.slice(0, 7) }]);
    const short = await catalog(clone.root, CHECK);
    assert.notEqual(short.code, 0);
    assert.match(short.out + short.err, /sourceCommit/);

    const { sourceLocations, ...noLocations } = citation;
    writeEntry(clone, [noLocations]);
    const missing = await catalog(clone.root, CHECK);
    assert.notEqual(missing.code, 0);
    assert.match(missing.out + missing.err, /sourceLocations/);

    writeEntry(clone, [{ ...citation, path: "pages/fares.md" }]);
    const elsewhere = await catalog(clone.root, CHECK);
    assert.notEqual(elsewhere.code, 0);
    assert.match(elsewhere.out + elsewhere.err, /fact belongs only on a citation of an extract page under content\/_repository\//);
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

test("#44 B13, B14: an entry citing a fact is indexed at format 1.3.0 with every field, snapshotted, and shows its evidence of practice block", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const { dir } = await importFetch(clone.root, ["--repository", group.root]);
  try {
    const [citation] = parse((await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", "F3"])).out);
    writeEntry(clone, [citation]);
    assert.equal((await catalog(clone.root, ["build"])).code, 0);
    const text = clone.read(ENTRY);
    assert.match(text, /Evidence of practice/);
    assert.match(text, /example-org\/fare-engine/);
    assert.match(text, /src\/FareRules\/Cache\.cs lines 3-40/);
    assert.match(text, /07e5c3a/);
    assert.match(text, /F3/);
    commitAll(clone, "add the fare cache");
    const { index } = await buildLocalIndex(clone.root);
    assert.equal(index.formatVersion, "1.3.0");
    assert.deepEqual(entryRecord(index, "fare-cache").sources.find((source) => source.fact === "F3"), citation);
    const snapshot = await catalog(clone.root, ["snapshot", "--index", "dist/semantic-index.json", "--repository", DEPLOYED_REPOSITORY, "--out", "dist/catalog-snapshot.json"]);
    assert.equal(snapshot.code, 0, snapshot.err);
    const entry = JSON.parse(clone.read("dist/catalog-snapshot.json")).entries.find((item) => item.id === "fare-cache");
    assert.ok(entry, "the snapshot holds the fare cache entry");
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

test("#44 B17: the pull request description says fact citations are evidence of practice that did not set strength, with each fact's confirmation", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const { dir } = await importFetch(clone.root, ["--repository", group.root]);
  try {
    const cite = async (fact) => parse((await catalog(clone.root, ["import-cite", "--dir", dir, "--fact", fact])).out)[0];
    writeEntry(clone, [await cite("F3"), await cite("F1")]);
    assert.equal((await catalog(clone.root, ["build"])).code, 0);
    const { runner } = fakeRunner({});
    const result = await catalog(clone.root, ["propose", "--branch", "catalog/import-fares", "--route", "RepositoryImport", "--fetched", dir, "--dry-run"], { runner });
    assert.equal(result.code, 0, result.out + result.err);
    assert.match(result.out, /## Evidence of practice/);
    assert.match(result.out, /did not set the entry's strength; the maintainer did\./);
    assert.match(result.out, /F3.*confirmed by someone who knows the system/);
    assert.match(result.out, /F1.*not confirmed by anyone who knows the system/);
  } finally {
    await importFetch(clone.root, ["--discard", dir]);
  }
});

/**
 * Cites the named facts from a first fetch, re-exports, fetches again and runs import-compare.
 * @param {string[]} facts  Fact ids to cite from the v1 extract with import-cite.
 * @param {object[]} [extra]  Further citations to add by hand, for facts import-cite refuses.
 * @returns {Promise<{code: number, out: string}>}
 */
async function reimport(facts, extra = []) {
  const clone = acceptanceClone();
  const group = groupRepository();
  const first = await importFetch(clone.root, ["--repository", group.root]);
  const sources = [];
  for (const fact of facts) sources.push(parse((await catalog(clone.root, ["import-cite", "--dir", first.dir, "--fact", fact])).out)[0]);
  const base = sources[0] ?? { repository: readManifest(first.dir).repository, path: STORAGE, revision: group.first, sourceRepository: SOURCE, sourceCommit: V1 };
  for (const item of extra) sources.push({ ...base, ...item });
  await importFetch(clone.root, ["--discard", first.dir]);
  writeEntry(clone, sources);
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  commitAll(clone, "add the fare cache");
  group.reexport();
  const second = await importFetch(clone.root, ["--repository", group.root]);
  try {
    const result = await catalog(clone.root, ["import-compare", "--entry", "fare-cache", "--dir", second.dir]);
    return { code: result.code, out: result.out, status: execFileSync("git", ["status", "--porcelain"], { cwd: clone.root, encoding: "utf8" }) };
  } finally {
    await importFetch(clone.root, ["--discard", second.dir]);
  }
}

test("#44 B18: a fact whose statement, paths and lines are unchanged after a re-export is reported unchanged, and no pull request is needed", async () => {
  const { code, out, status } = await reimport(["F1", "F5"]);
  assert.equal(code, 0);
  assert.match(out, /The cited content has not changed since it was cited\. No pull request is needed\./);
  assert.equal(status, "");
});

test("#44 B19: a fact superseded by a replacement is shown with its cause, reason and the replacement, and nothing is changed", async () => {
  const { out, status } = await reimport(["F3"]);
  assert.match(out, /F3 on content\/_repository\/storage-01\.md, cited at [0-9a-f]{40}: superseded \(lines-changed: src\/FareRules\/Cache\.cs changed at the cited lines\.\)/);
  assert.match(out, /Replaced by F6: Fare rules are cached in process memory for ten minutes\. \(src\/FareRules\/Cache\.cs lines 3-44\)/);
  assert.match(out, /Offer to cite .* with import-cite; change nothing until the maintainer chooses\./);
  assert.equal(status, "");
});

test("#44 B20: a fact superseded with nothing replacing it offers to remove the citation or keep it, and changes nothing", async () => {
  const { out, status } = await reimport([], [{ fact: "F4", sourceLocations: [{ path: "infra/snapshots.tf", lines: [5, 22] }] }]);
  assert.match(out, /Nothing replaces F4\. Offer to remove this citation, or to keep it at its cited revision; change nothing until the maintainer chooses\./);
  assert.equal(status, "");
});

test("#44 B21: a cited fact no fetched page holds is reported as one that cannot be checked, naming the page it was expected on", async () => {
  const { out } = await reimport([], [{ fact: "F9", sourceLocations: [{ path: "src/Gone.cs", lines: [1, 2] }] }]);
  assert.match(out, /F9 on content\/_repository\/storage-01\.md, cited at [0-9a-f]{40}: no page holds it at [0-9a-f]{40}, though a fact id is never removed, so it cannot be checked; it was expected on content\/_repository\/storage-01\.md/);
});

test("#44 B3, B4, B7, B8, B15, B16: the catalog-import skill drafts only from facts in force, skips gaps, refers to existing entries, orders domains by topic, and never sets strength from practice", () => {
  const text = skill();
  assert.match(text, /draw only on facts in force\. Name each superseded fact you skip, with its replacement when it has one\./);
  assert.match(text, /When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic\./);
  assert.match(text, /draft no duplicate: refer to that entry by its id/);
  assert.match(text, /list first the domains whose concerns include the facts' topic \(the topics `system` and `domain` match none\)/);
  assert.match(text, /Never propose, suggest or default a strength from an `ExtractedFact`/);
  assert.match(text, /offer no strength: ask for it with no default and no suggestion/);
  assert.match(text, /never quote an `ExtractPage` as a mandate/);
  assert.match(text, /ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`/);
});

test("#44 B23: the SampleCatalog has an entry citing a fact from an invented group repository and SourceRepository, which init-catalog removes as sample content", () => {
  const path = "catalog/technologies/managed-postgresql.md";
  const files = sampleFiles();
  assert.ok(Object.hasOwn(files, path), "the entry is sample content, so init-catalog removes it");
  assert.match(files[path], /fact: "?F2"?/);
  assert.match(files[path], /sample-org\/booking-knowledge/);
  assert.match(files[path], /sample-org\/booking-service/);
});

test("#44 Q1: the extract reader and import-cite reach no network and run no process; only import-fetch clones", () => {
  for (const file of ["scripts/catalog/extract.mjs", "scripts/catalog/commands/import-cite.mjs"]) {
    const text = readFileSync(join(REPO_ROOT, file), "utf8");
    assert.doesNotMatch(text, /from "node:(https?|net|child_process|dgram|tls)"/, file);
    assert.doesNotMatch(text, /\bfetch\(/, file);
    assert.doesNotMatch(text, /from "\.\.?\/(git|github)\.mjs"/, file);
  }
});
