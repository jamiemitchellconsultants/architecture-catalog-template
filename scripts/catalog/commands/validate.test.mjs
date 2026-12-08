import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { findOnPath, SKIPPED } from "../secret-scan.mjs";
import { captureIo, entryMarkdown, gitRepoWith, minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";

function treeWith(files) {
  const root = tempDir();
  writeFiles(root, files);
  return root;
}

/**
 * @param {Record<string, string>} files
 * @returns {Promise<string>} A folder holding the files, with the generated text brought into step.
 */
async function builtTree(files) {
  const root = treeWith(files);
  assert.equal(await main(["build"], captureIo({ cwd: root }).io), EXIT.OK);
  return root;
}

const BAD = {
  ...minimalCatalogFiles(),
  "catalog/technologies/old-ftp.md": entryMarkdown(
    { id: "old-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Banned", domains: ["integration"] },
    { Reason: "Clear text." },
  ),
};

/** Shell scripts cannot stand in for gitleaks on Windows. */
const NO_SHELL = process.platform === "win32";

/**
 * Puts a fake gitleaks on a PATH of its own. It records its arguments, one run per line, and
 * reports a leak when told to.
 * @param {{leak?: boolean}} [options]
 * @returns {{env: Record<string, string>, runs: () => string[]}}
 */
function fakeGitleaks({ leak = false } = {}) {
  const folder = tempDir("catalog-bin-");
  const log = join(folder, "runs.log");
  writeFileSync(log, "");
  writeFileSync(
    join(folder, "gitleaks"),
    `#!/bin/sh\nprintf '%s\\n' "$*" >> "${log}"\n${leak ? 'echo "Finding:     token: REDACTED"\necho "File:        catalog/x.md"\nexit 1\n' : "exit 0\n"}`,
  );
  chmodSync(join(folder, "gitleaks"), 0o755);
  return { env: { PATH: folder }, runs: () => readFileSync(log, "utf8").split("\n").filter(Boolean) };
}

test("B7: a valid catalog passes the validation rules and says so", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("a failing catalog exits 2 and prints each finding with file, item and what is expected", async () => {
  const c = captureIo({ cwd: treeWith(BAD) });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.FAILED);
  const lines = c.stdout().trimEnd().split("\n");
  assert.equal(lines[0], "Validation rules: 1 error, 0 warnings");
  assert.match(lines[1], /^error {3}catalog\/technologies\/old-ftp\.md {2}strength: expected one of /);
});

test("--format github adds an annotation for each finding", async () => {
  const c = captureIo({ cwd: treeWith(BAD) });
  assert.equal(await main(["validate", "--only", "rules", "--format", "github"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^::error file=catalog\/technologies\/old-ftp\.md,title=strength::expected one of/m);
});

test("B27: by default validate runs every check the pull request runs, each under its own heading, and says when it skipped the secret scan", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  const head = repo.commit({}, "generated text");
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: "example-org/architecture-catalog" } });
  assert.equal(await main(["validate"], c.io), EXIT.OK);
  assert.equal(
    c.stdout(),
    [
      "Validation rules: 0 errors, 0 warnings",
      "",
      `Contract check: snapshot built at ${head}.`,
      "contract check: pencils-down@c0ffee0000000000000000000000000000c0ffee (catalog-contract-v1)",
      "Contract check: 0 errors, 0 warnings",
      "",
      "Generated text: in step with the catalog",
      "",
      SKIPPED,
      "",
    ].join("\n"),
  );
  assert.equal(SKIPPED, "Secret scan: skipped, gitleaks is not installed. The pull request runs it.");
});

test("B27: generated text out of step fails validate as it fails the pull request, though every rule passes", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate", "--without-contract-check"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Validation rules: 0 errors, 0 warnings\n\nGenerated text: 3 files out of step with the catalog\n/);
  assert.match(c.stdout(), /\nrun: node scripts\/catalog\.mjs build\n\nSecret scan: skipped/);
});

test("B27: with gitleaks installed, validate scans the catalog, and with --base the commits since it, as the pull request does", { skip: NO_SHELL }, async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  const gitleaks = fakeGitleaks();
  const c = captureIo({ cwd: repo.root, env: gitleaks.env });
  assert.equal(await main(["validate", "--base", "main"], c.io), EXIT.OK);
  assert.ok(c.stdout().endsWith("\nSecret scan: no secrets found in catalog/ and the commits since main\n"));
  assert.deepEqual(gitleaks.runs(), [
    "dir --redact --no-banner --no-color --verbose catalog",
    "git --redact --no-banner --no-color --verbose --log-opts=main..HEAD .",
  ]);
});

test("B27: a secret gitleaks finds fails validate, with what gitleaks reported", { skip: NO_SHELL }, async () => {
  const gitleaks = fakeGitleaks({ leak: true });
  const c = captureIo({ cwd: await builtTree(minimalCatalogFiles()), env: gitleaks.env });
  assert.equal(await main(["validate", "--without-contract-check"], c.io), EXIT.FAILED);
  assert.match(
    c.stdout(),
    /\nSecret scan: failed in catalog\/; remove each secret gitleaks reports\n {2}gitleaks dir --redact --no-banner --no-color --verbose catalog\n {4}Finding: {5}token: REDACTED\n {4}File: {8}catalog\/x\.md\n$/,
  );
});

test("B27, Q5: the real gitleaks, where installed, finds a token in an entry", { skip: !findOnPath("gitleaks", process.env) }, async () => {
  const token = ["ghp", "_", randomBytes(27).toString("base64").replace(/[^A-Za-z0-9]/g, "A").slice(0, 36)].join("");
  const root = await builtTree(minimalCatalogFiles());
  writeFileSync(join(root, "catalog/patterns/circuit-breaker.md"), `${readFileSync(join(root, "catalog/patterns/circuit-breaker.md"), "utf8")}\nToken: ${token}\n`);
  const c = captureIo({ cwd: root, env: process.env });
  assert.equal(await main(["validate", "--only", "secret-scan"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Secret scan: failed in catalog\/;/);
  assert.match(c.stdout(), /catalog\/patterns\/circuit-breaker\.md/);
  assert.doesNotMatch(c.stdout(), new RegExp(token), "the secret is redacted");
});

test("--only runs one check: rules, generated-text or secret-scan", async () => {
  const root = treeWith(minimalCatalogFiles());
  const generated = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "generated-text"], generated.io), EXIT.FAILED);
  assert.match(generated.stdout(), /^Generated text: 3 files out of step/);
  const scan = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "secret-scan"], scan.io), EXIT.OK);
  assert.equal(scan.stdout(), `${SKIPPED}\n`);
});

test("an unknown --only value is a usage error", async () => {
  const c = captureIo({ cwd: treeWith(minimalCatalogFiles()) });
  assert.equal(await main(["validate", "--only", "everything"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--only must be one of all, rules, generated-text, secret-scan/);
});
