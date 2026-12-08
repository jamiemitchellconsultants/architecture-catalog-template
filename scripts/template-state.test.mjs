import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "./catalog/test-support.mjs";
import { isInitialised, isTemplateRepository, originRepository, TEMPLATE_MARKER, TEMPLATE_REPOSITORY } from "./template-state.mjs";

function repoWithOrigin(url) {
  const root = tempDir("state-");
  execFileSync("git", ["init", "-q", root]);
  if (url) execFileSync("git", ["remote", "add", "origin", url], { cwd: root });
  return root;
}

test("a tree with the template marker is not initialised; without it, it is", () => {
  const root = tempDir("state-");
  assert.equal(isInitialised(root), true);
  mkdirSync(join(root, "scripts"));
  writeFileSync(join(root, TEMPLATE_MARKER), "");
  assert.equal(isInitialised(root), false);
});

test("originRepository reads owner/name from https and ssh remotes, and is null without one", () => {
  assert.equal(originRepository(repoWithOrigin("https://github.com/acme/catalog.git")), "acme/catalog");
  assert.equal(originRepository(repoWithOrigin("git@github.com:acme/catalog.git")), "acme/catalog");
  assert.equal(originRepository(repoWithOrigin("https://github.com/acme/catalog")), "acme/catalog");
  assert.equal(originRepository(repoWithOrigin(null)), null);
  assert.equal(originRepository(tempDir("state-")), null);
});

test("B25: the template is recognised by GITHUB_REPOSITORY first, then by the origin remote", () => {
  const copy = repoWithOrigin("https://github.com/acme/catalog.git");
  const template = repoWithOrigin(`https://github.com/${TEMPLATE_REPOSITORY}.git`);
  assert.equal(isTemplateRepository(template, {}), true);
  assert.equal(isTemplateRepository(copy, {}), false);
  assert.equal(isTemplateRepository(copy, { GITHUB_REPOSITORY: TEMPLATE_REPOSITORY }), true);
  assert.equal(isTemplateRepository(template, { GITHUB_REPOSITORY: "acme/catalog" }), false);
});
