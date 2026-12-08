import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { buildNotice, NOTICE_MARKER } from "./notice.mjs";
import { recordsConfirmation, renderDescription } from "./pr-description.mjs";
import { captureIo, catalogFrom, entryMarkdown, fakeRunner, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const REPOSITORY = { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f" };
const EXTERNAL = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };
const ENTRY = { id: "bulkhead", title: "Bulkhead", path: "catalog/patterns/bulkhead.md", change: "added" };
const CONFIRMED = "The payments architecture team allows publication of this material to everyone who can read the catalog.";

/**
 * @param {Record<string, unknown>} [changes]  Frontmatter to change.
 * @returns {string} A valid Permitted bulkhead drawn from the payments repository.
 */
function bulkhead(changes = {}) {
  return entryMarkdown(
    { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"], sources: [REPOSITORY], ...changes },
    POSITIVE_SECTIONS,
  );
}

test("B57: a description citing a group repository states who will read the entries and records the maintainer's confirmation", () => {
  const text = renderDescription({ route: "RepositoryImport", entries: [ENTRY], citations: [REPOSITORY], fingerprint: "0123456789ab", confirmation: CONFIRMED });
  assert.ok(
    text.endsWith(
      [
        "## Sources",
        "",
        "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
        "",
        "## Publication of group repository material",
        "",
        "Once merged, anyone with read access to the catalog's repository can read these entries.",
        "",
        `Owner team confirmation: ${CONFIRMED}`,
        "",
        "---",
        "",
        "AI-Fingerprint: sha256:0123456789ab",
        "",
      ].join("\n"),
    ),
  );
});

test("B57: without a confirmation the description says it is not recorded, and with only external references there is no publication section", () => {
  const unconfirmed = renderDescription({ route: "RepositoryImport", entries: [ENTRY], citations: [EXTERNAL, REPOSITORY], fingerprint: null });
  assert.match(unconfirmed, /\nOwner team confirmation: not recorded\n$/);
  const external = renderDescription({ route: "StructuredAuthoring", entries: [ENTRY], citations: [EXTERNAL], fingerprint: null, confirmation: CONFIRMED });
  assert.doesNotMatch(external, /Publication|Owner team confirmation/);
});

test("B57: a description records the confirmation only on a line that starts with the label and gives one", () => {
  assert.equal(recordsConfirmation(`## Change\r\n\r\nOwner team confirmation: ${CONFIRMED}\r\n`), true);
  assert.equal(recordsConfirmation("Owner team confirmation: not recorded\n"), false);
  assert.equal(recordsConfirmation("Owner team confirmation:   \n"), false);
  assert.equal(recordsConfirmation("The owner team confirmation: yes\n"), false);
  assert.equal(recordsConfirmation(null), false);
});

/**
 * A maintainer's clone with main pushed to a bare origin and its generated text in step.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin>>}
 */
async function catalogClone() {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  return repo;
}

test("B57: propose --confirmation-file records the maintainer's own words in the pull request", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const confirmation = join(tempDir(), "confirmation.txt");
  writeFileSync(confirmation, "The payments architecture team allows publication\nof this material to everyone who can read the catalog.\n");
  const pulls = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/pulls": (args, options) => {
      pulls.push(JSON.parse(options.input));
      return { number: 8, html_url: "https://github.com/example-org/architecture-catalog/pull/8" };
    },
  });
  const c = captureIo({ cwd: repo.root, runner });
  const code = await main(["propose", "--branch", "catalog/add-bulkhead", "--route", "RepositoryImport", "--confirmation-file", confirmation], c.io);
  assert.equal(code, EXIT.OK, c.stderr());
  assert.match(pulls[0].body, /^## Change\n\nContribution route: RepositoryImport\n/);
  assert.match(pulls[0].body, new RegExp(`\\n## Publication of group repository material\\n\\nOnce merged, anyone with read access to the catalog's repository can read these entries\\.\\n\\nOwner team confirmation: ${CONFIRMED.replace(/\./g, "\\.")}\\n\\n---\\n`));
});

test("B57: propose refuses an empty confirmation file before changing anything", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const empty = join(tempDir(), "confirmation.txt");
  writeFileSync(empty, "\n  \n");
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["propose", "--branch", "catalog/add-bulkhead", "--confirmation-file", empty], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /the confirmation file .* is empty; write the maintainer's confirmation in it/);
  assert.equal(repo.run("branch", "--show-current"), "main");
});

/**
 * @param {Record<string, string|null>} files  Changes to the minimal catalog.
 * @param {import("./types.mjs").Change[]} changes
 * @param {string|null} body
 * @returns {string|null} The notice.
 */
function noticeFor(files, changes, body) {
  return buildNotice({ head: catalogFrom({ ...minimalCatalogFiles(), ...files }), changes, body });
}

const ADDED = [{ status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null }];

test("B57: the reviewer sees the statement and that the description records the confirmation", () => {
  const notice = noticeFor({ "catalog/patterns/bulkhead.md": bulkhead() }, ADDED, `## Change\n\nOwner team confirmation: ${CONFIRMED}\n`);
  assert.equal(
    notice,
    [
      NOTICE_MARKER,
      "**Reviewer instructions for positive entries.** This pull request adds or changes a Required, Preferred or Permitted entry:",
      "",
      "- Bulkhead (bulkhead), strength: Permitted",
      "",
      "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
      "",
      "**Publication of group repository material.** This pull request adds or changes entries drawn from a group repository, whose owner team controls who can read it:",
      "",
      "- Bulkhead (bulkhead), from example-org/payments-knowledge",
      "",
      'Once merged, anyone with read access to the catalog\'s repository can read these entries. The description records the maintainer\'s confirmation that each repository\'s owner team allows this, on its "Owner team confirmation" line.',
      "",
    ].join("\n"),
  );
});

test("B57: a missing confirmation is shown to the reviewer, not blocked, for negative entries too", () => {
  const negative = bulkhead({ strength: "Discouraged" }).replace(/## Description[\s\S]*$/, "## Reason\n\nSuperseded by the service mesh's own isolation.\n");
  for (const body of [null, "Owner team confirmation: not recorded\n"]) {
    const notice = noticeFor({ "catalog/patterns/bulkhead.md": negative }, ADDED, body);
    assert.match(notice, /^<!-- catalog-reviewer-notice -->\n\*\*Publication of group repository material\.\*\*/);
    assert.match(notice, /The description does not record the maintainer's confirmation that each repository's owner team allows this\. Decide whether to approve without it\.\n$/);
  }
  assert.equal(noticeFor({}, [{ status: "D", path: "catalog/patterns/bulkhead.md", oldPath: null }], null), null);
});

test("B57: notice --body-file reads the description it judges", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const bodyFile = join(tempDir(), "body.md");
  writeFileSync(bodyFile, `Owner team confirmation: ${CONFIRMED}\n`);
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["notice", "--base", repo.first, "--print", "--body-file", bodyFile], c.io), EXIT.OK);
  assert.match(c.stdout(), /The description records the maintainer's confirmation/);
  const d = captureIo({ cwd: repo.root });
  await main(["notice", "--base", repo.first, "--print"], d.io);
  assert.match(d.stdout(), /The description does not record the maintainer's confirmation/);
});
