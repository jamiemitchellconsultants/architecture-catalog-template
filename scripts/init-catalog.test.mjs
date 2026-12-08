// Template-only (removed by init-catalog): npm run init-catalog on scratch copies (B9–B16, B23,
// B24, B26, B32; B13 in its own test).

import { test } from "node:test";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { entryMarkdown, POSITIVE_SECTIONS, writeFiles } from "./catalog/test-support.mjs";
import { ALREADY_INITIALISED, initCatalog, USAGE } from "./init-catalog.mjs";
import { TEMPLATE_MARKER } from "./template-state.mjs";
import { scratchCopy, treeSnapshot } from "./template-test-support.mjs";

const ARGS = ["--name", "Acme catalog", "--contact-route", "Raise an issue in acme/catalog", "--steward", "acme-architects"];

async function refuses(root, argv, pattern) {
  const before = treeSnapshot(root);
  await assert.rejects(initCatalog(argv, { root }), pattern);
  assert.deepEqual(treeSnapshot(root), before, "no file changed");
}

test("B16: requires --name, --contact-route and a --steward, naming each and the usage, and changes no file", async () => {
  const root = scratchCopy();
  await refuses(root, [], (error) => /--name is required/.test(error.message) && /--contact-route is required/.test(error.message) && /at least one --steward is required/.test(error.message) && error.message.includes(USAGE));
});

test("B16: refuses an unknown option, an empty value and a malformed login", async () => {
  const root = scratchCopy();
  await refuses(root, [...ARGS, "--colour", "blue"], /unknown option --colour/);
  await refuses(root, ["--name", " ", "--contact-route", "x", "--steward", "a"], /--name is required/);
  await refuses(root, ["--name", "n", "--contact-route", "x", "--steward", "not a login"], /"not a login" is not a GitHub login or org\/team/);
});

test("B15: refuses when the copy is already initialised", async () => {
  const root = scratchCopy();
  rmSync(join(root, TEMPLATE_MARKER));
  await refuses(root, ARGS, { message: ALREADY_INITIALISED });
});

test("B24: refuses, naming the file and the sample id it depends on, when a team entry is in a sample domain", async () => {
  const root = scratchCopy();
  writeFiles(root, {
    "catalog/patterns/team-pattern.md": entryMarkdown({ id: "team-pattern", kind: "ArchitecturePattern", title: "Team pattern", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS),
  });
  await refuses(root, ARGS, (error) => /catalog\/patterns\/team-pattern\.md/.test(error.message) && /integration/.test(error.message));
});
