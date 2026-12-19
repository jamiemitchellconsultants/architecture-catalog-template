import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { validateCatalog } from "../validate.mjs";
import { captureIo, catalogFrom, entryMarkdown, gitRepoWith, minimalCatalogFiles, writeFiles } from "../test-support.mjs";

const ESB = "catalog/technologies/legacy-esb.md";

test("B9: deleting an approved entry fails and explains how guidance is withdrawn instead", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [ESB]: null });
  const errors = validateCatalog({ head, base, changes: [{ status: "D", path: ESB, oldPath: null }] }).errors;
  assert.equal(errors.length, 1);
  assert.deepEqual({ ...errors[0], message: undefined }, { severity: "error", rule: "deletion", file: ESB, item: "file", message: undefined });
  assert.match(errors[0].message, /^the approved entry "legacy-esb" cannot be deleted: retiring entries is not supported in the initial release\./);
  assert.match(errors[0].message, /Withdraw its guidance by changing its strength, for example to Discouraged, and keep the entry for reference$/);
});

test("B9: validate --base fails a pull request that deletes an approved entry", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { [ESB]: null });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^error {3}catalog\/technologies\/legacy-esb\.md {2}file: the approved entry "legacy-esb" cannot be deleted/m);
});

test("B24, B9: withdrawing guidance by lowering its strength, keeping the entry, passes", () => {
  const files = minimalCatalogFiles();
  const base = catalogFrom(files);
  const path = "catalog/patterns/circuit-breaker.md";
  const head = catalogFrom({
    ...files,
    [path]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Replaced by the service mesh's own outlier detection." },
    ),
  });
  assert.deepEqual(validateCatalog({ head, base, changes: [{ status: "M", path, oldPath: null }] }).errors, []);
});

test("without a base, a missing entry cannot be told from one never approved, so nothing is reported", () => {
  const head = catalogFrom({ ...minimalCatalogFiles(), [ESB]: null });
  const changes = [{ status: "D", path: ESB, oldPath: null }];
  assert.deepEqual(validateCatalog({ head, changes }).errors.filter((f) => f.rule === "deletion"), []);
});

const BREAKER = "catalog/patterns/circuit-breaker.md";
const MARKER = "scripts/template.test.mjs";

test("B9: the change that initialises a copy may delete the SampleCatalog's entries, and no other entry", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [BREAKER]: null, [ESB]: null });
  const changes = [
    { status: "D", path: BREAKER, oldPath: null },
    { status: "D", path: ESB, oldPath: null },
  ];
  const errors = validateCatalog({ head, base, changes, initialising: true }).errors.filter((f) => f.rule === "deletion");
  assert.deepEqual(errors.map((f) => f.file), [ESB]);
});

test("B9: outside the change that initialises a copy, a SampleCatalog entry on the base is approved and cannot be deleted", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [BREAKER]: null });
  const errors = validateCatalog({ head, base, changes: [{ status: "D", path: BREAKER, oldPath: null }] }).errors;
  assert.deepEqual(errors.map((f) => [f.rule, f.file]), [["deletion", BREAKER]]);
});

test("B9: validate --base passes the pull request init-catalog makes, which removes the template marker and the sample entries", async () => {
  const repo = gitRepoWith({ ...minimalCatalogFiles(), [MARKER]: "// template marker\n" });
  writeFiles(repo.root, { [MARKER]: null, [BREAKER]: null });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.OK, c.stdout());
});

test("B9: validate --base still fails a copy that is already initialised when it deletes an entry with a SampleCatalog id", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { [BREAKER]: null });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /the approved entry "circuit-breaker" cannot be deleted/);
});
