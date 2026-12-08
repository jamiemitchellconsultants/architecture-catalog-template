# 06 — Local parity, the format document and the skills (Tasks 23–26)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B9, B10 and B25, the P2 behaviours, and respects Q2. It depends on
increment 5, and it is the last increment: when it is done, the build is complete. It adds no new
component:

- A maintainer gets the same `CatalogSnapshot`, and the same check result at the same check
  commit, from `snapshot --revision`, from `snapshot --index` over a full index, and from
  `validate`, on a laptop or in the Docker service, whose npm cache now sits on the cache volume
  (B9, C15). For Q2, the check is downloaded once per check commit there, not once per run.
- The format document attached to every release names the snapshot, the contract version it
  meets, where that contract is published, and that both files name the same `CatalogRevision`
  (B10, C8).
- The pull request description can quote the statement of a mandate (C10), and the authoring and
  import skills propose `Required` only for a stated mandate and quote it there (B25, C11, C12).

Every code block that holds a whole file is introduced by a `File:` line naming its path.

### Task 23: Local parity

**Files:**
- Modify: Dockerfile (at the repository root)
- Modify: `scripts/catalog/docker.test.mjs`
- Test: `scripts/catalog/snapshot-parity.test.mjs`

**Interfaces:**

Consumes the `snapshot` subcommand (Task 5), `validate`'s contract check (Task 11) and
`buildIndex` with the fake embedder. Produces the image setting `npm_config_cache=/cache/npm`.

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/snapshot-parity.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { buildIndex } from "./index-builder.mjs";
import { loadCatalog } from "./model.mjs";
import { gitSource } from "./sources.mjs";
import { captureIo, FAKE_CHECK_COMMIT, fakeContract, gitRepoWith, searchCatalogFiles } from "./test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";

test("B9, Q1: the published route, the local route and validate build the same snapshot at one revision", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const env = { GITHUB_REPOSITORY: REPOSITORY };
  const published = await buildIndex({ catalog: loadCatalog(gitSource(repo.first, repo.root)), revision: repo.first, repository: REPOSITORY, embedders: [fakeEmbedder()] });
  writeFileSync(join(repo.root, "full-index.json"), JSON.stringify(published));
  assert.equal(await main(["snapshot", "--index", "full-index.json", "--out", "a.json"], captureIo({ cwd: repo.root, env }).io), EXIT.OK);
  assert.equal(await main(["snapshot", "--revision", repo.first, "--out", "b.json"], captureIo({ cwd: repo.root, env }).io), EXIT.OK);
  const seen = [];
  const base = fakeContract();
  const contract = { calls: base.calls, lsRemote: base.lsRemote, npx: (args, options) => { seen.push(readFileSync(args[3], "utf8")); return base.npx(args, options); } };
  const c = captureIo({ cwd: repo.root, env, contract });
  assert.equal(await main(["validate", "--only", "rules", "--revision", repo.first], c.io), EXIT.OK);
  const a = readFileSync(join(repo.root, "a.json"), "utf8");
  assert.equal(readFileSync(join(repo.root, "b.json"), "utf8"), a);
  assert.equal(seen[0], a);
});

test("B9, ADR 0009: a result names the check commit it came from, so two results compare like for like", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), new RegExp(`^contract check: pencils-down@${FAKE_CHECK_COMMIT} \\(catalog-contract-v1\\)$`, "m"));
});
```

Append to `scripts/catalog/docker.test.mjs`:
```js
test("B9, Q2: the image keeps npm's cache on the cache volume, so the contract check is downloaded once per check commit", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^ENV npm_config_cache=\/cache\/npm$/m);
  assert.ok(dockerfile.indexOf("npm ci --omit=dev") < dockerfile.indexOf("ENV npm_config_cache=/cache/npm"), "the image's own install does not use the volume");
});
```

- [ ] **Step 2: Run the tests**

Run: `node --test scripts/catalog/snapshot-parity.test.mjs scripts/catalog/docker.test.mjs`
Expected: the parity tests PASS (earlier tasks built what they check); the Docker test FAILS.

- [ ] **Step 3: Point npm's cache at the volume**

In the Dockerfile at the repository root, replace
```dockerfile
WORKDIR /workspace
ENV CATALOG_CACHE_DIR=/cache
```
with
```dockerfile
WORKDIR /workspace
ENV CATALOG_CACHE_DIR=/cache
# npx keeps the CatalogContract's check in npm's cache; on the cache volume it survives between
# runs, so each check commit is downloaded once (C15, B9).
ENV npm_config_cache=/cache/npm
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/snapshot-parity.test.mjs scripts/catalog/docker.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): local snapshot parity and the npm cache in Docker"
git push
```

### Task 24: The format document names the snapshot

**Files:**
- Modify: `docs/semantic-index-format.md`
- Test: `scripts/catalog/format-document.test.mjs`

**Interfaces:**

Consumes `CONTRACT_VERSION` and `CONTRACT_REPOSITORY` (Task 2). Produces the section below (B10).

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/format-document.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CONTRACT_REPOSITORY, CONTRACT_VERSION } from "./contract.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const text = () => readFileSync(`${ROOT}docs/semantic-index-format.md`, "utf8");

/** @returns {string} The snapshot section, from its heading to the next level-2 heading. */
function section() {
  const all = text();
  const start = all.indexOf("## The catalog snapshot");
  assert.ok(start >= 0, "the document has a section on the snapshot");
  const end = all.indexOf("\n## ", start + 1);
  return all.slice(start, end < 0 ? undefined : end);
}

test("B10: the format document says the release also carries catalog-snapshot.json", () => {
  assert.match(section(), /also carries `catalog-snapshot\.json`/);
});

test("B10: it names the CatalogContract version the snapshot meets, and where that contract is published", () => {
  const body = section();
  assert.ok(body.includes(`\`CatalogContract\` ${CONTRACT_VERSION}`));
  assert.ok(body.includes(`https://github.com/${CONTRACT_REPOSITORY}/tree/catalog-contract-v${CONTRACT_VERSION}/installer/assets/catalog-contract/${CONTRACT_VERSION}`));
});

test("B10, B5: it says the snapshot and the index name the same CatalogRevision", () => {
  assert.match(section(), /the same `CatalogRevision`/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/format-document.test.mjs`
Expected: FAIL: the document has no such section.

- [ ] **Step 3: Write the section**

In `docs/semantic-index-format.md`, replace
```md
## Example
```
with
```md
## The catalog snapshot

Every release that carries `semantic-index.json` also carries `catalog-snapshot.json`: a
`CatalogSnapshot` of the same catalog in the shape of Pencils Down's provider-neutral
`CatalogContract` 1.0.0, so that any tool that conforms to that contract can consult the catalog
with no code written for it. The contract, its JSON Schema, an example and its check are published
at
[https://github.com/jamiemitchellconsultants/pencils-down/tree/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0](https://github.com/jamiemitchellconsultants/pencils-down/tree/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0).

The snapshot's `revision` and this index's `catalogRevision` are always the same `CatalogRevision`,
and each entry's `link` is the link its record gives here. The snapshot is computed from this index:
it carries no vectors and holds nothing the index does not, apart from the contract's own field
names, its lower-case strengths, its `kind` words (`pattern` and `technology`), its version, and
applicability written as `dimension:value`. A release is created only when the snapshot passes the
contract's check, and the release description names the commit of the check that passed.

## Example
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/format-document.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "docs(catalog): the format document names the snapshot"
git push
```

### Task 25: The description can quote a mandate

**Files:**
- Modify: `scripts/catalog/pr-description.mjs`
- Modify: `scripts/catalog/commands/propose.mjs`
- Test: `scripts/catalog/pr-description-mandate.test.mjs`

**Interfaces:**

Consumes `renderDescription` and `confirmationLine`. Produces:

```js
// scripts/catalog/pr-description.mjs (added)
/** The heading of the mandate section (B25). */
export const MANDATE_HEADING = "## Mandate";

/**
 * renderDescription gains one input, mandate: the statement, from the maintainer or a cited
 * source, that a Required entry's choice is mandatory, on one line, or null. When it is given, the
 * description has, after "## Sources" (and after the unreadable-content section when there is
 * one), the section:
 *
 *   ## Mandate
 *
 *   This pull request sets the strength `Required`, which the catalog uses only for a stated mandate. The mandate, as stated:
 *
 *   > <statement>
 */
```

`propose` gains `--mandate-file <file>`, read like `--confirmation-file`: its words on one line,
and a usage error when it is empty.

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/pr-description-mandate.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { MANDATE_HEADING, renderDescription } from "./pr-description.mjs";
import { captureIo, tempDir } from "./test-support.mjs";

const ENTRY = { id: "entra-id", title: "Entra ID", path: "catalog/technologies/entra-id.md", change: "added" };
const SOURCE = { title: "Identity standard", url: "https://example.org/identity-standard" };
const STATEMENT = "Every live application must sign people in with Entra ID (Identity standard, section 2).";

test("B25: a description quotes the stated mandate under its own heading", () => {
  const text = renderDescription({ route: "StructuredAuthoring", entries: [ENTRY], citations: [SOURCE], fingerprint: null, mandate: STATEMENT });
  assert.ok(
    text.includes(
      [
        MANDATE_HEADING,
        "",
        "This pull request sets the strength `Required`, which the catalog uses only for a stated mandate. The mandate, as stated:",
        "",
        `> ${STATEMENT}`,
      ].join("\n"),
    ),
  );
  assert.ok(text.indexOf("## Sources") < text.indexOf(MANDATE_HEADING));
});

test("without a mandate there is no mandate section", () => {
  const text = renderDescription({ route: "StructuredAuthoring", entries: [ENTRY], citations: [SOURCE], fingerprint: null });
  assert.doesNotMatch(text, /## Mandate/);
});

test("propose refuses an empty mandate file", async () => {
  const dir = tempDir();
  writeFileSync(join(dir, "mandate.txt"), "  \n");
  const c = captureIo({ cwd: dir });
  assert.equal(await main(["propose", "--branch", "catalog/add-entra-id", "--mandate-file", "mandate.txt"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /the mandate file mandate\.txt is empty; write the statement of the mandate in it/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/pr-description-mandate.test.mjs`
Expected: FAIL: `MANDATE_HEADING` is not exported.

- [ ] **Step 3: Add the section to the description**

In `scripts/catalog/pr-description.mjs`, add after the `NOT_RECORDED` constant:

```js
/** The heading of the mandate section (B25). */
export const MANDATE_HEADING = "## Mandate";

/** What the mandate section says before the statement (B25). */
export const MANDATE_LEAD = "This pull request sets the strength `Required`, which the catalog uses only for a stated mandate. The mandate, as stated:";
```

In `renderDescription`'s doc comment, replace
```js
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[]}} input
```
with
```js
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[], mandate?: string|null}} input
```
and add to that comment, after the sentence about `unreadable`:
```js
 *   mandate is the statement that a Required entry's choice is mandatory, on one line, or null
 *   (B25); when given, a "## Mandate" section quotes it after the unreadable-content section.
```

Replace
```js
export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [] }) {
```
with
```js
export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [], mandate = null }) {
```

and replace
```js
  if (citations.some(isRepositoryCitation)) {
```
with
```js
  if (mandate !== null) lines.push("", MANDATE_HEADING, "", MANDATE_LEAD, "", `> ${mandate}`);
  if (citations.some(isRepositoryCitation)) {
```

- [ ] **Step 4: Add the option to propose**

In `scripts/catalog/commands/propose.mjs`:

Add `"mandate-file": { type: "string" },` to the `parseOptions` call, after `"confirmation-file"`.

Add after the block that reads `confirmation`:
```js
  let mandate = null;
  if (values["mandate-file"] !== undefined) {
    mandate = confirmationLine(readFileSync(resolve(io.cwd, values["mandate-file"]), "utf8"));
    if (mandate === null) throw new UsageError(`the mandate file ${values["mandate-file"]} is empty; write the statement of the mandate in it`);
  }
```

Replace
```js
  const describe = (fingerprint) => renderDescription({ route: values.route, entries, citations, fingerprint, confirmation, unreadable });
```
with
```js
  const describe = (fingerprint) => renderDescription({ route: values.route, entries, citations, fingerprint, confirmation, unreadable, mandate });
```

In the `run` doc comment, after the `--unreadable-file` sentence, add:
```js
 *   --mandate-file <file>, the statement, from the maintainer or a cited source, that a Required
 *   entry's choice is mandatory, which the description quotes (B25);
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/pr-description-mandate.test.mjs scripts/catalog/pr-description.test.mjs scripts/catalog/commands/propose.test.mjs`
Expected: PASS.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): the pull request description quotes a stated mandate"
git push
```

### Task 26: The skills propose Required only for a stated mandate

**Files:**
- Modify: `.claude/skills/catalog-author/SKILL.md`, `.agents/skills/catalog-author/SKILL.md`, `.kiro/skills/catalog-author/SKILL.md`
- Modify: `.claude/skills/catalog-import/SKILL.md`, `.agents/skills/catalog-import/SKILL.md`, `.kiro/skills/catalog-import/SKILL.md`
- Modify: `scripts/catalog/skills.test.mjs`

**Interfaces:**

Consumes `propose --mandate-file` (Task 25). Produces skill text only (C11, C12, B25). Each skill
is the same in all three folders; make every edit in the `.claude` copy, then copy that file over
the other two.

- [ ] **Step 1: Write the failing tests**

Append to `scripts/catalog/skills.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/skills.test.mjs`
Expected: the two B25 tests FAIL.

- [ ] **Step 3: Change the authoring skill**

In `.claude/skills/catalog-author/SKILL.md`, replace
```md
4. Ask for the strength: `Preferred`, `Permitted`, `Discouraged` or `Prohibited`.
```
with
```md
4. Ask for the strength: `Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. Propose `Required` only when the maintainer, or a source you cite, states that the choice is mandatory, such as a house standard saying every live application must use it. Write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>` in step 11, so the pull request quotes it. Without such a statement, propose one of the other strengths.
```

and replace
```md
For a `Preferred` or `Permitted` entry, write "Description"
```
with
```md
For a `Required`, `Preferred` or `Permitted` entry, write "Description"
```

and replace
```md
(for a change, `catalog/change-<id>`). It creates the branch,
```
with
```md
(for a change, `catalog/change-<id>`), adding `--mandate-file <file>` for a `Required` entry, with the statement from step 4. It creates the branch,
```

- [ ] **Step 4: Change the import skill**

In `.claude/skills/catalog-import/SKILL.md`, replace
```md
offering the domains listed in `catalog/domains/README.md`. Ask for any other required item the repository does not give.
```
with
```md
offering the domains listed in `catalog/domains/README.md`. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. Ask for any other required item the repository does not give.
```

and replace
```md
For a `Preferred` or `Permitted` entry, propose "Agent considerations"
```
with
```md
For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations"
```

- [ ] **Step 5: Copy each skill to the other two folders**

```
cp .claude/skills/catalog-author/SKILL.md .agents/skills/catalog-author/SKILL.md
cp .claude/skills/catalog-author/SKILL.md .kiro/skills/catalog-author/SKILL.md
cp .claude/skills/catalog-import/SKILL.md .agents/skills/catalog-import/SKILL.md
cp .claude/skills/catalog-import/SKILL.md .kiro/skills/catalog-import/SKILL.md
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/skills.test.mjs`
Expected: PASS, the "same in all three skill folders" tests included.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: both pass.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(skills): propose Required only for a stated mandate"
git push
```

- [ ] **Step 9: Open the increment's pull request and hand off**

Open the pull request with the Narrative sections and the AI-Fingerprint footer. When CI is green,
tick the [Dev] Build criteria on issue #54's sub-issue and post the handoff to the user:
increment 6 done (B9, B10, B25), the build complete. The next skill is feature-user, whose
acceptance run includes B3's end-to-end consult by Pencils Down 1.1.0 and Q6's check of a real
release. Then stop.
