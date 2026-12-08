import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { validateCatalog } from "../validate.mjs";
import {
  captureIo,
  catalogFrom,
  entryMarkdown,
  gitRepoWith,
  minimalCatalogFiles,
  POSITIVE_SECTIONS,
  writeFiles,
} from "../test-support.mjs";

const ESB = "catalog/technologies/legacy-esb.md";
const OLD_ESB = "catalog/technologies/old-esb.md";

function renamedEsb() {
  return minimalCatalogFiles()[ESB].replace("id: legacy-esb", "id: old-esb");
}

test("B8: an id already used by an entry of the other kind fails and names both files", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/legacy-esb.md": entryMarkdown(
      { id: "legacy-esb", kind: "ArchitecturePattern", title: "Hub and spoke", strength: "Permitted", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  const errors = validateCatalog({ head }).errors.filter((f) => f.rule === "ids");
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, ESB);
  assert.match(errors[0].message, /already used by catalog\/patterns\/legacy-esb\.md/);
});

test("B8: changing the id of an approved entry fails and names the old and new ids", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [ESB]: null, [OLD_ESB]: renamedEsb() });
  const changes = [{ status: "R", path: OLD_ESB, oldPath: ESB }];
  const errors = validateCatalog({ head, base, changes }).errors;
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, OLD_ESB);
  assert.match(errors[0].message, /cannot change: "legacy-esb" became "old-esb"/);
});

test("B8: a rename found by Git in a pull request fails validate --base", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { [ESB]: null, [OLD_ESB]: renamedEsb() });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--base", "main"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /old-esb\.md {2}id: the id of an approved entry cannot change/);
});

test("a new entry with a new id passes", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const path = "catalog/patterns/bulkhead.md";
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [path]: entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  assert.deepEqual(validateCatalog({ head, base, changes: [{ status: "A", path, oldPath: null }] }).errors, []);
});

test("renaming a file that was never approved passes", () => {
  const files = { ...minimalCatalogFiles(), [ESB]: null };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [OLD_ESB]: renamedEsb() });
  const changes = [{ status: "R", path: OLD_ESB, oldPath: ESB }];
  assert.deepEqual(validateCatalog({ head, base, changes }).errors, []);
});
