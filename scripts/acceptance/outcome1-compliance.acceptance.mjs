// Acceptance, local layer: the behaviours of outcome 1, reduce the compliance burden on application
// developers. Each test automates the walkthrough of the same id in 05-acceptance.md, against a
// temporary clone whose origin/main is the approved catalog. B11 is a property of the deployed
// repository, so it has no local test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleFiles } from "./fixtures.mjs";
import { acceptanceClone, buildLocalIndex, catalog, CHECK, commitAll, entryRecord, searchLocal } from "./support.mjs";

const AWS_BATCH = "catalog/technologies/aws-batch.md";
const PLAIN_FTP = "catalog/technologies/plain-ftp.md";
const INTEGRATION = "catalog/domains/integration.md";
const CIRCUIT_BREAKER = "catalog/patterns/circuit-breaker.md";

/**
 * @param {string} text  A Markdown file's text.
 * @param {string} heading  A level-two heading.
 * @returns {string} The text with that section, up to the next level-two heading, removed.
 */
function withoutSection(text, heading) {
  return text.replace(new RegExp(`## ${heading}\\n[\\s\\S]*?(?=\\n## |$)`), "");
}

/**
 * @param {string} domainText  A domain file's text.
 * @param {Record<string, string>} fields  Frontmatter lines to add after its name.
 * @returns {string}
 */
function withDomainFields(domainText, fields) {
  const lines = Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join("\n");
  return domainText.replace(/^(name: .*)$/m, `$1\n${lines}`);
}

test("B1: an entry states its id, title, kind, strength, owner, domain and tags at the top, and its guidance in the same file", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  const text = clone.read(AWS_BATCH);
  const frontmatter = text.split("---")[1];
  for (const line of ["id: aws-batch", "kind: TechnologyChoice", "title: AWS Batch", "strength: Preferred", "owner: Platform engineering", "  - integration", "dimension: workload-type", "value: batch"]) {
    assert.ok(frontmatter.includes(line), `the metadata at the top shows ${line}`);
  }
  const order = ["**Who to ask**", "## Description", "## Agent considerations", "## When to use", "## When not to use"].map((mark) => text.indexOf(mark));
  assert.ok(order.every((at) => at > 0), "every part of the guidance is in the entry's own file");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "the guidance follows the metadata, in order");
});

test("B2: an entry is in the index only once it is on the approved branch, with no approval field to set", async () => {
  const clone = acceptanceClone();
  const before = await buildLocalIndex(clone.root);
  assert.equal(before.index.records.some((r) => r.id === "aws-batch"), false, "an unmerged entry is in no index");
  clone.write(sampleFiles(["aws-batch"]));
  await catalog(clone.root, ["build"]);
  const merged = commitAll(clone, "merge AWS Batch");
  const after = await buildLocalIndex(clone.root);
  assert.equal(after.index.catalogRevision, merged);
  assert.equal(entryRecord(after.index, "aws-batch").strength, "Preferred");
  assert.doesNotMatch(clone.read(AWS_BATCH), /^(status|approved|approval):/m, "no approval field exists");
});

test("B48: a negative entry passes with only id, kind, title, strength, domain and a short reason, and each missing item is reported", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["plain-ftp"]));
  const passing = await catalog(clone.root, CHECK);
  assert.equal(passing.code, 0, passing.out);
  const thin = clone.read(PLAIN_FTP).replace(/^title: .*\n/m, "");
  clone.write({ [PLAIN_FTP]: withoutSection(thin, "Reason") });
  const failing = await catalog(clone.root, CHECK);
  assert.equal(failing.code, 2);
  assert.match(failing.out, /catalog\/technologies\/plain-ftp\.md {2}title: every entry needs a title/);
  assert.match(failing.out, /catalog\/technologies\/plain-ftp\.md {2}Reason: a Discouraged or Prohibited entry needs a Reason section/);
});

test("B49: a positive entry needs a description and agent considerations; the other sections are optional", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  const original = clone.read(AWS_BATCH);
  assert.equal((await catalog(clone.root, CHECK)).code, 0);

  clone.write({ [AWS_BATCH]: withoutSection(original, "Agent considerations") });
  const noConsiderations = await catalog(clone.root, CHECK);
  assert.equal(noConsiderations.code, 2);
  assert.match(noConsiderations.out, /aws-batch\.md {2}Agent considerations: a Required, Preferred or Permitted entry needs an Agent considerations section listing at least one element/);

  clone.write({ [AWS_BATCH]: withoutSection(original, "Description") });
  const noDescription = await catalog(clone.root, CHECK);
  assert.equal(noDescription.code, 2);
  assert.match(noDescription.out, /aws-batch\.md {2}Description: /);

  clone.write({ [AWS_BATCH]: withoutSection(withoutSection(original, "When not to use"), "When to use") });
  assert.equal((await catalog(clone.root, CHECK)).code, 0, "when to use and when not to use are optional");
});

test("B50: the index holds an entry's agent considerations as separate items", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  assert.deepEqual(entryRecord(index, "aws-batch").agentConsiderations, [
    "Package each job as a container image with its own job definition, and keep job definitions in Terraform.",
    "Set a retry strategy and a timeout on every job definition.",
    "Send job logs to CloudWatch Logs and alarm on failed jobs.",
  ]);
});

test("B51: a pull request adding a positive entry tells the reviewer to reject a thin one, as their judgement", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  const { code, out } = await catalog(clone.root, ["notice", "--base", "origin/main", "--print"]);
  assert.equal(code, 0);
  assert.match(out, /AWS Batch \(aws-batch\), strength: Preferred/);
  assert.match(out, /Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies/);
  assert.match(out, /Validation does not measure length; this is your judgement/);

  const negative = acceptanceClone();
  negative.write(sampleFiles(["plain-ftp"]));
  const none = await catalog(negative.root, ["notice", "--base", "origin/main", "--print"]);
  assert.doesNotMatch(none.out, /Reviewer instructions for positive entries/, "a negative entry gets no positive-entry instructions");
});

test("B4: a value outside its controlled list fails, naming the file and field and listing the allowed values", async () => {
  const clone = acceptanceClone();
  const files = sampleFiles(["aws-batch"]);
  files[AWS_BATCH] = files[AWS_BATCH].replace("strength: Preferred", "strength: Recommended").replace("category: PlatformService", "category: Database").replace("value: batch", "value: overnight");
  clone.write(files);
  const { code, out } = await catalog(clone.root, CHECK);
  assert.equal(code, 2);
  assert.match(out, /aws-batch\.md {2}strength: expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Recommended"/);
  assert.match(out, /aws-batch\.md {2}category: expected one of SaasApplication, TechnicalTooling, PlatformService, SoftwareComponent; found "Database"/);
  assert.match(out, /aws-batch\.md {2}applicability: value "overnight" is not allowed for dimension "workload-type"; expected one of online, batch/);
});

test("B5: a vocabulary value added in the same pull request as an entry using it is validated together, and passes", async () => {
  const clone = acceptanceClone();
  const vocabulary = clone.read("catalog/applicability-vocabulary.yml");
  const files = sampleFiles(["aws-batch"]);
  files[AWS_BATCH] = files[AWS_BATCH].replace("    value: batch\n", "    value: batch\n  - dimension: data-classification\n    value: restricted\n");
  files["catalog/applicability-vocabulary.yml"] = `${vocabulary.trimEnd()}\n  data-classification:\n    description: How sensitive the data is.\n    values:\n      - restricted\n`;
  clone.write(files);
  const { code, out } = await catalog(clone.root, CHECK);
  assert.equal(code, 0, out);
});

test("B6: removing a vocabulary value that an entry still uses fails and names the entry", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  clone.write({ "catalog/applicability-vocabulary.yml": clone.read("catalog/applicability-vocabulary.yml").replace("      - batch\n", "") });
  const { code, out } = await catalog(clone.root, CHECK);
  assert.equal(code, 2);
  assert.match(out, /applicability-vocabulary\.yml {2}workload-type: batch: this value was removed from the ApplicabilityVocabulary but is still used by catalog\/technologies\/aws-batch\.md/);
});

test("B7: a pull request meeting every rule passes validation and the generated-text check", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  const { code, out } = await catalog(clone.root, ["validate", "--base", "origin/main"]);
  assert.equal(code, 0, out);
  assert.match(out, /^Validation rules: 0 errors, 0 warnings$/m);
  assert.match(out, /^Generated text: in step with the catalog$/m);
});

test("B8: an id used by another entry of either kind fails naming both files, and an approved entry's id cannot change", async () => {
  const clone = acceptanceClone();
  const copy = sampleFiles(["aws-batch"])[AWS_BATCH].replace("id: aws-batch", "id: circuit-breaker");
  clone.write({ "catalog/technologies/circuit-breaker.md": copy });
  const duplicate = await catalog(clone.root, CHECK);
  assert.equal(duplicate.code, 2);
  assert.match(duplicate.out, /catalog\/technologies\/circuit-breaker\.md {2}id: id "circuit-breaker" is already used by catalog\/patterns\/circuit-breaker\.md/);

  const renamed = acceptanceClone();
  renamed.run("mv", CIRCUIT_BREAKER, "catalog/patterns/breaker.md");
  renamed.write({ "catalog/patterns/breaker.md": renamed.read("catalog/patterns/breaker.md").replace("id: circuit-breaker", "id: breaker") });
  const changed = await catalog(renamed.root, CHECK);
  assert.equal(changed.code, 2);
  assert.match(changed.out, /the id of an approved entry cannot change: "circuit-breaker" became "breaker"/);
});

test("B9: deleting an approved entry fails and says guidance is withdrawn by changing its strength", async () => {
  const clone = acceptanceClone();
  clone.write({ [CIRCUIT_BREAKER]: null });
  const { code, out } = await catalog(clone.root, CHECK);
  assert.equal(code, 2);
  assert.match(out, /the approved entry "circuit-breaker" cannot be deleted: retiring entries is not supported in the initial release\. Withdraw its guidance by changing its strength/);
});

test("B10: a link to an entry or a domain that does not exist fails, naming the entry and the missing id", async () => {
  const clone = acceptanceClone();
  const files = sampleFiles(["aws-batch", "managed-file-transfer", "plain-ftp", "scheduled-batch-ingest"]);
  clone.write(files);
  assert.equal((await catalog(clone.root, CHECK)).code, 0);
  const pattern = "catalog/patterns/scheduled-batch-ingest.md";
  clone.write({ [pattern]: files[pattern].replace("../technologies/aws-batch.md", "../technologies/aws-lambda.md") });
  const missingEntry = await catalog(clone.root, CHECK);
  assert.equal(missingEntry.code, 2);
  assert.match(missingEntry.out, /scheduled-batch-ingest\.md {2}Included technology choices: links to "aws-lambda", but no entry has that id/);

  clone.write({ [pattern]: files[pattern], [AWS_BATCH]: files[AWS_BATCH].replace("  - integration", "  - payments") });
  const missingDomain = await catalog(clone.root, CHECK);
  assert.equal(missingDomain.code, 2);
  assert.match(missingDomain.out, /aws-batch\.md {2}domains: names GuidanceDomain "payments", but there is no catalog\/domains\/payments\.md/);
});

test("B39: once a domain has an authority, its entries and their search results show the authority and contact route", async () => {
  const clone = acceptanceClone();
  clone.write({ [INTEGRATION]: withDomainFields(clone.read(INTEGRATION), { authority: "Integration design authority", contactRoute: "integration-design-authority channel" }) });
  assert.equal((await catalog(clone.root, ["build"])).code, 0);
  assert.match(clone.read(CIRCUIT_BREAKER), /- Integration: Integration design authority, through integration-design-authority channel/);
  commitAll(clone);
  await buildLocalIndex(clone.root);
  const { out } = await searchLocal(clone.root, ["circuit breaker remote service failing"]);
  assert.match(out, /Who to ask: Integration — Integration design authority, through integration-design-authority channel/);
});

test("B45: an unknown domain, an authority with no contact route and removing a domain in use all fail; a domain with no authority passes", async () => {
  const clone = acceptanceClone();
  const domain = clone.read(INTEGRATION);
  clone.write({ [AWS_BATCH]: sampleFiles(["aws-batch"])[AWS_BATCH].replace("  - integration", "  - payments") });
  assert.match((await catalog(clone.root, CHECK)).out, /domains: names GuidanceDomain "payments", but there is no catalog\/domains\/payments\.md/);

  clone.write({ [AWS_BATCH]: null, [INTEGRATION]: withDomainFields(domain, { authority: "Integration design authority" }) });
  const noRoute = await catalog(clone.root, CHECK);
  assert.equal(noRoute.code, 2);
  assert.match(noRoute.out, /integration\.md {2}contactRoute: GuidanceDomain "integration" names an authority, "Integration design authority", so it needs a contactRoute/);

  clone.write({ [INTEGRATION]: null });
  const removed = await catalog(clone.root, CHECK);
  assert.equal(removed.code, 2);
  assert.match(removed.out, /GuidanceDomain "integration" was removed but is still named by catalog\/patterns\/circuit-breaker\.md/);

  clone.write({ [INTEGRATION]: domain, "catalog/domains/payments.md": "---\nid: payments\nname: Payments\ndescription: How applications take and refund payments.\n---\n" });
  const added = await catalog(clone.root, CHECK);
  assert.equal(added.code, 0, added.out);
});

test("B46: an entry whose domain has no authority, and its search result, point to the catalog's own contact route", async () => {
  const clone = acceptanceClone();
  assert.match(clone.read(CIRCUIT_BREAKER), /- Integration: no authority is assigned yet\. Ask the catalog first: Raise an issue in the architecture-catalog repository/);
  await buildLocalIndex(clone.root);
  const entry = await searchLocal(clone.root, ["circuit breaker remote service failing"]);
  assert.match(entry.out, /Who to ask: Integration — no authority assigned yet; ask the catalog: Raise an issue in the architecture-catalog repository/);
  const domain = await searchLocal(clone.root, ["integration exchange data events applications partners"]);
  assert.match(domain.out, /Domain: Integration\n.*\n {3}Who to ask: no authority assigned yet; ask the catalog: Raise an issue in the architecture-catalog repository/);
});

test("B47: the directory lists the domains with no authority and how many entries each holds", async () => {
  const clone = acceptanceClone();
  const before = clone.read("catalog/domains/README.md");
  assert.match(before, /## Domains with no authority yet/);
  assert.match(before, /- \[Integration\]\(integration\.md\): 1 entry/);
  assert.match(before, /- \[Identity and access\]\(identity-and-access\.md\): 0 entries/);
  clone.write(sampleFiles());
  await catalog(clone.root, ["build"]);
  assert.match(clone.read("catalog/domains/README.md"), /- \[Integration\]\(integration\.md\): 8 entries/);
});

test("B43: the directory lists every domain with its description and its authority, or that none is assigned, in one file", async () => {
  const clone = acceptanceClone();
  const directory = clone.read("catalog/domains/README.md");
  for (const [name, file] of [["Identity and access", "identity-and-access.md"], ["Integration", "integration.md"]]) {
    assert.match(directory, new RegExp(`^\\| \\[${name}\\]\\(${file}\\) \\| .+ \\| No authority assigned yet \\| The catalog's contact route, below \\|$`, "m"));
  }
  assert.match(directory, /ask the catalog first: Raise an issue in the architecture-catalog repository/);
});

test("B44: an authority last confirmed more than 180 days ago is warned about, the check still passes, and no date means no warning", async () => {
  const clone = acceptanceClone();
  const domain = clone.read(INTEGRATION);
  const fields = { authority: "Integration design authority", contactRoute: "integration-design-authority channel" };
  clone.write({ [INTEGRATION]: withDomainFields(domain, { ...fields, lastConfirmed: "2025-01-15" }) });
  await catalog(clone.root, ["build"]);
  const stale = await catalog(clone.root, CHECK);
  assert.equal(stale.code, 0, "a warning does not fail the check");
  assert.match(stale.out, /0 errors, 1 warning/);
  assert.match(stale.out, /warning catalog\/domains\/integration\.md {2}lastConfirmed: the authority of GuidanceDomain "integration", Integration design authority, was last confirmed on 2025-01-15, more than 180 days ago/);

  clone.write({ [INTEGRATION]: withDomainFields(domain, fields) });
  await catalog(clone.root, ["build"]);
  assert.match((await catalog(clone.root, CHECK)).out, /0 errors, 0 warnings/);
});
