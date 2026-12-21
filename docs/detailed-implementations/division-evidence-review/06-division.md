# 06 — Evidence through a division (Tasks 17–19)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B9, and respects Q1 and Q2. It depends on increments 01, 02 and 04, and on the `divisionEvidence` section that confluence-ontology-import's ADR 0018 fixes in a group's `confluence-import.json`. When it is done, a record names the division its extract came through, every nudge warning for that group names it, and import-record warns when a group's division evidence is present but cannot be used.

### Task 17: Record the division a group's extract came through

import-record reads the group's own configuration, `confluence-import.json` at the fetched revision, and when its `divisionEvidence` section (confluence-ontology-import ADR 0018: `repository`, `sourceId`, `commit`, `committedAt`) has a repository and a full commit, writes them into the `ExtractRecord` as `division` and says so in its output (B9). A group with no configuration, no `divisionEvidence` section, one without a full commit or a repository, or a configuration that is not JSON records none. The `divisions` key lists the divisions the group's glossary joins and is not evidence, and an older `division` key is not read. Task 19 adds a warning for a configuration or section that is present but cannot be used.

**Files:**

- Test: `scripts/catalog/import-record-division.test.mjs`
- Modify: `scripts/catalog/commands/import-record.mjs`

**Interfaces:**

Consumes: From increment 01: `groupDivision`'s place in `writeRecordFromFetch`, `renderRecord`, which already writes a division, and `FULL_COMMIT`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/import-record.mjs`:

```js
/** The group configuration file a GroupRepository keeps at its root, as confluence-ontology-import writes it. */
export const GROUP_CONFIG = "confluence-import.json";

/**
 * The division a group's own configuration names its extract as coming through (B9): the
 * repository and full commit of the division export it was written from, from the
 * `divisionEvidence` section confluence-ontology-import's ADR 0018 fixes (`repository`, `sourceId`,
 * `commit`, `committedAt`). The `divisions` key lists the divisions the group's glossary joins and
 * is not read here.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {{repository: string, commit: string}|null} The division, or null when the group's
 *   configuration is missing, unreadable, or pins no division evidence with a repository and a full
 *   commit.
 */
export function groupDivision(dir, revision) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-record-division.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { GROUP_CONFIG, groupDivision } from "./commands/import-record.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const DIVISION = "example-org/travel-division-ontology";
const DIVISION_COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

/**
 * Fetches a group holding the v1 extract and the given group configuration, and records it.
 * @param {object|string|null} config  The configuration's content, or null for no file.
 * @returns {Promise<{code: number, stdout: string, text: string, catalogRoot: string, dir: string, revision: string}>}
 */
async function recordWith(config) {
  const files = extractFiles("v1");
  if (config !== null) files[GROUP_CONFIG] = typeof config === "string" ? config : JSON.stringify(config, null, 2);
  const group = gitRepoWith(files);
  const catalog = gitRepoWith(minimalCatalogFiles());
  const dir = fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const c = captureIo({ cwd: catalog.root });
  const code = await main(["import-record", "--fetched", dir], c.io);
  const text = readFileSync(join(catalog.root, recordPath(recordKey(group.root))), "utf8");
  return { code, stdout: c.stdout(), text, catalogRoot: catalog.root, dir, revision: group.first };
}

/**
 * @param {object} [changes]  Fields to replace in the divisionEvidence section.
 * @returns {object} A group configuration whose divisionEvidence section pins the division export
 *   (confluence-ontology-import ADR 0018), beside the divisions its glossary joins.
 */
function pinned(changes = {}) {
  return {
    divisions: ["example-org/travel-division-ontology"],
    divisionEvidence: { repository: DIVISION, sourceId: "fare-engine", commit: DIVISION_COMMIT, committedAt: "2026-12-10T08:00:00Z", ...changes },
  };
}

test("B9: a group whose configuration pins its division evidence records the division's repository and commit", async () => {
  const result = await recordWith(pinned());
  assert.equal(result.code, EXIT.OK);
  assert.match(result.text, new RegExp(`\\ndivision:\\n  repository: "${DIVISION}"\\n  commit: "${DIVISION_COMMIT}"\\nfacts:`));
  assert.match(result.stdout, new RegExp(`, through ${DIVISION} at a1b2c3d\\n$`));
  const head = loadCatalog(workingTreeSource(result.catalogRoot));
  assert.deepEqual(validateCatalog({ head, base: null, changes: [] }).errors, []);
});

test("B9: a group with no divisionEvidence section, or one with no full commit, records none; the divisions it joins are not evidence", async () => {
  const configs = [null, { divisions: [DIVISION] }, pinned({ commit: "main" }), pinned({ repository: " " }), { division: { repository: DIVISION, commit: DIVISION_COMMIT } }, "{ not json"];
  for (const config of configs) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.doesNotMatch(result.stdout, /through/);
  }
});

test("B9: groupDivision reads the configuration at the pinned revision, not the working tree", async () => {
  const result = await recordWith(pinned());
  assert.deepEqual(groupDivision(result.dir, result.revision), { repository: DIVISION, commit: DIVISION_COMMIT });
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/import-record-division.test.mjs`. Expected: the file fails to load, because `GROUP_CONFIG` is not exported yet (`# fail 1`).

- [ ] **Step 3: Change `import-record.mjs`** **Edit** `scripts/catalog/commands/import-record.mjs`.

   Edit 1. Replace:

   ```js
   import { parse as parseYaml } from "yaml";
   import { EXIT, parseOptions, UsageError } from "../cli.mjs";
   import { EXTRACT_DIR, readExtract } from "../extract.mjs";
   import { awaitingReview, FACT_ID, recordFromExtract, recordKey, renderRecord, sortReviews } from "../evidence.mjs";
   import { git } from "../git.mjs";
   import { readManifest } from "../import-fetch.mjs";
   import { loadCatalog } from "../model.mjs";
   ```

   With:

   ```js
   import { parse as parseYaml } from "yaml";
   import { EXIT, parseOptions, UsageError } from "../cli.mjs";
   import { EXTRACT_DIR, readExtract } from "../extract.mjs";
   import { awaitingReview, FACT_ID, FULL_COMMIT, recordFromExtract, recordKey, renderRecord, sortReviews } from "../evidence.mjs";
   import { git } from "../git.mjs";
   import { readManifest } from "../import-fetch.mjs";
   import { loadCatalog } from "../model.mjs";
   ```


   Edit 2. Replace:

   ```js
     return git(["log", "-1", "--format=%cs", revision, "--", EXTRACT_DIR], { cwd: dir }).trim();
   }

   /**
    * The division a group's own configuration names. confluence-ontology-import#112 has not fixed that
    * section's format yet, so until a later task reads it, there is none (B9).
    * @param {string} _dir  The fetched clone.
    * @returns {{repository: string, commit: string}|null}
    */
   export function groupDivision(_dir) {
     return null;
   }

   /**
   ```

   With:

   ```js
     return git(["log", "-1", "--format=%cs", revision, "--", EXTRACT_DIR], { cwd: dir }).trim();
   }

   /** The group configuration file a GroupRepository keeps at its root, as confluence-ontology-import writes it. */
   export const GROUP_CONFIG = "confluence-import.json";

   /**
    * The division a group's own configuration names its extract as coming through (B9): the
    * repository and full commit of the division export it was written from, from the
    * `divisionEvidence` section confluence-ontology-import's ADR 0018 fixes (`repository`, `sourceId`,
    * `commit`, `committedAt`). The `divisions` key lists the divisions the group's glossary joins and
    * is not read here.
    * @param {string} dir       The fetched clone.
    * @param {string} revision  The commit it is pinned to.
    * @returns {{repository: string, commit: string}|null} The division, or null when the group's
    *   configuration is missing, unreadable, or pins no division evidence with a repository and a full
    *   commit.
    */
   export function groupDivision(dir, revision) {
     let config;
     try {
       config = JSON.parse(git(["show", `${revision}:${GROUP_CONFIG}`], { cwd: dir }));
     } catch {
       return null;
     }
     const pin = config?.divisionEvidence;
     if (pin === null || typeof pin !== "object") return null;
     if (typeof pin.repository !== "string" || pin.repository.trim() === "" || !FULL_COMMIT.test(String(pin.commit))) return null;
     return { repository: pin.repository, commit: pin.commit };
   }

   /**
   ```


   Edit 3. Replace:

   ```js
       revision: manifest.revision,
       extract,
       exportedOn: extractChangedOn(dir, manifest.revision),
       division: groupDivision(dir),
       previous: readRecord(file),
     });
     mkdirSync(dirname(file), { recursive: true });
   ```

   With:

   ```js
       revision: manifest.revision,
       extract,
       exportedOn: extractChangedOn(dir, manifest.revision),
       division: groupDivision(dir, manifest.revision),
       previous: readRecord(file),
     });
     mkdirSync(dirname(file), { recursive: true });
   ```


   Edit 4. Replace:

   ```js
       try {
         const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
         const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
         io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}\n`);
         return EXIT.OK;
       } catch (error) {
         io.stderr(`${error.message}\n`);
   ```

   With:

   ```js
       try {
         const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
         const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
         const through = record.division === undefined ? "" : `, through ${record.division.repository} at ${record.division.commit.slice(0, 7)}`;
         io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}${through}\n`);
         return EXIT.OK;
       } catch (error) {
         io.stderr(`${error.message}\n`);
   ```

- [ ] **Step 4: Run the tests and see them pass**

   Run `node --test scripts/catalog/import-record-division.test.mjs scripts/catalog/import-record.test.mjs`, expecting `# pass 8`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): record the division a group's extract came through"
   git push
   ```

### Task 18: Name the division in nudge warnings

Every nudge warning for a group whose `ExtractRecord` names a division names the group as "<group> (via <division> at <short commit>)", so a maintainer knows the evidence came through the division and from which commit (B9). A group with no division is named as before.

**Files:**

- Test: `scripts/catalog/rules/evidence-review-division.test.mjs`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/rules/evidence-review.mjs`

**Interfaces:**

Consumes: From Tasks 12 and 17: the nudge messages and the record's `division`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/evidence.mjs`:

```js
/**
 * Names a record's group as nudge messages show it: with the division its extract came through,
 * when the record names one (B9).
 * @param {import("./types.mjs").RecordFile} record  A readable record.
 * @returns {string} "owner/name", or "owner/name (via <division> at <short commit>)".
 */
export function groupName(record) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/rules/evidence-review-division.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupName, usableRecords } from "../evidence.mjs";
import { recordPath } from "../paths.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles } from "../test-support.mjs";
import { nudgeFindings } from "./evidence-review.mjs";

const GROUP = "example-org/fare-engine-knowledge";
const DIVISION = { repository: "example-org/travel-division-ontology", commit: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" };
const NOW = new Date("2026-12-20T09:00:00Z");

/**
 * @param {object|undefined} division  The record's division, or undefined for none.
 * @returns {import("../types.mjs").Catalog} A catalog whose group record has a fact awaiting review,
 *   a superseded fact one entry cites, and an extract that last changed long ago.
 */
function catalogWith(division) {
  const record = {
    schemaVersion: 1, repository: GROUP, revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
    source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
    exportedOn: "2026-06-01",
    ...(division === undefined ? {} : { division }),
    facts: [{ id: "F1", topic: "system" }, { id: "F2", topic: "system", superseded: { cause: "removed", replacedBy: [] } }],
    reviews: [],
  };
  const citation = { repository: GROUP, path: "content/_repository/system-01.md", revision: record.revision, fact: "F2", sourceRepository: record.source.repository, sourceCommit: record.source.commit, sourceLocations: [{ path: "deploy/app.yaml", lines: [1, 9] }] };
  return catalogFrom({
    ...minimalCatalogFiles(),
    [recordPath("example-org-fare-engine-knowledge")]: JSON.stringify(record),
    "catalog/technologies/fare-cache.md": entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources: [citation] }, { Description: "Holds fare rules.", "Agent considerations": "- Keep it simple." }),
  });
}

test("B9: every nudge warning for a group whose record names its division names the division and its commit", () => {
  const findings = nudgeFindings(catalogWith(DIVISION), NOW);
  assert.equal(findings.length, 3, "awaiting, superseded and old");
  for (const finding of findings) assert.match(finding.message, /example-org\/fare-engine-knowledge \(via example-org\/travel-division-ontology at a1b2c3d\)/);
});

test("B9: a group whose record names no division is named as before", () => {
  const findings = nudgeFindings(catalogWith(undefined), NOW);
  assert.equal(findings.length, 3);
  for (const finding of findings) assert.doesNotMatch(finding.message, /\(via /);
  assert.equal(groupName(usableRecords(catalogWith(undefined))[0]), GROUP);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/rules/evidence-review-division.test.mjs`. Expected: the file fails to load, because `groupName` is not exported yet (`# fail 1`).

- [ ] **Step 3: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
     ].join("\n");
   }

   /** The default of evidence.oldAfterDays: how many days after the extract last changed a record counts as old (B5, B22). */
   export const OLD_AFTER_DAYS = 90;
   ```

   With:

   ```js
     ].join("\n");
   }

   /**
    * Names a record's group as nudge messages show it: with the division its extract came through,
    * when the record names one (B9).
    * @param {import("./types.mjs").RecordFile} record  A readable record.
    * @returns {string} "owner/name", or "owner/name (via <division> at <short commit>)".
    */
   export function groupName(record) {
     const { repository, division } = record.data;
     if (division === null || typeof division !== "object" || typeof division.repository !== "string") return repository;
     return `${repository} (via ${division.repository} at ${String(division.commit).slice(0, 7)})`;
   }

   /** The default of evidence.oldAfterDays: how many days after the extract last changed a record counts as old (B5, B22). */
   export const OLD_AFTER_DAYS = 90;
   ```

- [ ] **Step 4: Change `evidence-review.mjs`** **Edit** `scripts/catalog/rules/evidence-review.mjs`.

   Edit 1. Replace:

   ```js
   // evidence.oldAfterDays ago (90 by default, 0 for never; B22).
   // Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
   // blocks. It reports at most one finding per group for each of the first and last, and one per
   // entry and fact for the second, whatever the number of facts (Q3).

   import { finding } from "../findings.mjs";
   import { evidenceSettings, evidenceSummary } from "../evidence.mjs";

   const RULE = "evidence-review";
   ```

   With:

   ```js
   // evidence.oldAfterDays ago (90 by default, 0 for never; B22).
   // Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
   // blocks. It reports at most one finding per group for each of the first and last, and one per
   // entry and fact for the second, whatever the number of facts (Q3). A group whose record names the
   // division its extract came through is named with that division and its commit (B9).

   import { finding } from "../findings.mjs";
   import { evidenceSettings, evidenceSummary, groupName } from "../evidence.mjs";

   const RULE = "evidence-review";
   ```


   Edit 2. Replace:

   ```js
     for (const { record, facts } of awaiting) {
       const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
       const more = listedFactIds !== 0 && facts.length > listedFactIds ? ". evidence.listedFactIds in catalog/catalog.yml sets how many ids are listed, and 0 lists them all" : "";
       out.push(finding(RULE, record.path, "facts", `${count} of ${record.data.repository} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts, listedFactIds)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none${more}`, "warning"));
     }
     for (const { entry, fact, record, cause, replacedBy } of superseded) {
       const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
       out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${record.data.repository}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
     }
     for (const { record, days } of old) {
       out.push(finding(RULE, record.path, "exportedOn", `the extract of ${record.data.repository} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${oldAfterDays}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again; evidence.oldAfterDays in catalog/catalog.yml sets this age, and 0 turns this warning off`, "warning"));
     }
     return out;
   }
   ```

   With:

   ```js
     for (const { record, facts } of awaiting) {
       const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
       const more = listedFactIds !== 0 && facts.length > listedFactIds ? ". evidence.listedFactIds in catalog/catalog.yml sets how many ids are listed, and 0 lists them all" : "";
       out.push(finding(RULE, record.path, "facts", `${count} of ${groupName(record)} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts, listedFactIds)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none${more}`, "warning"));
     }
     for (const { entry, fact, record, cause, replacedBy } of superseded) {
       const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
       out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${groupName(record)}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
     }
     for (const { record, days } of old) {
       out.push(finding(RULE, record.path, "exportedOn", `the extract of ${groupName(record)} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${oldAfterDays}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again; evidence.oldAfterDays in catalog/catalog.yml sets this age, and 0 turns this warning off`, "warning"));
     }
     return out;
   }
   ```

- [ ] **Step 5: Run the tests and see them pass**

   Run `node --test scripts/catalog/rules/evidence-review-division.test.mjs scripts/catalog/rules/evidence-review.test.mjs`, expecting `# pass 9`, `# fail 0`.

- [ ] **Step 6: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 7: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): name the division in nudge warnings"
   git push
   ```

### Task 19: Warn when a group's division evidence cannot be used

import-record warns when the group's `confluence-import.json` exists but is not a JSON object, or when its `divisionEvidence` section is present but is not an object, names no repository, or has no full commit hash (B9, amended after Jamie's review of increment 06). The record is still written, with no division, and the command still succeeds: the warning goes to stderr, naming the group, what is wrong and that correcting the group's configuration and running import-record again records the division. A group with no configuration file, or one with no `divisionEvidence` section, names no division and gets no warning, because that is every group that imports from Confluence alone.

**Files:**

- Test: `scripts/catalog/import-record-division-warning.test.mjs`
- Modify: `scripts/catalog/commands/import-record.mjs`

**Interfaces:**

Consumes: From Task 17: `GROUP_CONFIG`, `groupDivision` and its place in `writeRecordFromFetch`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/import-record.mjs`:

```js
/**
 * Reads the division a group's own configuration names its extract as coming through (B9): the
 * repository and full commit of the division export it was written from, from the
 * `divisionEvidence` section confluence-ontology-import's ADR 0018 fixes (`repository`, `sourceId`,
 * `commit`, `committedAt`), and why none could be read. The `divisions` key lists the divisions the
 * group's glossary joins and is not read here.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {{division: {repository: string, commit: string}|null, warning: string|null}} The
 *   division, or null when there is none. warning is null when the group names none (it has no
 *   configuration file, or one with no divisionEvidence section), and otherwise says why a
 *   configuration that cannot be read, or a section that cannot be used, gave no division.
 */
export function readGroupDivision(dir, revision) { … }

// groupDivision(dir, revision) keeps its signature and returns readGroupDivision(dir, revision).division.
// writeRecordFromFetch returns {path, record, warning}; run prints "warning: <group>: <warning>" on stderr
// after the record's line on stdout, and still returns EXIT.OK.
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/import-record-division-warning.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { GROUP_CONFIG, readGroupDivision } from "./commands/import-record.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { recordPath } from "./paths.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const DIVISION = "example-org/travel-division-ontology";
const DIVISION_COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

/**
 * Fetches a group holding the v1 extract and the given group configuration, and records it.
 * @param {object|string|null} config  The configuration's content, or null for no file.
 * @returns {Promise<{code: number, stdout: string, stderr: string, text: string, dir: string, revision: string, group: string}>}
 */
async function recordWith(config) {
  const files = extractFiles("v1");
  if (config !== null) files[GROUP_CONFIG] = typeof config === "string" ? config : JSON.stringify(config, null, 2);
  const group = gitRepoWith(files);
  const catalog = gitRepoWith(minimalCatalogFiles());
  const dir = fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const c = captureIo({ cwd: catalog.root });
  const code = await main(["import-record", "--fetched", dir], c.io);
  const text = readFileSync(join(catalog.root, recordPath(recordKey(group.root))), "utf8");
  return { code, stdout: c.stdout(), stderr: c.stderr(), text, dir, revision: group.first, group: group.root };
}

/**
 * @param {object} [changes]  Fields to replace in the divisionEvidence section.
 * @returns {object} A group configuration whose divisionEvidence section pins the division export
 *   (confluence-ontology-import ADR 0018).
 */
function pinned(changes = {}) {
  return { divisionEvidence: { repository: DIVISION, sourceId: "fare-engine", commit: DIVISION_COMMIT, committedAt: "2026-12-10T08:00:00Z", ...changes } };
}

test("B9: a group that names no division records none and gets no warning", async () => {
  for (const config of [null, { divisions: [DIVISION] }, { division: { repository: DIVISION, commit: DIVISION_COMMIT } }]) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.equal(result.stderr, "", JSON.stringify(config));
  }
});

test("B9: a configuration that cannot be read, or a divisionEvidence section that cannot be used, records no division and warns why", async () => {
  const cases = [
    ["{ not json", /confluence-import\.json at [0-9a-f]{7} is not valid JSON/],
    ["[1, 2]", /confluence-import\.json at [0-9a-f]{7} is not a JSON object/],
    [{ divisionEvidence: "fare-engine" }, /divisionEvidence section in confluence-import\.json at [0-9a-f]{7} is not an object/],
    [pinned({ commit: "main" }), /divisionEvidence section in confluence-import\.json at [0-9a-f]{7} has no full commit hash \(found "main"\)/],
    [pinned({ repository: " " }), /divisionEvidence section in confluence-import\.json at [0-9a-f]{7} names no repository/],
    [pinned({ repository: undefined, commit: undefined }), /names no repository and has no full commit hash \(found null\)/],
  ];
  for (const [config, why] of cases) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.match(result.stdout, /reviews kept/, "the record is still written and reported");
    const lines = result.stderr.trimEnd().split("\n");
    assert.equal(lines.length, 1, result.stderr);
    assert.ok(lines[0].startsWith(`warning: ${result.group}: `), result.stderr);
    assert.match(lines[0], why);
    assert.match(lines[0], /so the record names no division\. Correct the group's configuration and run import-record again to record it\.$/);
  }
});

test("B9: readGroupDivision gives the division and no warning for a usable pin", async () => {
  const result = await recordWith(pinned());
  assert.equal(result.stderr, "");
  assert.deepEqual(readGroupDivision(result.dir, result.revision), { division: { repository: DIVISION, commit: DIVISION_COMMIT }, warning: null });
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/import-record-division-warning.test.mjs`. Expected: the file fails to load, because `readGroupDivision` is not exported yet (`# fail 1`).

- [ ] **Step 3: Change `import-record.mjs`** **Edit** `scripts/catalog/commands/import-record.mjs`.

   Edit 1. Replace:

   ```js
   /**
    * The division a group's own configuration names its extract as coming through (B9): the
    * repository and full commit of the division export it was written from, from the
    * `divisionEvidence` section confluence-ontology-import's ADR 0018 fixes (`repository`, `sourceId`,
    * `commit`, `committedAt`). The `divisions` key lists the divisions the group's glossary joins and
    * is not read here.
    * @param {string} dir       The fetched clone.
    * @param {string} revision  The commit it is pinned to.
    * @returns {{repository: string, commit: string}|null} The division, or null when the group's
    *   configuration is missing, unreadable, or pins no division evidence with a repository and a full
    *   commit.
    */
   export function groupDivision(dir, revision) {
     let config;
     try {
       config = JSON.parse(git(["show", `${revision}:${GROUP_CONFIG}`], { cwd: dir }));
     } catch {
       return null;
     }
     const pin = config?.divisionEvidence;
     if (pin === null || typeof pin !== "object") return null;
     if (typeof pin.repository !== "string" || pin.repository.trim() === "" || !FULL_COMMIT.test(String(pin.commit))) return null;
     return { repository: pin.repository, commit: pin.commit };
   }
   ```

   With:

   ```js
   /**
    * Reads the division a group's own configuration names its extract as coming through (B9): the
    * repository and full commit of the division export it was written from, from the
    * `divisionEvidence` section confluence-ontology-import's ADR 0018 fixes (`repository`, `sourceId`,
    * `commit`, `committedAt`), and why none could be read. The `divisions` key lists the divisions the
    * group's glossary joins and is not read here.
    * @param {string} dir       The fetched clone.
    * @param {string} revision  The commit it is pinned to.
    * @returns {{division: {repository: string, commit: string}|null, warning: string|null}} The
    *   division, or null when there is none. warning is null when the group names none (it has no
    *   configuration file, or one with no divisionEvidence section), and otherwise says why a
    *   configuration that cannot be read, or a section that cannot be used, gave no division.
    */
   export function readGroupDivision(dir, revision) {
     const at = `${GROUP_CONFIG} at ${revision.slice(0, 7)}`;
     const none = (why) => ({ division: null, warning: `${why}, so the record names no division. Correct the group's configuration and run import-record again to record it.` });
     let text;
     try {
       text = git(["show", `${revision}:${GROUP_CONFIG}`], { cwd: dir });
     } catch {
       return { division: null, warning: null };
     }
     let config;
     try {
       config = JSON.parse(text);
     } catch (error) {
       return none(`${at} is not valid JSON (${error.message})`);
     }
     if (config === null || typeof config !== "object" || Array.isArray(config)) return none(`${at} is not a JSON object`);
     if (!Object.hasOwn(config, "divisionEvidence")) return { division: null, warning: null };
     const pin = config.divisionEvidence;
     if (pin === null || typeof pin !== "object" || Array.isArray(pin)) return none(`its divisionEvidence section in ${at} is not an object`);
     const problems = [];
     if (typeof pin.repository !== "string" || pin.repository.trim() === "") problems.push("names no repository");
     if (!FULL_COMMIT.test(String(pin.commit))) problems.push(`has no full commit hash (found ${JSON.stringify(pin.commit ?? null)})`);
     if (problems.length > 0) return none(`its divisionEvidence section in ${at} ${problems.join(" and ")}`);
     return { division: { repository: pin.repository, commit: pin.commit }, warning: null };
   }

   /**
    * The division a group's own configuration names its extract as coming through (B9), as
    * readGroupDivision reads it, without the reason when there is none.
    * @param {string} dir       The fetched clone.
    * @param {string} revision  The commit it is pinned to.
    * @returns {{repository: string, commit: string}|null} The division, or null when the group's
    *   configuration is missing, unreadable, or pins no division evidence with a repository and a full
    *   commit.
    */
   export function groupDivision(dir, revision) {
     return readGroupDivision(dir, revision).division;
   }
   ```

   Edit 2. Replace:

   ```js
    * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
    * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
    */
   export function writeRecordFromFetch({ dir, cwd }) {
   ```

   With:

   ```js
    * @returns {{path: string, record: Record<string, any>, warning: string|null}} path is
    *   repository-relative; warning says why the group's configuration gave no division, as
    *   readGroupDivision reads it (B9).
    * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
    */
   export function writeRecordFromFetch({ dir, cwd }) {
   ```

   Edit 3. Replace:

   ```js
     const file = join(cwd, path);
     const record = recordFromExtract({
       repository: manifest.repository,
       revision: manifest.revision,
       extract,
       exportedOn: extractChangedOn(dir, manifest.revision),
       division: groupDivision(dir, manifest.revision),
       previous: readRecord(file),
     });
     mkdirSync(dirname(file), { recursive: true });
     writeFileSync(file, renderRecord(record));
     return { path, record };
   ```

   With:

   ```js
     const file = join(cwd, path);
     const { division, warning } = readGroupDivision(dir, manifest.revision);
     const record = recordFromExtract({
       repository: manifest.repository,
       revision: manifest.revision,
       extract,
       exportedOn: extractChangedOn(dir, manifest.revision),
       division,
       previous: readRecord(file),
     });
     mkdirSync(dirname(file), { recursive: true });
     writeFileSync(file, renderRecord(record));
     return { path, record, warning };
   ```

   Edit 4. Replace:

   ```js
    * @returns {Promise<number>} EXIT.OK with the record's path on stdout; EXIT.FAILED with why on
    *   stderr and nothing written.
   ```

   With:

   ```js
    * @returns {Promise<number>} EXIT.OK with the record's path on stdout, and a warning on stderr when
    *   the group's configuration gave no division it could use (B9); EXIT.FAILED with why on stderr
    *   and nothing written.
   ```

   Edit 5. Replace:

   ```js
         const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
         const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
         const through = record.division === undefined ? "" : `, through ${record.division.repository} at ${record.division.commit.slice(0, 7)}`;
         io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}${through}\n`);
         return EXIT.OK;
   ```

   With:

   ```js
         const { path, record, warning } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
         const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
         const through = record.division === undefined ? "" : `, through ${record.division.repository} at ${record.division.commit.slice(0, 7)}`;
         io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}${through}\n`);
         if (warning !== null) io.stderr(`warning: ${record.repository}: ${warning}\n`);
         return EXIT.OK;
   ```

- [ ] **Step 4: Run the tests and see them pass**

   Run `node --test scripts/catalog/import-record-division-warning.test.mjs scripts/catalog/import-record-division.test.mjs scripts/catalog/import-record.test.mjs`, expecting `# pass 11`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): warn when a group's division evidence cannot be used"
   git push
   ```

## Build handoff

When Task 19 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then tick each criterion in the [Dev] Build section of feature #60 with `node scripts/feature.mjs tick --feature 60 --phase dev-build --text "<the criterion's text>"`, and post the handoff to the user phase:

```bash
cat > .git/handoff.md <<'END'
Build complete: increments 01-06, B1-B23. Next: feature-user writes the runbook, user guide and acceptance and opens the build pull request.
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop.
