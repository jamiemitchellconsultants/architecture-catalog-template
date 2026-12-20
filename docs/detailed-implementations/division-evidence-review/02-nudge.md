# 02 — The review nudge (Tasks 5–6)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B3, B4, B5, B6, B10, B12 and B13, and respects Q2, Q3, Q4 and Q5. It depends on increment 01. When it is done, catalog-check warns about facts awaiting review, citations of superseded facts and old extracts, the reviewer notice carries one evidence line, and none of it ever fails a check.

### Task 5: Nudge about evidence awaiting review

`scripts/catalog/evidence.mjs` gains the counting logic: which facts in force no entry cites and no `FactReview` covers (B3), the state of each fact citation (in force, superseded or unrecorded, B4), and how long ago a group's extract last changed (B5, `OLD_AFTER_DAYS` = 90). A new rule, `evidence-review`, turns them into warnings: one per group for facts awaiting review, listing at most ten, one per entry and fact for a superseded citation, and one per group for an old extract (Q3). Warnings report and never fail a check, so the nudge never blocks (B12), and local validation prints them and still succeeds (B13). A citation of a group with no record raises nothing here; the notice counts it in Task 6. So that a hundred records of a thousand facts each add under two seconds to validation (Q5), a record in import-record's own layout is read line by line by `scripts/catalog/record-text.mjs`, which gives exactly what the YAML parser gives and falls back to it for any other text.

**Files:**

- Test: `scripts/catalog/record-text.test.mjs`
- Test: `scripts/catalog/rules/evidence-review.test.mjs`
- Test: `scripts/catalog/rules/evidence-review.timing.test.mjs`
- Create: `scripts/catalog/record-text.mjs`
- Create: `scripts/catalog/rules/evidence-review.mjs`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/model.mjs`
- Modify: `scripts/catalog/rules/index.mjs`

**Interfaces:**

Consumes: From Tasks 1 to 3: `catalog.extractRecords`, `renderRecord`, the record constants. From the existing stale-authority rule: `daysSince`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/record-text.mjs`:

```js
/**
 * Parses the text of an ExtractRecord file.
 * @param {string} text  The file's whole text.
 * @returns {any} What the YAML parser gives for the text: the record's content when it is in
 *   import-record's layout, read line by line, or the YAML parser's own result otherwise.
 * @throws {Error} The YAML parser's error, when the text is not in that layout and not valid YAML.
 */
export function parseRecordText(text) { … }
```

`scripts/catalog/rules/evidence-review.mjs`:

```js
/**
 * Builds every nudge finding for a catalog.
 * @param {import("../types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {import("../types.mjs").Finding[]} Warnings only.
 */
export function nudgeFindings(catalog, now) { … }

/** B3, B4, B5: nudges maintainers to review evidence of practice, and never blocks. */
export const evidenceReviewRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only.
   */
  check({ head, now }) { … },
};
```

`scripts/catalog/evidence.mjs`:

```js
/** How many days after the extract last changed a record counts as old (B5). */
export const OLD_AFTER_DAYS = 90;

/** How many fact ids an awaiting-review warning lists before it says how many more there are (B3). */
export const AWAITING_LISTED = 10;

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").RecordFile[]} The records whose content parsed and names a
 *   repository, in path order; the shape rule reports the rest.
 */
export function readableRecords(catalog) { … }

/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {object[]} The entry's citations that name an ExtractedFact, in file order.
 */
export function factCitations(entry) { … }

/**
 * Says what the catalog's records know of one fact citation.
 * @param {object} citation  A citation that names a fact.
 * @param {import("./types.mjs").RecordFile[]} records  From readableRecords.
 * @returns {{state: "in-force"|"superseded"|"unrecorded", record?: import("./types.mjs").RecordFile, cause?: string, replacedBy?: string[]}}
 *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
 */
export function citationState(citation, records) { … }

/**
 * The facts of a record that await review: in force, cited by no entry, and covered by no FactReview (B3, B7, B8).
 * @param {import("./types.mjs").RecordFile} record
 * @param {import("./types.mjs").EntryFile[]} entries  Every entry of the catalog.
 * @returns {string[]} Fact ids, sorted by number.
 */
export function awaitingReview(record, entries) { … }

/**
 * @param {import("./types.mjs").RecordFile} record
 * @param {Date} now
 * @returns {number|null} How many days ago the extract last changed, when that is more than
 *   OLD_AFTER_DAYS; null otherwise, or when the date is not a real one (B5).
 */
export function oldAge(record, now) { … }

/**
 * Everything the nudge knows about a catalog, from one pass over its records and entries (B3–B6, B10).
 * @param {import("./types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {{
 *   awaiting: {record: import("./types.mjs").RecordFile, facts: string[]}[],
 *   superseded: {entry: import("./types.mjs").EntryFile, fact: string, record: import("./types.mjs").RecordFile, cause: string, replacedBy: string[]}[],
 *   old: {record: import("./types.mjs").RecordFile, days: number}[],
 *   unrecorded: string[],
 * }} awaiting and old in record path order; superseded in entry path order, each fact of an entry
 *   once; unrecorded is the cited group repositories that have no record, sorted.
 */
export function evidenceSummary(catalog, now) { … }
```

`scripts/catalog/rules/index.mjs`:

```js
/** Every rule, in the order they run. */
export const RULES = [
  identityRule,
  requiredContentRule,
  controlledValuesRule,
  vocabularyRule,
  idsRule,
  referencesRule,
  domainsRule,
  guidanceTextRule,
  citationsRule,
  extractRecordsRule,
  deletionRule,
  staleAuthorityRule,
  evidenceReviewRule,
];
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/record-text.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse as parseYaml } from "yaml";
import { renderRecord } from "./evidence.mjs";
import { parseRecordText } from "./record-text.mjs";

const BASE = {
  schemaVersion: 1,
  repository: "example-org/fare-engine-knowledge",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3", "F4"] } },
    { id: "F3", topic: "messaging", superseded: { cause: "path-left", replacedBy: [] } },
  ],
  reviews: [{ fact: "F1", reason: "Says \"cache\", and a back\\slash: no entry rests on it.", reviewer: "octo-maintainer", date: "2026-12-15" }],
};

test("Q5: a record in import-record's layout reads exactly as the YAML parser reads it", () => {
  const records = [
    BASE,
    { ...BASE, division: { repository: "example-org/travel-division-ontology", commit: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" } },
    { ...BASE, facts: [], reviews: [] },
    { ...BASE, repository: "/tmp/a path/with spaces", reviews: [] },
  ];
  for (const record of records) {
    const text = renderRecord(record);
    assert.deepEqual(parseRecordText(text), parseYaml(text));
  }
});

test("Q5: any other text falls back to the YAML parser, so a hand-edited record reads as YAML says", () => {
  const blockStyle = renderRecord(BASE).replace('  - {id: "F1", topic: "storage"}', '  - id: F1\n    topic: storage');
  assert.deepEqual(parseRecordText(blockStyle), parseYaml(blockStyle));
  const json = JSON.stringify(BASE);
  assert.deepEqual(parseRecordText(json), BASE);
  const extraField = `${renderRecord(BASE)}notes: kept\n`;
  assert.deepEqual(parseRecordText(extraField), parseYaml(extraField));
});

test("Q5: text that is not valid YAML still raises the YAML parser's error", () => {
  assert.throws(() => parseRecordText("facts: [\n"), (error) => error.message === (() => { try { parseYaml("facts: [\n"); } catch (yamlError) { return yamlError.message; } return ""; })());
});
```

   **File:** `scripts/catalog/rules/evidence-review.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { evidenceSummary, OLD_AFTER_DAYS } from "../evidence.mjs";
import { recordPath } from "../paths.mjs";
import { captureIo, catalogFrom, entryMarkdown, gitRepoWith, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { evidenceReviewRule, nudgeFindings } from "./evidence-review.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const RECORD_FILE = recordPath("example-org-fare-engine-knowledge");
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
    { id: "F4", topic: "storage", superseded: { cause: "path-left", replacedBy: [] } },
    { id: "F5", topic: "messaging" },
  ],
  reviews: [],
};

/**
 * @param {string} fact
 * @param {string} [repository]
 * @returns {object} A citation of a fact of the group.
 */
function cites(fact, repository = GROUP) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact,
    sourceRepository: "https://github.com/example-org/fare-engine", sourceCommit: RECORD.source.commit,
    sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * @param {string} id
 * @param {object[]} sources
 * @returns {string} A Permitted technology choice citing the sources.
 */
function entry(id, sources) {
  return entryMarkdown({ id, kind: "TechnologyChoice", title: id, strength: "Permitted", domains: ["integration"], sources }, { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." });
}

/**
 * @param {object} record  The record's content, or null for none.
 * @param {Record<string, string>} [files]  More catalog files.
 * @returns {import("../types.mjs").Catalog}
 */
function catalog(record, files = {}) {
  return catalogFrom({ ...minimalCatalogFiles(), ...(record === null ? {} : { [RECORD_FILE]: JSON.stringify(record) }), ...files });
}

test("B3: facts in force that no entry cites and no FactReview covers give one warning for the group, listing them", () => {
  const head = catalog({ ...RECORD, reviews: [{ fact: "F5", reason: "A test harness.", reviewer: "a-maintainer", date: "2026-12-20" }] }, {
    "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F3")]),
  });
  assert.deepEqual(nudgeFindings(head, NOW).map(({ severity, file, item, message }) => ({ severity, file, item, message })), [{
    severity: "warning",
    file: RECORD_FILE,
    item: "facts",
    message: `1 fact of ${GROUP} in force is cited by no entry and has no FactReview: F1. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none`,
  }]);
});

test("B3, Q3: however many facts await review, the group gets one warning listing the first ten", () => {
  const facts = Array.from({ length: 25 }, (_, i) => ({ id: `F${i + 1}`, topic: "system" }));
  const [warning, ...rest] = nudgeFindings(catalog({ ...RECORD, facts }), NOW);
  assert.deepEqual(rest, []);
  assert.match(warning.message, /^25 facts of .* are cited by no entry and have no FactReview: F1, F2, F3, F4, F5, F6, F7, F8, F9, F10 and 15 more\. /);
});

test("B4: an entry citing a fact its record shows superseded gets one warning naming the cause and the replacement", () => {
  const head = catalog(RECORD, {
    "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F2"), cites("F2"), cites("F4"), cites("F1"), cites("F3"), cites("F5")]),
  });
  assert.deepEqual(nudgeFindings(head, NOW).map(({ file, item, message }) => ({ file, item, message })), [
    { file: "catalog/technologies/fare-cache.md", item: "sources", message: `cites F2 of ${GROUP}, which its ExtractRecord shows superseded (corrected), replaced by F3. Run import-compare against the group to see the change and choose what to cite` },
    { file: "catalog/technologies/fare-cache.md", item: "sources", message: `cites F4 of ${GROUP}, which its ExtractRecord shows superseded (path-left), with nothing replacing it. Run import-compare against the group to see the change and choose what to cite` },
  ]);
});

test("B5: an extract that last changed more than 90 days ago gives one warning for the group, with the date and the age", () => {
  const head = catalog({ ...RECORD, exportedOn: "2026-09-01" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) });
  assert.deepEqual(nudgeFindings(head, NOW).map(({ item, message }) => ({ item, message })), [
    { item: "exportedOn", message: `the extract of ${GROUP} last changed on 2026-09-01, 110 days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again` },
  ]);
  assert.deepEqual(nudgeFindings(catalog({ ...RECORD, exportedOn: "2026-09-21" }, { "catalog/technologies/all.md": entry("all", ["F1", "F3", "F5"].map((f) => cites(f))) }), NOW), []);
});

test("B3, B4: citations of a group with no record raise nothing, and only count as unrecorded", () => {
  const head = catalog(null, { "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F2", "example-org/other-group")]) });
  assert.deepEqual(nudgeFindings(head, NOW), []);
  assert.deepEqual(evidenceSummary(head, NOW).unrecorded, ["example-org/other-group"]);
});

test("B12: the nudge is warnings only, so a catalog whose only findings are nudges has no errors", () => {
  const head = catalog({ ...RECORD, exportedOn: "2026-01-01" }, { "catalog/technologies/fare-cache.md": entry("fare-cache", [cites("F2")]) });
  const findings = evidenceReviewRule.check({ head, base: null, changes: [], now: NOW, initialising: false });
  assert.equal(findings.length, 3);
  assert.ok(findings.every((item) => item.severity === "warning"));
  const result = validateCatalog({ head, now: NOW });
  assert.deepEqual(result.errors, []);
  assert.equal(result.warnings.filter((item) => item.rule === "evidence-review").length, 3);
});

test("B12, B13: validate prints the nudges as warning annotations and still succeeds", async () => {
  const repo = gitRepoWith({ ...minimalCatalogFiles(), [RECORD_FILE]: JSON.stringify({ ...RECORD, exportedOn: "2020-01-01" }) });
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  const c = captureIo({ cwd: repo.root });
  const code = await main(["validate", "--only", "rules", "--format", "github"], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), new RegExp(`::warning file=${RECORD_FILE.replace(/\./g, "\\.")},title=facts::.*cited by no entry`));
  assert.match(c.stdout(), /::warning file=.*,title=exportedOn::.*last changed on 2020-01-01/);
});
```

   **File:** `scripts/catalog/rules/evidence-review.timing.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCatalog } from "../model.mjs";
import { recordPath } from "../paths.mjs";
import { workingTreeSource } from "../sources.mjs";
import { minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";

/**
 * @param {number} groups  How many ExtractRecord files to add.
 * @param {number} facts   How many facts each one holds.
 * @returns {Record<string, string>} The minimal catalog with that many records.
 */
function catalogFiles(groups, facts) {
  const files = minimalCatalogFiles();
  for (let group = 0; group < groups; group += 1) {
    const repository = `example-org/group-${String(group).padStart(3, "0")}-knowledge`;
    const lines = [
      "schemaVersion: 1",
      `repository: "${repository}"`,
      'revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f"',
      "source:",
      `  repository: "https://github.com/example-org/service-${group}"`,
      '  commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"',
      'exportedOn: "2026-12-01"',
      "facts:",
      ...Array.from({ length: facts }, (_, index) => `  - {id: "F${index + 1}", topic: "system"}`),
      "reviews: []",
      "",
    ];
    files[recordPath(`example-org-group-${String(group).padStart(3, "0")}-knowledge`)] = lines.join("\n");
  }
  return files;
}

/**
 * @param {Record<string, string>} files
 * @returns {number} Milliseconds to load the catalog from disk and run every validation rule over
 *   it, not counting the time to write the files.
 */
function timeValidation(files) {
  const root = tempDir();
  writeFiles(root, files);
  const started = performance.now();
  const head = loadCatalog(workingTreeSource(root));
  validateCatalog({ head, now: new Date("2026-12-20T00:00:00Z") });
  return performance.now() - started;
}

test("Q5: 100 extract records of 1,000 facts each add at most two seconds to validation", () => {
  const without = timeValidation(catalogFiles(0, 0));
  const withRecords = timeValidation(catalogFiles(100, 1000));
  assert.ok(withRecords - without <= 2000, `the records added ${Math.round(withRecords - without)} ms`);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/record-text.test.mjs scripts/catalog/rules/evidence-review.test.mjs scripts/catalog/rules/evidence-review.timing.test.mjs`. Expected: the first two files fail to load, because `scripts/catalog/record-text.mjs` and `scripts/catalog/rules/evidence-review.mjs` do not exist yet; the timing test may pass or fail, depending on the machine (`# fail 2` or `# fail 3`).

- [ ] **Step 3: Write `record-text.mjs`** **File:** `scripts/catalog/record-text.mjs`

```js
// Reads the text of an ExtractRecord file (ADR 0015). import-record writes every record in one
// fixed layout, a line per fact and per review, and a catalog may hold a hundred records of a
// thousand facts each (Q5), which a general YAML parser reads too slowly. So a record in that
// layout is read line by line here, and any other text, such as a record edited by hand, falls
// back to the YAML parser and gives exactly what it would give.

import { parse as parseYaml } from "yaml";

/** A JSON string, as the record's writer quotes every value. */
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;

/** A top-level line holding one quoted value. */
const VALUE_LINE = new RegExp(String.raw`^([A-Za-z]+): (${STRING})$`);

/** A nested line, two spaces in, holding one quoted value. */
const NESTED_LINE = new RegExp(String.raw`^  ([A-Za-z]+): (${STRING})$`);

/** A fact line. */
const FACT_LINE = new RegExp(String.raw`^  - \{id: (${STRING}), topic: (${STRING})(?:, superseded: \{cause: (${STRING}), replacedBy: \[((?:${STRING}(?:, ${STRING})*)?)\]\})?\}$`);

/** A review line. */
const REVIEW_LINE = new RegExp(String.raw`^  - \{fact: (${STRING}), reason: (${STRING}), reviewer: (${STRING}), date: (${STRING})\}$`);

/**
 * Reads a record in import-record's own layout.
 * @param {string} text
 * @returns {Record<string, any>|null} The record's content, or null when any line is not in that
 *   layout.
 */
function readLayout(text) {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  let at = 0;
  while (at < lines.length && lines[at].startsWith("#")) at += 1;
  const record = {};
  const version = /^schemaVersion: (0|[1-9][0-9]*)$/.exec(lines[at] ?? "");
  if (version === null) return null;
  record.schemaVersion = Number(version[1]);
  at += 1;
  /** @returns {Record<string, string>|null} The two nested values under a section line. */
  const pinned = () => {
    const out = {};
    for (const name of ["repository", "commit"]) {
      const match = NESTED_LINE.exec(lines[at] ?? "");
      if (match === null || match[1] !== name) return null;
      out[name] = JSON.parse(match[2]);
      at += 1;
    }
    return out;
  };
  for (const name of ["repository", "revision"]) {
    const match = VALUE_LINE.exec(lines[at] ?? "");
    if (match === null || match[1] !== name) return null;
    record[name] = JSON.parse(match[2]);
    at += 1;
  }
  if (lines[at] !== "source:") return null;
  at += 1;
  record.source = pinned();
  if (record.source === null) return null;
  const exported = VALUE_LINE.exec(lines[at] ?? "");
  if (exported === null || exported[1] !== "exportedOn") return null;
  record.exportedOn = JSON.parse(exported[2]);
  at += 1;
  if (lines[at] === "division:") {
    at += 1;
    record.division = pinned();
    if (record.division === null) return null;
  }
  record.facts = [];
  if (lines[at] === "facts: []") at += 1;
  else if (lines[at] === "facts:") {
    at += 1;
    for (let match = FACT_LINE.exec(lines[at] ?? ""); match !== null; match = FACT_LINE.exec(lines[at] ?? "")) {
      const fact = { id: JSON.parse(match[1]), topic: JSON.parse(match[2]) };
      if (match[3] !== undefined) fact.superseded = { cause: JSON.parse(match[3]), replacedBy: JSON.parse(`[${match[4] ?? ""}]`) };
      record.facts.push(fact);
      at += 1;
    }
    if (record.facts.length === 0) return null;
  } else return null;
  record.reviews = [];
  if (lines[at] === "reviews: []") at += 1;
  else if (lines[at] === "reviews:") {
    at += 1;
    for (let match = REVIEW_LINE.exec(lines[at] ?? ""); match !== null; match = REVIEW_LINE.exec(lines[at] ?? "")) {
      record.reviews.push({ fact: JSON.parse(match[1]), reason: JSON.parse(match[2]), reviewer: JSON.parse(match[3]), date: JSON.parse(match[4]) });
      at += 1;
    }
    if (record.reviews.length === 0) return null;
  } else return null;
  return at === lines.length ? record : null;
}

/**
 * Parses the text of an ExtractRecord file.
 * @param {string} text  The file's whole text.
 * @returns {any} What the YAML parser gives for the text: the record's content when it is in
 *   import-record's layout, read line by line, or the YAML parser's own result otherwise.
 * @throws {Error} The YAML parser's error, when the text is not in that layout and not valid YAML.
 */
export function parseRecordText(text) {
  return readLayout(text) ?? parseYaml(text);
}
```

- [ ] **Step 4: Write `evidence-review.mjs`** **File:** `scripts/catalog/rules/evidence-review.mjs`

```js
// The review nudge (B3, B4, B5, ADR 0015). From the catalog's ExtractRecord files, it warns about
// facts in force that no entry cites and no maintainer has reviewed, about entries citing facts
// their record shows superseded, and about extracts that last changed more than OLD_AFTER_DAYS ago.
// Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
// blocks. It reports at most one finding per group for each of the first and last, and one per
// entry and fact for the second, whatever the number of facts (Q3).

import { finding } from "../findings.mjs";
import { AWAITING_LISTED, evidenceSummary, OLD_AFTER_DAYS } from "../evidence.mjs";

const RULE = "evidence-review";

/**
 * @param {string[]} ids  Fact ids awaiting review.
 * @returns {string} The first AWAITING_LISTED of them, and how many more there are.
 */
function listed(ids) {
  const shown = ids.slice(0, AWAITING_LISTED).join(", ");
  return ids.length > AWAITING_LISTED ? `${shown} and ${ids.length - AWAITING_LISTED} more` : shown;
}

/**
 * Builds every nudge finding for a catalog.
 * @param {import("../types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {import("../types.mjs").Finding[]} Warnings only.
 */
export function nudgeFindings(catalog, now) {
  const { awaiting, superseded, old } = evidenceSummary(catalog, now);
  const out = [];
  for (const { record, facts } of awaiting) {
    const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
    out.push(finding(RULE, record.path, "facts", `${count} of ${record.data.repository} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none`, "warning"));
  }
  for (const { entry, fact, record, cause, replacedBy } of superseded) {
    const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
    out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${record.data.repository}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
  }
  for (const { record, days } of old) {
    out.push(finding(RULE, record.path, "exportedOn", `the extract of ${record.data.repository} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again`, "warning"));
  }
  return out;
}

/** B3, B4, B5: nudges maintainers to review evidence of practice, and never blocks. */
export const evidenceReviewRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only.
   */
  check({ head, now }) {
    return nudgeFindings(head, now);
  },
};
```

- [ ] **Step 5: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
   // a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
   // that the caller passes the time in.

   /** The record schemaVersion this toolkit writes and reads. */
   export const RECORD_VERSION = 1;
   ```

   With:

   ```js
   // a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
   // that the caller passes the time in.

   import { daysSince } from "./rules/stale-authority.mjs";

   /** The record schemaVersion this toolkit writes and reads. */
   export const RECORD_VERSION = 1;
   ```


   Edit 2. Replace:

   ```js
       "",
     ].join("\n");
   }
   ```

   With:

   ```js
       "",
     ].join("\n");
   }

   /** How many days after the extract last changed a record counts as old (B5). */
   export const OLD_AFTER_DAYS = 90;

   /** How many fact ids an awaiting-review warning lists before it says how many more there are (B3). */
   export const AWAITING_LISTED = 10;

   /**
    * @param {import("./types.mjs").Catalog} catalog
    * @returns {import("./types.mjs").RecordFile[]} The records whose content parsed and names a
    *   repository, in path order; the shape rule reports the rest.
    */
   export function readableRecords(catalog) {
     return (catalog.extractRecords ?? []).filter((record) => record.data !== null && typeof record.data.repository === "string");
   }

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @returns {{id: string, topic?: string, superseded?: {cause?: string, replacedBy?: string[]}}[]}
    *   Its facts that have a string id, in file order.
    */
   function recordFacts(record) {
     return (Array.isArray(record.data.facts) ? record.data.facts : []).filter((fact) => fact !== null && typeof fact === "object" && typeof fact.id === "string");
   }

   /**
    * @param {import("./types.mjs").EntryFile} entry
    * @returns {object[]} The entry's citations that name an ExtractedFact, in file order.
    */
   export function factCitations(entry) {
     const sources = Array.isArray(entry.doc?.frontmatter?.sources) ? entry.doc.frontmatter.sources : [];
     return sources.filter((source) => source !== null && typeof source === "object" && Object.hasOwn(source, "fact"));
   }

   /**
    * Says what the catalog's records know of one fact citation.
    * @param {object} citation  A citation that names a fact.
    * @param {import("./types.mjs").RecordFile[]} records  From readableRecords.
    * @returns {{state: "in-force"|"superseded"|"unrecorded", record?: import("./types.mjs").RecordFile, cause?: string, replacedBy?: string[]}}
    *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
    */
   export function citationState(citation, records) {
     const record = records.find((item) => item.data.repository === citation.repository);
     const fact = record === undefined ? undefined : recordFacts(record).find((item) => item.id === citation.fact);
     if (fact === undefined) return { state: "unrecorded" };
     if (fact.superseded === undefined) return { state: "in-force", record };
     const replacedBy = Array.isArray(fact.superseded?.replacedBy) ? fact.superseded.replacedBy.map(String) : [];
     return { state: "superseded", record, cause: String(fact.superseded?.cause), replacedBy };
   }

   /**
    * The facts of a record that await review: in force, cited by no entry, and covered by no FactReview (B3, B7, B8).
    * @param {import("./types.mjs").RecordFile} record
    * @param {import("./types.mjs").EntryFile[]} entries  Every entry of the catalog.
    * @returns {string[]} Fact ids, sorted by number.
    */
   export function awaitingReview(record, entries) {
     const { repository } = record.data;
     const cited = new Set(entries.flatMap(factCitations).filter((citation) => citation.repository === repository).map((citation) => String(citation.fact)));
     const reviewed = new Set((Array.isArray(record.data.reviews) ? record.data.reviews : []).map((review) => review?.fact));
     return recordFacts(record)
       .filter((fact) => fact.superseded === undefined && !cited.has(fact.id) && !reviewed.has(fact.id))
       .map((fact) => fact.id)
       .sort((a, b) => factNumber(a) - factNumber(b));
   }

   /**
    * @param {import("./types.mjs").RecordFile} record
    * @param {Date} now
    * @returns {number|null} How many days ago the extract last changed, when that is more than
    *   OLD_AFTER_DAYS; null otherwise, or when the date is not a real one (B5).
    */
   export function oldAge(record, now) {
     const days = daysSince(record.data.exportedOn, now);
     return days !== null && days > OLD_AFTER_DAYS ? days : null;
   }

   /**
    * Everything the nudge knows about a catalog, from one pass over its records and entries (B3–B6, B10).
    * @param {import("./types.mjs").Catalog} catalog
    * @param {Date} now
    * @returns {{
    *   awaiting: {record: import("./types.mjs").RecordFile, facts: string[]}[],
    *   superseded: {entry: import("./types.mjs").EntryFile, fact: string, record: import("./types.mjs").RecordFile, cause: string, replacedBy: string[]}[],
    *   old: {record: import("./types.mjs").RecordFile, days: number}[],
    *   unrecorded: string[],
    * }} awaiting and old in record path order; superseded in entry path order, each fact of an entry
    *   once; unrecorded is the cited group repositories that have no record, sorted.
    */
   export function evidenceSummary(catalog, now) {
     const records = readableRecords(catalog);
     const entries = catalog.entries ?? [];
     const awaiting = records.map((record) => ({ record, facts: awaitingReview(record, entries) })).filter((item) => item.facts.length > 0);
     const old = records.map((record) => ({ record, days: oldAge(record, now) })).filter((item) => item.days !== null);
     const superseded = [];
     const unrecorded = new Set();
     for (const entry of entries) {
       const seen = new Set();
       for (const citation of factCitations(entry)) {
         const known = citationState(citation, records);
         if (known.state === "superseded" && !seen.has(String(citation.fact))) {
           seen.add(String(citation.fact));
           superseded.push({ entry, fact: String(citation.fact), record: known.record, cause: known.cause, replacedBy: known.replacedBy });
         }
         if (!records.some((record) => record.data.repository === citation.repository)) unrecorded.add(String(citation.repository));
       }
     }
     return { awaiting, superseded, old, unrecorded: [...unrecorded].sort() };
   }
   ```

- [ ] **Step 6: Change `model.mjs`** **Edit** `scripts/catalog/model.mjs`.

   Edit 1. Replace:

   ```js
   import { finding } from "./findings.mjs";
   import { findSection, parseDocument, parseLink } from "./markdown.mjs";
   import { classifyPath, FILES } from "./paths.mjs";
   import { compareOrdinal } from "./order.mjs";

   /** Every GuidanceStrength value, strongest first. Required marks a house mandate. */
   ```

   With:

   ```js
   import { finding } from "./findings.mjs";
   import { findSection, parseDocument, parseLink } from "./markdown.mjs";
   import { classifyPath, FILES } from "./paths.mjs";
   import { parseRecordText } from "./record-text.mjs";
   import { compareOrdinal } from "./order.mjs";

   /** Every GuidanceStrength value, strongest first. Required marks a house mandate. */
   ```


   Edit 2. Replace:

   ```js
    * @param {string[]} files  Every listed path.
    * @param {string} path     The file to read.
    * @param {import("./types.mjs").Finding[]} problems  Receives a finding when the file is not valid.
    * @returns {Record<string, any>|null} The parsed mapping, or null when absent or not valid.
    */
   function readYamlFile(source, files, path, problems) {
     if (!files.includes(path)) return null;
     try {
       const value = parseYaml(source.read(path));
       if (value === null || typeof value !== "object" || Array.isArray(value)) {
         problems.push(finding("catalog-files", path, "file", "expected a set of key: value lines"));
         return null;
   ```

   With:

   ```js
    * @param {string[]} files  Every listed path.
    * @param {string} path     The file to read.
    * @param {import("./types.mjs").Finding[]} problems  Receives a finding when the file is not valid.
    * @param {(text: string) => any} [parse]  The parser; parseRecordText for an ExtractRecord, which
    *   gives what the YAML parser gives, faster.
    * @returns {Record<string, any>|null} The parsed mapping, or null when absent or not valid.
    */
   function readYamlFile(source, files, path, problems, parse = parseYaml) {
     if (!files.includes(path)) return null;
     try {
       const value = parse(source.read(path));
       if (value === null || typeof value !== "object" || Array.isArray(value)) {
         problems.push(finding("catalog-files", path, "file", "expected a set of key: value lines"));
         return null;
   ```


   Edit 3. Replace:

   ```js
         if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
         else domains.push({ path, id: place.id, doc });
       } else if (place.type === "record") {
         extractRecords.push({ path, key: place.key, data: readYamlFile(source, files, path, problems) });
       } else if (place.type === "unknown") {
         problems.push(
           finding(
   ```

   With:

   ```js
         if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
         else domains.push({ path, id: place.id, doc });
       } else if (place.type === "record") {
         extractRecords.push({ path, key: place.key, data: readYamlFile(source, files, path, problems, parseRecordText) });
       } else if (place.type === "unknown") {
         problems.push(
           finding(
   ```

- [ ] **Step 7: Change `index.mjs`** **Edit** `scripts/catalog/rules/index.mjs`.

   Edit 1. Replace:

   ```js
   import { controlledValuesRule } from "./controlled-values.mjs";
   import { deletionRule } from "./deletion.mjs";
   import { domainsRule } from "./domains.mjs";
   import { extractRecordsRule } from "./extract-records.mjs";
   import { guidanceTextRule } from "./guidance-text.mjs";
   import { identityRule } from "./identity.mjs";
   ```

   With:

   ```js
   import { controlledValuesRule } from "./controlled-values.mjs";
   import { deletionRule } from "./deletion.mjs";
   import { domainsRule } from "./domains.mjs";
   import { evidenceReviewRule } from "./evidence-review.mjs";
   import { extractRecordsRule } from "./extract-records.mjs";
   import { guidanceTextRule } from "./guidance-text.mjs";
   import { identityRule } from "./identity.mjs";
   ```


   Edit 2. Replace:

   ```js
     extractRecordsRule,
     deletionRule,
     staleAuthorityRule,
   ];
   ```

   With:

   ```js
     extractRecordsRule,
     deletionRule,
     staleAuthorityRule,
     evidenceReviewRule,
   ];
   ```

- [ ] **Step 8: Run the tests and see them pass**

   Run `node --test scripts/catalog/rules/evidence-review.test.mjs scripts/catalog/record-text.test.mjs scripts/catalog/rules/evidence-review.timing.test.mjs`, expecting `# pass 11`, `# fail 0`.

- [ ] **Step 9: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 10: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): nudge about evidence awaiting review"
   git push
   ```

### Task 6: Add the evidence line to the reviewer notice

The reviewer notice gains one last block when any evidence awaits review: the number of facts awaiting review, citations of superseded facts and group repositories whose extract last changed more than 90 days ago (B6), and the number of cited group repositories with no `ExtractRecord`, with the note that recording them lets the catalog nudge about them (B10). It says none of this blocks the merge. With nothing to count, the block is left out and the notice is exactly as before. The notice takes the date as an argument, so it is repeatable (Q2).

**Files:**

- Test: `scripts/catalog/notice-evidence.test.mjs`
- Modify: `scripts/catalog/notice.mjs`

**Interfaces:**

Consumes: From Task 5: `evidenceSummary` and `OLD_AFTER_DAYS`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/notice.mjs`:

```js
/** What the comment says once no notice applies, for example after the entry became negative. */
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a ${POSITIVE} entry, or an entry drawn from a group repository, and no evidence awaits review.\n`;

/**
 * The reviewer notice's evidence line (B6, B10).
 * @param {import("./types.mjs").Catalog} head
 * @param {Date} now
 * @returns {string|null} One line of Markdown with the counts, or null when every count is zero.
 */
export function evidenceLine(head, now) { … }

/**
 * Builds the reviewer notice for a pull request.
 * @param {{head: import("./types.mjs").Catalog, changes: import("./types.mjs").Change[], body?: string|null, now?: Date}} input
 *   head is the catalog at the pull request's head; changes are its changes from the base; body is
 *   the pull request's description, or null when it is not known; now is injected so the age of
 *   an extract is repeatable.
 * @returns {string|null} The comment's Markdown, starting with NOTICE_MARKER: the instructions for
 *   each Required, Preferred or Permitted entry added or changed, then the publication statement for each
 *   entry added or changed that cites a GroupRepository, with whether the description records the
 *   owner team's confirmation, then the evidence line when any evidence awaits review (B6). Null
 *   when none applies.
 */
export function buildNotice({ head, changes, body = null, now = new Date() }) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/notice-evidence.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildNotice, evidenceLine, NOTICE_MARKER } from "./notice.mjs";
import { recordPath } from "./paths.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "./test-support.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const NOW = new Date("2026-12-20T09:00:00Z");
const RECORD = {
  schemaVersion: 1,
  repository: GROUP,
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-08-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
  ],
  reviews: [],
};

/**
 * @param {string} repository
 * @param {string} fact
 * @returns {object} A fact citation.
 */
function cites(repository, fact) {
  return {
    repository, path: "content/_repository/storage-01.md", revision: RECORD.revision, fact,
    sourceRepository: "https://github.com/example-org/fare-engine", sourceCommit: RECORD.source.commit,
    sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }],
  };
}

/**
 * @param {object[]} sources
 * @param {object|null} record
 * @returns {import("./types.mjs").Catalog}
 */
function catalog(sources, record = RECORD) {
  return catalogFrom({
    ...minimalCatalogFiles(),
    ...(record === null ? {} : { [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record) }),
    "catalog/technologies/fare-cache.md": entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Discouraged", domains: ["integration"], sources }, { Reason: "Use the shared cache." }),
  });
}

test("B6, B10: the evidence line counts facts awaiting review, superseded citations, old extracts and unrecorded groups", () => {
  const head = catalog([cites(GROUP, "F2"), cites("example-org/other-group", "F9")]);
  assert.equal(evidenceLine(head, NOW), "**Evidence awaiting review.** 2 facts awaiting review, 1 citation of a superseded fact, 1 group repository whose extract last changed more than 90 days ago, 1 cited group repository with no extract record. The catalog-check warnings name each one, and recording a group with import-record lets the catalog nudge about it. None of this blocks the merge.");
});

test("B6: a pull request with nothing else to notice still gets the evidence line, and only it", () => {
  const head = catalog([cites(GROUP, "F2")]);
  const notice = buildNotice({ head, changes: [{ status: "M", path: "catalog/catalog.yml" }], now: NOW });
  assert.equal(notice, [NOTICE_MARKER, evidenceLine(head, NOW), ""].join("\n"));
});

test("B6: the evidence line comes after the other blocks, which are unchanged", () => {
  const head = catalog([cites(GROUP, "F2")]);
  const notice = buildNotice({ head, changes: [{ status: "A", path: "catalog/technologies/fare-cache.md" }], now: NOW });
  const line = evidenceLine(head, NOW);
  assert.ok(notice.endsWith(`\n\n${line}\n`));
  const before = notice.slice(0, -`\n${line}\n`.length);
  assert.match(before, /^<!-- catalog-reviewer-notice -->\n\*\*Publication of group repository material\.\*\* /);
  assert.doesNotMatch(before, /Evidence awaiting review/);
});

test("B6: with nothing awaiting review, the line is left out and the notice is as before", () => {
  const head = catalog([cites(GROUP, "F1"), cites(GROUP, "F3")], { ...RECORD, exportedOn: "2026-12-01" });
  assert.equal(evidenceLine(head, NOW), null);
  assert.equal(buildNotice({ head, changes: [{ status: "M", path: "catalog/catalog.yml" }], now: NOW }), null);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/notice-evidence.test.mjs`. Expected: the file fails to load, because `evidenceLine` is not exported yet (`# fail 1`).

- [ ] **Step 3: Change `notice.mjs`** **Edit** `scripts/catalog/notice.mjs`.

   Edit 1. Replace:

   ```js
   // who will be able to read the entry and whether the description records the maintainer's
   // confirmation that the repository's owner team allows it; a missing confirmation is shown, not
   // blocked (U53). The comment carries a marker, so each run updates the same comment instead of
   // adding another.

   import { classifyPath } from "./paths.mjs";
   import { isPositive, POSITIVE_STRENGTHS, strengthList } from "./model.mjs";
   ```

   With:

   ```js
   // who will be able to read the entry and whether the description records the maintainer's
   // confirmation that the repository's owner team allows it; a missing confirmation is shown, not
   // blocked (U53). The comment carries a marker, so each run updates the same comment instead of
   // adding another. When the catalog's ExtractRecord files show evidence awaiting review, it carries
   // one line with the counts, which never blocks the merge (B6, B10).

   import { classifyPath } from "./paths.mjs";
   import { isPositive, POSITIVE_STRENGTHS, strengthList } from "./model.mjs";
   ```


   Edit 2. Replace:

   ```js
   const POSITIVE = strengthList(POSITIVE_STRENGTHS);
   import { PUBLICATION_STATEMENT, recordsConfirmation } from "./pr-description.mjs";
   import { isRepositoryCitation } from "./rules/citations.mjs";

   /** The hidden line that marks the reviewer notice comment. */
   export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";

   /** What the comment says once no notice applies, for example after the entry became negative. */
   export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a ${POSITIVE} entry, or an entry drawn from a group repository.\n`;

   /**
    * @param {import("./types.mjs").EntryFile} entry
   ```

   With:

   ```js
   const POSITIVE = strengthList(POSITIVE_STRENGTHS);
   import { PUBLICATION_STATEMENT, recordsConfirmation } from "./pr-description.mjs";
   import { isRepositoryCitation } from "./rules/citations.mjs";
   import { evidenceSummary, OLD_AFTER_DAYS } from "./evidence.mjs";

   /** The hidden line that marks the reviewer notice comment. */
   export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";

   /** What the comment says once no notice applies, for example after the entry became negative. */
   export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a ${POSITIVE} entry, or an entry drawn from a group repository, and no evidence awaits review.\n`;

   /**
    * @param {number} count
    * @param {string} one    The phrase for one.
    * @param {string} many   The phrase for any other number.
    * @returns {string} Such as "1 fact awaiting review" or "3 facts awaiting review".
    */
   function counted(count, one, many) {
     return `${count} ${count === 1 ? one : many}`;
   }

   /**
    * The reviewer notice's evidence line (B6, B10).
    * @param {import("./types.mjs").Catalog} head
    * @param {Date} now
    * @returns {string|null} One line of Markdown with the counts, or null when every count is zero.
    */
   export function evidenceLine(head, now) {
     const { awaiting, superseded, old, unrecorded } = evidenceSummary(head, now);
     const facts = awaiting.reduce((sum, item) => sum + item.facts.length, 0);
     if (facts + superseded.length + old.length + unrecorded.length === 0) return null;
     const parts = [
       counted(facts, "fact awaiting review", "facts awaiting review"),
       counted(superseded.length, "citation of a superseded fact", "citations of superseded facts"),
       counted(old.length, `group repository whose extract last changed more than ${OLD_AFTER_DAYS} days ago`, `group repositories whose extract last changed more than ${OLD_AFTER_DAYS} days ago`),
       counted(unrecorded.length, "cited group repository with no extract record", "cited group repositories with no extract record"),
     ];
     return `**Evidence awaiting review.** ${parts.join(", ")}. The catalog-check warnings name each one, and recording a group with import-record lets the catalog nudge about it. None of this blocks the merge.`;
   }

   /**
    * @param {import("./types.mjs").EntryFile} entry
   ```


   Edit 3. Replace:

   ```js

   /**
    * Builds the reviewer notice for a pull request.
    * @param {{head: import("./types.mjs").Catalog, changes: import("./types.mjs").Change[], body?: string|null}} input
    *   head is the catalog at the pull request's head; changes are its changes from the base; body is
    *   the pull request's description, or null when it is not known.
    * @returns {string|null} The comment's Markdown, starting with NOTICE_MARKER: the instructions for
    *   each Required, Preferred or Permitted entry added or changed, then the publication statement for each
    *   entry added or changed that cites a GroupRepository, with whether the description records the
    *   owner team's confirmation. Null when neither applies.
    */
   export function buildNotice({ head, changes, body = null }) {
     const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
     const changed = changes
       .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry")
   ```

   With:

   ```js

   /**
    * Builds the reviewer notice for a pull request.
    * @param {{head: import("./types.mjs").Catalog, changes: import("./types.mjs").Change[], body?: string|null, now?: Date}} input
    *   head is the catalog at the pull request's head; changes are its changes from the base; body is
    *   the pull request's description, or null when it is not known; now is injected so the age of
    *   an extract is repeatable.
    * @returns {string|null} The comment's Markdown, starting with NOTICE_MARKER: the instructions for
    *   each Required, Preferred or Permitted entry added or changed, then the publication statement for each
    *   entry added or changed that cites a GroupRepository, with whether the description records the
    *   owner team's confirmation, then the evidence line when any evidence awaits review (B6). Null
    *   when none applies.
    */
   export function buildNotice({ head, changes, body = null, now = new Date() }) {
     const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
     const changed = changes
       .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry")
   ```


   Edit 4. Replace:

   ```js
         }`,
       ]);
     }
     if (blocks.length === 0) return null;
     return [NOTICE_MARKER, ...blocks.flatMap((block, i) => (i === 0 ? block : ["", ...block])), ""].join("\n");
   }
   ```

   With:

   ```js
         }`,
       ]);
     }
     const evidence = evidenceLine(head, now);
     if (evidence !== null) blocks.push([evidence]);
     if (blocks.length === 0) return null;
     return [NOTICE_MARKER, ...blocks.flatMap((block, i) => (i === 0 ? block : ["", ...block])), ""].join("\n");
   }
   ```

- [ ] **Step 4: Run the tests and see them pass**

   Run `node --test scripts/catalog/notice-evidence.test.mjs scripts/catalog/notice.test.mjs`, expecting `# pass 10`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): add the evidence line to the reviewer notice"
   git push
   ```

## Increment handoff

When Task 6 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then post the handoff on feature #60:

```bash
cat > .git/handoff.md <<'END'
Increment 02 (the review nudge) is built: B3, B4, B5, B6, B10, B12, B13. Next: increment 03, the source repository rollup (Tasks 7-9).
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop. The next session starts at [03](03-rollup.md).
