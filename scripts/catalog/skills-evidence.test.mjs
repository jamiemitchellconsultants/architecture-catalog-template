import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The catalog-import skill, as every agent folder holds it; skills.test.mjs checks the copies agree. */
const TEXT = readFileSync(`${ROOT}.claude/skills/catalog-import/SKILL.md`, "utf8");

test("B1, B23: after fetching a code extract the skill writes the group's ExtractRecord with import-record, and a maintainer may edit it by hand", () => {
  assert.match(TEXT, /If it reports a code extract, run `node scripts\/catalog\.mjs import-record --fetched <the fetched folder>`\./);
  assert.match(TEXT, /the maintainer may also write or correct one by hand, and validation warns about anything in it the toolkit cannot use\./);
  assert.doesNotMatch(TEXT, /Never edit a file in `catalog\/evidence\/`/);
});

test("B7: facts the maintainer rejects are recorded as FactReviews, several or all awaiting at once, a reason optional, never on their behalf", () => {
  assert.match(TEXT, /run `node scripts\/catalog\.mjs import-record --repository <repository as import-fetch printed it> --review <the fact ids, separated by commas>`, or `--review awaiting` for every fact that awaits review, adding `--reason "<their words>"` when they give a reason\./);
  assert.match(TEXT, /Record a review only when the maintainer asks for it; never record one on their behalf\./);
});

test("B19: no count of repositories and no nudge state is shown when asking for a strength", () => {
  assert.match(TEXT, /Never tell the maintainer how many source repositories cite something, which facts await review or how old an extract is when you ask for a strength/);
  assert.doesNotMatch(TEXT, /citedBySourceRepositories/);
});

test("B1, B2: a refreshed record with no draft can still be proposed alone, propose can leave it as it is, and an abandoned import restores it", () => {
  assert.match(TEXT, /add `--no-record` if the maintainer wants that record left as it is\./);
  assert.match(TEXT, /offer to propose the record alone: run `node scripts\/catalog\.mjs propose --branch catalog\/record-<short name> --route RepositoryImport/);
  assert.match(TEXT, /the group's `ExtractRecord` included\./);
});
