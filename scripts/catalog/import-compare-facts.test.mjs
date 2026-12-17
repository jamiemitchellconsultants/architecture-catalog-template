import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { NOTHING_CHANGED } from "./import-compare.mjs";
import { captureIo, entryMarkdown, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const ENTRY_PATH = "catalog/technologies/fare-cache.md";
const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const STORAGE = "content/_repository/storage-01.md";
const MESSAGING = "content/_repository/messaging-01.md";
const LOCATIONS = {
  F1: [{ path: "infra/database.tf", lines: [1, 18] }],
  F3: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }],
  F4: [{ path: "infra/snapshots.tf", lines: [5, 22] }],
  F5: [{ path: "docs/adr/0003-publish-fare-changes.md", lines: [1, 30] }],
};

/**
 * A GroupRepository whose first commit holds the v1 extract, and a catalog clone whose fare cache
 * entry cites the named facts at that commit.
 * @param {string[]} facts  Fact ids to cite; F9 is cited on the storage page though no page holds it.
 * @returns {{group: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>}}
 */
function setUp(facts) {
  const group = gitRepoWith(extractFiles("v1"));
  const sources = facts.map((fact) => ({
    repository: group.root,
    path: fact === "F5" ? MESSAGING : STORAGE,
    revision: group.first,
    fact,
    sourceRepository: "https://github.com/example-org/fare-engine",
    sourceCommit: V1,
    sourceLocations: LOCATIONS[fact] ?? [{ path: "src/Gone.cs", lines: [1, 2] }],
  }));
  const catalog = gitRepoWith({
    ...minimalCatalogFiles(),
    [ENTRY_PATH]: entryMarkdown(
      { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources },
      { Description: "Caches fare rules.", "Agent considerations": "- Keep the cache in process." },
    ),
  });
  return { group, catalog };
}

/**
 * Fetches the group repository at its current revision and runs import-compare for the fare cache.
 * @param {{group: ReturnType<typeof gitRepoWith>, catalog: ReturnType<typeof gitRepoWith>}} repos
 * @param {string[]} [extra]
 * @returns {Promise<{code: number, stdout: string, revision: string}>}
 */
async function compare({ group, catalog }, extra = []) {
  const { dir, revision } = fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  const c = captureIo({ cwd: catalog.root });
  const code = await main(["import-compare", "--entry", "fare-cache", "--dir", dir, ...extra], c.io);
  return { code, stdout: c.stdout(), revision };
}

test("B18: a fact with the same statement, paths and lines is unchanged after a re-export moved every commit, and no pull request is needed", async () => {
  const repos = setUp(["F1", "F5"]);
  repos.group.commit(extractFiles("v2"), "re-export at a new commit");
  const { code, stdout, revision } = await compare(repos);
  assert.equal(code, EXIT.OK);
  assert.equal(stdout, [
    `Comparing fare-cache (${ENTRY_PATH}) with ${repos.group.root} at ${revision}:`,
    `- F1 on ${STORAGE}, cited at ${repos.group.first}: unchanged`,
    `- F5 on ${MESSAGING}, cited at ${repos.group.first}: unchanged`,
    "",
    NOTHING_CHANGED,
    "",
  ].join("\n"));
});

test("B19: a fact superseded with a replacement is shown with its cause, reason and the replacement, and nothing is changed", async () => {
  const repos = setUp(["F3"]);
  repos.group.commit(extractFiles("v2"), "re-export at a new commit");
  const { stdout } = await compare(repos);
  assert.equal(stdout, [
    `Comparing fare-cache (${ENTRY_PATH}) with ${repos.group.root} at ${(await compare(repos)).revision}:`,
    `- F3 on ${STORAGE}, cited at ${repos.group.first}: superseded (lines-changed: src/FareRules/Cache.cs changed at the cited lines.)`,
    "  Replaced by F6: Fare rules are cached in process memory for ten minutes. (src/FareRules/Cache.cs lines 3-44)",
    "  Offer to cite F6 in its place, with import-cite; change nothing until the maintainer chooses.",
    "",
    `Show the maintainer each fact above beside the entry's current text in ${ENTRY_PATH}, and change nothing they have not chosen. A fact citation that is unchanged keeps its revision and commit.`,
    "",
  ].join("\n"));
  const json = JSON.parse((await compare(repos, ["--json"])).stdout);
  assert.deepEqual(json.citations[0].replacements, [{ id: "F6", statement: "Fare rules are cached in process memory for ten minutes.", locations: [{ path: "src/FareRules/Cache.cs", lines: [3, 44] }] }]);
});

test("B20: a fact superseded with no replacement offers to remove the citation or keep it, and changes nothing", async () => {
  const repos = setUp(["F4"]);
  const { stdout } = await compare(repos);
  assert.match(stdout, /- F4 on content\/_repository\/storage-01\.md, cited at [0-9a-f]{40}: superseded \(path-left: infra\/snapshots\.tf was removed\.\)\n {2}Nothing replaces F4\. Offer to remove this citation, or to keep it at its cited revision; change nothing until the maintainer chooses\.\n/);
});

test("B21: a cited fact that no page holds is reported as one that cannot be checked, naming the page", async () => {
  const repos = setUp(["F9"]);
  const { stdout, revision } = await compare(repos);
  assert.match(stdout, new RegExp(`- F9 on ${STORAGE.replaceAll("/", "\\/").replaceAll(".", "\\.")}, cited at [0-9a-f]{40}: no page holds it at ${revision}, though a fact id is never removed, so it cannot be checked; it was expected on ${STORAGE.replaceAll("/", "\\/").replaceAll(".", "\\.")}\n`));
});

test("B18: a fact whose cited lines no longer match what the page says is shown with both", async () => {
  const repos = setUp(["F1"]);
  const files = extractFiles("v2");
  files[STORAGE] = files[STORAGE].replace("lines 1-18", "lines 1-19").replace("#L1-L18", "#L1-L19");
  repos.group.commit(files, "a page that moved F1's lines without superseding it");
  const { stdout } = await compare(repos);
  assert.match(stdout, /F1 on content\/_repository\/storage-01\.md, cited at [0-9a-f]{40}: in force, but its statement or the lines it rests on differ from what was cited\n {2}Cited: Fares are stored .* \(infra\/database\.tf lines 1-18\)\n {2}Now: Fares are stored .* \(infra\/database\.tf lines 1-19\)\n/);
});
