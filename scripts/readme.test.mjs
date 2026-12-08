// The README tells a team how to start a catalog from the template and how to see the sample (B18, B22).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isInitialised } from "./template-state.mjs";
import { pencilsDownExample } from "./template-test-support.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const README = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const SKIP = isInitialised(ROOT) ? "an initialised copy has its own README" : false;

test("B18: the README says how to start a catalog from the template", { skip: SKIP }, () => {
  assert.match(README, /^## Start a catalog from this template$/m);
  for (const text of ["Use this template", "npm run init-catalog -- --name", "--contact-route", "--steward", "protect `main`", ".pencils-down/catalog.json"]) assert.ok(README.includes(text), text);
});

test("B22: the README says how to see the sample", { skip: SKIP }, () => {
  assert.match(README, /^## See it with sample data$/m);
  for (const text of ["releases", "npm run seed"]) assert.ok(README.includes(text), text);
});

test("B18: the README gives a .pencils-down/catalog.json example that names no real catalog, and the token a private one needs", { skip: SKIP }, () => {
  const { config, mentionsToken } = pencilsDownExample(README);
  assert.deepEqual(config, { source: { githubRelease: { repo: "<owner>/<your catalog>", asset: "catalog-snapshot.json" } } });
  assert.ok(mentionsToken);
});
