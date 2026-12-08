// Acceptance, local layer, for the catalog contract snapshot (feature #54,
// docs/features/catalog-contract-snapshot/05-acceptance.md). Each test runs one walkthrough's
// scenario against a temporary clone holding the approved catalog. Tests that run the
// CatalogContract's own check, or Pencils Down's consult, fetch them from public GitHub
// repositories; nothing here writes to GitHub, which is simulated where a step would.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { CONTRACT_VERSION, MAX_BYTES, MAX_ENTRIES } from "../catalog/contract.mjs";
import { domainMarkdown, entryMarkdown, fakeContract, fakeRunner, POSITIVE_SECTIONS } from "../catalog/test-support.mjs";
import { FIXTURES_DIR, sampleFiles } from "./fixtures.mjs";
import { consult, kitLinesNamingCatalog } from "./pencils-down.mjs";
import { acceptanceClone, APPROVED_CATALOG_DIR, buildLocalIndex, catalog, CHECK, commitAll, DEPLOYED_REPOSITORY, entryRecord, realContract, REPO_ROOT, searchLocal, valuesNotInIndex } from "./support.mjs";

const SNAPSHOT = "dist/catalog-snapshot.json";
const REQUIRED_FILE = "catalog/technologies/house-identity-provider.md";
const CONTRACT_KEYS = new Set(["contractVersion", "name", "revision", "contact", "vocabulary", "entries"]);
const ENTRY_KEYS = ["id", "title", "summary", "kind", "strength", "link", "applicability", "concerns", "alternatives", "domain", "agentConsiderations", "sources"];

/** @returns {Record<string, string>} The contract sample entries: House identity provider (Required) and Local user accounts (Prohibited). */
function contractSamples() {
  const dir = join(FIXTURES_DIR, "contract/catalog/technologies");
  return Object.fromEntries(readdirSync(dir).map((name) => [`catalog/technologies/${name}`, readFileSync(join(dir, name), "utf8")]));
}

/**
 * Builds the snapshot in the clone, as a maintainer does (B9).
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @param {string[]} [source]  --revision <ref> (default HEAD) or --index <file>.
 * @returns {Promise<{code: number, out: string, err: string, text: string, snapshot: any}>}
 */
async function buildSnapshot(clone, source = ["--revision", "HEAD"]) {
  const result = await catalog(clone.root, ["snapshot", ...source, "--repository", DEPLOYED_REPOSITORY, "--out", SNAPSHOT]);
  if (result.code !== 0) return { ...result, text: "", snapshot: null };
  const text = clone.read(SNAPSHOT);
  return { ...result, text, snapshot: JSON.parse(text) };
}

/** @returns {Promise<{code: number, out: string, err: string}>} The CatalogContract's own check on the clone's snapshot. */
function contractCheck(clone, file = SNAPSHOT) {
  return catalog(clone.root, ["contract-check", file], { contract: realContract() });
}

/** @returns {any} The snapshot entry with the id. */
function snapshotEntry(snapshot, id) {
  const entry = snapshot.entries.find((e) => e.id === id);
  assert.ok(entry, `the snapshot has no entry ${id}`);
  return entry;
}

// Outcome 1: tools that conform to the contract can consult this catalog with no code written for it alone

test("B1: the release for a commit carries catalog-snapshot.json beside semantic-index.json, and only a release with both is marked latest", async () => {
  const clone = acceptanceClone();
  const revision = clone.run("rev-parse", "HEAD");
  await buildLocalIndex(clone.root);
  assert.equal((await buildSnapshot(clone, ["--index", "dist/semantic-index.json"])).code, 0);

  const upload = "https://uploads.github.com/repos/o/r/releases/9/assets";
  let created;
  const uploaded = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": (args, options) => {
      created = JSON.parse(options.input);
      return { id: 9, tag_name: created.tag_name, upload_url: `${upload}{?name,label}`, assets: [] };
    },
    [`POST ${upload}?name=catalog-snapshot.json`]: () => (uploaded.push("catalog-snapshot.json"), "{}"),
    [`POST ${upload}?name=semantic-index.json`]: () => (uploaded.push("semantic-index.json"), "{}"),
  });
  const create = await catalog(clone.root, ["publish", "create", "--revision", revision, "--dir", "dist", "--contract-commit", "4f711add33108434004a6a8fe0068a5b89d6716d"], { runner });
  assert.equal(create.code, 0, create.err);
  assert.equal(created.tag_name, `index-${revision.slice(0, 7)}`);
  assert.deepEqual(uploaded.sort(), ["catalog-snapshot.json", "semantic-index.json"]);

  const tag = `index-${revision.slice(0, 7)}`;
  const promoteWith = async (assets) => {
    const { runner: gh, calls } = fakeRunner({
      [`GET repos/{owner}/{repo}/releases/tags/${tag}`]: { id: 9, tag_name: tag, target_commitish: revision, assets },
      "GET repos/{owner}/{repo}/releases/latest": { id: 1, tag_name: "index-1111111", target_commitish: "1".repeat(40) },
      [`GET repos/{owner}/{repo}/compare/${"1".repeat(40)}...${revision}`]: { status: "ahead" },
      "PATCH repos/{owner}/{repo}/releases/9": {},
    });
    const result = await catalog(clone.root, ["publish", "promote", "--revision", revision], { runner: gh });
    return { ...result, patched: calls.some((call) => call.args[2] === "PATCH") };
  };
  const indexOnly = await promoteWith([{ name: "semantic-index.json" }]);
  assert.notEqual(indexOnly.code, 0);
  assert.match(indexOnly.err, new RegExp(`${tag} does not carry catalog-snapshot\\.json, so it is not marked latest`));
  assert.equal(indexOnly.patched, false);
  const both = await promoteWith([{ name: "semantic-index.json" }, { name: "catalog-snapshot.json" }]);
  assert.equal(both.code, 0, both.err);
  assert.equal(both.patched, true);
});

test("B2: the snapshot's header names the contract version, the catalog, the full revision, the contact route and the vocabulary, and nothing else", async () => {
  const clone = acceptanceClone();
  const revision = clone.run("rev-parse", "HEAD");
  const { code, text, snapshot } = await buildSnapshot(clone);
  assert.equal(code, 0);
  assert.equal(snapshot.contractVersion, "1.0.0");
  assert.equal(snapshot.name, "Architecture catalog");
  assert.equal(snapshot.revision, revision);
  assert.match(snapshot.revision, /^[0-9a-f]{40}$/);
  assert.equal(snapshot.contact, "Raise an issue in the architecture-catalog repository");
  assert.deepEqual(snapshot.vocabulary, { "workload-type": ["online", "batch"] });
  assert.deepEqual(Object.keys(snapshot).filter((key) => !CONTRACT_KEYS.has(key)), []);
  for (const entry of snapshot.entries) assert.deepEqual(Object.keys(entry).filter((key) => !ENTRY_KEYS.includes(key)), [], entry.id);
  assert.doesNotMatch(text, /vector/i);
});

test("B3: Pencils Down 1.1.0 consults the snapshot unchanged, and names nothing of this catalog", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  const revision = commitAll(clone);
  assert.equal((await buildSnapshot(clone)).code, 0);
  const result = consult({ source: { path: "catalog/catalog-snapshot.json" } }, { "catalog/catalog-snapshot.json": clone.read(SNAPSHOT) });
  assert.equal(result.status, "consulted", JSON.stringify(result));
  assert.equal(result.catalog.name, "Architecture catalog");
  assert.equal(result.catalog.revision, revision);
  assert.equal(result.entries.length, 2, "Circuit breaker and AWS Batch apply to a repo that sets no context");
  assert.deepEqual(kitLinesNamingCatalog(), []);
});

test("B4: every vocabulary dimension reaches the snapshot, values in file order, including one added by pull request", async () => {
  const clone = acceptanceClone();
  const vocabulary = clone.read("catalog/applicability-vocabulary.yml");
  clone.write({
    "catalog/applicability-vocabulary.yml": `${vocabulary.trimEnd()}\n  hosting:\n    description: Where the workload runs.\n    values:\n      - on-premises\n      - aws\n`,
  });
  commitAll(clone);
  const { code, snapshot } = await buildSnapshot(clone);
  assert.equal(code, 0);
  assert.deepEqual(snapshot.vocabulary, { "workload-type": ["online", "batch"], hosting: ["on-premises", "aws"] });
  assert.deepEqual(Object.keys(snapshot.vocabulary), ["workload-type", "hosting"]);
});

// Outcome 2: every publication yields a contract snapshot at the same revision as its SemanticIndex

test("B5: the index and the snapshot built from it name the same revision, and every entry link is the index record's link", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  const revision = commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  const { snapshot } = await buildSnapshot(clone, ["--index", "dist/semantic-index.json"]);
  assert.equal(index.catalogRevision, revision);
  assert.equal(snapshot.revision, revision);
  for (const entry of snapshot.entries) assert.equal(entry.link, entryRecord(index, entry.id).link, entry.id);
});

test("B6: a snapshot that fails the contract check fails the publication's check step, listing each error by entry id and field, before any release step", async () => {
  const clone = acceptanceClone();
  await buildSnapshot(clone);
  const broken = JSON.parse(clone.read(SNAPSHOT));
  broken.entries[0].strength = "mandatory";
  delete broken.entries[0].title;
  writeFileSync(join(clone.root, SNAPSHOT), `${JSON.stringify(broken, null, 2)}\n`);
  const { code, out } = await contractCheck(clone);
  assert.notEqual(code, 0, out);
  assert.match(out, /^contract check: pencils-down@[0-9a-f]{40} \(catalog-contract-v1\)$/m);
  assert.match(out, /circuit-breaker strength: /);
  assert.match(out, /circuit-breaker title: /);

  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/publish-index.yml"), "utf8");
  const at = (text) => workflow.indexOf(text);
  assert.ok(at("contract-check dist/catalog-snapshot.json") > at("snapshot --index dist/semantic-index.json"), "the check runs on the built snapshot");
  assert.ok(at("contract-check dist/catalog-snapshot.json") < at("gitleaks dir"), "the check runs before the secret scan");
  assert.ok(at("contract-check dist/catalog-snapshot.json") < at("publish create"), "the check runs before the release is created");
  assert.match(workflow, /if: failure\(\) \|\| cancelled\(\)\n\s+run: node scripts\/catalog\.mjs publish discard --revision "\$GITHUB_SHA"/);
});

test("B7: every pull request's catalog-validation builds the snapshot at its head and runs the contract check; an error fails it by entry id and field", async () => {
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/catalog-check.yml"), "utf8");
  assert.match(workflow, /validate --only rules --format github --base "\$\{\{ github\.event\.pull_request\.base\.sha \}\}" --revision "\$\{\{ github\.event\.pull_request\.head\.sha \}\}"/);
  assert.doesNotMatch(workflow, /--without-contract-check/);

  const clone = acceptanceClone();
  const passed = await catalog(clone.root, CHECK, { contract: realContract() });
  assert.equal(passed.code, 0, passed.out + passed.err);
  assert.match(passed.out, /^contract check: pencils-down@[0-9a-f]{40} \(catalog-contract-v1\)$/m);

  const failing = fakeContract({ status: 2, stdout: "error circuit-breaker strength: must be one of required, preferred, permitted, discouraged, prohibited\ncheck: 1 error, 0 warnings\n" });
  const failed = await catalog(clone.root, CHECK, { contract: failing });
  assert.notEqual(failed.code, 0);
  assert.match(failed.out, /circuit-breaker\.md {2}circuit-breaker strength: must be one of required/);
});

test("B8: a snapshot whose only findings are warnings passes the check, and each warning is shown by entry id and field", async () => {
  const clone = acceptanceClone();
  clone.write({
    ...sampleFiles(["plain-ftp"]),
    "catalog/domains/payments.md": domainMarkdown({ id: "payments", name: "Payments", description: "How applications take and refund payments." }),
    "catalog/technologies/card-gateway.md": entryMarkdown(
      { id: "card-gateway", kind: "TechnologyChoice", title: "Card gateway", strength: "Preferred", domains: ["payments"] },
      POSITIVE_SECTIONS,
    ),
  });
  commitAll(clone);
  const result = await catalog(clone.root, CHECK, { contract: realContract() });
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /Contract check: 0 errors, [1-9]\d* warnings?/);
  assert.match(result.out, /^warning .*card-gateway\.md {2}card-gateway concerns: /m);
  assert.match(result.out, /^warning .*plain-ftp\.md {2}plain-ftp agentConsiderations: /m);

  await buildSnapshot(clone);
  const check = await contractCheck(clone);
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /card-gateway concerns: /);
});

test("B9: a maintainer's snapshot from a revision is byte-identical to the one built from that revision's index, and the check names the check's commit", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  commitAll(clone);
  const fromRevision = (await buildSnapshot(clone)).text;
  await buildLocalIndex(clone.root);
  const fromIndex = (await buildSnapshot(clone, ["--index", "dist/semantic-index.json"])).text;
  assert.equal(fromRevision, fromIndex);
  const check = await contractCheck(clone);
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /^contract check: pencils-down@[0-9a-f]{40} \(catalog-contract-v1\)$/m);
});

test("B10: the format document attached to every release names the snapshot, its contract version, where the contract is published and the shared revision", () => {
  const text = readFileSync(join(REPO_ROOT, "docs/semantic-index-format.md"), "utf8");
  const section = text.slice(text.indexOf("## The catalog snapshot"));
  assert.match(section, /catalog-snapshot\.json/);
  assert.ok(section.includes(CONTRACT_VERSION), "names contract 1.0.0");
  assert.match(section, /pencils-down/);
  assert.match(section, /same `CatalogRevision`/);
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/publish-index.yml"), "utf8");
  assert.match(workflow, /cp docs\/semantic-index-format\.md .* dist\//);
});

// Outcome 3: catalog maintainers take on no extra maintenance

test("B11: entries written before this feature appear with every field the contract requires, and templates ask for nothing new", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  commitAll(clone);
  const { snapshot } = await buildSnapshot(clone);
  for (const entry of snapshot.entries) {
    for (const field of ["id", "title", "summary", "kind", "strength", "link", "applicability", "domain"]) assert.ok(field in entry, `${entry.id} has ${field}`);
  }
  const check = await contractCheck(clone);
  assert.match(check.out, /Contract check: 0 errors/);
  for (const name of ["pattern.md", "technology.md"]) assert.doesNotMatch(clone.read(`catalog/templates/${name}`), /concerns/, name);
});

test("B12: a domain's concerns must be CatalogConcern values; an unknown one fails naming file, field and allowed values; none is valid", async () => {
  const clone = acceptanceClone();
  assert.equal((await catalog(clone.root, CHECK)).code, 0);
  const domain = clone.read("catalog/domains/identity-and-access.md");
  clone.write({ "catalog/domains/identity-and-access.md": domain.replace("  - access", "  - auth") });
  const bad = await catalog(clone.root, CHECK);
  assert.notEqual(bad.code, 0);
  assert.match(bad.out, /identity-and-access\.md {2}concerns: .*"auth".*identity, storage, messaging, scheduling, integration, mobile, access, scaling, availability, backup, security, other|identity-and-access\.md {2}concerns: .*identity, storage.*"auth"/);
  clone.write({ "catalog/domains/identity-and-access.md": domain.replace(/concerns:\n(  - .*\n)+/, "") });
  assert.equal((await catalog(clone.root, CHECK)).code, 0);
});

test("B13: an entry's concerns are its domains' concerns in domain order, once each; with none it has no concerns field and only a warning", async () => {
  const clone = acceptanceClone();
  clone.write({
    ...contractSamples(),
    "catalog/domains/payments.md": domainMarkdown({ id: "payments", name: "Payments", description: "How applications take and refund payments." }),
    "catalog/technologies/card-gateway.md": entryMarkdown(
      { id: "card-gateway", kind: "TechnologyChoice", title: "Card gateway", strength: "Preferred", domains: ["payments"] },
      POSITIVE_SECTIONS,
    ),
  });
  commitAll(clone);
  const { snapshot } = await buildSnapshot(clone);
  assert.deepEqual(snapshotEntry(snapshot, "house-identity-provider").concerns, ["identity", "access", "integration"]);
  assert.equal("concerns" in snapshotEntry(snapshot, "card-gateway"), false);
  const check = await contractCheck(clone);
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /card-gateway concerns: /);
});

test("B14: the two seeded domains list their concerns", () => {
  const read = (name) => readFileSync(join(APPROVED_CATALOG_DIR, "domains", name), "utf8");
  assert.match(read("identity-and-access.md"), /concerns:\n {2}- identity\n {2}- access\n/);
  assert.match(read("integration.md"), /concerns:\n {2}- integration\n/);
});

// Outcome 4: the catalog's guidance is represented faithfully, and house mandates are published as required

test("B15: every approved entry appears once, sorted by id, with no domain records; an empty catalog gives an empty list that passes", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  commitAll(clone);
  const { snapshot } = await buildSnapshot(clone);
  const ids = snapshot.entries.map((e) => e.id);
  assert.equal(ids.length, 8);
  assert.deepEqual(ids, [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  assert.deepEqual(ids.filter((id) => ["integration", "identity-and-access"].includes(id)), []);

  const empty = acceptanceClone();
  empty.write({ "catalog/patterns/circuit-breaker.md": null });
  commitAll(empty);
  const none = await buildSnapshot(empty);
  assert.equal(none.code, 0, none.err);
  assert.deepEqual(none.snapshot.entries, []);
  assert.equal((await contractCheck(empty)).code, 0);
});

test("B16: an entry's required fields map from its index record", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["aws-batch"]));
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  const { snapshot } = await buildSnapshot(clone, ["--index", "dist/semantic-index.json"]);
  const batch = snapshotEntry(snapshot, "aws-batch");
  assert.deepEqual(
    { id: batch.id, title: batch.title, kind: batch.kind, strength: batch.strength, applicability: batch.applicability },
    { id: "aws-batch", title: "AWS Batch", kind: "technology", strength: "preferred", applicability: ["workload-type:batch"] },
  );
  assert.equal(batch.summary, entryRecord(index, "aws-batch").summary);
  assert.equal(batch.link, entryRecord(index, "aws-batch").link);
  const breaker = snapshotEntry(snapshot, "circuit-breaker");
  assert.equal(breaker.kind, "pattern");
  assert.deepEqual(breaker.applicability, []);
});

test("B17: each GuidanceStrength maps one to one onto the contract's lower-case scale", async () => {
  const clone = acceptanceClone();
  const files = {};
  for (const strength of ["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]) {
    const positive = ["Required", "Preferred", "Permitted"].includes(strength);
    files[`catalog/technologies/at-${strength.toLowerCase()}.md`] = entryMarkdown(
      { id: `at-${strength.toLowerCase()}`, kind: "TechnologyChoice", title: `At ${strength}`, strength, domains: ["integration"] },
      positive ? POSITIVE_SECTIONS : { Reason: "Kept only to show the strength." },
    );
  }
  clone.write(files);
  commitAll(clone);
  const { snapshot } = await buildSnapshot(clone);
  for (const strength of ["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]) {
    assert.equal(snapshotEntry(snapshot, `at-${strength.toLowerCase()}`).strength, strength.toLowerCase());
  }
});

test("B18: an entry's domain is its first listed domain, with its authority and contact route, or with the catalog's contact route when it has no authority", async () => {
  const clone = acceptanceClone();
  const identity = clone.read("catalog/domains/identity-and-access.md");
  clone.write({
    ...contractSamples(),
    "catalog/domains/identity-and-access.md": identity.replace("concerns:", "authority: Identity design authority\ncontactRoute: identity-design-authority channel\nconcerns:"),
  });
  commitAll(clone);
  const { snapshot } = await buildSnapshot(clone);
  assert.deepEqual(snapshotEntry(snapshot, "house-identity-provider").domain, {
    name: "Identity and access",
    authority: "Identity design authority",
    contact: "identity-design-authority channel",
  });
  assert.deepEqual(snapshotEntry(snapshot, "circuit-breaker").domain, { name: "Integration", contact: "Raise an issue in the architecture-catalog repository" });
});

test("B19: alternatives, agent considerations and sources carry over as the index gives them; empty ones are left out", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["plain-ftp", "managed-file-transfer", "aws-batch", "crew-roster-feed"]));
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  const { snapshot } = await buildSnapshot(clone, ["--index", "dist/semantic-index.json"]);
  assert.deepEqual(snapshotEntry(snapshot, "plain-ftp").alternatives, ["managed-file-transfer"]);
  assert.deepEqual(snapshotEntry(snapshot, "aws-batch").agentConsiderations, entryRecord(index, "aws-batch").agentConsiderations);
  assert.equal(snapshotEntry(snapshot, "aws-batch").agentConsiderations.length, 3);
  assert.deepEqual(snapshotEntry(snapshot, "crew-roster-feed").sources, entryRecord(index, "crew-roster-feed").sources);
  assert.equal(snapshotEntry(snapshot, "crew-roster-feed").sources.length, 2);
  assert.equal("agentConsiderations" in snapshotEntry(snapshot, "plain-ftp"), false);
  assert.equal("alternatives" in snapshotEntry(snapshot, "aws-batch"), false);
  assert.equal("sources" in snapshotEntry(snapshot, "aws-batch"), false);
});

test("B20: no entry carries status, sunset or the index's relationship fields", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  commitAll(clone);
  const { text } = await buildSnapshot(clone);
  for (const field of ["status", "sunset", "includedChoices", "relatedPatterns", "includedBy", "alternativeTo"]) assert.doesNotMatch(text, new RegExp(`"${field}"`), field);
});

test("B21: validation accepts Required, and refuses a strength off the scale with the allowed list", async () => {
  const clone = acceptanceClone();
  clone.write(contractSamples());
  const ok = await catalog(clone.root, CHECK);
  assert.equal(ok.code, 0, ok.out);
  clone.write({ [REQUIRED_FILE]: clone.read(REQUIRED_FILE).replace("strength: Required", "strength: Mandatory") });
  const bad = await catalog(clone.root, CHECK);
  assert.notEqual(bad.code, 0);
  assert.match(bad.out, /house-identity-provider\.md {2}strength: expected one of Required, Preferred, Permitted, Discouraged, Prohibited; found "Mandatory"/);
});

test("B22: a Required entry is positive: it needs a description and agent considerations, and the reviewer notice names it", async () => {
  const clone = acceptanceClone();
  const samples = contractSamples();
  const full = samples[REQUIRED_FILE];
  clone.write({ ...samples, [REQUIRED_FILE]: full.replace(/## Description\n\n.*\n\n/, "").replace(/## Agent considerations\n\n(- .*\n)+\n/, "") });
  const bad = await catalog(clone.root, CHECK);
  assert.notEqual(bad.code, 0);
  assert.match(bad.out, /house-identity-provider\.md .*Description/);
  assert.match(bad.out, /house-identity-provider\.md .*Agent considerations/);

  clone.write({ [REQUIRED_FILE]: full });
  const notice = await catalog(clone.root, ["notice", "--base", "origin/main", "--print"]);
  assert.equal(notice.code, 0);
  assert.match(notice.out, /House identity provider \(house-identity-provider\), strength: Required/);
  assert.match(notice.out, /Reject it if you judge its description or agent considerations too short/);
});

test("B23: the index records Required as format 1.1.0, valid against the v1 schema, and the format document says readers tolerate unknown strengths", async () => {
  const clone = acceptanceClone();
  clone.write(contractSamples());
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  assert.equal(index.formatVersion, "1.1.0");
  assert.equal(entryRecord(index, "house-identity-provider").strength, "Required");
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(JSON.parse(readFileSync(join(REPO_ROOT, "schemas/semantic-index.v1.schema.json"), "utf8")));
  assert.equal(validate(index), true, JSON.stringify(validate.errors));
  assert.match(readFileSync(join(REPO_ROOT, "docs/semantic-index-format.md"), "utf8"), /Readers must tolerate a `strength` value they do not know/);
});

test("B24: on a tie Required is listed before Preferred, a Required filter returns only Required, and a Required alternative is shown as (Required)", async () => {
  const clone = acceptanceClone();
  const samples = contractSamples();
  const twin = samples[REQUIRED_FILE].replace("id: house-identity-provider", "id: identity-twin").replace("strength: Required", "strength: Preferred");
  clone.write({ ...samples, "catalog/technologies/identity-twin.md": twin });
  commitAll(clone);
  await buildLocalIndex(clone.root);
  const query = "signs people in to every live online application through single sign-on";
  const all = await searchLocal(clone.root, [query]);
  assert.equal(all.code, 0, all.err);
  assert.ok(all.out.indexOf("id: house-identity-provider") < all.out.indexOf("id: identity-twin"), all.out);
  assert.match(all.out, /^1\. House identity provider — TechnologyChoice, strength: Required\n {3}id: house-identity-provider$/m);
  const required = await searchLocal(clone.root, ["--strength", "Required", query]);
  assert.match(required.out, /id: house-identity-provider/);
  assert.doesNotMatch(required.out, /id: identity-twin|Circuit breaker/);
  const prohibited = await searchLocal(clone.root, ["--strength", "Prohibited", "user names and passwords held by an application"]);
  assert.match(prohibited.out, /house-identity-provider \(Required\)/);
});

test("B25: the authoring and import skills propose Required only for a stated mandate, and the pull request quotes it", async () => {
  for (const skill of ["catalog-author", "catalog-import"]) {
    const text = readFileSync(join(REPO_ROOT, ".claude/skills", skill, "SKILL.md"), "utf8");
    assert.match(text, /Propose `Required` only when the maintainer, or (a source you cite|the repository you cite), states that the choice is mandatory/, skill);
    assert.match(text, /--mandate-file <file>/, skill);
  }
  const { renderDescription } = await import("../catalog/pr-description.mjs");
  const statement = "Every live application must sign people in with the house identity provider.";
  const description = renderDescription({
    route: "StructuredAuthoring",
    entries: [{ id: "house-identity-provider", title: "House identity provider", path: REQUIRED_FILE, change: "added" }],
    citations: [],
    fingerprint: null,
    mandate: statement,
  });
  assert.ok(description.includes(`> ${statement}`));
  assert.doesNotMatch(renderDescription({ route: "StructuredAuthoring", entries: [], citations: [], fingerprint: null }), /## Mandate/);
});

// Quality attributes

test("Q1: building the snapshot twice from one revision gives byte-identical files with no build time", async () => {
  const clone = acceptanceClone();
  clone.write({ ...sampleFiles(), ...contractSamples() });
  commitAll(clone);
  const first = (await buildSnapshot(clone)).text;
  const second = (await buildSnapshot(clone)).text;
  assert.equal(first, second);
  assert.doesNotMatch(first, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
});

test("Q2: building and checking the snapshot takes well under 60 seconds here", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  commitAll(clone);
  const started = Date.now();
  assert.equal((await buildSnapshot(clone)).code, 0);
  assert.equal((await contractCheck(clone)).code, 0);
  const seconds = (Date.now() - started) / 1000;
  assert.ok(seconds < 60, `took ${seconds} seconds`);
});

test("Q3: a catalog over 1,000 entries or 5 MB gets no snapshot, and the message names the limit and the size", async () => {
  const clone = acceptanceClone();
  await buildLocalIndex(clone.root);
  const index = JSON.parse(clone.read("dist/semantic-index.json"));
  const template = entryRecord(index, "circuit-breaker");
  const many = structuredClone(index);
  many.records = [...index.records.filter((r) => r.type !== "entry"), ...Array.from({ length: MAX_ENTRIES + 1 }, (_, i) => ({ ...template, id: `e-${String(i).padStart(4, "0")}`, key: `entry:e-${String(i).padStart(4, "0")}` }))];
  writeFileSync(join(clone.root, "dist/many.json"), JSON.stringify(many));
  const tooMany = await catalog(clone.root, ["snapshot", "--index", "dist/many.json", "--out", "dist/many-snapshot.json"]);
  assert.notEqual(tooMany.code, 0);
  assert.match(tooMany.err, /No snapshot was written: .*1,?000.*1,?001|No snapshot was written: .*1,?001.*1,?000/);

  const large = structuredClone(index);
  large.records = large.records.map((r) => (r.type === "entry" ? { ...r, summary: "x".repeat(MAX_BYTES) } : r));
  writeFileSync(join(clone.root, "dist/large.json"), JSON.stringify(large));
  const tooLarge = await catalog(clone.root, ["snapshot", "--index", "dist/large.json", "--out", "dist/large-snapshot.json"]);
  assert.notEqual(tooLarge.code, 0);
  assert.match(tooLarge.err, /No snapshot was written: .*(5 MB|5,?242,?880|bytes)/);
});

test("Q4: every value in the snapshot is already in the index at the same revision, and the secret scan covers the snapshot before release", async () => {
  const clone = acceptanceClone();
  clone.write({ ...sampleFiles(), ...contractSamples() });
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  const { snapshot } = await buildSnapshot(clone, ["--index", "dist/semantic-index.json"]);
  assert.deepEqual(valuesNotInIndex(snapshot, index), []);
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/publish-index.yml"), "utf8");
  assert.ok(workflow.indexOf("snapshot --index") < workflow.indexOf("gitleaks dir --redact --no-banner dist"));
  assert.ok(workflow.indexOf("gitleaks dir --redact --no-banner dist") < workflow.indexOf("publish create"));
});

test("Q5: the catalog's search reads a 1.0.0 index as well as a 1.1.0 one", async () => {
  const clone = acceptanceClone();
  const { index } = await buildLocalIndex(clone.root);
  const old = structuredClone(index);
  old.formatVersion = "1.0.0";
  delete old.catalog.vocabulary;
  for (const record of old.records) delete record.concerns;
  writeFileSync(join(clone.root, "dist/semantic-index.json"), JSON.stringify(old));
  const result = await searchLocal(clone.root, ["circuit breaker remote service failing"]);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /^1\. Circuit breaker/m);
});

test("Q6: publication refuses to release a snapshot and an index that name different commits", async () => {
  const clone = acceptanceClone();
  const first = clone.run("rev-parse", "HEAD");
  await buildLocalIndex(clone.root);
  await buildSnapshot(clone, ["--index", "dist/semantic-index.json"]);
  const second = commitAll(clone, "a later commit");
  const { runner, calls } = fakeRunner({});
  const result = await catalog(clone.root, ["publish", "create", "--revision", second, "--dir", "dist", "--contract-commit", "4f711add33108434004a6a8fe0068a5b89d6716d"], { runner });
  assert.notEqual(result.code, 0);
  assert.match(result.err, new RegExp(first.slice(0, 7)));
  assert.deepEqual(calls, [], "nothing was sent to GitHub");
});
