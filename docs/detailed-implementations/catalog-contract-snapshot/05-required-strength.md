# 05 — The Required strength (Tasks 19–22)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B17, B21, B22, B23 and B24, and respects Q5. It depends on increment 1
(the schema and the format document already accept `Required`) and on increment 4. When it is done
and merged, `Required` is a `GuidanceStrength` for house mandates: validation accepts it and treats
it as positive, the reviewer notice and the templates name it, the `SemanticIndex` carries it at
format 1.1.0, the `CatalogSnapshot` carries it as `required`, and the reference search ranks it
first among equally relevant results, filters by it and shows it.

The positive set is kept in one place, the model's `POSITIVE_STRENGTHS`, which the validator, the
reviewer notice and the tests all read, so `Required` cannot be missed in one of them (C2). For Q5,
the existing tests that read a 1.0.0 index or quote the old strength list are updated only where
they quote the list itself; their behaviour is unchanged.

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 19: The model and the validator accept Required

**Files:**
- Modify: `scripts/catalog/model.mjs`
- Modify: `scripts/catalog/rules/required-content.mjs`
- Modify: `scripts/catalog/rules/controlled-values.test.mjs`
- Modify: `scripts/catalog/commands/validate.test.mjs`
- Modify: `scripts/catalog/pull-request.test.mjs`
- Modify: `scripts/acceptance/outcome1-compliance.acceptance.mjs`
- Modify: `scripts/acceptance/quality.acceptance.mjs`
- Modify: `scripts/acceptance/deployed.acceptance.mjs`
- Test: `scripts/catalog/rules/required-strength.test.mjs`

**Interfaces:**

Produces, in `scripts/catalog/model.mjs`:

```js
/** Every GuidanceStrength value, strongest first. */
export const STRENGTHS = Object.freeze(["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]);
/** The positive strengths: an entry with one needs a description and agent considerations (U7). */
export const POSITIVE_STRENGTHS = Object.freeze(["Required", "Preferred", "Permitted"]);
/** The negative strengths: an entry with one needs a reason. */
export const NEGATIVE_STRENGTHS = Object.freeze(["Discouraged", "Prohibited"]);

/**
 * Lists strengths in words.
 * @param {readonly string[]} strengths
 * @returns {string} For example "Required, Preferred or Permitted"; the one value alone; "" for none.
 */
export function strengthList(strengths) {}

/** @returns {boolean} Whether the strength is one of POSITIVE_STRENGTHS. */
export function isPositive(strength) {}
/** @returns {boolean} Whether the strength is one of NEGATIVE_STRENGTHS. */
export function isNegative(strength) {}
```

The required-content messages become "a Required, Preferred or Permitted entry needs …", built
with `strengthList(POSITIVE_STRENGTHS)`. The controlled-values message reads
`expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "<value>"` with no
change to its code, because it joins `STRENGTHS`.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/rules/required-strength.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { isNegative, isPositive, NEGATIVE_STRENGTHS, POSITIVE_STRENGTHS, STRENGTHS, strengthList } from "../model.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";

const PATH = "catalog/technologies/entra-id.md";

/**
 * @param {string} strength
 * @param {Record<string, string>} [sections]
 * @returns {import("../types.mjs").Finding[]} The errors for one entry of that strength.
 */
function errorsFor(strength, sections = POSITIVE_SECTIONS) {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "entra-id", kind: "TechnologyChoice", title: "Entra ID", strength, domains: ["integration"] }, sections),
  });
  return validateCatalog({ head }).errors.filter((f) => f.file === PATH);
}

test("B21: validation accepts Required", () => {
  assert.deepEqual(errorsFor("Required"), []);
});

test("B21: a strength off the scale fails with the whole scale", () => {
  const [error] = errorsFor("Mandatory");
  assert.equal(error.item, "strength");
  assert.equal(error.message, 'expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Mandatory"');
});

test("B22, U7: a Required entry is positive, so it needs a description and agent considerations", () => {
  const errors = errorsFor("Required", { Reason: "Mandated." });
  assert.deepEqual(errors.map((e) => e.item).sort(), ["Agent considerations", "Description"]);
  for (const error of errors) assert.match(error.message, /^a Required, Preferred or Permitted entry needs /);
});

test("C2: the positive set is kept in one place, and Required is the strongest", () => {
  assert.deepEqual([...STRENGTHS], ["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]);
  assert.deepEqual([...POSITIVE_STRENGTHS], ["Required", "Preferred", "Permitted"]);
  assert.deepEqual([...NEGATIVE_STRENGTHS], ["Discouraged", "Prohibited"]);
  assert.ok(isPositive("Required") && !isNegative("Required"));
  assert.ok(!isPositive("Mandatory") && !isNegative("Mandatory"));
});

test("strengthList puts the strengths in words", () => {
  assert.equal(strengthList(POSITIVE_STRENGTHS), "Required, Preferred or Permitted");
  assert.equal(strengthList(NEGATIVE_STRENGTHS), "Discouraged or Prohibited");
  assert.equal(strengthList(["Required"]), "Required");
  assert.equal(strengthList([]), "");
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/rules/required-strength.test.mjs`
Expected: FAIL: `POSITIVE_STRENGTHS` is not exported and `Required` is refused.

- [ ] **Step 3: Change the model**

In `scripts/catalog/model.mjs`, replace
```js
/** Every GuidanceStrength value, strongest recommendation first. */
export const STRENGTHS = Object.freeze(["Preferred", "Permitted", "Discouraged", "Prohibited"]);
```
with
```js
/** Every GuidanceStrength value, strongest first. Required marks a house mandate. */
export const STRENGTHS = Object.freeze(["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]);

/** The positive strengths: an entry with one needs a description and agent considerations (U7). */
export const POSITIVE_STRENGTHS = Object.freeze(["Required", "Preferred", "Permitted"]);

/** The negative strengths: an entry with one needs a reason. */
export const NEGATIVE_STRENGTHS = Object.freeze(["Discouraged", "Prohibited"]);

/**
 * Lists strengths in words.
 * @param {readonly string[]} strengths
 * @returns {string} For example "Required, Preferred or Permitted"; the one value alone; "" for none.
 */
export function strengthList(strengths) {
  if (strengths.length <= 1) return strengths.join("");
  return `${strengths.slice(0, -1).join(", ")} or ${strengths[strengths.length - 1]}`;
}
```

and replace
```js
/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is Preferred or Permitted.
 */
export function isPositive(strength) {
  return strength === "Preferred" || strength === "Permitted";
}

/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is Discouraged or Prohibited.
 */
export function isNegative(strength) {
  return strength === "Discouraged" || strength === "Prohibited";
}
```
with
```js
/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is one of POSITIVE_STRENGTHS.
 */
export function isPositive(strength) {
  return POSITIVE_STRENGTHS.includes(/** @type {string} */ (strength));
}

/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is one of NEGATIVE_STRENGTHS.
 */
export function isNegative(strength) {
  return NEGATIVE_STRENGTHS.includes(/** @type {string} */ (strength));
}
```

- [ ] **Step 4: Name the positive set in the required-content messages**

In `scripts/catalog/rules/required-content.mjs`:

Replace
```js
import { isNegative, isPositive, readableEntries, STRENGTHS } from "../model.mjs";
```
with
```js
import { isNegative, isPositive, NEGATIVE_STRENGTHS, POSITIVE_STRENGTHS, readableEntries, STRENGTHS, strengthList } from "../model.mjs";

const POSITIVE = strengthList(POSITIVE_STRENGTHS);
const NEGATIVE = strengthList(NEGATIVE_STRENGTHS);
```

Replace
```js
        add("Reason", "a Discouraged or Prohibited entry needs a Reason section with a short reason");
```
with
```js
        add("Reason", `a ${NEGATIVE} entry needs a Reason section with a short reason`);
```

Replace
```js
          add("Description", "a Preferred or Permitted entry needs a Description section for the developer");
```
with
```js
          add("Description", `a ${POSITIVE} entry needs a Description section for the developer`);
```

Replace
```js
            "a Preferred or Permitted entry needs an Agent considerations section listing at least one element, as a bullet, that an agentic tool working on a developer's behalf can consume",
```
with
```js
            `a ${POSITIVE} entry needs an Agent considerations section listing at least one element, as a bullet, that an agentic tool working on a developer's behalf can consume`,
```

- [ ] **Step 5: Update the tests that quote the old list**

In `scripts/catalog/rules/controlled-values.test.mjs`, replace
```js
  assert.match(error.message, /one of Preferred, Permitted, Discouraged, Prohibited/);
```
with
```js
  assert.match(error.message, /one of Required, Preferred, Permitted, Discouraged, Prohibited/);
```

In `scripts/catalog/pull-request.test.mjs`, replace
```js
import { loadCatalog, STRENGTHS } from "./model.mjs";
```
with
```js
import { isPositive, loadCatalog, STRENGTHS } from "./model.mjs";
```
and replace
```js
    const sections = strength === "Preferred" || strength === "Permitted" ? { ...POSITIVE_SECTIONS } : { Reason: "Kept for reference." };
```
with
```js
    const sections = isPositive(strength) ? { ...POSITIVE_SECTIONS } : { Reason: "Kept for reference." };
```

In `scripts/acceptance/outcome1-compliance.acceptance.mjs`, replace
```js
  assert.match(noConsiderations.out, /aws-batch\.md {2}Agent considerations: a Preferred or Permitted entry needs an Agent considerations section listing at least one element/);
```
with
```js
  assert.match(noConsiderations.out, /aws-batch\.md {2}Agent considerations: a Required, Preferred or Permitted entry needs an Agent considerations section listing at least one element/);
```
and replace
```js
  assert.match(out, /aws-batch\.md {2}strength: expected one of Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
```
with
```js
  assert.match(out, /aws-batch\.md {2}strength: expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
```

In `scripts/acceptance/quality.acceptance.mjs` and `scripts/acceptance/deployed.acceptance.mjs`,
replace every `(Preferred|Permitted|Discouraged|Prohibited)` with
`(Required|Preferred|Permitted|Discouraged|Prohibited)`. There are three: two in
`quality.acceptance.mjs`, one in `deployed.acceptance.mjs`.

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/rules/required-strength.test.mjs scripts/catalog/rules/controlled-values.test.mjs scripts/catalog/rules/required-content.test.mjs scripts/catalog/pull-request.test.mjs`
Expected: PASS.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass. `search-filters.test.mjs` quotes the strength list in a usage error; if it
fails here, apply Task 22's Step 5 edit to it now.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): Required strength"
git push
```

### Task 20: Reviewer notice and templates

**Files:**
- Modify: `scripts/catalog/notice.mjs`
- Modify: `scripts/catalog/notice.test.mjs`
- Modify: `scripts/catalog/publication.test.mjs`
- Modify: `catalog/templates/pattern.md`
- Modify: `catalog/templates/technology.md`
- Modify: `scripts/catalog/templates.test.mjs`
- Modify: `scripts/acceptance/outcome4-contribution.acceptance.mjs`
- Test: `scripts/catalog/notice-required.test.mjs`

**Interfaces:**

Consumes `POSITIVE_STRENGTHS`, `strengthList` and `isPositive` (Task 19). Produces the notice
wording "adds or changes a Required, Preferred or Permitted entry" and the template wording in
Step 4.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/notice-required.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildNotice, NO_NOTICE } from "./notice.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const PATH = "catalog/technologies/entra-id.md";

test("B22: the reviewer notice covers a Required entry, as a positive entry", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "entra-id", kind: "TechnologyChoice", title: "Entra ID", strength: "Required", domains: ["integration"] }, POSITIVE_SECTIONS),
  });
  const notice = buildNotice({ head, changes: [{ status: "A", path: PATH, oldPath: null }] });
  assert.match(notice, /This pull request adds or changes a Required, Preferred or Permitted entry:\n\n- Entra ID \(entra-id\), strength: Required\n/);
});

test("B22: the no-notice text names Required too", () => {
  assert.match(NO_NOTICE, /no longer adds or changes a Required, Preferred or Permitted entry/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/notice-required.test.mjs`
Expected: FAIL: the notice says "a Preferred or Permitted entry".

- [ ] **Step 3: Change the notice**

In `scripts/catalog/notice.mjs`:

Replace
```js
import { isPositive } from "./model.mjs";
```
with
```js
import { isPositive, POSITIVE_STRENGTHS, strengthList } from "./model.mjs";

const POSITIVE = strengthList(POSITIVE_STRENGTHS);
```

Replace
```js
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a Preferred or Permitted entry, or an entry drawn from a group repository.\n`;
```
with
```js
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a ${POSITIVE} entry, or an entry drawn from a group repository.\n`;
```

Replace
```js
 *   each Preferred or Permitted entry added or changed, then the publication statement for each
```
with
```js
 *   each Required, Preferred or Permitted entry added or changed, then the publication statement for each
```

Replace
```js
      "**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:",
```
with
```js
      `**Reviewer instructions for positive entries.** This pull request adds or changes a ${POSITIVE} entry:`,
```

Keep the import and the `POSITIVE` constant at the top of the file, above `NO_NOTICE`, which
uses it.

In `scripts/catalog/notice.test.mjs` and in `scripts/catalog/publication.test.mjs`, replace
```js
  "**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:",
```
with
```js
  "**Reviewer instructions for positive entries.** This pull request adds or changes a Required, Preferred or Permitted entry:",
```
(In `publication.test.mjs` the line is indented by six spaces; keep its indentation.)

- [ ] **Step 4: Change the templates**

In both `catalog/templates/pattern.md` and `catalog/templates/technology.md`:

Replace
```
strength: "<Required for every entry: Preferred, Permitted, Discouraged or Prohibited>"
```
with
```
strength: "<Required for every entry: Required, Preferred, Permitted, Discouraged or Prohibited>"
```

and replace each of the two lines that start
```
> Guidance: Required for a Preferred or Permitted entry.
```
so that they start
```
> Guidance: Required for a Required, Preferred or Permitted entry.
```
leaving the rest of each line as it is.

In `scripts/catalog/templates.test.mjs`, replace
```js
const MARKS = /^(Required for every entry|Required for a Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)\b/;
```
with
```js
const MARKS = /^(Required for every entry|Required for a Required, Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)\b/;
```

In `scripts/acceptance/outcome4-contribution.acceptance.mjs`, replace
```js
    for (const line of guidance) assert.match(line, /^> Guidance: (Required for every entry|Required for a Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)/);
```
with
```js
    for (const line of guidance) assert.match(line, /^> Guidance: (Required for every entry|Required for a Required, Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)/);
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/notice-required.test.mjs scripts/catalog/notice.test.mjs scripts/catalog/publication.test.mjs scripts/catalog/templates.test.mjs`
Expected: PASS.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass. `node scripts/catalog.mjs build --check` is unaffected: templates are not
generated text.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): reviewer notice and templates know Required"
git push
```

### Task 21: Required through the index and the snapshot

**Files:**
- Test: `scripts/catalog/required-publication.test.mjs`

**Interfaces:**

Consumes the model (Task 19), the index builder at 1.1.0 (Task 3) and the snapshot builder (Task
18). Produces no code: it proves B17 and B23 end to end.

- [ ] **Step 1: Write the test**

File: scripts/catalog/required-publication.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkIndex } from "./index-builder.mjs";
import { STRENGTHS } from "./model.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { entryMarkdown, fakeIndex, POSITIVE_SECTIONS, searchCatalogFiles } from "./test-support.mjs";

/** @returns {Record<string, string>} The search catalog with one entry at each strength. */
function oneOfEach() {
  const files = searchCatalogFiles();
  for (const strength of STRENGTHS) {
    const id = `at-${strength.toLowerCase()}`;
    const sections = ["Required", "Preferred", "Permitted"].includes(strength) ? POSITIVE_SECTIONS : { Reason: "Kept for reference." };
    files[`catalog/technologies/${id}.md`] = entryMarkdown({ id, kind: "TechnologyChoice", title: `At ${strength}`, strength, domains: ["integration"] }, sections);
  }
  return files;
}

test("B23: a Required entry reaches the index as Required, at format 1.1.0, and the index matches its schema", async () => {
  const index = await fakeIndex(oneOfEach());
  assert.equal(index.formatVersion, "1.1.0");
  assert.equal(index.records.find((r) => r.key === "entry:at-required").strength, "Required");
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("B17: each strength maps one to one onto the contract's lower-case scale", async () => {
  const snapshot = buildSnapshot(await fakeIndex(oneOfEach()));
  const strengthOf = (id) => snapshot.entries.find((e) => e.id === id).strength;
  assert.equal(strengthOf("at-required"), "required");
  assert.equal(strengthOf("at-preferred"), "preferred");
  assert.equal(strengthOf("at-permitted"), "permitted");
  assert.equal(strengthOf("at-discouraged"), "discouraged");
  assert.equal(strengthOf("at-prohibited"), "prohibited");
  const contractScale = ["required", "preferred", "permitted", "discouraged", "prohibited"];
  for (const entry of snapshot.entries) assert.ok(contractScale.includes(entry.strength), entry.id);
});
```

- [ ] **Step 2: Run the test and see it pass**

Run: `node --test scripts/catalog/required-publication.test.mjs`
Expected: PASS. Tasks 3, 4 and 19 built what it checks; this test keeps it that way.

- [ ] **Step 3: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 4: Commit and push**

```
git add -A
git commit -m "test(catalog): Required through the index and the snapshot"
git push
```

### Task 22: Search knows Required

**Files:**
- Modify: `scripts/catalog/search.mjs`
- Modify: `scripts/catalog/search-filters.test.mjs`
- Test: `scripts/catalog/search-required.test.mjs`

**Interfaces:**

Consumes `STRENGTHS` (Task 19). The search ranks by `STRENGTHS.indexOf`, filters by `STRENGTHS`
and prints strengths as they are, so `Required` needs no new code there. This task proves B24 and
updates the one doc comment that lists the ranks.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/search-required.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { applyTieMargin } from "./search.mjs";
import { captureIo } from "./test-support.mjs";

const entry = (key, strength) => ({ type: "entry", key, strength });

test("B24, U8: between equally relevant results, Required is listed before Preferred", () => {
  const scored = [
    { record: entry("entry:preferred", "Preferred"), score: 0.81 },
    { record: entry("entry:required", "Required"), score: 0.8 },
  ];
  assert.deepEqual(applyTieMargin(scored, 0.02).map((s) => s.record.key), ["entry:required", "entry:preferred"]);
});

test("B24: outside the tie margin, relevance still decides", () => {
  const scored = [
    { record: entry("entry:preferred", "Preferred"), score: 0.9 },
    { record: entry("entry:required", "Required"), score: 0.8 },
  ];
  assert.deepEqual(applyTieMargin(scored, 0.02).map((s) => s.record.key), ["entry:preferred", "entry:required"]);
});

test("B24: --strength Required is accepted as a filter", async () => {
  const c = captureIo();
  const code = await main(["search", "--strength", "Required", "--index", "no-such-index.json", "sign in"], c.io);
  assert.doesNotMatch(c.stderr(), /--strength must be one of/);
  assert.equal(code, EXIT.ERROR, "it fails only because the index file does not exist");
});
```

Then add the display and filter tests to `scripts/catalog/search-filters.test.mjs`, which already
builds a fake index and runs the search on it. Append:

```js
test("B24: a search narrowed to Required returns only Required entries, shown as such, and a Required alternative is shown as (Required)", async () => {
  const files = searchCatalogFiles();
  files["catalog/technologies/entra-id.md"] = entryMarkdown(
    { id: "entra-id", kind: "TechnologyChoice", title: "Entra ID", strength: "Required", domains: ["identity-and-access"] },
    { Description: "Signs people in to live applications with the organisation's identity provider.", "Agent considerations": "- Use Entra ID for every sign-in to a live application.", "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
  );
  const root = tempDir();
  const index = await fakeIndex(files);
  writeFiles(root, { "index.json": JSON.stringify(index) });
  const narrowed = captureIo({ cwd: root });
  assert.equal(await main(["search", "--index", "index.json", "--strength", "Required", "--limit", "20", "sign in with the identity provider"], narrowed.io), EXIT.OK, narrowed.stderr());
  const titles = narrowed.stdout().match(/^\d+\. (?!Domain:).+$/gm) ?? [];
  assert.ok(titles.length > 0, narrowed.stdout());
  for (const line of titles) assert.match(line, /strength: Required$/);
  const esb = captureIo({ cwd: root });
  assert.equal(await main(["search", "--index", "index.json", "--limit", "20", "legacy enterprise service bus replaced by event streaming"], esb.io), EXIT.OK);
  assert.match(esb.stdout(), /Recorded alternatives: entra-id \(Required\)/);
});
```

At the top of `search-filters.test.mjs`, make sure these are imported: `EXIT` and `main` from
`./cli.mjs`; `captureIo`, `entryMarkdown`, `fakeIndex`, `searchCatalogFiles`, `tempDir` and
`writeFiles` from `./test-support.mjs`. Add any that are missing to the existing import lines.

- [ ] **Step 2: Run the tests**

Run: `node --test scripts/catalog/search-required.test.mjs scripts/catalog/search-filters.test.mjs`
Expected: the ranking and filter tests PASS already (Task 19 put `Required` first in
`STRENGTHS`). If the display test finds no result for the query with the fake embedder, change only
the query text to words from the entry's title and description; do not change the assertions.
`search-filters.test.mjs` also has an older test that FAILS on the usage message; Step 5 fixes it.

- [ ] **Step 3: Update the rank doc comment**

In `scripts/catalog/search.mjs`, replace
```js
 * @returns {number} Its place when scores tie: Preferred 0, Permitted 1, Discouraged 2,
 *   Prohibited 3, and a domain after every entry.
```
with
```js
 * @returns {number} Its place when scores tie: Required 0, Preferred 1, Permitted 2,
 *   Discouraged 3, Prohibited 4, and a domain after every entry (B24).
```

- [ ] **Step 4: Run the tests again**

Run: `node --test scripts/catalog/search-required.test.mjs`
Expected: PASS.

- [ ] **Step 5: Update the usage message the filter test quotes**

In `scripts/catalog/search-filters.test.mjs`, replace
```js
  assert.match(strength.stderr(), /--strength must be one of Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
```
with
```js
  assert.match(strength.stderr(), /--strength must be one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
```

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): search ranks and filters Required"
git push
```

- [ ] **Step 8: Open the increment's pull request and hand off**

Open the pull request with the Narrative sections and the AI-Fingerprint footer. When CI is green,
post the handoff on issue #54: increment 5 done (B17, B21, B22, B23, B24); next increment 6,
[06-local-parity-docs-skills.md](06-local-parity-docs-skills.md). Then stop.
