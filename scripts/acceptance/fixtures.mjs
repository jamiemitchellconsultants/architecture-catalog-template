#!/usr/bin/env node
// Sets up the acceptance walkthroughs' sample content (05-acceptance.md, Appendices A and C), so a
// person following a walkthrough and the executable acceptance tests start from the same files.
//
//   node scripts/acceptance/fixtures.mjs list
//   node scripts/acceptance/fixtures.mjs copy <id> [<id> ...]      copy sample entries into catalog/
//   node scripts/acceptance/fixtures.mjs copy --all
//   node scripts/acceptance/fixtures.mjs group-repo <folder>       make the sample group repository
//   node scripts/acceptance/fixtures.mjs group-repo-change <folder> b55|b56
//
// Run it from the root of the catalog's clone. It never commits to the catalog's clone or pushes.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The folder holding the sample entries, laid out as under catalog/. */
export const FIXTURES_DIR = fileURLToPath(new URL("./fixtures/", import.meta.url));

/** The kind folders of catalog/ that sample entries are kept in. */
const KIND_FOLDERS = ["patterns", "technologies"];

/**
 * Lists the sample entries.
 * @returns {Record<string, string>} Each sample entry's id → its path relative to the catalog's
 *   clone, such as "catalog/technologies/aws-batch.md".
 */
export function sampleEntries() {
  const samples = {};
  for (const folder of KIND_FOLDERS) {
    const dir = join(FIXTURES_DIR, "catalog", folder);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      if (name.endsWith(".md")) samples[name.slice(0, -".md".length)] = `catalog/${folder}/${name}`;
    }
  }
  return samples;
}

/**
 * Reads sample entries.
 * @param {string[]} ids  Sample entry ids; every one when empty.
 * @returns {Record<string, string>} Each entry's path relative to the catalog's clone → its text.
 * @throws {Error} When an id is not a sample entry.
 */
export function sampleFiles(ids = []) {
  const samples = sampleEntries();
  const wanted = ids.length === 0 ? Object.keys(samples) : ids;
  const files = {};
  for (const id of wanted) {
    if (!Object.hasOwn(samples, id)) throw new Error(`"${id}" is not a sample entry; the sample entries are: ${Object.keys(samples).join(", ")}`);
    files[samples[id]] = readFileSync(join(FIXTURES_DIR, samples[id]), "utf8");
  }
  return files;
}

/**
 * Copies sample entries into a clone's catalog/ folder.
 * @param {string} cwd  The root of the catalog's clone.
 * @param {string[]} ids  Sample entry ids; every one when empty.
 * @returns {string[]} The paths written, relative to cwd.
 * @throws {Error} When an id is not a sample entry, or cwd has no catalog/ folder.
 */
export function copySamples(cwd, ids = []) {
  if (!existsSync(join(cwd, "catalog"))) throw new Error(`${cwd} has no catalog/ folder; run this from the root of the catalog's clone`);
  const samples = sampleEntries();
  const wanted = ids.length === 0 ? Object.keys(samples) : ids;
  const written = [];
  for (const id of wanted) {
    if (!Object.hasOwn(samples, id)) throw new Error(`"${id}" is not a sample entry; the sample entries are: ${Object.keys(samples).join(", ")}`);
    const target = join(cwd, samples[id]);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(FIXTURES_DIR, samples[id]), target);
    written.push(samples[id]);
  }
  return written;
}

/** The sample group repository's files (05-acceptance.md, Appendix C), before any change. */
export const GROUP_REPOSITORY_FILES = Object.freeze({
  "pages/roster-integration.md": [
    "---",
    'pageId: "123456"',
    "version: 7",
    "title: Roster integration standards",
    "---",
    "",
    "# Roster integration standards",
    "",
    "Every application that needs crew roster changes subscribes to the roster change events on Amazon EventBridge. Applications must not poll the rostering system's API on a schedule.",
    "",
    "Files from the ground-handling partners arrive through AWS Transfer Family over SFTP. Plain FTP is not allowed.",
    "",
    "![Roster event flow](../attachments/roster-flow.png)",
    "",
  ].join("\n"),
  "pages/meeting-notes.md": [
    "---",
    'pageId: "123457"',
    "version: 2",
    "title: Team meeting notes",
    "---",
    "",
    "# Team meeting notes",
    "",
    "Unsupported macro: jira-issues",
    "",
    "Discussed holiday cover.",
    "",
  ].join("\n"),
  // The eight-byte PNG signature: enough for the import to see an image it cannot read.
  "attachments/roster-flow.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
});

/** The sentence B55 changes in pages/roster-integration.md, and what it becomes. */
export const B55_CHANGE = Object.freeze({
  path: "pages/roster-integration.md",
  from: "Plain FTP is not allowed.",
  to: "Plain FTP is not allowed. FTPS is allowed only for the two legacy partners.",
});

/** The line B56 adds to pages/meeting-notes.md, a path no entry cites. */
export const B56_CHANGE = Object.freeze({ path: "pages/meeting-notes.md", line: "Holiday cover agreed." });

/**
 * Runs git in a folder.
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string} Its standard output, trimmed.
 */
function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

/**
 * Commits everything in a folder as the sample group repository's author.
 * @param {string} cwd
 * @param {string} message
 * @returns {string} The new commit.
 */
function commitAll(cwd, message) {
  git(cwd, ["add", "-A"]);
  git(cwd, ["-c", "user.email=acceptance@example.com", "-c", "user.name=Acceptance", "-c", "commit.gpgsign=false", "commit", "-q", "-m", message]);
  return git(cwd, ["rev-parse", "HEAD"]);
}

/**
 * Makes the sample group repository: a Git repository on branch main with one commit, shaped like
 * one that confluence-ontology-import has populated.
 * @param {string} folder  Where to make it. It must not exist yet.
 * @returns {string} The commit made.
 * @throws {Error} When the folder already exists.
 */
export function makeGroupRepository(folder) {
  if (existsSync(folder)) throw new Error(`${folder} already exists; choose a new folder`);
  mkdirSync(folder, { recursive: true });
  git(folder, ["init", "-q", "-b", "main"]);
  for (const [path, content] of Object.entries(GROUP_REPOSITORY_FILES)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  return commitAll(folder, "Export");
}

/**
 * Makes the change to the sample group repository that a re-import walkthrough needs.
 * @param {string} folder  The sample group repository.
 * @param {"b55"|"b56"} which  b55 changes the cited page; b56 changes only a page no entry cites.
 * @returns {string} The commit made.
 * @throws {Error} When which is neither, or the page does not hold the text to change.
 */
export function changeGroupRepository(folder, which) {
  if (which === "b55") {
    const path = join(folder, B55_CHANGE.path);
    const text = readFileSync(path, "utf8");
    if (!text.includes(B55_CHANGE.from)) throw new Error(`${B55_CHANGE.path} does not hold "${B55_CHANGE.from}"`);
    writeFileSync(path, text.replace(B55_CHANGE.from, B55_CHANGE.to));
    return commitAll(folder, "Allow FTPS for legacy partners");
  }
  if (which === "b56") {
    const path = join(folder, B56_CHANGE.path);
    writeFileSync(path, `${readFileSync(path, "utf8")}${B56_CHANGE.line}\n`);
    return commitAll(folder, "Meeting notes");
  }
  throw new Error(`the change must be b55 or b56; found "${which}"`);
}

/**
 * Runs the command line.
 * @param {string[]} argv  The arguments after the script's name.
 * @param {string} cwd  The working folder.
 * @returns {number} The exit code: 0 done, 1 a usage error.
 */
export function cli(argv, cwd = process.cwd()) {
  const [command, ...rest] = argv;
  try {
    if (command === "list") {
      for (const [id, path] of Object.entries(sampleEntries())) process.stdout.write(`${id}  ${path}\n`);
      return 0;
    }
    if (command === "copy") {
      const ids = rest.includes("--all") ? [] : rest;
      if (ids.length === 0 && !rest.includes("--all")) throw new Error("name one or more sample entries, or --all");
      for (const path of copySamples(cwd, ids)) process.stdout.write(`Copied ${path}\n`);
      process.stdout.write("Run node scripts/catalog.mjs build to fill in each Who to ask block.\n");
      return 0;
    }
    if (command === "group-repo" && rest.length === 1) {
      const folder = resolve(cwd, rest[0]);
      const commit = makeGroupRepository(folder);
      process.stdout.write(`Made the sample group repository in ${folder} at ${commit}\n`);
      return 0;
    }
    if (command === "group-repo-change" && rest.length === 2) {
      const commit = changeGroupRepository(resolve(cwd, rest[0]), rest[1]);
      process.stdout.write(`Committed the ${rest[1].toUpperCase()} change at ${commit}\n`);
      return 0;
    }
    throw new Error("usage: fixtures.mjs list | copy <id>... | copy --all | group-repo <folder> | group-repo-change <folder> b55|b56");
  } catch (error) {
    process.stderr.write(`fixtures: ${error.message}\n`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = cli(process.argv.slice(2));
}
