import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "../cli.mjs";
import { parseDocument } from "../markdown.mjs";
import { captureIo, minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function treeWithTemplates() {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    "catalog/templates/pattern.md": readFileSync(`${ROOT}catalog/templates/pattern.md`, "utf8"),
    "catalog/templates/technology.md": readFileSync(`${ROOT}catalog/templates/technology.md`, "utf8"),
  });
  return root;
}

test("new copies the pattern template with the id and title filled in, and says what to do next", async () => {
  const root = treeWithTemplates();
  const c = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "pattern", "--id", "bulkhead", "--title", "Bulkhead: isolate pools"], c.io), EXIT.OK);
  assert.equal(
    c.stdout(),
    "Created catalog/patterns/bulkhead.md\nFill in each section, then run: node scripts/catalog.mjs validate\n",
  );
  const doc = parseDocument(readFileSync(join(root, "catalog/patterns/bulkhead.md"), "utf8"));
  assert.equal(doc.frontmatter.id, "bulkhead");
  assert.equal(doc.frontmatter.kind, "ArchitecturePattern");
  assert.equal(doc.frontmatter.title, "Bulkhead: isolate pools");
});

test("new puts a technology choice in catalog/technologies/", async () => {
  const root = treeWithTemplates();
  const c = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "technology", "--id", "event-streaming"], c.io), EXIT.OK);
  const doc = parseDocument(readFileSync(join(root, "catalog/technologies/event-streaming.md"), "utf8"));
  assert.equal(doc.frontmatter.kind, "TechnologyChoice");
  assert.match(doc.frontmatter.title, /^<Required for every entry/);
});

test("B25: a new entry fails validation until its guidance is replaced", async () => {
  const root = treeWithTemplates();
  await main(["new", "--kind", "pattern", "--id", "bulkhead"], captureIo({ cwd: root }).io);
  const c = captureIo({ cwd: root });
  assert.equal(await main(["validate"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /bulkhead\.md {2}Description: this section still holds the template's guidance text/);
  assert.match(c.stdout(), /bulkhead\.md {2}title: this field still holds the template's placeholder/);
});

test("new refuses an id that any entry already has, and leaves the file alone", async () => {
  const root = treeWithTemplates();
  const before = readFileSync(join(root, "catalog/technologies/legacy-esb.md"), "utf8");
  const c = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "pattern", "--id", "legacy-esb"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /catalog\/technologies\/legacy-esb\.md already exists/);
  assert.equal(readFileSync(join(root, "catalog/technologies/legacy-esb.md"), "utf8"), before);
});

test("new refuses an id that is not a lowercase id, and an unknown kind", async () => {
  const root = treeWithTemplates();
  const badId = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "pattern", "--id", "Bulkhead"], badId.io), EXIT.ERROR);
  assert.match(badId.stderr(), /--id must be a lowercase id/);
  const badKind = captureIo({ cwd: root });
  assert.equal(await main(["new", "--kind", "recipe", "--id", "bulkhead"], badKind.io), EXIT.ERROR);
  assert.match(badKind.stderr(), /--kind must be one of pattern, technology/);
});
