import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDocument } from "./markdown.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The folders every agent skill is kept in, one copy in each (C11, C12). */
const FOLDERS = [".claude/skills", ".agents/skills", ".kiro/skills"];

/**
 * @param {string} name  The skill's folder name.
 * @returns {string[]} The text of each copy of its SKILL.md, in FOLDERS order.
 */
function copies(name) {
  return FOLDERS.map((folder) => readFileSync(`${ROOT}${folder}/${name}/SKILL.md`, "utf8"));
}

/** Each agent skill and the component it is. */
const SKILLS = Object.freeze({ "catalog-author": "C11", "catalog-import": "C12" });

for (const [name, component] of Object.entries(SKILLS)) {
  test(`${component}: the ${name} skill is the same in all three skill folders`, () => {
    const [first, ...others] = copies(name);
    for (const other of others) assert.equal(other, first);
  });

  test(`${component}: the ${name} skill names itself and says when to use it`, () => {
    const { frontmatter, error } = parseDocument(copies(name)[0]);
    assert.equal(error, null);
    assert.equal(frontmatter.name, name);
    assert.match(frontmatter.description, /^Use when /);
  });
}

test("B28: the skill structures the description and asks for the strength and the GuidanceDomain rather than inventing them", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /node scripts\/catalog\.mjs new --kind/);
  assert.match(text, /propose "Agent considerations"/);
  assert.match(text, /confirm or change/);
});

test("B29: the skill cites what it drew on and checks every address with check-urls", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /`SourceCitation` with `title` and `url`/);
  assert.match(text, /node scripts\/catalog\.mjs check-urls --entry/);
});

test("B30: the skill finds what the catalog holds with similar, links it by id and lists the rest as candidate future entries", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /candidate future entries/);
  assert.match(text, /alternative to an existing `Discouraged` or `Prohibited` entry/);
});

test("B32: the skill names a likely duplicate and offers a change to that entry that keeps its id", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /marks an entry at or above the duplicate threshold as a likely duplicate/);
  assert.match(text, /If `similar` marks a likely duplicate, or an entry already describes the same thing, name that entry and offer to draft a change to it instead of a new entry\./);
  assert.match(text, /If the maintainer chooses the change, the draft changes that entry and keeps its id: edit its file, do not run `new`/);
});

test("B27: the skill brings the generated text into step and validates against the approved catalog before showing the draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Run `node scripts\/catalog\.mjs build` to bring the generated text into step, then `node scripts\/catalog\.mjs validate --base origin\/main`/);
});

test("B31: the skill proposes only on acceptance, through propose, and never pushes an abandoned draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/add-<id> --route StructuredAuthoring/);
  assert.match(text, /When they abandon the draft, push nothing\./);
  assert.match(text, /Never push anything for an abandoned draft\./);
});

test("B52: the import fetches with import-fetch, reads only that folder, follows no link out and never contacts Confluence", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-fetch --repository <repository>/);
  assert.match(text, /Read only the folder `import-fetch` names, and only the paths it lists\. Follow no link out of it/);
  assert.match(text, /Never contact Confluence, and never ask for a Confluence credential\./);
  assert.match(text, /say in their own words what to take/);
  assert.match(text, /Ask the maintainer to confirm or change the split/);
});

test("B52: the import asks for what the repository does not give and cites the repository, path and revision", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned/);
  assert.match(text, /add them as `confluencePageId` and `confluenceVersion`\. Do not open that page\./);
});

test("B53: a repository, revision or set of paths that cannot be used is reported and the import stops; missing paths are reported and the rest used", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /tell the maintainer which it is and why, and stop\. Draft nothing and push nothing\./);
  assert.match(text, /tell the maintainer each one, and carry on with the others/);
  assert.match(text, /If you find no architecture or tooling information there, tell the maintainer so/);
});

test("B54: the import refers to what the catalog holds by id, lists what the repository adds and offers it as a further source", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry/);
  assert.match(text, /Draft a change to that entry only if the maintainer accepts the offer or asks for a change/);
});

test("B55, B56: a re-import compares with import-compare, drafts nothing for unchanged content and overwrites nothing unchosen", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-compare --entry <id> --dir <the fetched folder>/);
  assert.match(text, /Draft nothing for that entry and open no pull request for it, even though the revision has changed\./);
  assert.match(text, /beside the entry's current text, which may hold hand edits/);
  assert.match(text, /Change only what they choose and overwrite nothing else\./);
});

test("B57: the import asks for the owner team's confirmation in the maintainer's words and proposes with it", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /once merged, anyone with read access to the catalog's repository can read these entries/);
  assert.match(text, /Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers\./);
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>\/\.git\/owner-team-confirmation\.txt/);
});

test("B58: the import makes no claim that depends on content it cannot read, and lists that content against each draft and in the pull request", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read/);
  assert.match(text, /Write the lists to `<the fetched folder>\/\.git\/unreadable\.json` as one object: its keys are the drafts' entry ids/);
  assert.match(text, /Show the maintainer each draft in full, with its citations and the content it could not read/);
  assert.match(text, /--unreadable-file <the fetched folder>\/\.git\/unreadable\.json/);
});

test("B31, Q5: the import discards the fetched folder, and pushes nothing for an abandoned draft", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /node scripts\/catalog\.mjs import-fetch --discard <the fetched folder>/);
  assert.match(text, /Never push anything for an abandoned draft\./);
  assert.match(text, /Never put a credential, token, password or internal host name in a draft/);
});

test("B25: the authoring skill offers Required, and sets it only for a stated mandate, quoted in the pull request", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /`Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`/);
  assert.match(text, /Propose `Required` only when the maintainer, or a source you cite, states that the choice is mandatory/);
  assert.match(text, /--mandate-file/);
  assert.match(text, /For a `Required`, `Preferred` or `Permitted` entry, write "Description"/);
});

test("B25: the import skill sets Required only for a stated mandate, quoted in the pull request", () => {
  const text = copies("catalog-import")[0];
  assert.match(text, /Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory/);
  assert.match(text, /--mandate-file/);
  assert.match(text, /For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations"/);
});
