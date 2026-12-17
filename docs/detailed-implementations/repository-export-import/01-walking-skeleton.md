# 01 — Walking skeleton: a fact from code to a published citation (Tasks 1–5)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B1, B2, B5, B6, B9, B10, B11, B12, B13 and B22, and respects Q1, Q2, Q3 and
Q4. It depends on nothing earlier in this feature. The feature adds no runtime, secret, workflow or
infrastructure, so the walking skeleton is the thinnest path through the toolkit's existing
pipeline: import-fetch reads a `GroupRepository`'s code extract, import-cite prints the citation of
one `ExtractedFact`, validation accepts it, and the `SemanticIndex` and `CatalogSnapshot` carry it at
index format 1.2.0. When it is done, a maintainer who pastes import-cite's output under an entry's
`sources` can validate, merge and publish it.

- The extract reader and its fixtures, rendered by confluence-ontology-import's own renderer (ADR 0013, Q2, Q3).
- import-fetch reports the extract, and lists any part the reader refuses as content it cannot read (Q1).
- import-cite, a new subcommand.
- The citations rule accepts and requires the four fact fields only under `content/_repository/` (ADR 0014).
- The index, its schema and its format document move to 1.2.0 (Q4: the only expectation that changes).

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 1: The extract reader

Add the closed reader for confluence-ontology-import's extract format (ADR 0011 there, ADR 0013 here) and the two fixture exports it is tested against. `v1` is a first export: F1 in force, F2 superseded as corrected by F3, F3 in force and confirmed, F4 superseded as path-left with nothing replacing it, F5 on the messaging page, and a knowledge gap on the identity page. `v2` is a later export at a new commit in which F3 is superseded as lines-changed by F6. Write each fixture byte for byte: the reader re-renders every page and refuses one that differs (Q2).

**Files:**

- Create: `scripts/catalog/extract.mjs`
- Test: `scripts/catalog/extract.test.mjs`
- Create: `scripts/catalog/fixtures/extract/v1/content/_repository/identity-01.md`
- Create: `scripts/catalog/fixtures/extract/v1/content/_repository/manifest.json`
- Create: `scripts/catalog/fixtures/extract/v1/content/_repository/messaging-01.md`
- Create: `scripts/catalog/fixtures/extract/v1/content/_repository/storage-01.md`
- Create: `scripts/catalog/fixtures/extract/v2/content/_repository/identity-01.md`
- Create: `scripts/catalog/fixtures/extract/v2/content/_repository/manifest.json`
- Create: `scripts/catalog/fixtures/extract/v2/content/_repository/messaging-01.md`
- Create: `scripts/catalog/fixtures/extract/v2/content/_repository/storage-01.md`
- Modify: `scripts/catalog/test-support.mjs`

**Interfaces:**

Consumes: nothing from earlier tasks. It uses `writeFiles` and `tempDir` from `scripts/catalog/test-support.mjs`, which already exist.

Produces (keep every doc comment in the implementation):

`scripts/catalog/extract.mjs` (new):

```js
/** The folder of a GroupRepository that holds the extract. */
export const EXTRACT_DIR = "content/_repository";

/** The extract's own manifest, beside its pages. */
export const EXTRACT_MANIFEST = `${EXTRACT_DIR}/manifest.json`;

/** The manifest schemaVersion this reader knows. */
export const MANIFEST_VERSION = 1;

/** The version of the topic list this reader knows. */
export const TOPICS_VERSION = 1;

/** The top-level fields of a manifest at MANIFEST_VERSION, and no others. */
export const MANIFEST_FIELDS = Object.freeze([ … ;

/** The architecture topics at TOPICS_VERSION, in order, with each page's title. */
export const TOPICS = Object.freeze([ … ;

/** The kinds of evidence a citation on a page may have, best first. */
export const EVIDENCE_KINDS = Object.freeze(["reviewed-architecture", "declared-configuration", "code"]);

/** The causes that can supersede a fact. */
export const SUPERSEDING_CAUSES = Object.freeze(["lines-changed", "path-left", "corrected", "withheld"]);

/** The statement every ExtractPage carries under its heading. */
export const PRACTICE_STATEMENT = … ;

/**
 * @param {string} id
 * @returns {{id: string, title: string}|null} The topic, or null when the id is not one.
 */
export function topicOf(id) { … }

/**
 * Writes a page exactly as the format does, so that a read can be checked against it.
 * @param {Omit<ExtractPageRecord, "path">} page
 * @returns {string} Markdown ending in a newline.
 */
export function renderExtractPage(page) { … }

/**
 * Reads one ExtractPage. The format is closed: the text must be exactly what renderExtractPage
 * writes for what was read, apart from line ends.
 * @param {string} text  The whole file.
 * @returns {Omit<ExtractPageRecord, "path">}
 * @throws {Error} "line <n>: expected <what>" at the first line that does not fit. The message
 *   holds no text from the file.
 */
export function parseExtractPage(text) { … }

/**
 * Reads and checks the extract's manifest: only the fields this reader needs are checked in
 * depth, but an unknown top-level or source field, or an unknown version, refuses it.
 * @param {string} text
 * @returns {{repository: string, commit: string}} The SourceRepository and the commit it was read at.
 * @throws {Error} Naming the field that does not fit.
 */
export function parseExtractManifest(text) { … }

/**
 * Reads a GroupRepository's extract from a folder: its manifest and every ExtractPage beside it.
 * Each page is checked against the manifest: its header must name the same SourceRepository and
 * commit (B6) and its name must match its topic and page number.
 * @param {string} dir  The folder, such as the one import-fetch made.
 * @returns {Extract}
 */
export function readExtract(dir) { … }

/**
 * Finds a fact by id on the pages that were read.
 * @param {Extract} extract
 * @param {string} id  Such as "F12".
 * @returns {{page: ExtractPageRecord, fact: ExtractedFactRecord}|null}
 */
export function findFact(extract, id) { … }

/**
 * Builds the SourceCitation for one fact (B9).
 * @param {{repository: string, revision: string, page: ExtractPageRecord, fact: ExtractedFactRecord}} input
 *   repository and revision name the GroupRepository and the revision it was read at, as
 *   import-fetch recorded them.
 * @returns {{repository: string, path: string, revision: string, fact: string, sourceRepository: string, sourceCommit: string, sourceLocations: {path: string, lines: [number, number]}[]}}
 *   With its fields in this order.
 */
export function factCitation({ repository, revision, page, fact }) { … }

/**
 * Writes a citation as YAML for an entry's sources list, one item, two-space indent.
 * @param {ReturnType<typeof factCitation>} citation
 * @returns {string} Lines starting "- repository:", ending in a newline. Every text is written as a
 *   JSON string, which is valid YAML, so the output never depends on what the text holds (Q3).
 */
export function citationYaml(citation) { … }

/**
 * Summarises an extract for import-fetch's report and manifest (B1).
 * @param {Extract} extract
 * @returns {{sourceRepository: string, sourceCommit: string, pages: {path: string, topic: string, inForce: number, superseded: number, gap: boolean}[]}|null}
 *   null when there is no extract or its manifest was refused.
 */
export function extractSummary(extract) { … }

/**
 * One path and line range a fact rests on.
 * @typedef {object} FactLocation
 * @property {string} path            The path in the SourceRepository.
 * @property {string} commit          The full commit.
 * @property {[number, number]} lines First and last line, from 1.
 * @property {string} evidenceKind    One of EVIDENCE_KINDS.
 * @property {{date: string, certainty: "known"|"no-later-than"}|null} lastChanged
 */

/**
 * One ExtractedFact as a page holds it.
 * @typedef {object} ExtractedFactRecord
 * @property {string} id                 Such as "F12"; never reused.
 * @property {string} topic              The page's topic.
 * @property {string} statement          One line of text.
 * @property {FactLocation[]} citations  At least one.
 * @property {{names: string[], found: boolean|null}} reference
 * @property {string|null} confirmation  A link to who confirmed it, or null when no one has.
 * @property {{cause: string, reason: string, replacements: string[]}|null} superseded  null when in force.
 */

/**
 * One ExtractPage, read.
 * @typedef {object} ExtractPageRecord
 * @property {string} path         Repository-relative path, under EXTRACT_DIR.
 * @property {string} repository   The SourceRepository, as the page header names it.
 * @property {string|null} web     The SourceRepository's web address, or null.
 * @property {string} commit       The commit the page was read at.
 * @property {string} topic        One of the TOPICS ids.
 * @property {number} page         The page number, from 1.
 * @property {{examined: string}|null} gap  The topic's knowledge gap, on its first page only.
 * @property {ExtractedFactRecord[]} facts
 */

/**
 * A GroupRepository's extract, read.
 * @typedef {object} Extract
 * @property {boolean} present     Whether the folder holds a manifest at all.
 * @property {{repository: string, commit: string}|null} source  The SourceRepository and commit the
 *   manifest names, or null when the manifest could not be read.
 * @property {ExtractPageRecord[]} pages  Every page that was read, sorted by path.
 * @property {{path: string, reason: string}[]} problems  Every file that was refused, with the line
 *   or field and why, sorted by path; when the manifest is refused, every file of the extract is.
 */
```

`scripts/catalog/test-support.mjs`:

```js
/**
 * The files of an extract fixture under scripts/catalog/fixtures/extract/, as a map for
 * gitRepoWith or writeFiles (ADR 0013).
 * @param {"v1"|"v2"} [version]  v1 is a first export; v2 is a later export of the same
 *   SourceRepository at a new commit.
 * @returns {Record<string, string>} "content/_repository/<name>" → text, for every file.
 */
export function extractFiles(version = "v1") { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/extract.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { citationYaml, EXTRACT_DIR, extractSummary, factCitation, findFact, parseExtractPage, readExtract, renderExtractPage } from "./extract.mjs";
import { tempDir } from "./test-support.mjs";

/** The extract fixture rendered by confluence-ontology-import's own renderer (ADR 0013). */
const FIXTURE = new URL("./fixtures/extract/v1/", import.meta.url);
const SOURCE = "https://github.com/example-org/fare-engine";
const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";

/** @returns {string} A scratch copy of the fixture folder. */
function copy() {
  const dir = tempDir();
  cpSync(FIXTURE, dir, { recursive: true });
  return dir;
}

test("B1: readExtract reads the manifest and every page, with the SourceRepository and commit", () => {
  const extract = readExtract(copy());
  assert.equal(extract.present, true);
  assert.deepEqual(extract.source, { repository: SOURCE, commit: COMMIT });
  assert.deepEqual(extract.problems, []);
  assert.deepEqual(extract.pages.map((page) => page.path), [
    `${EXTRACT_DIR}/identity-01.md`, `${EXTRACT_DIR}/messaging-01.md`, `${EXTRACT_DIR}/storage-01.md`,
  ]);
  assert.deepEqual(extractSummary(extract).pages, [
    { path: `${EXTRACT_DIR}/identity-01.md`, topic: "identity", inForce: 0, superseded: 0, gap: true },
    { path: `${EXTRACT_DIR}/messaging-01.md`, topic: "messaging", inForce: 1, superseded: 0, gap: false },
    { path: `${EXTRACT_DIR}/storage-01.md`, topic: "storage", inForce: 2, superseded: 2, gap: false },
  ]);
});

test("B2: a folder with no extract reads as absent, with nothing refused", () => {
  assert.deepEqual(readExtract(tempDir()), { present: false, source: null, pages: [], problems: [] });
  assert.equal(extractSummary(readExtract(tempDir())), null);
});

test("B3: a page records which facts are superseded, with their cause, reason and replacements", () => {
  const { fact } = findFact(readExtract(copy()), "F2");
  assert.deepEqual(fact.superseded, { cause: "corrected", reason: "The cache was replaced by an in-process cache.", replacements: ["F3"] });
  assert.equal(findFact(readExtract(copy()), "F4").fact.superseded.replacements.length, 0);
  assert.equal(findFact(readExtract(copy()), "F3").fact.superseded, null);
});

test("B4: a topic's first page records its knowledge gap and what was examined", () => {
  const identity = readExtract(copy()).pages.find((page) => page.topic === "identity");
  assert.deepEqual(identity.gap, { examined: "src/, infra/ and docs/adr/." });
  assert.deepEqual(identity.facts, []);
});

test("Q2: every fixture page reads back to exactly its own text", () => {
  for (const page of readExtract(copy()).pages) {
    const text = readFileSync(new URL(page.path, FIXTURE), "utf8");
    const { path, ...record } = page;
    assert.equal(renderExtractPage(record), text, path);
  }
});

test("B5, Q2: a page with a line the format does not have, such as a strength, is refused whole, naming the line", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "storage-01.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("- References: not searched\n", "- References: not searched\n- Strength: Preferred\n"));
  const extract = readExtract(dir);
  assert.deepEqual(extract.pages.map((page) => page.topic), ["identity", "messaging"]);
  assert.equal(extract.problems.length, 1);
  assert.equal(extract.problems[0].path, `${EXTRACT_DIR}/storage-01.md`);
  assert.match(extract.problems[0].reason, /^an extract page the toolkit cannot read: line \d+: expected /);
  assert.throws(() => parseExtractPage("---\nrepository: 1\n"), /line 2: expected the field repository/);
});

test("B5: a manifest of a format version the toolkit does not know refuses the whole extract", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "manifest.json");
  writeFileSync(file, readFileSync(file, "utf8").replace('"schemaVersion": 1', '"schemaVersion": 2'));
  const extract = readExtract(dir);
  assert.equal(extract.present, true);
  assert.equal(extract.source, null);
  assert.deepEqual(extract.pages, []);
  assert.deepEqual(extract.problems.map((problem) => problem.path), [
    `${EXTRACT_DIR}/identity-01.md`, `${EXTRACT_DIR}/manifest.json`, `${EXTRACT_DIR}/messaging-01.md`, `${EXTRACT_DIR}/storage-01.md`,
  ]);
  assert.match(extract.problems[0].reason, /schemaVersion is 2; this toolkit reads only 1/);
});

test("B5: a manifest with an unknown field, such as a rating, refuses the whole extract", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "manifest.json");
  writeFileSync(file, readFileSync(file, "utf8").replace('"nextFact": 6,', '"nextFact": 6,\n  "rating": "Preferred",'));
  assert.match(readExtract(dir).problems[0].reason, /unknown field rating/);
});

test("B6: a page whose header names another commit than the manifest is refused", () => {
  const dir = copy();
  const file = join(dir, EXTRACT_DIR, "messaging-01.md");
  writeFileSync(file, readFileSync(file, "utf8").replaceAll(COMMIT, "f".repeat(40)));
  const extract = readExtract(dir);
  assert.deepEqual(extract.pages.map((page) => page.topic), ["identity", "storage"]);
  assert.match(extract.problems[0].reason, /but the extract's manifest names https:\/\/github.com\/example-org\/fare-engine at 07e5c3a1/);
});

test("B9, Q3: factCitation and citationYaml give a fact's whole citation, the same every time", () => {
  const extract = readExtract(copy());
  const { page, fact } = findFact(extract, "F3");
  const citation = factCitation({ repository: "example-org/fare-engine-knowledge", revision: "a".repeat(40), page, fact });
  assert.deepEqual(citation, {
    repository: "example-org/fare-engine-knowledge",
    path: `${EXTRACT_DIR}/storage-01.md`,
    revision: "a".repeat(40),
    fact: "F3",
    sourceRepository: SOURCE,
    sourceCommit: COMMIT,
    sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }],
  });
  const yaml = citationYaml(citation);
  assert.equal(yaml, [
    '- repository: "example-org/fare-engine-knowledge"',
    `  path: "${EXTRACT_DIR}/storage-01.md"`,
    `  revision: "${"a".repeat(40)}"`,
    '  fact: "F3"',
    `  sourceRepository: "${SOURCE}"`,
    `  sourceCommit: "${COMMIT}"`,
    "  sourceLocations:",
    '    - path: "src/FareRules/Cache.cs"',
    "      lines: [3, 40]",
    '    - path: "src/FareRules/CacheOptions.cs"',
    "      lines: [1, 12]",
    "",
  ].join("\n"));
  assert.equal(citationYaml(citation), yaml);
});

test("findFact returns null for a fact no page holds", () => {
  assert.equal(findFact(readExtract(copy()), "F99"), null);
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/extract.test.mjs`. Expected: the file fails to load, because `scripts/catalog/extract.mjs` does not exist (`# fail 1`).

- [ ] **Step 3: Write the reader** **File:** `scripts/catalog/extract.mjs`

````js
// The extract reader (ADR 0013): reads the code extract a GroupRepository may hold under
// content/_repository/, in the closed format confluence-ontology-import's ADR 0011 sets. Each
// ExtractPage holds the ExtractedFact blocks for one architecture topic of one SourceRepository at
// one commit. The reader is as strict as the format's owner: a page is read only when it is exactly
// what that format writes for what was read, so a page with an unknown line, such as a strength or
// a rating, is refused whole (Q2). The catalog never writes the format and never runs the
// populating tool's code.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The folder of a GroupRepository that holds the extract. */
export const EXTRACT_DIR = "content/_repository";

/** The extract's own manifest, beside its pages. */
export const EXTRACT_MANIFEST = `${EXTRACT_DIR}/manifest.json`;

/** The manifest schemaVersion this reader knows. */
export const MANIFEST_VERSION = 1;

/** The version of the topic list this reader knows. */
export const TOPICS_VERSION = 1;

/** The top-level fields of a manifest at MANIFEST_VERSION, and no others. */
export const MANIFEST_FIELDS = Object.freeze([
  "changes", "disagreements", "evidenceNotFound", "nextFact", "ontology", "paths", "rules",
  "schemaVersion", "searches", "source", "totals", "unmatched", "versions",
]);

/** The architecture topics at TOPICS_VERSION, in order, with each page's title. */
export const TOPICS = Object.freeze([
  { id: "identity", title: "Identity" },
  { id: "storage", title: "Storage" },
  { id: "messaging", title: "Messaging" },
  { id: "scheduling", title: "Scheduling" },
  { id: "integration", title: "Integration" },
  { id: "mobile", title: "Mobile" },
  { id: "access", title: "Network access" },
  { id: "scaling", title: "Scaling" },
  { id: "availability", title: "Availability" },
  { id: "backup", title: "Backup" },
  { id: "security", title: "Security" },
  { id: "system", title: "The system and its parts" },
  { id: "domain", title: "Business concepts" },
]);

/** The kinds of evidence a citation on a page may have, best first. */
export const EVIDENCE_KINDS = Object.freeze(["reviewed-architecture", "declared-configuration", "code"]);

/** The causes that can supersede a fact. */
export const SUPERSEDING_CAUSES = Object.freeze(["lines-changed", "path-left", "corrected", "withheld"]);

/** The statement every ExtractPage carries under its heading. */
export const PRACTICE_STATEMENT =
  "This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.";

const GAP_OPENING = "No answer was found for this topic. That is not proof that the system lacks one. Examined: ";
const UNCONFIRMED = "read from the source; not confirmed by anyone who knows the system";
const CONFIRMED = "confirmed by someone who knows the system; record: ";
const NOT_SEARCHED = "not searched";
const FOUND = "other paths in the selection refer to ";
const NOT_FOUND = "nothing in the selection was found to refer to ";
const COMMIT = "(?:[0-9a-f]{40}|[0-9a-f]{64})";
const SOURCE = new RegExp(
  `^- Source: \`([^\`]+)@(${COMMIT})\` lines ([1-9]\\d*)-([1-9]\\d*) \\((${EVIDENCE_KINDS.join("|")}), (?:last change unknown|last changed (no later than )?(\\d{4}-\\d\\d-\\d\\d))\\)(?: \\[open\\]\\(\\S+\\))?$`,
);
const SUPERSEDED = new RegExp(`^- Superseded: (${SUPERSEDING_CAUSES.join("|")})(?:, replaced by (F[1-9]\\d*(?:, F[1-9]\\d*)*))?: (.+)$`);
const PAGE_NAME = /^([a-z]+)-(\d{2,})\.md$/;
const INVISIBLE = /[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const MARKUP = /^(?:[\\<>#+*~[_-]|```)/;

/**
 * One path and line range a fact rests on.
 * @typedef {object} FactLocation
 * @property {string} path            The path in the SourceRepository.
 * @property {string} commit          The full commit.
 * @property {[number, number]} lines First and last line, from 1.
 * @property {string} evidenceKind    One of EVIDENCE_KINDS.
 * @property {{date: string, certainty: "known"|"no-later-than"}|null} lastChanged
 */

/**
 * One ExtractedFact as a page holds it.
 * @typedef {object} ExtractedFactRecord
 * @property {string} id                 Such as "F12"; never reused.
 * @property {string} topic              The page's topic.
 * @property {string} statement          One line of text.
 * @property {FactLocation[]} citations  At least one.
 * @property {{names: string[], found: boolean|null}} reference
 * @property {string|null} confirmation  A link to who confirmed it, or null when no one has.
 * @property {{cause: string, reason: string, replacements: string[]}|null} superseded  null when in force.
 */

/**
 * One ExtractPage, read.
 * @typedef {object} ExtractPageRecord
 * @property {string} path         Repository-relative path, under EXTRACT_DIR.
 * @property {string} repository   The SourceRepository, as the page header names it.
 * @property {string|null} web     The SourceRepository's web address, or null.
 * @property {string} commit       The commit the page was read at.
 * @property {string} topic        One of the TOPICS ids.
 * @property {number} page         The page number, from 1.
 * @property {{examined: string}|null} gap  The topic's knowledge gap, on its first page only.
 * @property {ExtractedFactRecord[]} facts
 */

/**
 * A GroupRepository's extract, read.
 * @typedef {object} Extract
 * @property {boolean} present     Whether the folder holds a manifest at all.
 * @property {{repository: string, commit: string}|null} source  The SourceRepository and commit the
 *   manifest names, or null when the manifest could not be read.
 * @property {ExtractPageRecord[]} pages  Every page that was read, sorted by path.
 * @property {{path: string, reason: string}[]} problems  Every file that was refused, with the line
 *   or field and why, sorted by path; when the manifest is refused, every file of the extract is.
 */

/**
 * @param {string} id
 * @returns {{id: string, title: string}|null} The topic, or null when the id is not one.
 */
export function topicOf(id) {
  return TOPICS.find((topic) => topic.id === id) ?? null;
}

/**
 * Encodes what a code span on a page cannot hold, as the format does.
 * @param {string} text
 * @returns {string}
 */
function encoded(text) {
  return text.replace(new RegExp("[%`]|" + INVISIBLE.source, "gu"), (c) => [...Buffer.from(c)].map((byte) => "%" + byte.toString(16).padStart(2, "0")).join(""));
}

/**
 * @param {{web: string, path: string, commit: string, lines: [number, number]}} input
 * @returns {string} The address of the lines on the web host, as the format writes it.
 */
function lineLink({ web, path, commit, lines }) {
  const segment = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${web}/blob/${commit}/${path.split("/").map(segment).join("/")}#L${lines[0]}-L${lines[1]}`;
}

/**
 * @param {string[]} kinds
 * @returns {string} The best of the kinds, in EVIDENCE_KINDS order.
 */
function bestKind(kinds) {
  return EVIDENCE_KINDS.find((kind) => kinds.includes(kind));
}

/**
 * Writes a page exactly as the format does, so that a read can be checked against it.
 * @param {Omit<ExtractPageRecord, "path">} page
 * @returns {string} Markdown ending in a newline.
 */
export function renderExtractPage(page) {
  const { repository, web, commit, topic, page: number, gap, facts } = page;
  const header = ["---", ...[["repository", repository], ["web", web], ["commit", commit], ["topic", topic], ["page", number]].map(([k, v]) => `${k}: ${JSON.stringify(v)}`), "---", ""].join("\n");
  const blocks = facts.map((fact) => {
    const { superseded } = fact;
    const replaced = superseded?.replacements.length ? `, replaced by ${superseded.replacements.join(", ")}` : "";
    const reference = fact.reference.names.length === 0
      ? NOT_SEARCHED
      : (fact.reference.found ? FOUND : NOT_FOUND) + fact.reference.names.map((name) => `\`${encoded(name)}\``).join(", ");
    return [
      `## ${fact.id}`, "", MARKUP.test(fact.statement) ? `\\${fact.statement}` : fact.statement, "",
      `- Evidence: ${bestKind(fact.citations.map(({ evidenceKind }) => evidenceKind))}`,
      ...fact.citations.map((c) => {
        const age = c.lastChanged ? `last changed ${c.lastChanged.certainty === "known" ? "" : "no later than "}${c.lastChanged.date}` : "last change unknown";
        const link = web ? ` [open](${lineLink({ web, ...c })})` : "";
        return `- Source: \`${encoded(c.path)}@${c.commit}\` lines ${c.lines[0]}-${c.lines[1]} (${c.evidenceKind}, ${age})${link}`;
      }),
      `- References: ${reference}`,
      `- Confirmation: ${fact.confirmation === null ? UNCONFIRMED : CONFIRMED + fact.confirmation}`,
      ...(superseded ? [`- Superseded: ${superseded.cause}${replaced}: ${superseded.reason}`] : []),
    ].join("\n") + "\n";
  });
  return [
    header,
    `# ${topicOf(topic).title}, page ${number}\n`,
    `> ${PRACTICE_STATEMENT}\n`,
    ...(gap ? [`## Gap\n\n${GAP_OPENING}${gap.examined}\n`] : []),
    ...blocks,
  ].join("\n");
}

/** A problem with one line of a page. */
class PageProblem extends Error {}

/**
 * Reads one ExtractPage. The format is closed: the text must be exactly what renderExtractPage
 * writes for what was read, apart from line ends.
 * @param {string} text  The whole file.
 * @returns {Omit<ExtractPageRecord, "path">}
 * @throws {Error} "line <n>: expected <what>" at the first line that does not fit. The message
 *   holds no text from the file.
 */
export function parseExtractPage(text) {
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  let at = 0;
  const refuse = (expected, line = at) => { throw new PageProblem(`line ${line + 1}: expected ${expected}`); };
  const peek = () => lines[at] ?? "";
  const done = () => at >= lines.length - 1;
  const take = (pattern, expected) => {
    const match = pattern.exec(lines[at] ?? "");
    if (!match) refuse(expected);
    at++;
    return match;
  };
  const hidden = lines.findIndex((line) => INVISIBLE.test(line));
  if (hidden !== -1) refuse("no control character", hidden);
  const decoded = (value) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return refuse("a name as the export writes it");
    }
  };
  take(/^---$/, "the front matter");
  const header = {};
  const valid = {
    repository: (v) => typeof v === "string" && v !== "",
    web: (v) => v === null || (typeof v === "string" && v !== ""),
    commit: (v) => typeof v === "string" && new RegExp(`^${COMMIT}$`).test(v),
    topic: (v) => topicOf(v) !== null,
    page: (v) => Number.isSafeInteger(v) && v > 0,
  };
  for (const [name, check] of Object.entries(valid)) {
    const start = `${name}: `;
    try {
      header[name] = peek().startsWith(start) ? JSON.parse(peek().slice(start.length)) : undefined;
    } catch {
      header[name] = undefined;
    }
    if (!check(header[name])) refuse(`the field ${name}`);
    at++;
  }
  take(/^---$/, "the end of the front matter");
  const page = { ...header, gap: null, facts: [] };
  take(/^$/, "an empty line");
  take(/^# /, "the page's heading");
  take(/^$/, "an empty line");
  if (peek() !== `> ${PRACTICE_STATEMENT}`) refuse("the statement that the page is evidence of practice and not a recommendation");
  at++;
  while (!done()) {
    take(/^$/, "an empty line");
    if (peek() === "## Gap" && !page.gap && page.facts.length === 0) {
      at++;
      take(/^$/, "an empty line");
      const [line] = take(new RegExp(`^${GAP_OPENING}.+`), "what was examined for the gap");
      page.gap = { examined: line.slice(GAP_OPENING.length) };
      continue;
    }
    const [, id] = take(/^## (F[1-9]\d*)$/, "a fact's heading, such as ## F1");
    take(/^$/, "an empty line");
    const [line] = take(/^.+$/, "the fact's statement");
    const statement = line.startsWith("\\") ? line.slice(1) : line;
    take(/^$/, "an empty line");
    take(/^- Evidence: /, "the item Evidence");
    const citations = [];
    do {
      const match = SOURCE.exec(peek()) ?? refuse("the item Source");
      const [, path, commit, first, last, evidenceKind, atLatest, date] = match;
      if (Number(first) > Number(last)) refuse("a line range");
      citations.push({
        path: decoded(path), commit, lines: [Number(first), Number(last)], evidenceKind,
        lastChanged: date ? { date, certainty: atLatest ? "no-later-than" : "known" } : null,
      });
      at++;
    } while (peek().startsWith("- Source: "));
    const words = peek().startsWith("- References: ") ? peek().slice("- References: ".length) : refuse("the item References");
    const opening = [FOUND, NOT_FOUND].find((each) => words.startsWith(each));
    const names = opening ? [...words.matchAll(/`([^`]+)`/g)].map(([, name]) => decoded(name)) : [];
    if (words !== NOT_SEARCHED && names.length === 0) refuse("the item References");
    at++;
    const [, record] = take(new RegExp(`^- Confirmation: (?:${UNCONFIRMED}|${CONFIRMED}(https://[^\\s@<>()]+))$`), "the item Confirmation");
    let superseded = null;
    if (!done() && peek() !== "") {
      const [, cause, ids, reason] = take(SUPERSEDED, "the item Superseded");
      superseded = { cause, reason, replacements: ids ? ids.split(", ") : [] };
    }
    page.facts.push({
      id, topic: page.topic, statement, citations,
      reference: { names, found: names.length ? opening === FOUND : null },
      confirmation: record ?? null, superseded,
    });
  }
  const written = renderExtractPage(page).split("\n");
  for (let i = 0; i < Math.max(lines.length, written.length); i++) {
    if (lines[i] !== written[i]) refuse("exactly what the export writes for this page", i);
  }
  return page;
}

/**
 * Reads and checks the extract's manifest: only the fields this reader needs are checked in
 * depth, but an unknown top-level or source field, or an unknown version, refuses it.
 * @param {string} text
 * @returns {{repository: string, commit: string}} The SourceRepository and the commit it was read at.
 * @throws {Error} Naming the field that does not fit.
 */
export function parseExtractManifest(text) {
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw new Error("it is not JSON");
  }
  if (manifest === null || typeof manifest !== "object" || Array.isArray(manifest)) throw new Error("it is not a JSON object");
  for (const field of Object.keys(manifest)) {
    if (!MANIFEST_FIELDS.includes(field)) throw new Error(`unknown field ${field}`);
  }
  for (const field of MANIFEST_FIELDS) {
    if (!Object.hasOwn(manifest, field)) throw new Error(`missing field ${field}`);
  }
  if (manifest.schemaVersion !== MANIFEST_VERSION) throw new Error(`schemaVersion is ${JSON.stringify(manifest.schemaVersion)}; this toolkit reads only ${MANIFEST_VERSION}`);
  if (manifest.versions?.topics !== TOPICS_VERSION) throw new Error(`versions.topics is ${JSON.stringify(manifest.versions?.topics)}; this toolkit reads only ${TOPICS_VERSION}`);
  const source = manifest.source;
  const sourceFields = ["commit", "previousCommit", "revision", "url"];
  if (source === null || typeof source !== "object" || Array.isArray(source)) throw new Error("source is not an object");
  for (const field of Object.keys(source)) {
    if (!sourceFields.includes(field)) throw new Error(`unknown field source.${field}`);
  }
  if (typeof source.url !== "string" || source.url === "") throw new Error("source.url is not text");
  if (typeof source.commit !== "string" || !new RegExp(`^${COMMIT}$`).test(source.commit)) throw new Error("source.commit is not a full commit");
  return { repository: source.url, commit: source.commit };
}

/**
 * Reads a GroupRepository's extract from a folder: its manifest and every ExtractPage beside it.
 * Each page is checked against the manifest: its header must name the same SourceRepository and
 * commit (B6) and its name must match its topic and page number.
 * @param {string} dir  The folder, such as the one import-fetch made.
 * @returns {Extract}
 */
export function readExtract(dir) {
  const folder = join(dir, EXTRACT_DIR);
  if (!existsSync(join(dir, EXTRACT_MANIFEST))) return { present: false, source: null, pages: [], problems: [] };
  const files = readdirSync(folder).filter((name) => name.endsWith(".md")).sort();
  let source;
  try {
    source = parseExtractManifest(readFileSync(join(dir, EXTRACT_MANIFEST), "utf8"));
  } catch (error) {
    const reason = `the extract's manifest cannot be read (${error.message}), so no page of the extract is used`;
    return {
      present: true,
      source: null,
      pages: [],
      problems: [EXTRACT_MANIFEST, ...files.map((name) => `${EXTRACT_DIR}/${name}`)].sort().map((path) => ({ path, reason })),
    };
  }
  const pages = [];
  const problems = [];
  for (const name of files) {
    const path = `${EXTRACT_DIR}/${name}`;
    let page;
    try {
      page = parseExtractPage(readFileSync(join(folder, name), "utf8"));
    } catch (error) {
      if (!(error instanceof PageProblem)) throw error;
      problems.push({ path, reason: `an extract page the toolkit cannot read: ${error.message}` });
      continue;
    }
    if (page.repository !== source.repository || page.commit !== source.commit) {
      problems.push({ path, reason: `an extract page for ${page.repository} at ${page.commit}, but the extract's manifest names ${source.repository} at ${source.commit}` });
      continue;
    }
    const named = PAGE_NAME.exec(name);
    if (!named || named[1] !== page.topic || Number(named[2]) !== page.page) {
      problems.push({ path, reason: `an extract page whose name does not match its topic ${page.topic} and page ${page.page}` });
      continue;
    }
    pages.push({ path, ...page });
  }
  return { present: true, source, pages, problems };
}

/**
 * Finds a fact by id on the pages that were read.
 * @param {Extract} extract
 * @param {string} id  Such as "F12".
 * @returns {{page: ExtractPageRecord, fact: ExtractedFactRecord}|null}
 */
export function findFact(extract, id) {
  for (const page of extract.pages) {
    const fact = page.facts.find((each) => each.id === id);
    if (fact) return { page, fact };
  }
  return null;
}

/**
 * Builds the SourceCitation for one fact (B9).
 * @param {{repository: string, revision: string, page: ExtractPageRecord, fact: ExtractedFactRecord}} input
 *   repository and revision name the GroupRepository and the revision it was read at, as
 *   import-fetch recorded them.
 * @returns {{repository: string, path: string, revision: string, fact: string, sourceRepository: string, sourceCommit: string, sourceLocations: {path: string, lines: [number, number]}[]}}
 *   With its fields in this order.
 */
export function factCitation({ repository, revision, page, fact }) {
  return {
    repository,
    path: page.path,
    revision,
    fact: fact.id,
    sourceRepository: page.repository,
    sourceCommit: page.commit,
    sourceLocations: fact.citations.map(({ path, lines }) => ({ path, lines: [lines[0], lines[1]] })),
  };
}

/**
 * Writes a citation as YAML for an entry's sources list, one item, two-space indent.
 * @param {ReturnType<typeof factCitation>} citation
 * @returns {string} Lines starting "- repository:", ending in a newline. Every text is written as a
 *   JSON string, which is valid YAML, so the output never depends on what the text holds (Q3).
 */
export function citationYaml(citation) {
  const q = (text) => JSON.stringify(text);
  return [
    `- repository: ${q(citation.repository)}`,
    `  path: ${q(citation.path)}`,
    `  revision: ${q(citation.revision)}`,
    `  fact: ${q(citation.fact)}`,
    `  sourceRepository: ${q(citation.sourceRepository)}`,
    `  sourceCommit: ${q(citation.sourceCommit)}`,
    "  sourceLocations:",
    ...citation.sourceLocations.flatMap(({ path, lines }) => [`    - path: ${q(path)}`, `      lines: [${lines[0]}, ${lines[1]}]`]),
    "",
  ].join("\n");
}

/**
 * Summarises an extract for import-fetch's report and manifest (B1).
 * @param {Extract} extract
 * @returns {{sourceRepository: string, sourceCommit: string, pages: {path: string, topic: string, inForce: number, superseded: number, gap: boolean}[]}|null}
 *   null when there is no extract or its manifest was refused.
 */
export function extractSummary(extract) {
  if (!extract.present || extract.source === null) return null;
  return {
    sourceRepository: extract.source.repository,
    sourceCommit: extract.source.commit,
    pages: extract.pages.map((page) => ({
      path: page.path,
      topic: page.topic,
      inForce: page.facts.filter((fact) => fact.superseded === null).length,
      superseded: page.facts.filter((fact) => fact.superseded !== null).length,
      gap: page.gap !== null,
    })),
  };
}
````


- [ ] **Step 4: Change identity-01.md** **File:** `scripts/catalog/fixtures/extract/v1/content/_repository/identity-01.md`

```markdown
---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"
topic: "identity"
page: 1
---

# Identity, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## Gap

No answer was found for this topic. That is not proof that the system lacks one. Examined: src/, infra/ and docs/adr/.
```


- [ ] **Step 5: Change manifest.json** **File:** `scripts/catalog/fixtures/extract/v1/content/_repository/manifest.json`

```json
{
  "changes": [],
  "disagreements": [],
  "evidenceNotFound": [
    "reviewed-architecture",
    "declared-configuration",
    "code"
  ],
  "nextFact": 6,
  "ontology": null,
  "paths": [],
  "rules": [
    {
      "include": "**"
    }
  ],
  "schemaVersion": 1,
  "searches": [
    {
      "fact": "F5",
      "found": true,
      "names": [
        "fare-changed"
      ]
    }
  ],
  "source": {
    "commit": "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
    "previousCommit": null,
    "revision": "main",
    "url": "https://github.com/example-org/fare-engine"
  },
  "totals": {
    "excluded": 0,
    "exported": 0,
    "failed": 0,
    "matched": 0,
    "unmatched": 0,
    "unsupported": 0,
    "unused": 0
  },
  "unmatched": [],
  "versions": {
    "scanner": 1,
    "topics": 1
  }
}
```


- [ ] **Step 6: Change messaging-01.md** **File:** `scripts/catalog/fixtures/extract/v1/content/_repository/messaging-01.md`

```markdown
---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"
topic: "messaging"
page: 1
---

# Messaging, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## F5

Fare changes are published as events to an SNS topic named fare-changed.

- Evidence: reviewed-architecture
- Source: `docs/adr/0003-publish-fare-changes.md@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 1-30 (reviewed-architecture, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/docs/adr/0003-publish-fare-changes.md#L1-L30)
- References: other paths in the selection refer to `fare-changed`
- Confirmation: read from the source; not confirmed by anyone who knows the system
```


- [ ] **Step 7: Change storage-01.md** **File:** `scripts/catalog/fixtures/extract/v1/content/_repository/storage-01.md`

```markdown
---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"
topic: "storage"
page: 1
---

# Storage, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## F1

Fares are stored in a PostgreSQL 16 database declared in infra/database.tf.

- Evidence: declared-configuration
- Source: `infra/database.tf@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 1-18 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/infra/database.tf#L1-L18)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system

## F2

Fare rules are cached in Redis.

- Evidence: declared-configuration
- Source: `compose.yaml@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 10-14 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/compose.yaml#L10-L14)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system
- Superseded: corrected, replaced by F3: The cache was replaced by an in-process cache.

## F3

Fare rules are cached in process memory for five minutes.

- Evidence: code
- Source: `src/FareRules/Cache.cs@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 3-40 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/src/FareRules/Cache.cs#L3-L40)
- Source: `src/FareRules/CacheOptions.cs@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 1-12 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/src/FareRules/CacheOptions.cs#L1-L12)
- References: not searched
- Confirmation: confirmed by someone who knows the system; record: https://github.com/example-org/fare-engine-knowledge/pull/7

## F4

Nightly fare snapshots are written to an S3 bucket.

- Evidence: declared-configuration
- Source: `infra/snapshots.tf@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 5-22 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/infra/snapshots.tf#L5-L22)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system
- Superseded: path-left: infra/snapshots.tf was removed.
```


- [ ] **Step 8: Change identity-01.md** **File:** `scripts/catalog/fixtures/extract/v2/content/_repository/identity-01.md`

```markdown
---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a"
topic: "identity"
page: 1
---

# Identity, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## Gap

No answer was found for this topic. That is not proof that the system lacks one. Examined: src/, infra/ and docs/adr/.
```


- [ ] **Step 9: Change manifest.json** **File:** `scripts/catalog/fixtures/extract/v2/content/_repository/manifest.json`

```json
{
  "changes": [],
  "disagreements": [],
  "evidenceNotFound": [
    "reviewed-architecture",
    "declared-configuration",
    "code"
  ],
  "nextFact": 7,
  "ontology": null,
  "paths": [],
  "rules": [
    {
      "include": "**"
    }
  ],
  "schemaVersion": 1,
  "searches": [
    {
      "fact": "F5",
      "found": true,
      "names": [
        "fare-changed"
      ]
    }
  ],
  "source": {
    "commit": "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a",
    "previousCommit": "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
    "revision": "main",
    "url": "https://github.com/example-org/fare-engine"
  },
  "totals": {
    "excluded": 0,
    "exported": 0,
    "failed": 0,
    "matched": 0,
    "unmatched": 0,
    "unsupported": 0,
    "unused": 0
  },
  "unmatched": [],
  "versions": {
    "scanner": 1,
    "topics": 1
  }
}
```


- [ ] **Step 10: Change messaging-01.md** **File:** `scripts/catalog/fixtures/extract/v2/content/_repository/messaging-01.md`

```markdown
---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a"
topic: "messaging"
page: 1
---

# Messaging, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## F5

Fare changes are published as events to an SNS topic named fare-changed.

- Evidence: reviewed-architecture
- Source: `docs/adr/0003-publish-fare-changes.md@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 1-30 (reviewed-architecture, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/docs/adr/0003-publish-fare-changes.md#L1-L30)
- References: other paths in the selection refer to `fare-changed`
- Confirmation: read from the source; not confirmed by anyone who knows the system
```


- [ ] **Step 11: Change storage-01.md** **File:** `scripts/catalog/fixtures/extract/v2/content/_repository/storage-01.md`

```markdown
---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a"
topic: "storage"
page: 1
---

# Storage, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## F1

Fares are stored in a PostgreSQL 16 database declared in infra/database.tf.

- Evidence: declared-configuration
- Source: `infra/database.tf@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 1-18 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/infra/database.tf#L1-L18)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system

## F2

Fare rules are cached in Redis.

- Evidence: declared-configuration
- Source: `compose.yaml@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 10-14 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/compose.yaml#L10-L14)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system
- Superseded: corrected, replaced by F3: The cache was replaced by an in-process cache.

## F3

Fare rules are cached in process memory for five minutes.

- Evidence: code
- Source: `src/FareRules/Cache.cs@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 3-40 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/src/FareRules/Cache.cs#L3-L40)
- Source: `src/FareRules/CacheOptions.cs@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 1-12 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/src/FareRules/CacheOptions.cs#L1-L12)
- References: not searched
- Confirmation: confirmed by someone who knows the system; record: https://github.com/example-org/fare-engine-knowledge/pull/7
- Superseded: lines-changed, replaced by F6: src/FareRules/Cache.cs changed at the cited lines.

## F6

Fare rules are cached in process memory for ten minutes.

- Evidence: code
- Source: `src/FareRules/Cache.cs@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 3-44 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/src/FareRules/Cache.cs#L3-L44)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system

## F4

Nightly fare snapshots are written to an S3 bucket.

- Evidence: declared-configuration
- Source: `infra/snapshots.tf@1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a` lines 5-22 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/1d2c3b4a5f6e7d8c9b0a1d2c3b4a5f6e7d8c9b0a/infra/snapshots.tf#L5-L22)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system
- Superseded: path-left: infra/snapshots.tf was removed.
```


- [ ] **Step 12: Add the fixture helper to the test support module** **Edit** `scripts/catalog/test-support.mjs`.

   Edit 1. Replace:

   ```js
   // *.test.mjs files.

   import { execFileSync } from "node:child_process";
   import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
   import { tmpdir } from "node:os";
   import { dirname, join } from "node:path";
   import { fakeEmbedder } from "./embedders/fake.mjs";
   ```

   With:

   ```js
   // *.test.mjs files.

   import { execFileSync } from "node:child_process";
   import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
   import { tmpdir } from "node:os";
   import { dirname, join } from "node:path";
   import { fakeEmbedder } from "./embedders/fake.mjs";
   ```


   Edit 2. Replace:

   ```js
     };
     return { runner, calls };
   }
   ```

   With:

   ```js
     };
     return { runner, calls };
   }

   /**
    * The files of an extract fixture under scripts/catalog/fixtures/extract/, as a map for
    * gitRepoWith or writeFiles (ADR 0013).
    * @param {"v1"|"v2"} [version]  v1 is a first export; v2 is a later export of the same
    *   SourceRepository at a new commit.
    * @returns {Record<string, string>} "content/_repository/<name>" → text, for every file.
    */
   export function extractFiles(version = "v1") {
     const folder = new URL(`./fixtures/extract/${version}/content/_repository/`, import.meta.url);
     return Object.fromEntries(readdirSync(folder).sort().map((name) => [`content/_repository/${name}`, readFileSync(new URL(name, folder), "utf8")]));
   }
   ```


- [ ] **Step 13: Run the test and see it pass**

   Run `node --test scripts/catalog/extract.test.mjs`. Expected: `# pass 11`, `# fail 0`.

- [ ] **Step 14: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 15: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): read a group repository's code extract"
   git push
   ```

### Task 2: import-fetch reports the code extract

import-fetch reads the extract whenever the paths it reads take in `content/_repository/`, records a summary in the fetched folder's manifest, and prints it. A page or manifest the reader refuses joins the content it cannot read, sorted by path, so the agent makes no claim on it (B5, B6). A repository with no extract, or named paths that leave it out, fetches exactly as before, with no `extract` key in the manifest (B2). Nothing here contacts the `SourceRepository` (Q1).

**Files:**

- Test: `scripts/catalog/import-fetch-extract.test.mjs`
- Modify: `scripts/catalog/import-fetch.mjs`

**Interfaces:**

Consumes from Task 1: `EXTRACT_DIR`, `readExtract`, `extractSummary` from `scripts/catalog/extract.mjs`, and `extractFiles` from `scripts/catalog/test-support.mjs`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/import-fetch.mjs`:

```js
/**
 * Whether the paths to read take in the extract: the whole repository, or a path that is
 * content/_repository/, a folder holding it, or a file in it.
 * @param {string[]} paths  The named paths that exist; empty for the whole repository.
 * @returns {boolean}
 */
export function readsExtract(paths) { … }

/**
 * What import-fetch recorded.
 * @typedef {object} ImportManifest
 * @property {string} repository  The repository as the citation names it: owner/name for GitHub,
 *   the URL for another host, or the absolute path for a local repository.
 * @property {string} url         What was cloned.
 * @property {string} revision    The full commit the clone is pinned to.
 * @property {string} dir         The fetched folder: the clone itself.
 * @property {string[]} paths     The named paths that exist at the revision; empty when the whole
 *   repository is to be read.
 * @property {string[]} missing   The named paths that do not exist at the revision.
 * @property {UnreadableContent[]} unreadable  The files among the paths to read that the import
 *   cannot read, sorted by path (B58), including any part of an extract the reader refused (B5, B6).
 * @property {NonNullable<ReturnType<typeof extractSummary>>} [extract]  The code extract the repository holds
 *   under content/_repository/, summarised (B1); absent when it holds none, its manifest was refused,
 *   or the named paths leave it out.
 */
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-fetch-extract.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { EXTRACT_DIR } from "./extract.mjs";
import { readManifest } from "./import-fetch.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles } from "./test-support.mjs";

const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";

/**
 * Runs import-fetch in a catalog clone.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string, dir: string}>}
 */
async function importFetch(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-fetch", ...argv], c.io);
  const stdout = c.stdout();
  return { code, stdout, stderr: c.stderr(), dir: /^Fetched .* into (\S+)$/m.exec(stdout)?.[1] };
}

test("B1: import-fetch reports the extract's SourceRepository, commit and each page with its facts in force, and records them", async () => {
  const group = gitRepoWith({ "README.md": "# Fare engine knowledge\n", ...extractFiles() });
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { code, stdout, dir } = await importFetch(catalog.root, ["--repository", group.root]);
  try {
    assert.equal(code, EXIT.OK);
    assert.equal(stdout, [
      `Fetched ${group.root} at ${group.first} into ${dir}`,
      "Read: the whole repository",
      `Code extract of https://github.com/example-org/fare-engine at ${COMMIT}: evidence of practice, never a recommendation or a strength.`,
      `  ${EXTRACT_DIR}/identity-01.md (identity): 0 facts in force; a knowledge gap`,
      `  ${EXTRACT_DIR}/messaging-01.md (messaging): 1 fact in force`,
      `  ${EXTRACT_DIR}/storage-01.md (storage): 2 facts in force; 2 superseded`,
      `Cite a fact with: node scripts/catalog.mjs import-cite --dir ${dir} --fact <id>`,
      `Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${dir}`,
      "",
    ].join("\n"));
    assert.equal(readManifest(dir).extract.sourceCommit, COMMIT);
    assert.equal(readManifest(dir).extract.pages.length, 3);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});

test("B2: named paths that leave out the extract fetch as before, with no extract recorded", async () => {
  const group = gitRepoWith({ "pages/resilience.md": "# Resilience\n", ...extractFiles() });
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { stdout, dir } = await importFetch(catalog.root, ["--repository", group.root, "--paths", "pages"]);
  try {
    assert.doesNotMatch(stdout, /Code extract/);
    assert.equal(Object.hasOwn(readManifest(dir), "extract"), false);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});

test("B5, B6: a page the reader refuses is listed as content the import cannot read, and the other pages are still read", async () => {
  const files = extractFiles();
  const page = `${EXTRACT_DIR}/messaging-01.md`;
  files[page] = files[page].replaceAll(COMMIT, "f".repeat(40));
  const group = gitRepoWith({ "pages/resilience.md": "# Resilience\n", ...files });
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { stdout, dir } = await importFetch(catalog.root, ["--repository", group.root]);
  try {
    assert.match(stdout, /Cannot read 1 file; make no claim that depends on them:\n {2}content\/_repository\/messaging-01\.md: an extract page for https:\/\/github\.com\/example-org\/fare-engine at f{40}/);
    assert.deepEqual(readManifest(dir).extract.pages.map((item) => item.topic), ["identity", "storage"]);
  } finally {
    await importFetch(catalog.root, ["--discard", dir]);
  }
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/import-fetch-extract.test.mjs`. Expected: the B1 and B5/B6 tests fail (`# pass 1`, `# fail 2`); the B2 test already passes, because nothing changes without an extract.

- [ ] **Step 3: Read and report the extract in import-fetch** **Edit** `scripts/catalog/import-fetch.mjs`.

   Edit 1. Replace:

   ```js
   import { git, pathExistsAt } from "./git.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey } from "./order.mjs";

   /** Every fetched folder's name starts with this, and only such folders are ever discarded. */
   export const IMPORT_PREFIX = "catalog-import-";
   ```

   With:

   ```js
   import { git, pathExistsAt } from "./git.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey } from "./order.mjs";
   import { EXTRACT_DIR, extractSummary, readExtract } from "./extract.mjs";

   /** Every fetched folder's name starts with this, and only such folders are ever discarded. */
   export const IMPORT_PREFIX = "catalog-import-";
   ```


   Edit 2. Replace:

   ```js
    *   repository is to be read.
    * @property {string[]} missing   The named paths that do not exist at the revision.
    * @property {UnreadableContent[]} unreadable  The files among the paths to read that the import
    *   cannot read, sorted by path (B58).
    */

   /** A GitHub repository named as owner/name. */
   ```

   With:

   ```js
    *   repository is to be read.
    * @property {string[]} missing   The named paths that do not exist at the revision.
    * @property {UnreadableContent[]} unreadable  The files among the paths to read that the import
    *   cannot read, sorted by path (B58), including any part of an extract the reader refused (B5, B6).
    * @property {NonNullable<ReturnType<typeof extractSummary>>} [extract]  The code extract the repository holds
    *   under content/_repository/, summarised (B1); absent when it holds none, its manifest was refused,
    *   or the named paths leave it out.
    */

   /** A GitHub repository named as owner/name. */
   ```


   Edit 3. Replace:

   ```js
   }

   /**
    * Clones the named repository into a new folder under tmpRoot and pins one revision.
    * @param {{repository: string, revision?: string, paths?: string[], cwd: string, tmpRoot?: string, markers?: RegExp[]}} input
    *   repository as resolveRepository takes it; revision to pin (default the default branch's
   ```

   With:

   ```js
   }

   /**
    * Whether the paths to read take in the extract: the whole repository, or a path that is
    * content/_repository/, a folder holding it, or a file in it.
    * @param {string[]} paths  The named paths that exist; empty for the whole repository.
    * @returns {boolean}
    */
   export function readsExtract(paths) {
     return paths.length === 0 || paths.some((path) => path === EXTRACT_DIR || EXTRACT_DIR.startsWith(`${path}/`) || path.startsWith(`${EXTRACT_DIR}/`));
   }

   /**
    * Clones the named repository into a new folder under tmpRoot and pins one revision.
    * @param {{repository: string, revision?: string, paths?: string[], cwd: string, tmpRoot?: string, markers?: RegExp[]}} input
    *   repository as resolveRepository takes it; revision to pin (default the default branch's
   ```


   Edit 4. Replace:

   ```js
     const found = named.filter((path) => pathExistsAt(pinned, path, dir));
     const missing = named.filter((path) => !found.includes(path));
     if (named.length > 0 && found.length === 0) fail(`none of the named paths exists in ${name} at ${pinned}: ${missing.join(", ")}`);
     /** @type {ImportManifest} */
     const manifest = { repository: name, url, revision: pinned, dir, paths: found, missing, unreadable: findUnreadable(dir, found, markers) };
     writeFileSync(join(dir, MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`);
     return manifest;
   }
   ```

   With:

   ```js
     const found = named.filter((path) => pathExistsAt(pinned, path, dir));
     const missing = named.filter((path) => !found.includes(path));
     if (named.length > 0 && found.length === 0) fail(`none of the named paths exists in ${name} at ${pinned}: ${missing.join(", ")}`);
     const unreadable = findUnreadable(dir, found, markers);
     let extract = null;
     if (readsExtract(found)) {
       const read = readExtract(dir);
       extract = extractSummary(read);
       unreadable.push(...read.problems.filter((problem) => !unreadable.some((item) => item.path === problem.path)));
       unreadable.sort(byKey((item) => item.path));
     }
     /** @type {ImportManifest} */
     const manifest = { repository: name, url, revision: pinned, dir, paths: found, missing, unreadable, ...(extract ? { extract } : {}) };
     writeFileSync(join(dir, MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`);
     return manifest;
   }
   ```


   Edit 5. Replace:

   ```js
       const files = unreadable.length === 1 ? "1 file" : `${unreadable.length} files`;
       lines.push(`Cannot read ${files}; make no claim that depends on them:`, ...unreadable.map(({ path, reason }) => `  ${path}: ${reason}`));
     }
     lines.push(`Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${manifest.dir}`);
     return `${lines.join("\n")}\n`;
   }
   ```

   With:

   ```js
       const files = unreadable.length === 1 ? "1 file" : `${unreadable.length} files`;
       lines.push(`Cannot read ${files}; make no claim that depends on them:`, ...unreadable.map(({ path, reason }) => `  ${path}: ${reason}`));
     }
     if (manifest.extract) {
       const { sourceRepository, sourceCommit, pages } = manifest.extract;
       lines.push(
         `Code extract of ${sourceRepository} at ${sourceCommit}: evidence of practice, never a recommendation or a strength.`,
         ...pages.map(({ path, topic, inForce, superseded, gap }) => {
           const facts = `${inForce} ${inForce === 1 ? "fact" : "facts"} in force`;
           const extra = [superseded > 0 ? `${superseded} superseded` : "", gap ? "a knowledge gap" : ""].filter(Boolean).join(", ");
           return `  ${path} (${topic}): ${facts}${extra ? `; ${extra}` : ""}`;
         }),
         `Cite a fact with: node scripts/catalog.mjs import-cite --dir ${manifest.dir} --fact <id>`,
       );
     }
     lines.push(`Read only that folder. When the import is finished, run: node scripts/catalog.mjs import-fetch --discard ${manifest.dir}`);
     return `${lines.join("\n")}\n`;
   }
   ```


- [ ] **Step 4: Run the test and see it pass**

   Run `node --test scripts/catalog/import-fetch-extract.test.mjs`. Expected: `# pass 3`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): import-fetch reports the code extract"
   git push
   ```

### Task 3: import-cite prints one fact's citation

Add the `import-cite` subcommand. Given the fetched folder and a fact id, it prints the fact's whole `SourceCitation` as one YAML item ready to paste under `sources`, the same bytes every time (Q3). It refuses a superseded fact, naming its replacement, and a fact no page holds (B10).

**Files:**

- Create: `scripts/catalog/commands/import-cite.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/import-cite.test.mjs`

**Interfaces:**

Consumes from Task 1: `readExtract`, `findFact`, `factCitation` and `citationYaml` from `scripts/catalog/extract.mjs`. It reads the fetched folder's `.git/import-manifest.json` that import-fetch writes, for the `GroupRepository` and pinned revision.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/import-cite.mjs` (new):

```js
/** One line for the help text. */
export const summary = "Print the citation for one fact of a fetched group repository's code extract.";

/**
 * Prints one fact's citation as a YAML item for an entry's sources.
 * @param {string[]} argv  Options: --dir <fetched folder> (required); --fact <id>, such as F12 (required).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the citation on stdout; EXIT.FAILED when the folder holds
 *   no extract that can be read, or the fact is not on its pages or is superseded, with why on
 *   stderr and nothing on stdout.
 * @throws {UsageError} When an option is missing or the fact id is malformed.
 * @throws {Error} When the folder was not made by import-fetch.
 */
export async function run(argv, io) { … }
```

Command line: `node scripts/catalog.mjs import-cite --dir <fetched folder> --fact <id>` exits 0 and prints the item on success, and exits 1 with the reason on a refusal or a usage error.

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-cite.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { EXTRACT_DIR } from "./extract.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const COMMIT = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";

/**
 * A fetched group repository holding the extract fixture.
 * @returns {{catalog: ReturnType<typeof gitRepoWith>, group: ReturnType<typeof gitRepoWith>, dir: string}}
 */
function fetched() {
  const group = gitRepoWith(extractFiles());
  const catalog = gitRepoWith(minimalCatalogFiles());
  const { dir } = fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") });
  return { catalog, group, dir };
}

/**
 * Runs import-cite.
 * @param {string} cwd
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function importCite(cwd, argv) {
  const c = captureIo({ cwd });
  const code = await main(["import-cite", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B9, Q3: import-cite prints a fact in force as one sources item, with the group repository, page, revision and the code behind it", async () => {
  const { catalog, group, dir } = fetched();
  const result = await importCite(catalog.root, ["--dir", dir, "--fact", "F5"]);
  assert.equal(result.code, EXIT.OK);
  assert.equal(result.stdout, [
    `- repository: ${JSON.stringify(group.root)}`,
    `  path: "${EXTRACT_DIR}/messaging-01.md"`,
    `  revision: "${group.first}"`,
    '  fact: "F5"',
    '  sourceRepository: "https://github.com/example-org/fare-engine"',
    `  sourceCommit: "${COMMIT}"`,
    "  sourceLocations:",
    '    - path: "docs/adr/0003-publish-fare-changes.md"',
    "      lines: [1, 30]",
    "",
  ].join("\n"));
  assert.deepEqual(await importCite(catalog.root, ["--dir", dir, "--fact", "F5"]), result);
});

test("B10: import-cite refuses a superseded fact and names its replacement", async () => {
  const { catalog, dir } = fetched();
  const { code, stdout, stderr } = await importCite(catalog.root, ["--dir", dir, "--fact", "F2"]);
  assert.equal(code, EXIT.FAILED);
  assert.equal(stdout, "");
  assert.equal(stderr, "F2 is superseded (corrected: The cache was replaced by an in-process cache.), so it cannot be cited. Cite F3 instead, if it says what the draft needs.\n");
});

test("B10: import-cite refuses a superseded fact with no replacement, and a fact no page holds", async () => {
  const { catalog, dir } = fetched();
  assert.match((await importCite(catalog.root, ["--dir", dir, "--fact", "F4"])).stderr, /F4 is superseded \(path-left: .*\), so it cannot be cited\. Nothing replaces it\.\n$/);
  const missing = await importCite(catalog.root, ["--dir", dir, "--fact", "F40"]);
  assert.equal(missing.code, EXIT.FAILED);
  assert.equal(missing.stderr, "No page of the extract holds F40. Cite only a fact import-fetch listed.\n");
});

test("B9: import-cite needs --dir and a fact id", async () => {
  const { catalog, dir } = fetched();
  assert.equal((await importCite(catalog.root, ["--dir", dir])).code, EXIT.ERROR);
  assert.equal((await importCite(catalog.root, ["--dir", dir, "--fact", "12"])).code, EXIT.ERROR);
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/import-cite.test.mjs`. Expected: every test but the usage test fails, because the subcommand is unknown (`# pass 1`, `# fail 3`).

- [ ] **Step 3: Write the subcommand** **File:** `scripts/catalog/commands/import-cite.mjs`

```js
// import-cite: prints the SourceCitation for one ExtractedFact of a fetched extract (B9, B10), so
// that an agent pastes a citation and never types a commit or a line range by hand.

import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { citationYaml, factCitation, findFact, readExtract } from "../extract.mjs";
import { readManifest } from "../import-fetch.mjs";

/** One line for the help text. */
export const summary = "Print the citation for one fact of a fetched group repository's code extract.";

/**
 * Prints one fact's citation as a YAML item for an entry's sources.
 * @param {string[]} argv  Options: --dir <fetched folder> (required); --fact <id>, such as F12 (required).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the citation on stdout; EXIT.FAILED when the folder holds
 *   no extract that can be read, or the fact is not on its pages or is superseded, with why on
 *   stderr and nothing on stdout.
 * @throws {UsageError} When an option is missing or the fact id is malformed.
 * @throws {Error} When the folder was not made by import-fetch.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, { dir: { type: "string" }, fact: { type: "string" } });
  if (values.dir === undefined || values.fact === undefined) throw new UsageError("--dir <fetched folder> and --fact <id> are both required");
  if (!/^F[1-9]\d*$/.test(values.fact)) throw new UsageError(`--fact takes a fact id such as F12; found "${values.fact}"`);
  const manifest = readManifest(values.dir);
  const extract = readExtract(values.dir);
  if (!extract.present || extract.source === null) {
    io.stderr(`${manifest.repository} at ${manifest.revision} holds no code extract this toolkit can read, so there is nothing to cite.\n`);
    return EXIT.FAILED;
  }
  const found = findFact(extract, values.fact);
  if (found === null) {
    io.stderr(`No page of the extract holds ${values.fact}. Cite only a fact import-fetch listed.\n`);
    return EXIT.FAILED;
  }
  const { superseded } = found.fact;
  if (superseded !== null) {
    const replaced = superseded.replacements.length > 0 ? ` Cite ${superseded.replacements.join(" or ")} instead, if it says what the draft needs.` : " Nothing replaces it.";
    io.stderr(`${values.fact} is superseded (${superseded.cause}: ${superseded.reason}), so it cannot be cited.${replaced}\n`);
    return EXIT.FAILED;
  }
  io.stdout(citationYaml(factCitation({ repository: manifest.repository, revision: manifest.revision, page: found.page, fact: found.fact })));
  return EXIT.OK;
}
```


- [ ] **Step 4: Register the subcommand** **Edit** `scripts/catalog/commands/registry.mjs`.

   Edit 1. Replace:

   ```js
     build: () => import("./build.mjs"),
     "check-urls": () => import("./check-urls.mjs"),
     "contract-check": () => import("./contract-check.mjs"),
     "import-compare": () => import("./import-compare.mjs"),
     "import-fetch": () => import("./import-fetch.mjs"),
     index: () => import("./index.mjs"),
   ```

   With:

   ```js
     build: () => import("./build.mjs"),
     "check-urls": () => import("./check-urls.mjs"),
     "contract-check": () => import("./contract-check.mjs"),
     "import-cite": () => import("./import-cite.mjs"),
     "import-compare": () => import("./import-compare.mjs"),
     "import-fetch": () => import("./import-fetch.mjs"),
     index: () => import("./index.mjs"),
   ```


- [ ] **Step 5: Run the test and see it pass**

   Run `node --test scripts/catalog/import-cite.test.mjs`. Expected: `# pass 4`, `# fail 0`.

- [ ] **Step 6: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 7: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): import-cite prints one fact's citation"
   git push
   ```

### Task 4: Validate extract fact citations

A repository citation whose path is under `content/_repository/` must carry `fact`, `sourceRepository`, a full 40-character `sourceCommit` and at least one location whose first line is not after its last (B11). The four fields anywhere else fail, naming the field (B12). Every existing citation passes unchanged (B22).

**Files:**

- Test: `scripts/catalog/rules/citations-extract.test.mjs`
- Modify: `scripts/catalog/rules/citations.mjs`

**Interfaces:**

Consumes: nothing from earlier tasks. It extends `scripts/catalog/rules/citations.mjs`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/rules/citations.mjs`:

```js
/** The fields that cite an ExtractedFact; all are required on a citation of an ExtractPage, and none is allowed on any other. */
export const FACT_FIELDS = Object.freeze(["fact", "sourceRepository", "sourceCommit", "sourceLocations"]);

/** The fields of a repository citation; repository, path and revision are required. */
export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion", ...FACT_FIELDS]);

/** The folder of a GroupRepository that holds ExtractPage files. */
export const EXTRACT_PREFIX = "content/_repository/";

/** A full commit: 40 or 64 lowercase hexadecimal characters. */
export const FULL_COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/rules/citations-extract.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";

const PATH = "catalog/patterns/bulkhead.md";
const FACT = {
  repository: "example-org/fare-engine-knowledge",
  path: "content/_repository/storage-01.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  fact: "F3",
  sourceRepository: "https://github.com/example-org/fare-engine",
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
  sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
};

/**
 * @param {unknown} sources  The entry's sources, as YAML would give them.
 * @returns {string[]} The citations rule's messages for a bulkhead entry, each with its item.
 */
function messagesFor(sources) {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
  return validateCatalog({ head }).errors.filter((error) => error.rule === "citations").map((error) => `${error.item}: ${error.message}`);
}

test("B11, B22: a citation of an extract page with its fact and the code behind it passes, beside the existing kinds", () => {
  assert.deepEqual(messagesFor([FACT, { ...FACT, sourceLocations: [{ path: "a.tf", lines: [1, 1] }, { path: "b.tf", lines: [2, 9] }] }]), []);
  assert.deepEqual(messagesFor([{ repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1" }]), []);
});

test("B11: a citation of an extract page needs the fact, the SourceRepository, a full commit and its locations", () => {
  const { fact, sourceRepository, sourceCommit, sourceLocations, ...bare } = FACT;
  const messages = messagesFor([bare]);
  assert.equal(messages.length, 4);
  for (const expected of [
    /^sources item 1: expected fact to be a fact id such as F12; a citation of an extract page names the fact and the code behind it, as import-cite prints it; found/,
    /^sources item 1: expected sourceRepository to name the SourceRepository/,
    /^sources item 1: expected sourceCommit to be the full commit/,
    /^sources item 1: expected sourceLocations to list at least one path with its lines/,
  ]) assert.ok(messages.some((message) => expected.test(message)), `${expected} in ${messages.join("; ")}`);
});

test("B11: an abbreviated commit, a reversed or missing line range and an unknown location field each fail", () => {
  assert.match(messagesFor([{ ...FACT, sourceCommit: "07e5c3a" }])[0], /sourceCommit to be the full commit/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "a.tf", lines: [9, 2] }] }])[0], /sourceLocations item 1 to have lines: \[first, last\]/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "a.tf" }] }])[0], /sourceLocations item 1 to have lines/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "/a.tf", lines: [1, 2] }] }])[0], /sourceLocations item 1 to have a path inside the SourceRepository/);
  assert.match(messagesFor([{ ...FACT, sourceLocations: [{ path: "a.tf", lines: [1, 2], strength: "Preferred" }] }])[0], /unknown field strength in sourceLocations item 1/);
  assert.match(messagesFor([{ ...FACT, fact: "12" }])[0], /expected fact to be a fact id such as F12/);
});

test("B12: the fact fields on a citation outside content/_repository/ fail, naming the field", () => {
  const messages = messagesFor([{ ...FACT, path: "pages/resilience.md" }]);
  assert.equal(messages.length, 4);
  assert.ok(messages.includes('sources item 1: fact belongs only on a citation of an extract page under content/_repository/; this citation\'s path is "pages/resilience.md"'));
});

test("B12: the fact fields on an external reference fail as unknown fields", () => {
  const messages = messagesFor([{ title: "Bulkhead", url: "https://example.org/bulkhead", fact: "F3" }]);
  assert.match(messages[0], /unknown field fact; an external reference has only title, url/);
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/rules/citations-extract.test.mjs`. Expected: `# pass 1`, `# fail 4`; only the external reference test passes already.

- [ ] **Step 3: Check the fact fields in the citations rule** **Edit** `scripts/catalog/rules/citations.mjs`.

   Edit 1. Replace:

   ```js
   // Source citations (B52, B29): each SourceCitation is either an external reference, with a title
   // and an https:// address, or a repository citation, with the GroupRepository, the path and the
   // revision it drew on, and the original Confluence page where the repository records one. A
   // citation that is neither fails, naming its place in the list and what is expected.

   import { describeValue, finding } from "../findings.mjs";
   import { readableEntries } from "../model.mjs";
   ```

   With:

   ```js
   // Source citations (B52, B29): each SourceCitation is either an external reference, with a title
   // and an https:// address, or a repository citation, with the GroupRepository, the path and the
   // revision it drew on, and the original Confluence page where the repository records one. A
   // citation of an ExtractPage under content/_repository/ also names the ExtractedFact, its
   // SourceRepository, the full commit and each path and line range the fact rests on (B11), and no
   // other citation may carry those fields (B12). A citation that fits none of these fails, naming
   // its place in the list and what is expected. The rule checks shape only and reads nothing.

   import { describeValue, finding } from "../findings.mjs";
   import { readableEntries } from "../model.mjs";
   ```


   Edit 2. Replace:

   ```js
   /** The fields of an external reference. */
   export const EXTERNAL_FIELDS = Object.freeze(["title", "url"]);

   /** The fields of a repository citation; repository, path and revision are required. */
   export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion"]);

   /** A commit, abbreviated to at least 7 hexadecimal characters or written in full. */
   export const REVISION_PATTERN = /^[0-9a-f]{7,40}$/;
   ```

   With:

   ```js
   /** The fields of an external reference. */
   export const EXTERNAL_FIELDS = Object.freeze(["title", "url"]);

   /** The fields that cite an ExtractedFact; all are required on a citation of an ExtractPage, and none is allowed on any other. */
   export const FACT_FIELDS = Object.freeze(["fact", "sourceRepository", "sourceCommit", "sourceLocations"]);

   /** The fields of a repository citation; repository, path and revision are required. */
   export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion", ...FACT_FIELDS]);

   /** The folder of a GroupRepository that holds ExtractPage files. */
   export const EXTRACT_PREFIX = "content/_repository/";

   /** A full commit: 40 or 64 lowercase hexadecimal characters. */
   export const FULL_COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

   /** A commit, abbreviated to at least 7 hexadecimal characters or written in full. */
   export const REVISION_PATTERN = /^[0-9a-f]{7,40}$/;
   ```


   Edit 3. Replace:

   ```js
     if (version !== undefined && !Number.isInteger(version) && !isText(version)) {
       add(`expected confluenceVersion to be a whole number or text; found ${describeValue(version)}`);
     }
   }

   /** B52, B29: each SourceCitation has one of the two shapes. */
   ```

   With:

   ```js
     if (version !== undefined && !Number.isInteger(version) && !isText(version)) {
       add(`expected confluenceVersion to be a whole number or text; found ${describeValue(version)}`);
     }
     if (typeof source.path === "string" && source.path.startsWith(EXTRACT_PREFIX)) checkFact(source, add);
     else for (const field of FACT_FIELDS.filter((name) => Object.hasOwn(source, name))) {
       add(`${field} belongs only on a citation of an extract page under ${EXTRACT_PREFIX}; this citation's path is ${describeValue(source.path)}`);
     }
   }

   /**
    * Checks the fields that cite an ExtractedFact (B11).
    * @param {object} source  A repository citation whose path is under EXTRACT_PREFIX.
    * @param {(message: string) => void} add
    * @returns {void}
    */
   function checkFact(source, add) {
     const cite = "a citation of an extract page names the fact and the code behind it, as import-cite prints it";
     if (typeof source.fact !== "string" || !/^F[1-9]\d*$/.test(source.fact)) add(`expected fact to be a fact id such as F12; ${cite}; found ${describeValue(source.fact)}`);
     if (!isText(source.sourceRepository)) add(`expected sourceRepository to name the SourceRepository; ${cite}; found ${describeValue(source.sourceRepository)}`);
     if (typeof source.sourceCommit !== "string" || !FULL_COMMIT_PATTERN.test(source.sourceCommit)) {
       add(`expected sourceCommit to be the full commit, 40 or 64 lowercase hexadecimal characters; ${cite}; found ${describeValue(source.sourceCommit)}`);
     }
     const locations = source.sourceLocations;
     if (!Array.isArray(locations) || locations.length === 0) {
       add(`expected sourceLocations to list at least one path with its lines; ${cite}; found ${describeValue(locations)}`);
       return;
     }
     locations.forEach((location, index) => {
       const place = `sourceLocations item ${index + 1}`;
       const path = location?.path;
       if (!isText(path) || path.startsWith("/")) add(`expected ${place} to have a path inside the SourceRepository; found ${describeValue(path)}`);
       const lines = location?.lines;
       const valid = Array.isArray(lines) && lines.length === 2 && lines.every((line) => Number.isInteger(line) && line >= 1) && lines[0] <= lines[1];
       if (!valid) add(`expected ${place} to have lines: [first, last], whole numbers from 1 with first not after last; found ${describeValue(lines)}`);
       for (const field of Object.keys(location ?? {}).filter((name) => name !== "path" && name !== "lines")) add(`unknown field ${field} in ${place}; a location has only path and lines`);
     });
   }

   /** B52, B29: each SourceCitation has one of the two shapes. */
   ```


   Edit 4. Replace:

   ```js
           const allowed = external ? EXTERNAL_FIELDS : REPOSITORY_FIELDS;
           for (const field of Object.keys(source)) {
             if (!allowed.includes(field)) {
               add(`unknown field ${field}; ${external ? "an external reference" : "a repository citation"} has only ${allowed.join(", ")}`);
             }
           }
           if (external) checkExternal(source, add);
   ```

   With:

   ```js
           const allowed = external ? EXTERNAL_FIELDS : REPOSITORY_FIELDS;
           for (const field of Object.keys(source)) {
             if (!allowed.includes(field)) {
               const listed = external ? EXTERNAL_FIELDS : String(source.path).startsWith(EXTRACT_PREFIX) ? REPOSITORY_FIELDS : REPOSITORY_FIELDS.filter((name) => !FACT_FIELDS.includes(name));
               add(`unknown field ${field}; ${external ? "an external reference" : "a repository citation"} has only ${listed.join(", ")}`);
             }
           }
           if (external) checkExternal(source, add);
   ```


- [ ] **Step 4: Run the test and see it pass**

   Run `node --test scripts/catalog/rules/citations-extract.test.mjs`. Expected: `# pass 5`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): validate extract fact citations"
   git push
   ```

### Task 5: Carry fact citations in the index at format 1.2.0

The `SemanticIndex` schema gains the four optional citation fields, the index format moves to 1.2.0, and the format document says so (ADR 0014). The `CatalogSnapshot` already copies an entry's sources, so the snapshot test only proves it carries them and still passes the contract (B13). The existing tests change only the format version they expect (Q4).

**Files:**

- Modify: `docs/semantic-index-format.md`
- Modify: `schemas/semantic-index.v1.schema.json`
- Modify: `scripts/acceptance/contract-snapshot.acceptance.mjs`
- Modify: `scripts/acceptance/contract-snapshot.deployed.acceptance.mjs`
- Modify: `scripts/catalog/index-builder.mjs`
- Test: `scripts/catalog/index-builder.test.mjs`
- Test: `scripts/catalog/index-format-1-1.test.mjs`
- Test: `scripts/catalog/index-sources-facts.test.mjs`
- Test: `scripts/catalog/required-publication.test.mjs`

**Interfaces:**

Consumes: nothing from earlier tasks. It changes `FORMAT_VERSION` in `scripts/catalog/index-builder.mjs`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/index-builder.mjs`:

```js
/** The format version this builder writes. */
export const FORMAT_VERSION = "1.2.0";

/**
 * Copies an entry's sources into its record, every field in full (B59).
 * @param {unknown} sources  The entry's sources, as its frontmatter gives them.
 * @returns {object[]} One item for each citation: a repository citation with repository, path,
 *   revision, title, confluencePageId, confluenceVersion and, for a citation of an ExtractedFact,
 *   fact, sourceRepository, sourceCommit and sourceLocations (B13), or an external reference with title
 *   and url, each field the entry gives, its value unchanged, in that order. Items that are not
 *   objects, and fields that belong to neither shape, are left out; the citations rule fails both.
 */
export function sourceRecords(sources) { … }
```

- [ ] **Step 1: Write the failing test** **Edit** `scripts/catalog/index-builder.test.mjs`.

   Edit 1. Replace:

   ```js
     const repo = gitRepoWith(threeConsiderations());
     const index = await indexAt(repo, repo.first);
     assert.equal(index.catalogRevision, repo.first);
     assert.equal(index.formatVersion, "1.1.0");
     assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:integration"]);
     assert.deepEqual(index.vectorSets, []);
     assert.equal(index.catalog.contactRoute, "Raise an issue in the catalog repository");
   ```

   With:

   ```js
     const repo = gitRepoWith(threeConsiderations());
     const index = await indexAt(repo, repo.first);
     assert.equal(index.catalogRevision, repo.first);
     assert.equal(index.formatVersion, "1.2.0");
     assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:integration"]);
     assert.deepEqual(index.vectorSets, []);
     assert.equal(index.catalog.contactRoute, "Raise an issue in the catalog repository");
   ```


- [ ] **Step 2: Move the existing format version asserts to 1.2.0 (Q4: the only expectation that changes)** **Edit** `scripts/catalog/index-format-1-1.test.mjs`.

   Edit 1. Replace:

   ```js
     };
   }

   test("U5: the index is format 1.1.0", async () => {
     assert.equal(FORMAT_VERSION, "1.1.0");
     assert.equal((await fakeIndex()).formatVersion, "1.1.0");
   });

   test("B4, ADR 0007: the index's catalog block carries the whole vocabulary, in file order", async () => {
   ```

   With:

   ```js
     };
   }

   test("U5: the index is format 1.2.0", async () => {
     assert.equal(FORMAT_VERSION, "1.2.0");
     assert.equal((await fakeIndex()).formatVersion, "1.2.0");
   });

   test("B4, ADR 0007: the index's catalog block carries the whole vocabulary, in file order", async () => {
   ```


   Edit 2. Replace:

   ```js
     assert.match(text, /Readers must tolerate a `strength` value they do not know/);
     assert.match(text, /\| `vocabulary` \| object \|/);
     assert.match(text, /\| `concerns` \| list \|/);
     assert.match(text, /"formatVersion": "1\.1\.0"/);
   });

   test("the built index for a revision still names it", async () => {
   ```

   With:

   ```js
     assert.match(text, /Readers must tolerate a `strength` value they do not know/);
     assert.match(text, /\| `vocabulary` \| object \|/);
     assert.match(text, /\| `concerns` \| list \|/);
     assert.match(text, /"formatVersion": "1\.2\.0"/);
   });

   test("the built index for a revision still names it", async () => {
   ```


- [ ] **Step 3: Update the existing test** **File:** `scripts/catalog/index-sources-facts.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIndex, checkIndex } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const FACT = {
  repository: "example-org/fare-engine-knowledge",
  path: "content/_repository/storage-01.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  fact: "F3",
  sourceRepository: "https://github.com/example-org/fare-engine",
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
  sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
};

/** @returns {Promise<object>} The index of a catalog whose fare cache entry cites FACT. */
async function indexWithFact() {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    "catalog/technologies/fare-cache.md": entryMarkdown(
      { id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources: [FACT] },
      POSITIVE_SECTIONS,
    ),
  });
  return buildIndex({
    catalog: loadCatalog(workingTreeSource(root)),
    revision: "0123456789abcdef0123456789abcdef01234567",
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-17T10:00:00.000Z",
  });
}

test("B13: a fact citation reaches the index record with every field, in order, and the index matches its schema at format 1.2.0", async () => {
  const index = await indexWithFact();
  const record = index.records.find((item) => item.id === "fare-cache");
  assert.deepEqual(record.sources, [FACT]);
  assert.deepEqual(Object.keys(record.sources[0]), ["repository", "path", "revision", "fact", "sourceRepository", "sourceCommit", "sourceLocations"]);
  assert.equal(index.formatVersion, "1.2.0");
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("B13: the snapshot carries the fact citation unchanged in the entry's sources", async () => {
  const snapshot = buildSnapshot(await indexWithFact());
  assert.deepEqual(snapshot.entries.find((entry) => entry.id === "fare-cache").sources, [FACT]);
});
```


- [ ] **Step 4: Move the existing format version asserts to 1.2.0 (Q4: the only expectation that changes)** **Edit** `scripts/catalog/required-publication.test.mjs`.

   Edit 1. Replace:

   ```js
     return files;
   }

   test("B23: a Required entry reaches the index as Required, at format 1.1.0, and the index matches its schema", async () => {
     const index = await fakeIndex(oneOfEach());
     assert.equal(index.formatVersion, "1.1.0");
     assert.equal(index.records.find((r) => r.key === "entry:at-required").strength, "Required");
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });
   ```

   With:

   ```js
     return files;
   }

   test("B23: a Required entry reaches the index as Required, at format 1.2.0, and the index matches its schema", async () => {
     const index = await fakeIndex(oneOfEach());
     assert.equal(index.formatVersion, "1.2.0");
     assert.equal(index.records.find((r) => r.key === "entry:at-required").strength, "Required");
     assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
   });
   ```


- [ ] **Step 5: Run the test and see it fail**

   Run `node --test scripts/catalog/index-builder.test.mjs scripts/catalog/index-format-1-1.test.mjs scripts/catalog/index-sources-facts.test.mjs scripts/catalog/required-publication.test.mjs`. Expected: the new B13 tests and the moved version asserts fail (`# fail 5`).

- [ ] **Step 6: Document format 1.2.0** **Edit** `docs/semantic-index-format.md`.

   Edit 1. Replace:

   ```markdown

   Format 1.1.0 added `catalog.vocabulary`, each domain record's `concerns`, and the strength
   `Required`. A 1.0.0 index has none of them, and is still valid against this schema.

   ## Top-level fields

   ```

   With:

   ```markdown

   Format 1.1.0 added `catalog.vocabulary`, each domain record's `concerns`, and the strength
   `Required`. A 1.0.0 index has none of them, and is still valid against this schema.

   Format 1.2.0 added four optional fields to a repository citation that cites an `ExtractedFact`:
   `fact`, `sourceRepository`, `sourceCommit` and `sourceLocations`. A 1.1.0 index has none of them,
   and is still valid against this schema.

   ## Top-level fields

   ```


   Edit 2. Replace:

   ```markdown
   | `revision` | text | The repository revision read. |
   | `confluencePageId` | text | The original page's id, where the repository records it. |
   | `confluenceVersion` | number or text | The original page's version, where the repository records it. |

   Every citation the entry gives is in its record, with every field the entry gives for it and the
   value unchanged, so the record shows the same sources as the entry's own file (B59). To find every
   entry that drew on one group repository, select the entry records with a `sources` item whose
   `repository` is that repository. The catalog records sources; it does not judge them.

   ## Domain records

   ```

   With:

   ```markdown
   | `revision` | text | The repository revision read. |
   | `confluencePageId` | text | The original page's id, where the repository records it. |
   | `confluenceVersion` | number or text | The original page's version, where the repository records it. |
   | `fact` | text | From 1.2.0. The `ExtractedFact` cited, such as `F12`, when `path` is an `ExtractPage` under `content/_repository/`. |
   | `sourceRepository` | text | From 1.2.0. The `SourceRepository` the fact describes. |
   | `sourceCommit` | text | From 1.2.0. The full commit of the `SourceRepository` the fact was read at. |
   | `sourceLocations` | list | From 1.2.0. Each path in the `SourceRepository` the fact rests on, with `lines`, its first and last line. |

   Every citation the entry gives is in its record, with every field the entry gives for it and the
   value unchanged, so the record shows the same sources as the entry's own file (B59). To find every
   entry that drew on one group repository, select the entry records with a `sources` item whose
   `repository` is that repository. The catalog records sources; it does not judge them. A citation
   with a `fact` is evidence of practice: what a `SourceRepository` contained, never a recommendation,
   and never the reason for an entry's `strength`.

   ## Domain records

   ```


   Edit 3. Replace:

   ````markdown

   ```json
   {
     "formatVersion": "1.1.0",
     "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
     "repository": "example-org/architecture-catalog",
     "generatedAt": "2026-12-05T10:00:00.000Z",
   ````

   With:

   ````markdown

   ```json
   {
     "formatVersion": "1.2.0",
     "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
     "repository": "example-org/architecture-catalog",
     "generatedAt": "2026-12-05T10:00:00.000Z",
   ````


- [ ] **Step 7: Add the fact fields to the index schema** **Edit** `schemas/semantic-index.v1.schema.json`.

   Edit 1. Replace:

   ```json
           "path": { "type": "string" },
           "revision": { "type": "string" },
           "confluencePageId": { "type": "string" },
           "confluenceVersion": { "type": ["integer", "string"] }
         },
         "anyOf": [{ "required": ["title", "url"] }, { "required": ["repository", "path", "revision"] }]
       },
   ```

   With:

   ```json
           "path": { "type": "string" },
           "revision": { "type": "string" },
           "confluencePageId": { "type": "string" },
           "confluenceVersion": { "type": ["integer", "string"] },
           "fact": { "type": "string" },
           "sourceRepository": { "type": "string" },
           "sourceCommit": { "type": "string" },
           "sourceLocations": {
             "type": "array",
             "items": {
               "type": "object",
               "properties": {
                 "path": { "type": "string" },
                 "lines": { "type": "array", "items": { "type": "integer" }, "minItems": 2, "maxItems": 2 }
               },
               "required": ["path", "lines"]
             }
           }
         },
         "anyOf": [{ "required": ["title", "url"] }, { "required": ["repository", "path", "revision"] }]
       },
   ```


- [ ] **Step 8: Move the acceptance test's format version** **Edit** `scripts/acceptance/contract-snapshot.acceptance.mjs`.

   Edit 1. Replace:

   ```js
     assert.match(notice.out, /Reject it if you judge its description or agent considerations too short/);
   });

   test("B23: the index records Required as format 1.1.0, valid against the v1 schema, and the format document says readers tolerate unknown strengths", async () => {
     const clone = acceptanceClone();
     clone.write(contractSamples());
     commitAll(clone);
     const { index } = await buildLocalIndex(clone.root);
     assert.equal(index.formatVersion, "1.1.0");
     assert.equal(entryRecord(index, "house-identity-provider").strength, "Required");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
   ```

   With:

   ```js
     assert.match(notice.out, /Reject it if you judge its description or agent considerations too short/);
   });

   test("B23: the index records Required as format 1.2.0, valid against the v1 schema, and the format document says readers tolerate unknown strengths", async () => {
     const clone = acceptanceClone();
     clone.write(contractSamples());
     commitAll(clone);
     const { index } = await buildLocalIndex(clone.root);
     assert.equal(index.formatVersion, "1.2.0");
     assert.equal(entryRecord(index, "house-identity-provider").strength, "Required");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
   ```


- [ ] **Step 9: Move the deployed acceptance test's format version** **Edit** `scripts/acceptance/contract-snapshot.deployed.acceptance.mjs`.

   Edit 1. Replace:

   ```js
     assert.deepEqual(published, [...published].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
   });

   test("B23, Q5: the published index is format 1.1.0 and validates against the schema released with it", { skip }, () => {
     const { json } = latestRelease();
     const index = json("semantic-index.json");
     assert.equal(index.formatVersion, "1.1.0");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
     const validate = ajv.compile(json("semantic-index.v1.schema.json"));
   ```

   With:

   ```js
     assert.deepEqual(published, [...published].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
   });

   test("B23, Q5: the published index is format 1.2.0 and validates against the schema released with it", { skip }, () => {
     const { json } = latestRelease();
     const index = json("semantic-index.json");
     assert.equal(index.formatVersion, "1.2.0");
     const ajv = new Ajv2020({ allErrors: true, strict: false });
     addFormats(ajv);
     const validate = ajv.compile(json("semantic-index.v1.schema.json"));
   ```


- [ ] **Step 10: Move the index format to 1.2.0** **Edit** `scripts/catalog/index-builder.mjs`.

   Edit 1. Replace:

   ```js
   import { byKey } from "./order.mjs";

   /** The format version this builder writes. */
   export const FORMAT_VERSION = "1.1.0";

   /**
    * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
   ```

   With:

   ```js
   import { byKey } from "./order.mjs";

   /** The format version this builder writes. */
   export const FORMAT_VERSION = "1.2.0";

   /**
    * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
   ```


   Edit 2. Replace:

   ```js
    * Copies an entry's sources into its record, every field in full (B59).
    * @param {unknown} sources  The entry's sources, as its frontmatter gives them.
    * @returns {object[]} One item for each citation: a repository citation with repository, path,
    *   revision, title, confluencePageId and confluenceVersion, or an external reference with title
    *   and url, each field the entry gives, its value unchanged, in that order. Items that are not
    *   objects, and fields that belong to neither shape, are left out; the citations rule fails both.
    */
   ```

   With:

   ```js
    * Copies an entry's sources into its record, every field in full (B59).
    * @param {unknown} sources  The entry's sources, as its frontmatter gives them.
    * @returns {object[]} One item for each citation: a repository citation with repository, path,
    *   revision, title, confluencePageId, confluenceVersion and, for a citation of an ExtractedFact,
    *   fact, sourceRepository, sourceCommit and sourceLocations (B13), or an external reference with title
    *   and url, each field the entry gives, its value unchanged, in that order. Items that are not
    *   objects, and fields that belong to neither shape, are left out; the citations rule fails both.
    */
   ```


- [ ] **Step 11: Run the test and see it pass**

   Run `node --test scripts/catalog/index-builder.test.mjs scripts/catalog/index-format-1-1.test.mjs scripts/catalog/index-sources-facts.test.mjs scripts/catalog/required-publication.test.mjs`. Expected: `# fail 0`.

- [ ] **Step 12: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 13: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): carry fact citations in the index at format 1.2.0"
   git push
   ```

## Increment handoff

When Task 5 is pushed, run `npm run acceptance`. Compare any failure with the same command on a
clean `origin/main` checkout: in an environment that cannot reach GitHub or run the pencils-down
check with `npx`, the contract-snapshot tests B6–B9, B11, B13, B15 and Q2 and the template-copy
tests B25 and B13/B33 fail on `main` too. Any other failure is this increment's to fix. Then post
the handoff on feature #44:

```bash
cat > .git/handoff.md <<'END'
Increment 01 (walking skeleton) is built: B1, B2, B5, B6, B9, B10, B11, B12, B13, B22. Next: increment 02, drafting from facts (Tasks 6-7).
END
node scripts/feature.mjs handoff --feature 44 --body-file .git/handoff.md
```

Then stop. The next session starts at [02](02-drafting-from-facts.md).
