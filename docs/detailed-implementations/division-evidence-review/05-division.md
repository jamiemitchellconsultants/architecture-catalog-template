# 05 — Evidence through a division (Tasks 12–13)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B9, and respects Q1 and Q2. It depends on increments 01 and 02, and on the shape confluence-ontology-import#112 gives the division section of a group's configuration. When it is done, a record names the division its extract came through, and every nudge warning for that group names it. Before starting, check that #112's architecture phase has merged and still records the division as `division: {repository, commit}` in `confluence-import.json`; if it fixed another shape, stop and ask for this increment to be amended.

### Task 12: Record the division a group's extract came through

import-record reads the group's own configuration, `confluence-import.json` at the fetched revision, and when it names a division with a repository and a full commit, writes them into the `ExtractRecord` as `division` and says so in its output (B9). A group with no configuration, no division, a division without a full commit, or a configuration that is not JSON records none. The shape read, `division: {repository, commit}`, is the provisional one from confluence-ontology-import#112's behaviours (B11 there: the group config records the division's repository, commit, commit date and source id). If #112's architecture fixes a different key or shape, amend this task before executing it.

**Files:**

- Test: `scripts/catalog/import-record-division.test.mjs`
- Modify: `scripts/catalog/commands/import-record.mjs`

**Interfaces:**

Consumes: From Task 3: `groupDivision`'s place in `writeRecordFromFetch`, and `renderRecord`, which already writes a division. From Task 2: `FULL_COMMIT`.

Produces (keep every doc comment in the implementation):

`scripts/catalog/commands/import-record.mjs`:

```js
/** The group configuration file a GroupRepository keeps at its root, as confluence-ontology-import writes it. */
export const GROUP_CONFIG = "confluence-import.json";

/**
 * The division a group's own configuration names its extract as coming through (B9): the
 * repository and full commit of the DivisionOntology export it was written from. The format is
 * confluence-ontology-import#112's provisional division section, `division: {repository, commit}`.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {{repository: string, commit: string}|null} The division, or null when the group's
 *   configuration is missing, unreadable, or names no division with a repository and full commit.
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

test("B9: a group whose configuration names its division records the division's repository and commit", async () => {
  const result = await recordWith({ sourceKind: "division", division: { repository: DIVISION, commit: DIVISION_COMMIT, source: "fare-engine" } });
  assert.equal(result.code, EXIT.OK);
  assert.match(result.text, new RegExp(`\\ndivision:\\n  repository: "${DIVISION}"\\n  commit: "${DIVISION_COMMIT}"\\nfacts:`));
  assert.match(result.stdout, new RegExp(`, through ${DIVISION} at a1b2c3d\\n$`));
  const head = loadCatalog(workingTreeSource(result.catalogRoot));
  assert.deepEqual(validateCatalog({ head, base: null, changes: [] }).errors, []);
});

test("B9: a group that names no division, or none with a full commit, records none", async () => {
  for (const config of [null, { sourceKind: "repository" }, { division: { repository: DIVISION, commit: "main" } }, "{ not json"]) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.doesNotMatch(result.stdout, /through/);
  }
});

test("B9: groupDivision reads the configuration at the pinned revision, not the working tree", async () => {
  const result = await recordWith({ division: { repository: DIVISION, commit: DIVISION_COMMIT } });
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
   import { FACT_ID, recordFromExtract, recordKey, renderRecord, factNumber } from "../evidence.mjs";
   import { git } from "../git.mjs";
   import { readManifest } from "../import-fetch.mjs";
   import { recordPath } from "../paths.mjs";
   ```

   With:

   ```js
   import { parse as parseYaml } from "yaml";
   import { EXIT, parseOptions, UsageError } from "../cli.mjs";
   import { EXTRACT_DIR, readExtract } from "../extract.mjs";
   import { FACT_ID, FULL_COMMIT, recordFromExtract, recordKey, renderRecord, factNumber } from "../evidence.mjs";
   import { git } from "../git.mjs";
   import { readManifest } from "../import-fetch.mjs";
   import { recordPath } from "../paths.mjs";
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
    * repository and full commit of the DivisionOntology export it was written from. The format is
    * confluence-ontology-import#112's provisional division section, `division: {repository, commit}`.
    * @param {string} dir       The fetched clone.
    * @param {string} revision  The commit it is pinned to.
    * @returns {{repository: string, commit: string}|null} The division, or null when the group's
    *   configuration is missing, unreadable, or names no division with a repository and full commit.
    */
   export function groupDivision(dir, revision) {
     let config;
     try {
       config = JSON.parse(git(["show", `${revision}:${GROUP_CONFIG}`], { cwd: dir }));
     } catch {
       return null;
     }
     const division = config?.division;
     if (division === null || typeof division !== "object") return null;
     if (typeof division.repository !== "string" || division.repository.trim() === "" || !FULL_COMMIT.test(String(division.commit))) return null;
     return { repository: division.repository, commit: division.commit };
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

### Task 13: Name the division in nudge warnings

Every nudge warning for a group whose `ExtractRecord` names a division names the group as "<group> (via <division> at <short commit>)", so a maintainer knows the evidence came through the division and from which commit (B9). A group with no division is named as before.

**Files:**

- Test: `scripts/catalog/rules/evidence-review-division.test.mjs`
- Modify: `scripts/catalog/evidence.mjs`
- Modify: `scripts/catalog/rules/evidence-review.mjs`

**Interfaces:**

Consumes: From Tasks 5 and 12: the nudge messages and the record's `division`.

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
import { groupName, readableRecords } from "../evidence.mjs";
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
  assert.equal(groupName(readableRecords(catalogWith(undefined))[0]), GROUP);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/rules/evidence-review-division.test.mjs`. Expected: the file fails to load, because `groupName` is not exported yet (`# fail 1`).

- [ ] **Step 3: Change `evidence.mjs`** **Edit** `scripts/catalog/evidence.mjs`.

   Edit 1. Replace:

   ```js
     ].join("\n");
   }

   /** How many days after the extract last changed a record counts as old (B5). */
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

   /** How many days after the extract last changed a record counts as old (B5). */
   export const OLD_AFTER_DAYS = 90;
   ```

- [ ] **Step 4: Change `evidence-review.mjs`** **Edit** `scripts/catalog/rules/evidence-review.mjs`.

   Edit 1. Replace:

   ```js
   // their record shows superseded, and about extracts that last changed more than OLD_AFTER_DAYS ago.
   // Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
   // blocks. It reports at most one finding per group for each of the first and last, and one per
   // entry and fact for the second, whatever the number of facts (Q3).

   import { finding } from "../findings.mjs";
   import { AWAITING_LISTED, evidenceSummary, OLD_AFTER_DAYS } from "../evidence.mjs";

   const RULE = "evidence-review";
   ```

   With:

   ```js
   // their record shows superseded, and about extracts that last changed more than OLD_AFTER_DAYS ago.
   // Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
   // blocks. It reports at most one finding per group for each of the first and last, and one per
   // entry and fact for the second, whatever the number of facts (Q3). A group whose record names the
   // division its extract came through is named with that division and its commit (B9).

   import { finding } from "../findings.mjs";
   import { AWAITING_LISTED, evidenceSummary, groupName, OLD_AFTER_DAYS } from "../evidence.mjs";

   const RULE = "evidence-review";
   ```


   Edit 2. Replace:

   ```js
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
   ```

   With:

   ```js
     const out = [];
     for (const { record, facts } of awaiting) {
       const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
       out.push(finding(RULE, record.path, "facts", `${count} of ${groupName(record)} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none`, "warning"));
     }
     for (const { entry, fact, record, cause, replacedBy } of superseded) {
       const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
       out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${groupName(record)}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
     }
     for (const { record, days } of old) {
       out.push(finding(RULE, record.path, "exportedOn", `the extract of ${groupName(record)} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again`, "warning"));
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

## Build handoff

When Task 13 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then tick each criterion in the [Dev] Build section of feature #60 with `node scripts/feature.mjs tick --feature 60 --phase dev-build --text "<the criterion's text>"`, and post the handoff to the user phase:

```bash
cat > .git/handoff.md <<'END'
Build complete: increments 01-05, B1-B21, on the build branch. Next: feature-user writes the runbook, user guide and acceptance and opens the build pull request.
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop.
