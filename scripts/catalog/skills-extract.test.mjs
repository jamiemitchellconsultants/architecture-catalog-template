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

test("B19, B20, B21: a superseded or missing fact is shown and offered, never changed unprompted", () => {
  assert.match(TEXT, /For a fact citation it reports superseded, show the cause, the reason and each replacement, and offer to cite the replacements with import-cite, or, when nothing replaces it, to remove the citation or keep it at its revision\./);
  assert.match(TEXT, /For a fact it cannot find, tell the maintainer\. Change nothing they have not chosen\./);
});

test("B18: a fact citation reported unchanged keeps its revision and commit", () => {
  assert.match(TEXT, /A fact citation it reports unchanged keeps its revision and commit\./);
  assert.match(TEXT, /Update the `revision` of each citation of this repository that is not a fact citation to the revision `import-fetch` pinned\./);
});
