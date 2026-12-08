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
