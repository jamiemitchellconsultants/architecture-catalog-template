// Acceptance, local layer, for Division evidence review and rollup (feature #60,
// docs/features/division-evidence-review/feature.md, User section). Each test runs one walkthrough's
// scenario as a maintainer or their agent runs it, in a temporary clone of the approved catalog:
// import-fetch of a local GroupRepository holding the extract fixtures, import-record, import-cite,
// the validation rules, the reviewer notice (printed, never posted), build, index, snapshot, search
// and propose --dry-run. Nothing here reaches GitHub, a division or a SourceRepository.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { entryMarkdown, extractFiles, fakeRunner, gitRepoWith, POSITIVE_SECTIONS, tempDir } from "../catalog/test-support.mjs";
import { sampleFiles } from "../template-state.mjs";
import { acceptanceClone, buildLocalIndex, catalog, CHECK, commitAll, DEPLOYED_REPOSITORY, entryRecord, REPO_ROOT, searchLocal } from "./support.mjs";

/** The SourceRepository the fixture extracts read. */
const SOURCE = "https://github.com/example-org/fare-engine";
/** The commit the first export read. */
const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const ENTRY = "catalog/technologies/fare-cache.md";
const DIVISION = "example-org/travel-division-ontology";
const DIVISION_COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

/**
 * Makes a GroupRepository whose first commit holds a Confluence page, the v1 extract and, when
 * given, the group's own configuration.
 * @param {object|string} [config]  The content of confluence-import.json, or none.
 * @returns {ReturnType<typeof gitRepoWith> & {reexport: () => string}} reexport commits the v2
 *   extract, as a later Repository export does, and returns the new commit.
 */
function groupRepository(config) {
  const files = { "pages/fares.md": "# Fares\n\nFares are priced nightly.\n", ...extractFiles("v1") };
  if (config !== undefined) files["confluence-import.json"] = typeof config === "string" ? config : JSON.stringify(config, null, 2);
  const group = gitRepoWith(files);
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
 * @param {string} repository  The group repository.
 * @returns {Promise<string>} The fetched folder.
 */
async function fetchGroup(cwd, repository) {
  const result = await catalog(cwd, ["import-fetch", "--repository", repository]);
  assert.equal(result.code, 0, result.err);
  return /^Fetched .* into (\S+)$/m.exec(result.out)[1];
}

/**
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @returns {string} The repository-relative path of the clone's only ExtractRecord.
 */
function onlyRecord(clone) {
  const names = readdirSync(join(clone.root, "catalog/evidence"));
  assert.equal(names.length, 1, names.join(", "));
  return `catalog/evidence/${names[0]}`;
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

/**
 * @param {string} cwd  The catalog clone.
 * @param {string} dir  A fetched folder.
 * @param {string} fact  A fact id.
 * @returns {Promise<object>} The citation import-cite prints for the fact.
 */
async function cite(cwd, dir, fact) {
  return parse((await catalog(cwd, ["import-cite", "--dir", dir, "--fact", fact])).out)[0];
}

/**
 * @param {string} out  What validate printed.
 * @returns {string[]} Its evidence-related warning lines.
 */
const warnings = (out) => out.split("\n").filter((line) => line.startsWith("warning ") && /catalog\/evidence\/|FactReview|ExtractRecord|evidence\./.test(line));

/**
 * Sets a top-level field of a record by hand, as a maintainer editing it does (B23).
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @param {string} path
 * @param {string} field
 * @param {string} value  The YAML value, as written.
 */
function setField(clone, path, field, value) {
  clone.write({ [path]: clone.read(path).replace(new RegExp(`^${field}: .*$`, "m"), `${field}: ${value}`) });
}

/**
 * Adds evidence settings to the clone's catalog/catalog.yml (B22).
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @param {string} lines  The evidence block's lines.
 */
function setEvidence(clone, lines) {
  clone.write({ "catalog/catalog.yml": `${clone.read("catalog/catalog.yml").trimEnd()}\nevidence:\n${lines}\n` });
}

test("#60 B1, Q2: recording a fetched group writes its ExtractRecord with the revision, SourceRepository, extract date and every fact, the same bytes every time", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  try {
    const first = await catalog(clone.root, ["import-record", "--fetched", dir]);
    assert.equal(first.code, 0, first.err);
    assert.match(first.out, /^catalog\/evidence\/\S+\.yml: 5 facts, 3 in force, 0 reviews kept, extract last changed \d{4}-\d{2}-\d{2}\n$/);
    const path = onlyRecord(clone);
    const text = clone.read(path);
    const record = parse(text);
    assert.equal(record.schemaVersion, 1);
    assert.equal(record.repository, group.root);
    assert.equal(record.revision, group.first);
    assert.deepEqual(record.source, { repository: SOURCE, commit: V1 });
    assert.match(record.exportedOn, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(record.facts.map((fact) => fact.id), ["F1", "F2", "F3", "F4", "F5"]);
    assert.deepEqual(record.facts.find((fact) => fact.id === "F2").superseded, { cause: "corrected", replacedBy: ["F3"] });
    assert.deepEqual(record.reviews, []);
    assert.equal((await catalog(clone.root, ["import-record", "--fetched", dir])).code, 0);
    assert.equal(clone.read(path), text, "the same fetch gives the same bytes");
  } finally {
    await catalog(clone.root, ["import-fetch", "--discard", dir]);
  }
});

test("#60 B2: propose with a fetched group refreshes its ExtractRecord, and --no-record leaves it as it is", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  try {
    writeEntry(clone, [await cite(clone.root, dir, "F3")]);
    assert.equal((await catalog(clone.root, ["build"])).code, 0);
    const { runner } = fakeRunner({});
    const left = await catalog(clone.root, ["propose", "--branch", "catalog/import-fares", "--route", "RepositoryImport", "--fetched", dir, "--no-record", "--dry-run"], { runner });
    assert.equal(left.code, 0, left.out + left.err);
    assert.match(left.out, /The extract record was left as it is, as --no-record asks\./);
    assert.throws(() => readdirSync(join(clone.root, "catalog/evidence")), "no record was written");
    const proposed = await catalog(clone.root, ["propose", "--branch", "catalog/import-fares", "--route", "RepositoryImport", "--fetched", dir, "--dry-run"], { runner });
    assert.equal(proposed.code, 0, proposed.out + proposed.err);
    assert.equal(parse(clone.read(onlyRecord(clone))).revision, group.first);
  } finally {
    await catalog(clone.root, ["import-fetch", "--discard", dir]);
  }
});

test("#60 B3, B12, B13, Q2, Q3: facts in force that no entry cites give one warning for the group, and validation still succeeds", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  try {
    await catalog(clone.root, ["import-record", "--fetched", dir]);
    writeEntry(clone, [await cite(clone.root, dir, "F3")]);
    assert.equal((await catalog(clone.root, ["build"])).code, 0);
    const result = await catalog(clone.root, CHECK);
    assert.equal(result.code, 0, result.out + result.err);
    assert.match(result.out, /Validation rules: 0 errors/);
    const found = warnings(result.out);
    assert.equal(found.length, 1, found.join("\n"));
    assert.match(found[0], /facts: 2 facts of \S+ in force are cited by no entry and have no FactReview: F1, F5\. Review them with catalog-import against the group/);
    assert.equal((await catalog(clone.root, CHECK)).out, result.out, "the same catalog on the same day gives the same findings (Q2)");
  } finally {
    await catalog(clone.root, ["import-fetch", "--discard", dir]);
  }
});

test("#60 B4, B8: after a re-export supersedes a cited fact, the entry gets one warning naming the cause and replacement, and the replacement awaits review", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const first = await fetchGroup(clone.root, group.root);
  writeEntry(clone, [await cite(clone.root, first, "F3")]);
  await catalog(clone.root, ["import-record", "--fetched", first]);
  await catalog(clone.root, ["import-record", "--repository", group.root, "--review", "F1,F5", "--reviewer", "Acceptance maintainer"]);
  await catalog(clone.root, ["import-fetch", "--discard", first]);
  group.reexport();
  const second = await fetchGroup(clone.root, group.root);
  try {
    await catalog(clone.root, ["import-record", "--fetched", second]);
    const record = parse(clone.read(onlyRecord(clone)));
    assert.deepEqual(record.reviews.map((review) => review.fact), ["F1", "F5"], "the refresh keeps every review");
    assert.equal((await catalog(clone.root, ["build"])).code, 0);
    const result = await catalog(clone.root, CHECK);
    assert.equal(result.code, 0, result.out + result.err);
    assert.match(result.out, /warning catalog\/technologies\/fare-cache\.md\s+sources: cites F3 of \S+, which its ExtractRecord shows superseded \(lines-changed\), replaced by F6\. Run import-compare against the group/);
    assert.match(result.out, /F6/);
    assert.match(result.out, /in force (is|are) cited by no entry and (has|have) no FactReview: (\S+, )*F6/);
  } finally {
    await catalog(clone.root, ["import-fetch", "--discard", second]);
  }
});

test("#60 B5, B22, B23: an old extract warns with its date and age; the settings change the age and the listed ids, 0 turns them off or lists all, and a bad value warns", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  await catalog(clone.root, ["import-record", "--fetched", dir]);
  await catalog(clone.root, ["import-fetch", "--discard", dir]);
  const path = onlyRecord(clone);
  setField(clone, path, "exportedOn", '"2026-01-01"');
  const before = clone.read("catalog/catalog.yml");
  let out = (await catalog(clone.root, CHECK)).out;
  assert.match(out, /exportedOn: the extract of \S+ last changed on 2026-01-01, \d+ days ago, more than 90\. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again/);
  assert.match(out, /cited by no entry and have no FactReview: F1, F3, F5\./);
  setEvidence(clone, "  oldAfterDays: 0\n  listedFactIds: 1");
  const result = await catalog(clone.root, CHECK);
  assert.equal(result.code, 0);
  assert.doesNotMatch(result.out, /last changed on 2026-01-01/);
  assert.match(result.out, /no FactReview: F1 and 2 more\. Review them with catalog-import.*\. evidence\.listedFactIds in catalog\/catalog\.yml sets how many ids are listed, and 0 lists them all/);
  clone.write({ "catalog/catalog.yml": before });
  setEvidence(clone, "  oldAfterDays: -3\n  listedFactIds: 0");
  out = (await catalog(clone.root, CHECK)).out;
  assert.match(out, /oldAfterDays/);
  assert.match(out, /more than 90\./, "a bad value uses the default");
  assert.match(out, /no FactReview: F1, F3, F5\./);
});

test("#60 B6, B10: the reviewer notice carries one evidence line with the counts, including cited groups with no record, and none when nothing applies", async () => {
  const clone = acceptanceClone();
  const quiet = await catalog(clone.root, ["notice", "--base", "origin/main", "--print"]);
  assert.doesNotMatch(quiet.out, /Evidence awaiting review/);
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  try {
    writeEntry(clone, [await cite(clone.root, dir, "F3")]);
    const unrecorded = await catalog(clone.root, ["notice", "--base", "origin/main", "--print"]);
    assert.match(unrecorded.out, /\*\*Evidence awaiting review\.\*\* 0 facts awaiting review, 0 citations of superseded facts, 0 group repositories whose extract last changed more than 90 days ago, 1 cited group repository with no extract record\./);
    await catalog(clone.root, ["import-record", "--fetched", dir]);
    const notice = await catalog(clone.root, ["notice", "--base", "origin/main", "--print"]);
    assert.equal(notice.out.split("\n").filter((line) => line.includes("Evidence awaiting review")).length, 1);
    assert.match(notice.out, /2 facts awaiting review, 0 citations of superseded facts, 0 group repositories whose extract last changed more than 90 days ago, 0 cited group repositories with no extract record\..*None of this blocks the merge\./);
  } finally {
    await catalog(clone.root, ["import-fetch", "--discard", dir]);
  }
});

test("#60 B7: a review covers several facts or every awaiting fact, with or without a reason, names the Git user by default, and refuses only an unknown id", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  await catalog(clone.root, ["import-record", "--fetched", dir]);
  await catalog(clone.root, ["import-fetch", "--discard", dir]);
  const path = onlyRecord(clone);
  const before = clone.read(path);
  const unknown = await catalog(clone.root, ["import-record", "--repository", group.root, "--review", "F1,F99", "--reviewer", "Acceptance maintainer"]);
  assert.notEqual(unknown.code, 0);
  assert.match(unknown.err, /F99/);
  assert.equal(clone.read(path), before, "nothing is written when an id is unknown");
  const reasoned = await catalog(clone.root, ["import-record", "--repository", group.root, "--review", "F1", "--reason", "Fares are cached by the platform team.", "--reviewer", "Acceptance maintainer"]);
  assert.equal(reasoned.code, 0, reasoned.err);
  const userName = execFileSync("git", ["config", "user.name"], { cwd: clone.root, encoding: "utf8" }).trim();
  const rest = await catalog(clone.root, ["import-record", "--repository", group.root, "--review", "awaiting"]);
  assert.equal(rest.code, 0, rest.err);
  assert.match(rest.out, new RegExp(`F3, F5 reviewed by ${userName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} on \\d{4}-\\d{2}-\\d{2}`));
  const reviews = parse(clone.read(path)).reviews;
  assert.deepEqual(reviews.map((review) => review.fact), ["F1", "F3", "F5"]);
  assert.equal(reviews[0].reason, "Fares are cached by the platform team.");
  assert.equal(Object.hasOwn(reviews[1], "reason"), false);
  assert.deepEqual(warnings((await catalog(clone.root, CHECK)).out), [], "reviewed facts no longer await review");
});

test("#60 B9: a group that pins its division evidence records the division, every nudge warning names it, and an unusable pin warns at recording", async () => {
  const clone = acceptanceClone();
  const group = groupRepository({ divisionEvidence: { repository: DIVISION, sourceId: "fare-engine", commit: DIVISION_COMMIT, committedAt: "2026-12-10T08:00:00Z" } });
  const dir = await fetchGroup(clone.root, group.root);
  try {
    const recorded = await catalog(clone.root, ["import-record", "--fetched", dir]);
    assert.match(recorded.out, new RegExp(`, through ${DIVISION} at a1b2c3d\\n$`));
    assert.equal(recorded.err, "");
    assert.deepEqual(parse(clone.read(onlyRecord(clone))).division, { repository: DIVISION, commit: DIVISION_COMMIT });
    const out = (await catalog(clone.root, CHECK)).out;
    assert.match(out, new RegExp(`facts of \\S+ \\(via ${DIVISION} at a1b2c3d\\) in force`));
  } finally {
    await catalog(clone.root, ["import-fetch", "--discard", dir]);
  }
  const broken = acceptanceClone();
  const badGroup = groupRepository({ divisionEvidence: { repository: DIVISION, commit: "main" } });
  const badDir = await fetchGroup(broken.root, badGroup.root);
  try {
    const result = await catalog(broken.root, ["import-record", "--fetched", badDir]);
    assert.equal(result.code, 0);
    assert.match(result.err, /^warning: \S+: its divisionEvidence section in confluence-import\.json at [0-9a-f]{7} has no full commit hash \(found "main"\), so the record names no division\./);
    assert.equal(Object.hasOwn(parse(broken.read(onlyRecord(broken))), "division"), false);
  } finally {
    await catalog(broken.root, ["import-fetch", "--discard", badDir]);
  }
});

test("#60 B11, B23: a hand-edited record's faults are warnings that skip only the item, an unusable record is left out with a warning, and nothing fails", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  await catalog(clone.root, ["import-record", "--fetched", dir]);
  const path = onlyRecord(clone);
  const good = clone.read(path);
  clone.write({ [path]: good.replace("reviews: []", 'reviews:\n  - {fact: "F1", reviewer: "Hand editor", date: "2026-12-20"}\n  - {fact: "X7", reviewer: "Hand editor", date: "2026-12-20"}\nnote: "added by hand"') });
  let result = await catalog(clone.root, CHECK);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /warning catalog\/evidence\/\S+\s+note: /);
  assert.match(result.out, /X7/);
  assert.match(result.out, /no FactReview: F3, F5\./, "the good hand-written review still counts");
  await catalog(clone.root, ["import-record", "--fetched", dir]);
  assert.match(clone.read(path), /fact: "F1", reviewer: "Hand editor"/, "the next import-record keeps the hand-written review");
  await catalog(clone.root, ["import-fetch", "--discard", dir]);
  clone.write({ [path]: "schemaVersion: 2\nrepository: x\n" });
  result = await catalog(clone.root, CHECK);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /warning catalog\/evidence\/\S+/);
  assert.doesNotMatch(result.out, /cited by no entry/, "an unusable record is left out of every count");
});

test("#60 B14, B15, B16, B17: the index carries each entry's count of source repositories at format 1.3.0, superseded citations do not count, and the evidence block opens with the count", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  writeEntry(clone, [await cite(clone.root, dir, "F3"), await cite(clone.root, dir, "F1")]);
  await catalog(clone.root, ["import-record", "--fetched", dir]);
  await catalog(clone.root, ["import-fetch", "--discard", dir]);
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  assert.match(clone.read(ENTRY), /Cited by 1 source repository\./);
  commitAll(clone, "fare cache");
  let { index } = await buildLocalIndex(clone.root);
  assert.equal(index.formatVersion, "1.3.0");
  assert.equal(entryRecord(index, "fare-cache").citedBySourceRepositories, 1);
  assert.equal(Object.hasOwn(entryRecord(index, "circuit-breaker"), "citedBySourceRepositories"), false, "an entry citing no fact carries no count");
  group.reexport();
  const second = await fetchGroup(clone.root, group.root);
  await catalog(clone.root, ["import-record", "--fetched", second]);
  await catalog(clone.root, ["import-fetch", "--discard", second]);
  writeEntry(clone, [parse(clone.read(ENTRY).split("---")[1]).sources[0]]);
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  assert.match(clone.read(ENTRY), /Cited by no source repository with a fact in force\./);
  commitAll(clone, "only the superseded citation");
  ({ index } = await buildLocalIndex(clone.root));
  assert.equal(entryRecord(index, "fare-cache").citedBySourceRepositories, 0);
});

test("#60 B18, B20: records change neither search results, order and strengths nor the CatalogSnapshot's bytes", async () => {
  const clone = acceptanceClone();
  const group = groupRepository();
  const dir = await fetchGroup(clone.root, group.root);
  writeEntry(clone, [await cite(clone.root, dir, "F3")]);
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  commitAll(clone, "without a record");
  const out = tempDir("acceptance-60-");
  const withoutFile = join(out, "without.json");
  const withFile = join(out, "with.json");
  const snapshotArgs = (file) => ["snapshot", "--revision", "HEAD", "--repository", DEPLOYED_REPOSITORY, "--out", file];
  await catalog(clone.root, snapshotArgs(withoutFile));
  await buildLocalIndex(clone.root);
  const query = ["Fare cache"];
  const revisions = (out) => out.replace(/\b[0-9a-f]{40}\b/g, "<commit>").replace(/revision [0-9a-f]{7}\b/g, "revision <commit>");
  const without = await searchLocal(clone.root, query);
  await catalog(clone.root, ["import-record", "--fetched", dir]);
  await catalog(clone.root, ["import-fetch", "--discard", dir]);
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  commitAll(clone, "with a record");
  await catalog(clone.root, snapshotArgs(withFile));
  await buildLocalIndex(clone.root);
  const withRecord = await searchLocal(clone.root, query);
  assert.match(without.out, /Fare cache/, "the query finds the entry");
  assert.equal(revisions(withRecord.out), revisions(without.out), "the same results, order, scores and strengths");
  const snapshotText = (file) => revisions(readFileSync(file, "utf8"));
  assert.equal(snapshotText(withFile), snapshotText(withoutFile), "the same bytes apart from the commit its links name");
  assert.doesNotMatch(readFileSync(withFile, "utf8"), /citedBySourceRepositories/);
});

test("#60 B19: the catalog-import skill records extracts and reviews only on request and never takes strength from a count or the nudge", () => {
  for (const copy of [".claude", ".agents", ".kiro"]) {
    const text = readFileSync(join(REPO_ROOT, copy, "skills/catalog-import/SKILL.md"), "utf8");
    assert.match(text, /import-record/, copy);
    assert.match(text, /--no-record/, copy);
    assert.match(text, /awaiting/, copy);
    assert.match(text, /only when the maintainer asks|only when they ask|when the maintainer asks/i, copy);
    assert.match(text, /(never|no) (count|strength)/i, copy);
  }
});

test("#60 B21: the SampleCatalog holds an extract record with a fact awaiting review and a FactReview, which init-catalog removes as sample content", () => {
  const path = "catalog/evidence/sample-org-booking-knowledge.yml";
  const files = sampleFiles();
  assert.ok(Object.hasOwn(files, path), "the record is sample content, so init-catalog removes it");
  const record = parse(files[path]);
  assert.ok(record.reviews.length >= 1);
  assert.ok(record.facts.some((fact) => !record.reviews.some((review) => review.fact === fact.id) && fact.id !== "F2"), "a fact awaits review");
});

test("#60 Q1: the nudge and the rollup reach no network, credential, process or Git; only import-record reads the fetched clone", () => {
  for (const file of ["scripts/catalog/evidence.mjs", "scripts/catalog/rules/evidence-review.mjs", "scripts/catalog/rules/extract-records.mjs", "scripts/catalog/record-text.mjs"]) {
    const text = readFileSync(join(REPO_ROOT, file), "utf8");
    assert.doesNotMatch(text, /from "node:(https?|net|child_process|dgram|tls)"/, file);
    assert.doesNotMatch(text, /\bfetch\(/, file);
    assert.doesNotMatch(text, /from "\.\.?\/(\.\.\/)?(git|github)\.mjs"/, file);
  }
  const recordCommand = readFileSync(join(REPO_ROOT, "scripts/catalog/commands/import-record.mjs"), "utf8");
  assert.doesNotMatch(recordCommand, /from "node:(https?|net|dgram|tls)"|github\.mjs/);
});
