# 02 — Drafting from facts without setting strength (Tasks 6–7)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B3, B4, B7, B8, B15, B16 and B17, and respects Q1 and Q4. It depends on
increment 01: the skill tells the agent to run import-cite, and propose reads the fetched extract
with the reader. When it is done, catalog-import drafts only from facts in force, skips gaps,
offers no strength from practice, never quotes an `ExtractPage` as a mandate, and its pull request
says that every fact citation is evidence of practice, with whether each fact was confirmed.

### Task 6: Describe fact citations as evidence of practice

propose's pull request description adds the fact, its `SourceRepository` and short commit to each fact citation's line, and an "Evidence of practice" section after Sources that says, for each draft citing facts, that they are evidence of practice and did not set its strength, with each fact's confirmation (B17). A new `--fetched <folder>` option lets propose read the confirmation from the fetched pages; a fact on a page of another commit shows as not checked.

**Files:**

- Modify: `scripts/catalog/commands/propose.mjs`
- Test: `scripts/catalog/pr-description-evidence.test.mjs`
- Modify: `scripts/catalog/pr-description.mjs`

**Interfaces:**

Consumes from Task 1: `readExtract` and `findFact` from `scripts/catalog/extract.mjs`; from Task 4, citations with fact fields pass validation, so propose can commit them.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/propose.mjs`:

```js
/**
 * Proposes the catalog changes in the working tree as a pull request.
 * @param {string[]} argv  Options: --branch <name> (required); --title <title> (default from the
 *   entries); --message <commit message> (default the title); --route DirectAuthoring|
 *   StructuredAuthoring|RepositoryImport (default DirectAuthoring); --base <branch> (default main),
 *   the branch the pull request merges into; --confirmation-file <file>, the maintainer's
 *   confirmation, in their own words, that the owner team of each GroupRepository the entries cite
 *   allows the catalog's readers to read what was taken; --unreadable-file <file>, JSON listing for
 *   each draft entry's id the content the import could not read, as parseUnreadable describes;
 *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
 *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
 *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17);
 *   --dry-run, which stops after validation, on the current branch, and prints the description.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
 *   EXIT.FAILED when validation fails, with nothing committed or pushed; EXIT.ERROR when propose
 *   refuses to start, or the pull request could not be opened after the push.
 * @throws {UsageError} When an option is missing or not allowed, the confirmation file is empty,
 *   or the unreadable-content file is not JSON of the expected shape.
 * @throws {import("../git.mjs").GitError} When fetching, committing or pushing fails.
 */
export async function run(argv, io) { … }
```

`scripts/catalog/pr-description.mjs`:

```js
/**
 * Writes one SourceCitation as a bullet.
 * @param {object} citation
 * @returns {string} "- [title](url)" for an external reference; for a repository citation,
 *   "- <title>: <repository>, <path> at <revision>" (the title only when it has one), followed by
 *   " (fact <id> of <sourceRepository> at <short commit>)" for a citation of an ExtractedFact, and
 *   " (Confluence page <id>, version <n>)" when the original page is recorded.
 */
export function citationLine(citation) { … }

/** The heading of the section about drafts that cite ExtractedFact items (B17). */
export const EVIDENCE_HEADING = "## Evidence of practice";

/** The sentence that opens that section. */
export const EVIDENCE_LEAD = … ;

/** How each fact's confirmation is shown. */
export const CONFIRMATION_TEXT = Object.freeze({ … ;

/**
 * Collects the fact citations of the drafts (B17).
 * @param {DescribedEntry[]} entries  The entries the pull request adds or changes.
 * @param {import("./types.mjs").EntryFile[]} files  Their files.
 * @param {(citation: object) => boolean|null} confirmed  Whether a fact citation's fact is
 *   confirmed on its page, or null when that cannot be checked.
 * @returns {EvidenceForEntry[]} One item for each draft with at least one fact citation, in entry order.
 */
export function evidenceOf(entries, files, confirmed) { … }

/**
 * Renders a catalog pull request's description.
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[], mandate?: string|null, evidence?: EvidenceForEntry[]}} input
 *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
 *   leave the footer out, for a dry run; confirmation is the maintainer's confirmation that the
 *   GroupRepository's owner team allows publication, from confirmationLine, or null; unreadable is
 *   the content an import could not read, for each draft that has some.
 *   mandate is the statement that a Required entry's choice is mandatory, on one line, or null
 *   (B25); when given, a "## Mandate" section quotes it after the unreadable-content section.
 *   evidence is each draft's fact citations, from evidenceOf; when any, a "## Evidence of practice"
 *   section follows "## Sources" (B17).
 * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
 *   citation, then, when there is unreadable content, its section with each draft and the files
 *   under it, then, when any citation is a repository citation, the publication section with the
 *   statement and the confirmation line, then the footer "---" and
 *   "AI-Fingerprint: sha256:<fingerprint>".
 * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
 */
export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [], mandate = null, evidence = [] }) { … }

/**
 * One draft's fact citations, for the evidence section.
 * @typedef {object} EvidenceForEntry
 * @property {string} id
 * @property {string} title
 * @property {{fact: string, sourceRepository: string, confirmed: boolean|null}[]} facts  In the
 *   entry's order; confirmed is null when it could not be checked.
 */
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/pr-description-evidence.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { citationLine, CONFIRMATION_TEXT, EVIDENCE_HEADING, EVIDENCE_LEAD, evidenceOf, renderDescription } from "./pr-description.mjs";
import { captureIo, entryMarkdown, extractFiles, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const SOURCE_REPOSITORY = "https://github.com/example-org/fare-engine";

/**
 * A fact citation of the v1 extract fixture.
 * @param {string} repository  The group repository.
 * @param {string} revision
 * @param {string} fact
 * @param {string} path
 * @param {{path: string, lines: [number, number]}[]} sourceLocations
 * @returns {object}
 */
function factCitation(repository, revision, fact, path, sourceLocations) {
  return { repository, path, revision, fact, sourceRepository: SOURCE_REPOSITORY, sourceCommit: V1, sourceLocations };
}

test("B17: a fact citation's line names the fact, its SourceRepository and short commit", () => {
  const citation = factCitation("example-org/fare-engine-knowledge", "3f2a9c1", "F3", "content/_repository/storage-01.md", [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }]);
  assert.equal(citationLine(citation), `- example-org/fare-engine-knowledge, content/_repository/storage-01.md at 3f2a9c1 (fact F3 of ${SOURCE_REPOSITORY} at 07e5c3a)`);
});

test("B17: the description says, for each draft with fact citations, that they are evidence of practice and did not set its strength, with each fact's confirmation", () => {
  const entries = [{ id: "fare-cache", title: "Fare cache", path: "catalog/technologies/fare-cache.md", change: "added" }];
  const files = [{ id: "fare-cache", doc: { frontmatter: { sources: [
    factCitation("o/k", "3f2a9c1", "F3", "content/_repository/storage-01.md", [{ path: "a.cs", lines: [1, 2] }]),
    factCitation("o/k", "3f2a9c1", "F1", "content/_repository/storage-01.md", [{ path: "b.tf", lines: [1, 2] }]),
    { title: "Caching", url: "https://example.org/caching" },
  ] } } }];
  const evidence = evidenceOf(entries, files, (citation) => (citation.fact === "F3" ? true : citation.fact === "F1" ? false : null));
  assert.deepEqual(evidence, [{ id: "fare-cache", title: "Fare cache", facts: [
    { fact: "F3", sourceRepository: SOURCE_REPOSITORY, confirmed: true },
    { fact: "F1", sourceRepository: SOURCE_REPOSITORY, confirmed: false },
  ] }]);
  const text = renderDescription({ route: "RepositoryImport", entries, citations: [], fingerprint: null, evidence });
  assert.ok(text.includes([
    EVIDENCE_HEADING,
    "",
    EVIDENCE_LEAD,
    "",
    "- Fare cache (fare-cache):",
    `  - F3 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.true}`,
    `  - F1 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.false}`,
  ].join("\n")));
  assert.doesNotMatch(renderDescription({ route: "RepositoryImport", entries, citations: [], fingerprint: null }), /Evidence of practice/);
});

test("B17: propose --fetched shows whether each cited fact was confirmed on the fetched page", async () => {
  const group = gitRepoWith(extractFiles("v1"));
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  const { dir } = fetchRepository({ repository: group.root, cwd: repo.root, tmpRoot: tempDir("catalog-tmp-") });
  writeFiles(repo.root, {
    "catalog/technologies/fare-cache.md": entryMarkdown(
      {
        id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"],
        sources: [
          factCitation(group.root, group.first, "F3", "content/_repository/storage-01.md", [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }]),
          factCitation(group.root, group.first, "F5", "content/_repository/messaging-01.md", [{ path: "docs/adr/0003-publish-fare-changes.md", lines: [1, 30] }]),
        ],
      },
      { Description: "Caches fare rules in process memory.", "Agent considerations": "- Keep the cache in process." },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  const code = await main(["propose", "--branch", "catalog/import-fare-engine", "--route", "RepositoryImport", "--fetched", dir, "--dry-run"], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), new RegExp(`- F3 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.true}\n {2}- F5 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.false}\n`));
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/pr-description-evidence.test.mjs`. Expected: the file fails to load, because `evidenceOf` is not exported yet (`# fail 1`).

- [ ] **Step 3: Give propose the fetched folder** **Edit** `scripts/catalog/commands/propose.mjs`.

   Edit 1. Replace:

   ```js
   import { computeFingerprint, git } from "../git.mjs";
   import { loadCatalog } from "../model.mjs";
   import { CATALOG_DIR, classifyPath } from "../paths.mjs";
   import { citationsOf, confirmationLine, parseUnreadable, renderDescription, ROUTES } from "../pr-description.mjs";
   import { formatFindings } from "../report.mjs";
   import { gitSource, workingTreeSource } from "../sources.mjs";
   import { validateCatalog } from "../validate.mjs";
   ```

   With:

   ```js
   import { computeFingerprint, git } from "../git.mjs";
   import { loadCatalog } from "../model.mjs";
   import { CATALOG_DIR, classifyPath } from "../paths.mjs";
   import { citationsOf, confirmationLine, evidenceOf, parseUnreadable, renderDescription, ROUTES } from "../pr-description.mjs";
   import { findFact, readExtract } from "../extract.mjs";
   import { formatFindings } from "../report.mjs";
   import { gitSource, workingTreeSource } from "../sources.mjs";
   import { validateCatalog } from "../validate.mjs";
   ```


   Edit 2. Replace:

   ```js
    *   allows the catalog's readers to read what was taken; --unreadable-file <file>, JSON listing for
    *   each draft entry's id the content the import could not read, as parseUnreadable describes;
    *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
    *   entry's choice is mandatory, which the description quotes (B25);
    *   --dry-run, which stops after validation, on the current branch, and prints the description.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
   ```

   With:

   ```js
    *   allows the catalog's readers to read what was taken; --unreadable-file <file>, JSON listing for
    *   each draft entry's id the content the import could not read, as parseUnreadable describes;
    *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
    *   entry's choice is mandatory, which the description quotes (B25); --fetched <folder>, the folder
    *   import-fetch made, from which the description shows whether each cited fact was confirmed (B17);
    *   --dry-run, which stops after validation, on the current branch, and prints the description.
    * @param {import("../types.mjs").Io} io
    * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
   ```


   Edit 3. Replace:

   ```js
       "confirmation-file": { type: "string" },
       "mandate-file": { type: "string" },
       "unreadable-file": { type: "string" },
       "dry-run": { type: "boolean", default: false },
     });
     if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
   ```

   With:

   ```js
       "confirmation-file": { type: "string" },
       "mandate-file": { type: "string" },
       "unreadable-file": { type: "string" },
       fetched: { type: "string" },
       "dry-run": { type: "boolean", default: false },
     });
     if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
   ```


   Edit 4. Replace:

   ```js
     }
     const unreadable = entries.filter((entry) => unreadableById.has(entry.id)).map((entry) => ({ id: entry.id, title: entry.title, items: unreadableById.get(entry.id) }));
     const citations = citationsOf(files);
     const title = values.title ?? defaultTitle(entries);
     const describe = (fingerprint) => renderDescription({ route: values.route, entries, citations, fingerprint, confirmation, unreadable, mandate });
     if (values["dry-run"]) {
       io.stdout(`\nTitle: ${title}\n\n${describe(null)}\nDry run: nothing was committed or pushed.\n`);
       return EXIT.OK;
   ```

   With:

   ```js
     }
     const unreadable = entries.filter((entry) => unreadableById.has(entry.id)).map((entry) => ({ id: entry.id, title: entry.title, items: unreadableById.get(entry.id) }));
     const citations = citationsOf(files);
     const extract = values.fetched === undefined ? null : readExtract(resolve(io.cwd, values.fetched));
     const confirmed = (citation) => {
       const found = extract === null ? null : findFact(extract, String(citation.fact));
       return found === null || found.page.commit !== citation.sourceCommit ? null : found.fact.confirmation !== null;
     };
     const evidence = evidenceOf(entries, files, confirmed);
     const title = values.title ?? defaultTitle(entries);
     const describe = (fingerprint) => renderDescription({ route: values.route, entries, citations, fingerprint, confirmation, unreadable, mandate, evidence });
     if (values["dry-run"]) {
       io.stdout(`\nTitle: ${title}\n\n${describe(null)}\nDry run: nothing was committed or pushed.\n`);
       return EXIT.OK;
   ```


- [ ] **Step 4: Add the evidence section to the description** **Edit** `scripts/catalog/pr-description.mjs`.

   Edit 1. Replace:

   ```js
   // The description of a catalog pull request (B29, B26): the contribution route, each entry added
   // or changed, every source those entries cite, for the reviewer, the content an import could not
   // read, against each draft (B58), the publication statement with the maintainer's confirmation
   // when an entry draws on a GroupRepository (B57), and the
   // AI-Fingerprint footer that AGENTS.md asks every pull request to carry. Catalog content pull
   // requests carry no Narrative sections (superpowers plan, global constraints).

   ```

   With:

   ```js
   // The description of a catalog pull request (B29, B26): the contribution route, each entry added
   // or changed, every source those entries cite, for the reviewer, the content an import could not
   // read, against each draft (B58), the publication statement with the maintainer's confirmation
   // when an entry draws on a GroupRepository (B57), for each draft that cites ExtractedFact items the
   // statement that they are evidence of practice and did not set its strength, with whether each fact
   // was confirmed (B17), and the
   // AI-Fingerprint footer that AGENTS.md asks every pull request to carry. Catalog content pull
   // requests carry no Narrative sections (superpowers plan, global constraints).

   ```


   Edit 2. Replace:

   ```js
    * @param {object} citation
    * @returns {string} "- [title](url)" for an external reference; for a repository citation,
    *   "- <title>: <repository>, <path> at <revision>" (the title only when it has one), followed by
    *   " (Confluence page <id>, version <n>)" when the original page is recorded.
    */
   export function citationLine(citation) {
     if (typeof citation.url === "string") return `- [${citation.title ?? citation.url}](${citation.url})`;
     const title = citation.title ? `${citation.title}: ` : "";
     let line = `- ${title}${citation.repository}, ${citation.path} at ${citation.revision}`;
     if (citation.confluencePageId !== undefined) {
       const version = citation.confluenceVersion !== undefined ? `, version ${citation.confluenceVersion}` : "";
       line += ` (Confluence page ${citation.confluencePageId}${version})`;
     }
     return line;
   }

   /** The heading of the section listing the content an import could not read (B58). */
   ```

   With:

   ```js
    * @param {object} citation
    * @returns {string} "- [title](url)" for an external reference; for a repository citation,
    *   "- <title>: <repository>, <path> at <revision>" (the title only when it has one), followed by
    *   " (fact <id> of <sourceRepository> at <short commit>)" for a citation of an ExtractedFact, and
    *   " (Confluence page <id>, version <n>)" when the original page is recorded.
    */
   export function citationLine(citation) {
     if (typeof citation.url === "string") return `- [${citation.title ?? citation.url}](${citation.url})`;
     const title = citation.title ? `${citation.title}: ` : "";
     let line = `- ${title}${citation.repository}, ${citation.path} at ${citation.revision}`;
     if (citation.fact !== undefined) line += ` (fact ${citation.fact} of ${citation.sourceRepository} at ${String(citation.sourceCommit).slice(0, 7)})`;
     if (citation.confluencePageId !== undefined) {
       const version = citation.confluenceVersion !== undefined ? `, version ${citation.confluenceVersion}` : "";
       line += ` (Confluence page ${citation.confluencePageId}${version})`;
     }
     return line;
   }

   /** The heading of the section about drafts that cite ExtractedFact items (B17). */
   export const EVIDENCE_HEADING = "## Evidence of practice";

   /** The sentence that opens that section. */
   export const EVIDENCE_LEAD =
     "These drafts cite facts from a code extract. Each fact is evidence of practice: what a repository contained or declared when it was read. It is not a recommendation, and it did not set the entry's strength; the maintainer did.";

   /** How each fact's confirmation is shown. */
   export const CONFIRMATION_TEXT = Object.freeze({
     true: "confirmed by someone who knows the system",
     false: "not confirmed by anyone who knows the system",
     null: "confirmation not checked; propose was not given the fetched folder",
   });

   /**
    * One draft's fact citations, for the evidence section.
    * @typedef {object} EvidenceForEntry
    * @property {string} id
    * @property {string} title
    * @property {{fact: string, sourceRepository: string, confirmed: boolean|null}[]} facts  In the
    *   entry's order; confirmed is null when it could not be checked.
    */

   /**
    * Collects the fact citations of the drafts (B17).
    * @param {DescribedEntry[]} entries  The entries the pull request adds or changes.
    * @param {import("./types.mjs").EntryFile[]} files  Their files.
    * @param {(citation: object) => boolean|null} confirmed  Whether a fact citation's fact is
    *   confirmed on its page, or null when that cannot be checked.
    * @returns {EvidenceForEntry[]} One item for each draft with at least one fact citation, in entry order.
    */
   export function evidenceOf(entries, files, confirmed) {
     return entries.flatMap((entry) => {
       const file = files.find((item) => item.id === entry.id);
       const sources = Array.isArray(file?.doc.frontmatter.sources) ? file.doc.frontmatter.sources : [];
       const facts = sources
         .filter((source) => source !== null && typeof source === "object" && Object.hasOwn(source, "fact"))
         .map((source) => ({ fact: String(source.fact), sourceRepository: String(source.sourceRepository), confirmed: confirmed(source) }));
       return facts.length > 0 ? [{ id: entry.id, title: entry.title, facts }] : [];
     });
   }

   /** The heading of the section listing the content an import could not read (B58). */
   ```


   Edit 3. Replace:

   ```js

   /**
    * Renders a catalog pull request's description.
    * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[], mandate?: string|null}} input
    *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
    *   leave the footer out, for a dry run; confirmation is the maintainer's confirmation that the
    *   GroupRepository's owner team allows publication, from confirmationLine, or null; unreadable is
    *   the content an import could not read, for each draft that has some.
    *   mandate is the statement that a Required entry's choice is mandatory, on one line, or null
    *   (B25); when given, a "## Mandate" section quotes it after the unreadable-content section.
    * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
    *   citation, then, when there is unreadable content, its section with each draft and the files
    *   under it, then, when any citation is a repository citation, the publication section with the
   ```

   With:

   ```js

   /**
    * Renders a catalog pull request's description.
    * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[], mandate?: string|null, evidence?: EvidenceForEntry[]}} input
    *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
    *   leave the footer out, for a dry run; confirmation is the maintainer's confirmation that the
    *   GroupRepository's owner team allows publication, from confirmationLine, or null; unreadable is
    *   the content an import could not read, for each draft that has some.
    *   mandate is the statement that a Required entry's choice is mandatory, on one line, or null
    *   (B25); when given, a "## Mandate" section quotes it after the unreadable-content section.
    *   evidence is each draft's fact citations, from evidenceOf; when any, a "## Evidence of practice"
    *   section follows "## Sources" (B17).
    * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
    *   citation, then, when there is unreadable content, its section with each draft and the files
    *   under it, then, when any citation is a repository citation, the publication section with the
   ```


   Edit 4. Replace:

   ```js
    *   "AI-Fingerprint: sha256:<fingerprint>".
    * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
    */
   export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [], mandate = null }) {
     if (!ROUTES.includes(route)) throw new Error(`the contribution route must be one of ${ROUTES.join(", ")}`);
     if (fingerprint !== null && !/^[0-9a-f]{12}$/.test(fingerprint)) throw new Error("the AI-Fingerprint must be 12 lowercase hexadecimal characters");
     const lines = ["## Change", "", `Contribution route: ${route}`, ""];
   ```

   With:

   ```js
    *   "AI-Fingerprint: sha256:<fingerprint>".
    * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
    */
   export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [], mandate = null, evidence = [] }) {
     if (!ROUTES.includes(route)) throw new Error(`the contribution route must be one of ${ROUTES.join(", ")}`);
     if (fingerprint !== null && !/^[0-9a-f]{12}$/.test(fingerprint)) throw new Error("the AI-Fingerprint must be 12 lowercase hexadecimal characters");
     const lines = ["## Change", "", `Contribution route: ${route}`, ""];
   ```


   Edit 5. Replace:

   ```js
     lines.push("", "## Sources", "");
     if (citations.length === 0) lines.push("No source is cited.");
     for (const citation of citations) lines.push(citationLine(citation));
     const unread = unreadable.filter((entry) => entry.items.length > 0);
     if (unread.length > 0) {
       lines.push("", UNREADABLE_HEADING, "", "The import could not read this content. Each draft makes no claim that depends on the content listed under it.", "");
   ```

   With:

   ```js
     lines.push("", "## Sources", "");
     if (citations.length === 0) lines.push("No source is cited.");
     for (const citation of citations) lines.push(citationLine(citation));
     if (evidence.length > 0) {
       lines.push("", EVIDENCE_HEADING, "", EVIDENCE_LEAD, "");
       for (const entry of evidence) {
         lines.push(`- ${entry.title} (${entry.id}):`, ...entry.facts.map(({ fact, sourceRepository, confirmed }) => `  - ${fact} of ${sourceRepository}: ${CONFIRMATION_TEXT[String(confirmed)]}`));
       }
     }
     const unread = unreadable.filter((entry) => entry.items.length > 0);
     if (unread.length > 0) {
       lines.push("", UNREADABLE_HEADING, "", "The import could not read this content. Each draft makes no claim that depends on the content listed under it.", "");
   ```


- [ ] **Step 5: Run the test and see it pass**

   Run `node --test scripts/catalog/pr-description-evidence.test.mjs`. Expected: `# pass 3`, `# fail 0`.

- [ ] **Step 6: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 7: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): describe fact citations as evidence of practice"
   git push
   ```

### Task 7: catalog-import drafts from facts without setting strength

Teach the catalog-import skill the extract: tell the maintainer it is evidence of practice, draw only on facts in force, draft nothing from a gap, list domains by topic, offer no strength, never quote an `ExtractPage` as a mandate, cite every fact with import-cite, and pass `--fetched` to propose. The three copies of the skill must stay identical: `scripts/catalog/skills.test.mjs` checks that they agree, so make each edit in all three files.

**Files:**

- Modify: `.agents/skills/catalog-import/SKILL.md`
- Modify: `.claude/skills/catalog-import/SKILL.md`
- Modify: `.kiro/skills/catalog-import/SKILL.md`
- Test: `scripts/catalog/skills-extract.test.mjs`

**Interfaces:**

Consumes from Tasks 2, 3 and 6: import-fetch's extract report, the `import-cite` subcommand and propose's `--fetched` option, by the exact names and wording below.

Produces no code: the skill's text is the interface, and the tests above pin each sentence another task relies on.

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/skills-extract.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The catalog-import skill, as every agent folder holds it; skills.test.mjs checks the copies agree. */
const TEXT = readFileSync(`${ROOT}.claude/skills/catalog-import/SKILL.md`, "utf8");

test("B1, B5: the skill tells the maintainer the extract is evidence of practice, and draws on nothing it cannot read", () => {
  assert.match(TEXT, /If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage`/);
  assert.match(TEXT, /the extract is evidence of practice: what the repository contained, not what anyone should use/);
  assert.match(TEXT, /If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part\./);
});

test("B3, B4: the skill draws only on facts in force, names skipped superseded facts, and drafts nothing from a gap", () => {
  assert.match(TEXT, /draw only on facts in force\. Name each superseded fact you skip, with its replacement when it has one\./);
  assert.match(TEXT, /When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic\./);
});

test("B7: a fact about something the catalog holds is offered as a further source, not drafted again", () => {
  assert.match(TEXT, /draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry/);
});

test("B8: domains whose concerns match the facts' topic are listed first, and the maintainer still chooses", () => {
  assert.match(TEXT, /list first the domains whose concerns include the facts' topic \(the topics `system` and `domain` match none\)/);
});

test("B9, B10: every fact citation comes from import-cite, never typed by hand", () => {
  assert.match(TEXT, /Never type a fact's citation by hand\. Get every citation of an `ExtractedFact` from import-cite/);
  assert.match(TEXT, /run `node scripts\/catalog\.mjs import-cite --dir <the fetched folder> --fact <id>` and paste the item it prints under `sources`/);
});

test("B15: no strength is proposed, suggested or defaulted from a fact, and no usage count is given as a reason", () => {
  assert.match(TEXT, /Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength/);
  assert.match(TEXT, /offer no strength: ask for it with no default and no suggestion/);
});

test("B16: Required from facts alone needs a mandate statement that is not an ExtractPage", () => {
  assert.match(TEXT, /never quote an `ExtractPage` as a mandate/);
  assert.match(TEXT, /When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`\./);
});

test("B17: propose is given the fetched folder, so the description can show each fact's confirmation", () => {
  assert.match(TEXT, /--fetched <the fetched folder>`/);
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/skills-extract.test.mjs`. Expected: `# pass 1`, `# fail 7`; only the B7 test passes, because that wording already exists.

- [ ] **Step 3: Make the same edits to the agents copy** **Edit** `.agents/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown

   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   - Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
   ```

   With:

   ```markdown

   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   - Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
   ```


   Edit 2. Replace:

   ```markdown
   2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import

   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page.

   ### Re-import

   ```

   With:

   ```markdown
   2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import

   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page. For each `ExtractedFact` a draft draws on, run `node scripts/catalog.mjs import-cite --dir <the fetched folder> --fact <id>` and paste the item it prints under `sources`. If it refuses the fact, tell the maintainer why, and cite a replacement it names only if it says what the draft needs.

   ### Re-import

   ```


   Edit 3. Replace:

   ```markdown
   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   ```

   With:

   ```markdown
   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   ```


- [ ] **Step 4: Edit the Claude copy of the skill** **Edit** `.claude/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown

   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   - Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
   ```

   With:

   ```markdown

   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   - Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
   ```


   Edit 2. Replace:

   ```markdown
   2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import

   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page.

   ### Re-import

   ```

   With:

   ```markdown
   2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import

   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page. For each `ExtractedFact` a draft draws on, run `node scripts/catalog.mjs import-cite --dir <the fetched folder> --fact <id>` and paste the item it prints under `sources`. If it refuses the fact, tell the maintainer why, and cite a replacement it names only if it says what the draft needs.

   ### Re-import

   ```


   Edit 3. Replace:

   ```markdown
   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   ```

   With:

   ```markdown
   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   ```


- [ ] **Step 5: Make the same edits to the Kiro copy** **Edit** `.kiro/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown

   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   - Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
   ```

   With:

   ```markdown

   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   - Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
   ```


   Edit 2. Replace:

   ```markdown
   2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import

   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page.

   ### Re-import

   ```

   With:

   ```markdown
   2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import

   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page. For each `ExtractedFact` a draft draws on, run `node scripts/catalog.mjs import-cite --dir <the fetched folder> --fact <id>` and paste the item it prints under `sources`. If it refuses the fact, tell the maintainer why, and cite a replacement it names only if it says what the draft needs.

   ### Re-import

   ```


   Edit 3. Replace:

   ```markdown
   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   ```

   With:

   ```markdown
   12. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   13. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   14. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   15. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   ```


- [ ] **Step 6: Run the test and see it pass**

   Run `node --test scripts/catalog/skills-extract.test.mjs`. Expected: `# pass 8`, `# fail 0`. Also run `node --test scripts/catalog/skills.test.mjs`: it passes only when the three copies agree.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog-import): draft from extract facts without setting strength"
   git push
   ```

## Increment handoff

When Task 7 is pushed, run `npm run acceptance` and treat its result as increment 01 describes.
Then post the handoff on feature #44:

```bash
cat > .git/handoff.md <<'END'
Increment 02 (drafting from facts) is built: B3, B4, B7, B8, B15, B16, B17. Next: increment 03, re-import (Tasks 8-9).
END
node scripts/feature.mjs handoff --feature 44 --body-file .git/handoff.md
```

Then stop. The next session starts at [03](03-re-import.md).
