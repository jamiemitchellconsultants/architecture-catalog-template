// Acceptance, local layer: the behaviours of outcome 3, improve reliability through reuse of
// established patterns and preferred choices. Each test automates the walkthrough of the same id
// in 05-acceptance.md. B23's real-model test runs when CATALOG_MODEL_DIR is set.

import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleFiles } from "./fixtures.mjs";
import { acceptanceClone, buildLocalIndex, catalog, CHECK, commitAll, entryRecord, NEEDS_MODEL, resultTitles, searchLocal } from "./support.mjs";

const CIRCUIT_BREAKER = "catalog/patterns/circuit-breaker.md";
const PLAIN_FTP = "catalog/technologies/plain-ftp.md";
const CROSS = ["aws-batch", "managed-file-transfer", "plain-ftp", "scheduled-batch-ingest"];

test("B21: a pattern links each included choice and related pattern, and each choice's record lists the patterns that include it", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(CROSS));
  await catalog(clone.root, ["build"]);
  assert.equal((await catalog(clone.root, CHECK)).code, 0, "every link resolves to an entry's file");
  const pattern = clone.read("catalog/patterns/scheduled-batch-ingest.md");
  assert.match(pattern, /## Included technology choices\n\n- \[AWS Batch\]\(\.\.\/technologies\/aws-batch\.md\)\n- \[Managed file transfer\]\(\.\.\/technologies\/managed-file-transfer\.md\)/);
  assert.match(pattern, /## Related patterns\n\n- \[Circuit breaker\]\(circuit-breaker\.md\)/);
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  const record = entryRecord(index, "scheduled-batch-ingest");
  assert.deepEqual(record.includedChoices, ["aws-batch", "managed-file-transfer"]);
  assert.deepEqual(record.relatedPatterns, ["circuit-breaker"]);
  assert.deepEqual(entryRecord(index, "aws-batch").includedBy, ["scheduled-batch-ingest"]);
  assert.deepEqual(entryRecord(index, "managed-file-transfer").includedBy, ["scheduled-batch-ingest"]);
});

test("B37: a prohibited entry with no alternative passes, and is indexed and found with its strength stated", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["plain-ftp"]));
  const check = await catalog(clone.root, CHECK);
  assert.equal(check.code, 0, check.out);
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  assert.equal(entryRecord(index, "plain-ftp").strength, "Prohibited");
  const { out } = await searchLocal(clone.root, ["plain ftp files partners unencrypted"]);
  assert.match(out, /^1\. Plain FTP — TechnologyChoice, strength: Prohibited$/m);
});

test("B38: a later entry records it is an alternative, the older file is unchanged, and the index and search show the link both ways", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["plain-ftp"]));
  await catalog(clone.root, ["build"]);
  commitAll(clone, "Plain FTP");
  const older = clone.read(PLAIN_FTP);
  clone.write(sampleFiles(["managed-file-transfer"]));
  await catalog(clone.root, ["build"]);
  assert.equal(clone.read(PLAIN_FTP), older, "the older entry's file is not changed");
  commitAll(clone, "Managed file transfer");
  const { index } = await buildLocalIndex(clone.root);
  assert.deepEqual(entryRecord(index, "plain-ftp").alternatives, [{ id: "managed-file-transfer", strength: "Preferred" }]);
  assert.deepEqual(entryRecord(index, "managed-file-transfer").alternativeTo, ["plain-ftp"]);
  assert.deepEqual(entryRecord(index, "managed-file-transfer").alternatives, [], "neither supersedes the other");
  const { out } = await searchLocal(clone.root, ["plain ftp files partners unencrypted"]);
  assert.match(out, /Plain FTP — TechnologyChoice, strength: Prohibited\n(?: {3}.*\n)*? {3}Recorded alternatives: managed-file-transfer \(Preferred\)/);
});

test("B23: between equally relevant entries, the Preferred one is listed before the Permitted one", async () => {
  const clone = acceptanceClone();
  // The same text as Circuit breaker, so both score the same; its id sorts first, so only the
  // preference for stronger guidance puts Circuit breaker ahead of it.
  const twin = clone.read(CIRCUIT_BREAKER).replace("id: circuit-breaker", "id: a-breaker").replace("strength: Preferred", "strength: Permitted");
  clone.write({ "catalog/patterns/a-breaker.md": twin });
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  await buildLocalIndex(clone.root);
  const { out } = await catalog(clone.root, ["search", "--index", "dist/semantic-index.json", "circuit breaker remote service failing"]);
  const titles = out.match(/^\d+\. .+$/gm);
  assert.match(titles[0], /^1\. Circuit breaker — ArchitecturePattern, strength: Preferred$/);
  assert.match(titles[1], /^2\. Circuit breaker — ArchitecturePattern, strength: Permitted$/);
});

test("B23: with the real model, Circuit breaker is listed before the close Permitted Fail-fast breaker", { skip: NEEDS_MODEL }, async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["fail-fast-breaker"]));
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  await buildLocalIndex(clone.root, { real: true });
  const { out } = await searchLocal(clone.root, ["stop one slow downstream service from taking my whole app down"], { real: true });
  const titles = resultTitles(out);
  assert.ok(titles.indexOf("Circuit breaker") >= 0 && titles.indexOf("Circuit breaker") < titles.indexOf("Fail-fast breaker"), out);
});

test("B24: lowering an entry's strength shows in the next index, and its history keeps the earlier strength", async () => {
  const clone = acceptanceClone();
  const text = clone.read(CIRCUIT_BREAKER).replace("strength: Preferred", "strength: Discouraged");
  clone.write({ [CIRCUIT_BREAKER]: `${text.trimEnd()}\n\n## Reason\n\nReplaced by the platform's service mesh, which applies breakers for every service.\n` });
  assert.equal((await catalog(clone.root, CHECK)).code, 0);
  commitAll(clone, "Discourage the circuit breaker");
  const { index } = await buildLocalIndex(clone.root);
  assert.equal(entryRecord(index, "circuit-breaker").strength, "Discouraged");
  const history = clone.run("log", "-p", "--follow", "--", CIRCUIT_BREAKER);
  assert.match(history, /^-strength: Preferred$/m);
  assert.match(history, /^\+strength: Discouraged$/m);
});

test("B59: every source citation is shown in full in the entry and the index, and entries can be found by the repository they drew on", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["crew-roster-feed"]));
  await catalog(clone.root, ["build"]);
  assert.equal((await catalog(clone.root, CHECK)).code, 0);
  const file = clone.read("catalog/technologies/crew-roster-feed.md");
  for (const text of ["repository: example-org/crew-systems-knowledge", "path: pages/roster-integration.md", "revision: 0123456789abcdef0123456789abcdef01234567", 'confluencePageId: "123456"', "confluenceVersion: 7", "title: Event-driven architecture, AWS", "url: https://aws.amazon.com/event-driven-architecture/"]) {
    assert.ok(file.includes(text), `the entry shows ${text}`);
  }
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  assert.deepEqual(entryRecord(index, "crew-roster-feed").sources, [
    { repository: "example-org/crew-systems-knowledge", path: "pages/roster-integration.md", revision: "0123456789abcdef0123456789abcdef01234567", confluencePageId: "123456", confluenceVersion: 7 },
    { title: "Event-driven architecture, AWS", url: "https://aws.amazon.com/event-driven-architecture/" },
  ]);
  const fromIndex = index.records.filter((r) => (r.sources ?? []).some((s) => s.repository === "example-org/crew-systems-knowledge")).map((r) => r.id);
  const fromCatalog = clone.run("grep", "-l", "repository: example-org/crew-systems-knowledge", "--", "catalog/").split("\n");
  assert.deepEqual(fromIndex, ["crew-roster-feed"]);
  assert.deepEqual(fromCatalog, ["catalog/technologies/crew-roster-feed.md"]);
});
