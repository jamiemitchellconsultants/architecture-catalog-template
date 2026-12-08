import { test } from "node:test";
import assert from "node:assert/strict";
import { changesBetween, parseNameStatus } from "./changes.mjs";
import { EXIT, main } from "./cli.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS, writeFiles } from "./test-support.mjs";

const BULKHEAD = entryMarkdown(
  { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
  POSITIVE_SECTIONS,
);
const ESB = "catalog/technologies/legacy-esb.md";

function renamedEsb() {
  return minimalCatalogFiles()[ESB].replace("id: legacy-esb", "id: old-esb");
}

test("parseNameStatus reads added, modified, deleted and renamed paths", () => {
  assert.deepEqual(parseNameStatus("A\tcatalog/a.md\nM\tcatalog/b.md\nD\tcatalog/c.md\nR087\tcatalog/d.md\tcatalog/e.md\n"), [
    { status: "A", path: "catalog/a.md", oldPath: null },
    { status: "M", path: "catalog/b.md", oldPath: null },
    { status: "D", path: "catalog/c.md", oldPath: null },
    { status: "R", path: "catalog/e.md", oldPath: "catalog/d.md" },
  ]);
});

test("the changes between two commits include a rename", () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const head = repo.commit({ [ESB]: null, "catalog/technologies/old-esb.md": renamedEsb(), "catalog/patterns/bulkhead.md": BULKHEAD });
  assert.deepEqual(changesBetween(repo.first, head, repo.root), [
    { status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null },
    { status: "R", path: "catalog/technologies/old-esb.md", oldPath: ESB },
  ]);
});

test("the changes against the working tree include uncommitted and untracked files, and leave Git's index alone", () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const circuitBreaker = minimalCatalogFiles()["catalog/patterns/circuit-breaker.md"];
  writeFiles(repo.root, {
    [ESB]: null,
    "catalog/technologies/old-esb.md": renamedEsb(),
    "catalog/patterns/bulkhead.md": BULKHEAD,
    "catalog/patterns/circuit-breaker.md": `${circuitBreaker}\n## When to use\n\nAlways.\n`,
  });
  assert.deepEqual(changesBetween(repo.first, null, repo.root), [
    { status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null },
    { status: "M", path: "catalog/patterns/circuit-breaker.md", oldPath: null },
    { status: "R", path: "catalog/technologies/old-esb.md", oldPath: ESB },
  ]);
  assert.equal(repo.run("diff", "--cached", "--name-only"), "");
});

test("validate --base reads the base catalog and passes a valid change", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": BULKHEAD });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check", "--base", "main"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("validate --base with a ref that names no commit is a usage error", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--base", "no-such-branch"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--base no-such-branch is not a commit in this repository/);
});
