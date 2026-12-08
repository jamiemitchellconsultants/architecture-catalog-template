import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXIT, main } from "../cli.mjs";
import { CONTRACT_NOT_RUN } from "./validate.mjs";
import { captureIo, entryMarkdown, FAKE_CHECK_COMMIT, fakeContract, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "../test-support.mjs";

const REPOSITORY = "example-org/architecture-catalog";
const CHECK_LINE = `contract check: pencils-down@${FAKE_CHECK_COMMIT} (catalog-contract-v1)`;

/**
 * A fake contract process that also reads the snapshot npx is given, while it still exists.
 * @param {{status?: number, stdout?: string}} [options]
 * @returns {{contract: object, seen: object[]}}
 */
function readingContract({ status = 0, stdout = "check: 0 errors, 0 warnings\n" } = {}) {
  const seen = [];
  const base = fakeContract({ status, stdout });
  return {
    seen,
    contract: {
      calls: base.calls,
      lsRemote: base.lsRemote,
      npx(args, options) {
        seen.push(JSON.parse(readFileSync(args[3], "utf8")));
        return base.npx(args, options);
      },
    },
  };
}

test("B7: the rules check builds the snapshot at the commit and runs the contract check after the rules", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const { contract, seen } = readingContract();
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.equal(
    c.stdout(),
    ["Validation rules: 0 errors, 0 warnings", "", `Contract check: snapshot built at ${repo.first}.`, CHECK_LINE, "Contract check: 0 errors, 0 warnings", ""].join("\n"),
  );
  assert.equal(seen.length, 1);
  assert.equal(seen[0].revision, repo.first);
  assert.deepEqual(seen[0].entries.map((entry) => entry.id), ["circuit-breaker", "legacy-esb"]);
  assert.match(seen[0].entries[0].link, new RegExp(`^https://github\\.com/${REPOSITORY}/blob/${repo.first}/`));
});

test("B7: --revision names the commit the snapshot is built at, as catalog-validation passes the head", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const bulkhead = entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS);
  const head = repo.commit({ "catalog/patterns/bulkhead.md": bulkhead }, "add bulkhead");
  repo.run("checkout", "-q", repo.first);
  const { contract, seen } = readingContract();
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules", "--revision", head], c.io), EXIT.OK);
  assert.equal(seen[0].revision, head);
  assert.ok(seen[0].entries.some((entry) => entry.id === "bulkhead"));
});

test("B7: errors fail the check, by entry id and field, annotated on the entry's file", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const contract = fakeContract({ status: 2, stdout: "error circuit-breaker kind: must be string\ncheck: 1 errors, 0 warnings\n" });
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules", "--format", "github"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^error {3}catalog\/patterns\/circuit-breaker\.md {2}circuit-breaker kind: must be string$/m);
  assert.match(c.stdout(), /^::error file=catalog\/patterns\/circuit-breaker\.md,title=circuit-breaker kind::must be string$/m);
});

test("B8: warnings pass and are shown by entry id and field", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const contract = fakeContract({ stdout: "warning legacy-esb alternatives: a prohibited entry should name an alternative (SHOULD)\ncheck: 0 errors, 1 warnings\n" });
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY }, contract });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Contract check: 0 errors, 1 warning$/m);
  assert.match(c.stdout(), /^warning catalog\/technologies\/legacy-esb\.md {2}legacy-esb alternatives: a prohibited entry should name an alternative \(SHOULD\)$/m);
});

test("a catalog whose rules fail is not sent to the contract check", async () => {
  const files = minimalCatalogFiles();
  files["catalog/technologies/old-ftp.md"] = entryMarkdown({ id: "old-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Banned", domains: ["integration"] }, { Reason: "Clear text." });
  const repo = gitRepoWith(files);
  const contract = fakeContract();
  const c = captureIo({ cwd: repo.root, contract });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.FAILED);
  assert.ok(c.stdout().endsWith(`\n${CONTRACT_NOT_RUN}`));
  assert.deepEqual(contract.calls.lsRemote, []);
});

test("--without-contract-check leaves it out, as the publication's validate step does", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const contract = fakeContract();
  const c = captureIo({ cwd: repo.root, contract });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
  assert.deepEqual(contract.calls.lsRemote, []);
});

test("a folder with no commit fails the contract check and says what to do", async () => {
  const root = tempDir();
  writeFiles(root, minimalCatalogFiles());
  const c = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Contract check: failed; the snapshot is built at a commit, and HEAD names none here\. Run validate in a clone of the catalog, or give --revision <ref>\.$/m);
});

test("B9: a clone that names no GitHub repository is told what its links name", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), new RegExp(`^Contract check: snapshot built at ${repo.first}\\. Its links name local/catalog: give --repository owner/name, or add the catalog's GitHub origin remote\\.$`, "m"));
});

test("B9: changes not committed under catalog/ are said not to be in the snapshot", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown({ id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] }, POSITIVE_SECTIONS),
  });
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: REPOSITORY } });
  assert.equal(await main(["validate", "--only", "rules"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Changes under catalog\/ that are not committed are not in it\.$/m);
});
