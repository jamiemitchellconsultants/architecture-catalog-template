# 03 — Re-import follows the code (Tasks 8–9)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B18, B19, B20 and B21, and respects Q1 and Q4. It depends on increments
01 and 02. When it is done, import-compare compares a fact citation by its fact id: a fact still in
force with the same statement, paths and lines is unchanged even though every commit moved, so no
pull request is needed; a superseded fact is shown with its cause, reason and replacements, and a
missing fact is reported as one that cannot be checked. Nothing is changed until the maintainer
chooses.

### Task 8: import-compare compares fact citations by fact

For a citation with a `fact`, import-compare finds that fact on the newer fetch and compares its statement, paths and lines, not the commit (ADR 0014). It reports `fact-superseded` with the cause, reason and each replacement, `fact-changed` with both versions of what the page says, and `fact-missing` naming the page it expected (B21). A comparison where only facts differ closes by asking the maintainer to choose.

**Files:**

- Test: `scripts/catalog/import-compare-facts.test.mjs`
- Modify: `scripts/catalog/import-compare.mjs`

**Interfaces:**

Consumes from Task 1: `readExtract`, `findFact` and `topicOf` from `scripts/catalog/extract.mjs`, and `extractFiles("v1")` and `extractFiles("v2")` from `scripts/catalog/test-support.mjs`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/import-compare.mjs`:

```js
/**
 * One cited path, compared.
 * @typedef {object} CitedPathComparison
 * @property {string} path            The path the entry cites.
 * @property {string} citedRevision   The revision the entry cites it at.
 * @property {"unchanged"|"changed"|"missing-now"|"missing-at-cited-revision"|"cited-revision-missing"|"fact-superseded"|"fact-changed"|"fact-missing"} status
 *   missing-now: the path no longer exists; missing-at-cited-revision: it did not exist at the cited
 *   revision; cited-revision-missing: the repository no longer holds that revision. For a fact
 *   citation: fact-superseded, the fact is superseded now; fact-changed, it is in force but its
 *   statement or locations differ from what was cited; fact-missing, no page holds it now.
 * @property {string} diff  `git diff <cited> <current> -- <path>` when changed or missing-now; "" otherwise.
 * @property {string} [fact]  The cited fact id, for a fact citation only.
 * @property {{cause: string, reason: string}} [superseded]  Why, for fact-superseded.
 * @property {{id: string, statement: string, locations: {path: string, lines: [number, number]}[]}[]} [replacements]
 *   Each replacement the fetched pages hold, for fact-superseded; [] when nothing replaces it.
 * @property {{statement: string|null, locations: {path: string, lines: [number, number]}[]}} [before]
 *   What was cited, for fact-changed; statement is null when the cited page cannot be read.
 * @property {{statement: string, locations: {path: string, lines: [number, number]}[]}} [after]
 *   What the fetched pages hold, for fact-changed.
 */
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-compare-facts.test.mjs`

```js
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
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/import-compare-facts.test.mjs`. Expected: `# pass 0`, `# fail 5`.

- [ ] **Step 3: Compare fact citations by fact** **Edit** `scripts/catalog/import-compare.mjs`.

   Edit 1. Replace:

   ```js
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
   ```

   With:

   ```js
   // fetched. Only content counts: a new revision id with the same content is not a change (U50). The
   // catalog-import skill drafts a change to the entry only when something changed, and shows the
   // maintainer each difference beside the entry's current text, hand edits included (U18).
   // A citation of an ExtractedFact is compared by its fact id instead (ADR 0014): every re-export
   // moves the commit on every page, so a page diff would report nearly every citation as changed.
   // The fact is unchanged when its statement and the paths and lines it rests on are the same,
   // whatever the commits (B18); otherwise it is superseded (B19, B20) or missing (B21).

   import { isRepositoryCitation } from "./rules/citations.mjs";
   import { git, resolveCommit } from "./git.mjs";
   import { repositoryKey } from "./import-fetch.mjs";
   import { findFact, parseExtractPage, readExtract } from "./extract.mjs";

   /**
    * One cited path, compared.
    * @typedef {object} CitedPathComparison
    * @property {string} path            The path the entry cites.
    * @property {string} citedRevision   The revision the entry cites it at.
    * @property {"unchanged"|"changed"|"missing-now"|"missing-at-cited-revision"|"cited-revision-missing"|"fact-superseded"|"fact-changed"|"fact-missing"} status
    *   missing-now: the path no longer exists; missing-at-cited-revision: it did not exist at the cited
    *   revision; cited-revision-missing: the repository no longer holds that revision. For a fact
    *   citation: fact-superseded, the fact is superseded now; fact-changed, it is in force but its
    *   statement or locations differ from what was cited; fact-missing, no page holds it now.
    * @property {string} diff  `git diff <cited> <current> -- <path>` when changed or missing-now; "" otherwise.
    * @property {string} [fact]  The cited fact id, for a fact citation only.
    * @property {{cause: string, reason: string}} [superseded]  Why, for fact-superseded.
    * @property {{id: string, statement: string, locations: {path: string, lines: [number, number]}[]}[]} [replacements]
    *   Each replacement the fetched pages hold, for fact-superseded; [] when nothing replaces it.
    * @property {{statement: string|null, locations: {path: string, lines: [number, number]}[]}} [before]
    *   What was cited, for fact-changed; statement is null when the cited page cannot be read.
    * @property {{statement: string, locations: {path: string, lines: [number, number]}[]}} [after]
    *   What the fetched pages hold, for fact-changed.
    */

   /**
   ```


   Edit 2. Replace:

   ```js
   }

   /**
    * Compares every path an entry cites from the fetched repository.
    * @param {{entry: import("./types.mjs").EntryFile, manifest: import("./import-fetch.mjs").ImportManifest, cwd: string}} input
    *   entry from the catalog's working tree; manifest from readManifest; cwd the catalog's clone,
   ```

   With:

   ```js
   }

   /**
    * @param {import("./extract.mjs").ExtractedFactRecord} fact
    * @returns {{path: string, lines: [number, number]}[]} The paths and lines the fact rests on.
    */
   function locationsOf(fact) {
     return fact.citations.map(({ path, lines }) => ({ path, lines: [lines[0], lines[1]] }));
   }

   /**
    * Reads a fact's statement from its page at the cited revision.
    * @param {string} dir
    * @param {string} revision  A resolved commit.
    * @param {string} path      The page.
    * @param {string} id        The fact.
    * @returns {string|null} The statement, or null when the page or the fact cannot be read there.
    */
   function statementAt(dir, revision, path, id) {
     try {
       const page = parseExtractPage(git(["show", `${revision}:${path}`], { cwd: dir }));
       return page.facts.find((fact) => fact.id === id)?.statement ?? null;
     } catch {
       return null;
     }
   }

   /**
    * Compares one fact citation with the fetched extract (B18 to B21).
    * @param {string} dir
    * @param {import("./extract.mjs").Extract} extract  The extract at the fetched revision.
    * @param {{path: string, revision: string, fact: string, sourceLocations: {path: string, lines: [number, number]}[]}} citation
    * @returns {CitedPathComparison}
    */
   function compareFact(dir, extract, citation) {
     const result = { path: citation.path, citedRevision: citation.revision, status: "unchanged", diff: "", fact: citation.fact };
     let cited;
     try {
       cited = resolveCommit(citation.revision, dir);
     } catch {
       return { ...result, status: "cited-revision-missing" };
     }
     const found = findFact(extract, citation.fact);
     if (found === null) return { ...result, status: "fact-missing" };
     const { fact } = found;
     if (fact.superseded !== null) {
       const replacements = fact.superseded.replacements.flatMap((id) => {
         const replacement = findFact(extract, id);
         return replacement ? [{ id, statement: replacement.fact.statement, locations: locationsOf(replacement.fact) }] : [];
       });
       return { ...result, status: "fact-superseded", superseded: { cause: fact.superseded.cause, reason: fact.superseded.reason }, replacements };
     }
     const citedLocations = (Array.isArray(citation.sourceLocations) ? citation.sourceLocations : []).map(({ path, lines }) => ({ path, lines }));
     const statement = statementAt(dir, cited, citation.path, citation.fact);
     const after = { statement: fact.statement, locations: locationsOf(fact) };
     if (statement === fact.statement && JSON.stringify(citedLocations) === JSON.stringify(after.locations)) return result;
     return { ...result, status: "fact-changed", before: { statement, locations: citedLocations }, after };
   }

   /**
    * Compares every path an entry cites from the fetched repository.
    * @param {{entry: import("./types.mjs").EntryFile, manifest: import("./import-fetch.mjs").ImportManifest, cwd: string}} input
    *   entry from the catalog's working tree; manifest from readManifest; cwd the catalog's clone,
   ```


   Edit 3. Replace:

   ```js
     if (cited.length === 0) {
       throw new Error(`${entry.id} cites nothing from ${manifest.repository}, so there is nothing to compare`);
     }
     const citations = cited.map((source) => comparePath(manifest.dir, manifest.revision, { path: String(source.path), revision: String(source.revision) }));
     return {
       entry: entry.id,
       path: entry.path,
   ```

   With:

   ```js
     if (cited.length === 0) {
       throw new Error(`${entry.id} cites nothing from ${manifest.repository}, so there is nothing to compare`);
     }
     const extract = cited.some((source) => Object.hasOwn(source, "fact")) ? readExtract(manifest.dir) : null;
     const citations = cited.map((source) => (Object.hasOwn(source, "fact")
       ? compareFact(manifest.dir, extract, { ...source, path: String(source.path), revision: String(source.revision), fact: String(source.fact) })
       : comparePath(manifest.dir, manifest.revision, { path: String(source.path), revision: String(source.revision) })));
     return {
       entry: entry.id,
       path: entry.path,
   ```


   Edit 4. Replace:

   ```js
     "missing-now": (result) => `no longer exists at ${result.revision}`,
     "missing-at-cited-revision": () => "did not exist at the cited revision, so it cannot be compared",
     "cited-revision-missing": (result) => `the cited revision is not in ${result.repository}, so it cannot be compared`,
   });

   /** What import-compare says when every cited path is unchanged (B56). */
   export const NOTHING_CHANGED = "The cited content has not changed since it was cited. No pull request is needed.";
   ```

   With:

   ```js
     "missing-now": (result) => `no longer exists at ${result.revision}`,
     "missing-at-cited-revision": () => "did not exist at the cited revision, so it cannot be compared",
     "cited-revision-missing": (result) => `the cited revision is not in ${result.repository}, so it cannot be compared`,
     "fact-superseded": (result, citation) => `superseded (${citation.superseded.cause}: ${citation.superseded.reason})`,
     "fact-changed": () => "in force, but its statement or the lines it rests on differ from what was cited",
     "fact-missing": (result, citation) => `no page holds it at ${result.revision}, though a fact id is never removed, so it cannot be checked; it was expected on ${citation.path}`,
   });

   /**
    * @param {{path: string, lines: [number, number]}[]} locations
    * @returns {string} Each path with its lines, joined by "; ".
    */
   function locationText(locations) {
     return locations.map(({ path, lines }) => `${path} lines ${lines[0]}-${lines[1]}`).join("; ");
   }

   /**
    * The lines that follow a fact citation that is not unchanged.
    * @param {CitedPathComparison} citation
    * @returns {string[]}
    */
   function factDetail(citation) {
     if (citation.status === "fact-superseded") {
       if (citation.replacements.length === 0) return [`  Nothing replaces ${citation.fact}. Offer to remove this citation, or to keep it at its cited revision; change nothing until the maintainer chooses.`];
       return [
         ...citation.replacements.map(({ id, statement, locations }) => `  Replaced by ${id}: ${statement} (${locationText(locations)})`),
         `  Offer to cite ${citation.replacements.map(({ id }) => id).join(" and ")} in its place, with import-cite; change nothing until the maintainer chooses.`,
       ];
     }
     if (citation.status === "fact-changed") {
       return [
         `  Cited: ${citation.before.statement ?? "(the cited page cannot be read)"} (${locationText(citation.before.locations)})`,
         `  Now: ${citation.after.statement} (${locationText(citation.after.locations)})`,
       ];
     }
     return [];
   }

   /** What import-compare says when every cited path is unchanged (B56). */
   export const NOTHING_CHANGED = "The cited content has not changed since it was cited. No pull request is needed.";
   ```


   Edit 5. Replace:

   ```js
   export function formatComparison(result) {
     const lines = [`Comparing ${result.entry} (${result.path}) with ${result.repository} at ${result.revision}:`];
     for (const citation of result.citations) {
       lines.push(`- ${citation.path}, cited at ${citation.citedRevision}: ${STATUS_TEXT[citation.status](result)}`);
     }
     lines.push("");
     if (!result.changed) {
   ```

   With:

   ```js
   export function formatComparison(result) {
     const lines = [`Comparing ${result.entry} (${result.path}) with ${result.repository} at ${result.revision}:`];
     for (const citation of result.citations) {
       const subject = citation.fact === undefined ? citation.path : `${citation.fact} on ${citation.path}`;
       lines.push(`- ${subject}, cited at ${citation.citedRevision}: ${STATUS_TEXT[citation.status](result, citation)}`, ...factDetail(citation));
     }
     lines.push("");
     if (!result.changed) {
   ```


   Edit 6. Replace:

   ```js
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

   With:

   ```js
     for (const citation of result.citations.filter((item) => item.diff !== "")) {
       lines.push(`Differences in ${citation.path} from ${citation.citedRevision} to ${result.revision}:`, "", citation.diff.trimEnd(), "");
     }
     if (result.citations.some((citation) => citation.fact === undefined && citation.status !== "unchanged")) {
       lines.push(
         `Compare each difference with the entry's current text in ${result.path}, which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen.`,
         `Draft a change to ${result.entry}; update each citation's revision to ${result.revision}.`,
       );
     } else {
       lines.push(`Show the maintainer each fact above beside the entry's current text in ${result.path}, and change nothing they have not chosen. A fact citation that is unchanged keeps its revision and commit.`);
     }
     return `${lines.join("\n")}\n`;
   }
   ```


- [ ] **Step 4: Run the test and see it pass**

   Run `node --test scripts/catalog/import-compare-facts.test.mjs`. Expected: `# pass 5`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): import-compare compares fact citations by fact"
   git push
   ```

### Task 9: catalog-import offers superseded facts on re-import

Add the re-import step for fact citations to the skill, in all three copies, and renumber the steps after it. A fact citation reported unchanged keeps its revision and commit; only citations that are not fact citations move to the new revision.

**Files:**

- Modify: `.agents/skills/catalog-import/SKILL.md`
- Modify: `.claude/skills/catalog-import/SKILL.md`
- Modify: `.kiro/skills/catalog-import/SKILL.md`
- Test: `scripts/catalog/skills-extract.test.mjs`

**Interfaces:**

Consumes from Task 8: import-compare's fact statuses and wording.

Produces no code: the skill's text is the interface.

- [ ] **Step 1: Write the failing test** **Edit** `scripts/catalog/skills-extract.test.mjs`.

   Edit 1. Replace:

   ```js
   test("B17: propose is given the fetched folder, so the description can show each fact's confirmation", () => {
     assert.match(TEXT, /--fetched <the fetched folder>`/);
   });
   ```

   With:

   ```js
   test("B17: propose is given the fetched folder, so the description can show each fact's confirmation", () => {
     assert.match(TEXT, /--fetched <the fetched folder>`/);
   });

   test("B19, B20, B21: a superseded or missing fact is shown and offered, never changed unprompted", () => {
     assert.match(TEXT, /For a fact citation it reports superseded, show the cause, the reason and each replacement, and offer to cite the replacements with import-cite, or, when nothing replaces it, to remove the citation or keep it at its revision\./);
     assert.match(TEXT, /For a fact it cannot find, tell the maintainer\. Change nothing they have not chosen\./);
   });

   test("B18: a fact citation reported unchanged keeps its revision and commit", () => {
     assert.match(TEXT, /A fact citation it reports unchanged keeps its revision and commit\./);
     assert.match(TEXT, /Update the `revision` of each citation of this repository that is not a fact citation to the revision `import-fetch` pinned\./);
   });
   ```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/skills-extract.test.mjs`. Expected: `# pass 8`, `# fail 2`; the two new tests fail.

- [ ] **Step 3: Make the same edits to the agents copy** **Edit** `.agents/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown

   9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
   10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
   11. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository to the revision `import-fetch` pinned.

   ### Propose

   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   16. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```

   With:

   ```markdown

   9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
   10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
   11. For a fact citation it reports superseded, show the cause, the reason and each replacement, and offer to cite the replacements with import-cite, or, when nothing replaces it, to remove the citation or keep it at its revision. For a fact it cannot find, tell the maintainer. Change nothing they have not chosen. A fact citation it reports unchanged keeps its revision and commit.
   12. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository that is not a fact citation to the revision `import-fetch` pinned.

   ### Propose

   13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```


- [ ] **Step 4: Edit the Claude copy of the skill** **Edit** `.claude/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown

   9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
   10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
   11. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository to the revision `import-fetch` pinned.

   ### Propose

   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   16. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```

   With:

   ```markdown

   9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
   10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
   11. For a fact citation it reports superseded, show the cause, the reason and each replacement, and offer to cite the replacements with import-cite, or, when nothing replaces it, to remove the citation or keep it at its revision. For a fact it cannot find, tell the maintainer. Change nothing they have not chosen. A fact citation it reports unchanged keeps its revision and commit.
   12. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository that is not a fact citation to the revision `import-fetch` pinned.

   ### Propose

   13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```


- [ ] **Step 5: Make the same edits to the Kiro copy** **Edit** `.kiro/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown

   9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
   10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
   11. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository to the revision `import-fetch` pinned.

   ### Propose

   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   16. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```

   With:

   ```markdown

   9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
   10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
   11. For a fact citation it reports superseded, show the cause, the reason and each replacement, and offer to cite the replacements with import-cite, or, when nothing replaces it, to remove the citation or keep it at its revision. For a fact it cannot find, tell the maintainer. Change nothing they have not chosen. A fact citation it reports unchanged keeps its revision and commit.
   12. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository that is not a fact citation to the revision `import-fetch` pinned.

   ### Propose

   13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```


- [ ] **Step 6: Run the test and see it pass**

   Run `node --test scripts/catalog/skills-extract.test.mjs`. Expected: `# pass 10`, `# fail 0`. Also run `node --test scripts/catalog/skills.test.mjs`: it passes only when the three copies agree.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog-import): offer superseded facts on re-import"
   git push
   ```

## Increment handoff

When Task 9 is pushed, run `npm run acceptance` and treat its result as increment 01 describes.
Then post the handoff on feature #44:

```bash
cat > .git/handoff.md <<'END'
Increment 03 (re-import) is built: B18, B19, B20, B21. Next: increment 04, evidence block and sample (Tasks 10-11).
END
node scripts/feature.mjs handoff --feature 44 --body-file .git/handoff.md
```

Then stop. The next session starts at [04](04-evidence-and-sample.md).
