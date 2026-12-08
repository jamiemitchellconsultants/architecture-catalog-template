// Acceptance, local layer: the behaviours of outcome 4, make it quicker for maintainers to turn a
// broad description into a well-structured entry. Each test automates the walkthrough of the same
// id in 05-acceptance.md.
//
// The authoring and import skills are agent judgement over fixed toolkit steps (ADR 0006). What
// an agent decides cannot be tested deterministically, so for B28, B30, B32 and B52 to B54 these
// tests check two things: the skill tells the agent to do what the behaviour promises, in every
// agent tool's copy of the skill, and each toolkit step the skill relies on behaves as promised.
// The walkthroughs check the agent's part.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { entryPassage } from "../catalog/index-builder.mjs";
import { loadCatalog } from "../catalog/model.mjs";
import { workingTreeSource } from "../catalog/sources.mjs";
import { fakeRunner, tempDir } from "../catalog/test-support.mjs";
import { REQUIRED_CHECKS } from "../catalog/required-checks.mjs";
import { changeGroupRepository, makeGroupRepository, sampleFiles } from "./fixtures.mjs";
import { acceptanceClone, buildLocalIndex, catalog, CHECK, commitAll, isInside, NEEDS_MODEL, REPO_ROOT } from "./support.mjs";

const SKILL_FOLDERS = [".claude/skills", ".agents/skills", ".kiro/skills"];

/**
 * @param {string} name  A skill's folder name, such as catalog-author.
 * @returns {string} The skill's instructions, after checking every agent tool's copy is the same.
 */
function skill(name) {
  const copies = SKILL_FOLDERS.map((folder) => readFileSync(join(REPO_ROOT, folder, name, "SKILL.md"), "utf8"));
  for (const copy of copies.slice(1)) assert.equal(copy, copies[0], `every agent tool has the same ${name} skill`);
  return copies[0];
}

/**
 * Runs propose with a fake GitHub that opens pull request 7.
 * @param {string} cwd
 * @param {string[]} args  Arguments after "propose".
 * @returns {Promise<{code: number, out: string, err: string, pulls: object[]}>}
 */
async function propose(cwd, args) {
  const pulls = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/pulls": (_args, options) => {
      pulls.push(JSON.parse(options.input));
      return { number: 7, html_url: "https://github.com/example-org/architecture-catalog/pull/7" };
    },
  });
  return { ...(await catalog(cwd, ["propose", ...args], { runner })), pulls };
}

/**
 * Fetches a group repository for an import, as the import skill's first step does.
 * @param {string} cwd  The catalog's clone.
 * @param {string[]} args  Options after "import-fetch".
 * @returns {Promise<{code: number, out: string, err: string, dir: string|undefined}>} dir is the
 *   fetched folder, when there is one.
 */
async function importFetch(cwd, args) {
  const result = await catalog(cwd, ["import-fetch", ...args]);
  return { ...result, dir: result.out.match(/ into (\S+)\n/)?.[1] };
}

/**
 * Writes the crew roster feed entry citing the sample group repository at a revision.
 * @param {ReturnType<typeof acceptanceClone>} clone
 * @param {string} repository  The group repository's folder.
 * @param {string} revision  The revision cited.
 * @returns {string} The entry's path.
 */
function citeGroupRepository(clone, repository, revision) {
  const path = "catalog/technologies/crew-roster-feed.md";
  const text = sampleFiles(["crew-roster-feed"])[path]
    .replace("repository: example-org/crew-systems-knowledge", `repository: ${repository}`)
    .replace("revision: 0123456789abcdef0123456789abcdef01234567", `revision: ${revision}`);
  clone.write({ [path]: text });
  return path;
}

test("B25: each kind's template marks what is required and optional, and an unfinished copy fails, listing each section to complete or remove", async () => {
  const clone = acceptanceClone();
  for (const [kind, id, title] of [["technology", "event-streaming", "Event streaming"], ["pattern", "event-sourcing", "Event sourcing"]]) {
    const created = await catalog(clone.root, ["new", "--kind", kind, "--id", id, "--title", title]);
    assert.equal(created.code, 0);
    const folder = kind === "pattern" ? "patterns" : "technologies";
    assert.match(created.out, new RegExp(`Created catalog/${folder}/${id}\\.md`));
    const guidance = clone.read(`catalog/${folder}/${id}.md`).match(/^> Guidance: .+$/gm);
    assert.ok(guidance.length >= 5);
    for (const line of guidance) assert.match(line, /^> Guidance: (Required for every entry|Required for a Required, Preferred or Permitted entry|Required for a Discouraged or Prohibited entry|Optional)/);
    const { code, out } = await catalog(clone.root, CHECK);
    assert.equal(code, 2);
    for (const section of ["Description", "Agent considerations", "Reason", "When to use", "When not to use", "Trade-offs"]) {
      assert.match(out, new RegExp(`${id}\\.md {2}${section}: this section still holds the template's guidance text`));
    }
    assert.match(out, new RegExp(`${id}\\.md {2}owner: this field still holds the template's placeholder`), "optional fields are listed too");
    clone.write({ [`catalog/${folder}/${id}.md`]: null });
  }
});

test("B26: every route ends in a pull request that runs the same required checks, and catalog changes need an assigned approver", () => {
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/catalog-check.yml"), "utf8");
  assert.match(workflow, /^on:\n {2}pull_request:\n {4}types: \[opened, synchronize, reopened, edited\]\n/m, "it runs on every pull request, with no path filter");
  for (const check of REQUIRED_CHECKS) assert.match(workflow, new RegExp(`^ {4}name: ${check}$`, "m"));
  assert.deepEqual(REQUIRED_CHECKS, ["catalog-validation", "catalog-secret-scan", "catalog-generated-text"]);
  assert.match(readFileSync(join(REPO_ROOT, ".github/CODEOWNERS"), "utf8"), /^\/catalog\/ @\S+/m);
  for (const name of ["catalog-author", "catalog-import"]) assert.match(skill(name), /node scripts\/catalog\.mjs propose --branch/);
});

test("B27: a local validate reports what the pull request's checks would, each under its own heading", async () => {
  const clone = acceptanceClone();
  const files = sampleFiles(["aws-batch"]);
  files["catalog/technologies/aws-batch.md"] = files["catalog/technologies/aws-batch.md"].replace("strength: Preferred", "strength: Recommended");
  clone.write(files);
  const local = await catalog(clone.root, ["validate", "--base", "origin/main"]);
  const rulesJob = await catalog(clone.root, ["validate", "--only", "rules", "--base", "origin/main"]);
  const generatedJob = await catalog(clone.root, ["build", "--check"]);
  assert.equal(local.code, 2);
  assert.ok(local.out.startsWith(rulesJob.out), "the validation rules report what the catalog-validation job reports");
  assert.match(local.out, /^Generated text: /m);
  assert.notEqual(generatedJob.code, 0, "the generated-text job fails too, and validate says so");
  assert.match(local.out, /^Secret scan: /m);
});

test("B28: the authoring skill asks for strength and domain rather than inventing them, proposes agent considerations, and starts from the template", async () => {
  const text = skill("catalog-author");
  assert.match(text, /Never invent the strength or the `GuidanceDomain`, or any other required item you cannot infer from the description\. Ask for it\./);
  assert.match(text, /propose "Agent considerations"/);
  assert.match(text, /Ask the maintainer to confirm or change each bullet/);
  const clone = acceptanceClone();
  assert.equal((await catalog(clone.root, ["new", "--kind", "pattern", "--id", "retry-with-backoff", "--title", "Retry with backoff"])).code, 0);
});

test("B29: a draft's citations are checked to respond, and the pull request description lists them for the reviewer", async () => {
  const server = createServer((request, response) => {
    response.writeHead(request.url === "/missing" ? 404 : 200);
    response.end();
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const clone = acceptanceClone();
    const good = await catalog(clone.root, ["check-urls", `${base}/pattern`]);
    assert.equal(good.code, 0, good.out);
    const bad = await catalog(clone.root, ["check-urls", `${base}/pattern`, `${base}/missing`]);
    assert.equal(bad.code, 2, "an address that does not respond fails the check");
    assert.match(bad.out, /missing/);
  } finally {
    server.close();
  }
  const clone = acceptanceClone();
  clone.write(sampleFiles(["crew-roster-feed"]));
  const dryRun = await propose(clone.root, ["--branch", "catalog/add-crew-roster-feed", "--route", "StructuredAuthoring", "--dry-run"]);
  assert.equal(dryRun.code, 0, dryRun.out + dryRun.err);
  assert.match(dryRun.out, /## Sources\n/);
  assert.match(dryRun.out, /Event-driven architecture, AWS.*https:\/\/aws\.amazon\.com\/event-driven-architecture\//);
  assert.match(skill("catalog-author"), /Never cite an address that `check-urls` has not confirmed responds in this session\./);
});

test("B30: the authoring skill links what the catalog holds by id, names the rest as references and candidate future entries, and records alternatives", () => {
  const text = skill("catalog-author");
  assert.match(text, /if the catalog holds it, link to it by its file/);
  assert.match(text, /if it does not, name it only as a cited external reference, and keep it on a list of candidate future entries/);
  assert.match(text, /Where the description is an alternative to an existing `Discouraged` or `Prohibited` entry, list that entry under "Alternative to"/);
  assert.match(text, /Never change another entry's file to record a relationship/);
});

test("B31: an accepted draft is validated before anything is pushed, a failing one pushes nothing, and an abandoned one is never pushed", async () => {
  const branch = "catalog/add-aws-batch";
  const failing = acceptanceClone();
  const bad = sampleFiles(["aws-batch"]);
  bad["catalog/technologies/aws-batch.md"] = bad["catalog/technologies/aws-batch.md"].replace("strength: Preferred", "strength: Recommended");
  failing.write(bad);
  const refused = await propose(failing.root, ["--branch", branch]);
  assert.equal(refused.code, 2);
  assert.match(refused.out, /Nothing was saved|nothing was (committed|pushed)/i);
  assert.equal(failing.remote("branch", "--list", branch), "", "nothing was pushed");
  assert.equal(refused.pulls.length, 0);

  const abandoned = acceptanceClone();
  abandoned.write(sampleFiles(["aws-batch"]));
  abandoned.write({ "catalog/technologies/aws-batch.md": null });
  assert.equal(abandoned.remote("branch", "--list", branch), "", "an abandoned draft is never pushed");

  const accepted = acceptanceClone();
  accepted.write(sampleFiles(["aws-batch"]));
  const opened = await propose(accepted.root, ["--branch", branch]);
  assert.equal(opened.code, 0, opened.out + opened.err);
  assert.match(opened.out, /Pushed catalog\/add-aws-batch and opened pull request https:\/\//);
  assert.notEqual(accepted.remote("branch", "--list", branch), "", "the branch was pushed after validation passed");
  assert.equal(opened.pulls.length, 1);
  assert.match(opened.pulls[0].body, /AI-Fingerprint: sha256:[0-9a-f]{12}/);
});

test("B32: a description at or above the duplicate threshold is marked as a likely duplicate, and the skill offers a change keeping its id", async () => {
  const clone = acceptanceClone();
  await buildLocalIndex(clone.root);
  // A draft saying what Circuit breaker says, as the fake embedder sees it.
  const draft = entryPassage(loadCatalog(workingTreeSource(clone.root)).entries.find((entry) => entry.id === "circuit-breaker"));
  const { code, out } = await catalog(clone.root, ["similar", "--index", "dist/semantic-index.json", "--text", draft]);
  assert.equal(code, 0);
  assert.match(out, /circuit-breaker — Circuit breaker \(ArchitecturePattern, strength: Preferred\) — likely duplicate/);
  const text = skill("catalog-author");
  assert.match(text, /offer to draft a change to it instead of a new entry\. If the maintainer chooses the change, the draft changes that entry and keeps its id/);
});

test("B32: with the real model, Circuit breaker's own description is marked as a likely duplicate", { skip: NEEDS_MODEL }, async () => {
  const clone = acceptanceClone();
  await buildLocalIndex(clone.root, { real: true });
  const text = "A circuit breaker stops an application calling a remote service that keeps failing or timing out. After a set number of failures the breaker opens and calls fail at once, so one slow or broken downstream service cannot take the whole application down.";
  const { out } = await catalog(clone.root, ["similar", "--index", "dist/semantic-index.json", "--model-dir", process.env.CATALOG_MODEL_DIR, "--text", text]);
  assert.match(out, /circuit-breaker — .* — likely duplicate/, out);
});

test("B52: an import reads one named repository at one recorded revision, outside the catalog's clone, with no Confluence access", async () => {
  const clone = acceptanceClone();
  const group = join(tempDir("acceptance-group-"), "crew-systems-knowledge");
  const revision = makeGroupRepository(group);
  const fetched = await importFetch(clone.root, ["--repository", group]);
  assert.equal(fetched.code, 0, fetched.err);
  assert.match(fetched.out, new RegExp(`^Fetched ${group} at ${revision} into `, "m"));
  assert.ok(fetched.dir && !isInside(clone.root, fetched.dir), "the fetched folder is outside the catalog's clone");
  assert.equal(readFileSync(join(fetched.dir, "pages/roster-integration.md"), "utf8").includes("AWS Transfer Family"), true);
  const text = skill("catalog-import");
  assert.match(text, /Never contact Confluence, and never ask for a Confluence credential/);
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned/);
  assert.equal((await catalog(clone.root, ["import-fetch", "--discard", fetched.dir])).code, 0);
  assert.equal(existsSync(fetched.dir), false);
});

test("B53: a missing repository, revision or path is reported, nothing is drafted or pushed, and missing paths among several are skipped", async () => {
  const clone = acceptanceClone();
  const group = join(tempDir("acceptance-group-"), "crew-systems-knowledge");
  makeGroupRepository(group);
  const noRepo = await importFetch(clone.root, ["--repository", join(tempDir(), "no-such-repository")]);
  assert.equal(noRepo.code, 2);
  assert.match(noRepo.out + noRepo.err, /does not exist, or you cannot read it with your own Git access.*nothing was fetched or pushed/s);
  const noRevision = await importFetch(clone.root, ["--repository", group, "--revision", "v9"]);
  assert.equal(noRevision.code, 2);
  assert.match(noRevision.out + noRevision.err, /revision v9 does not exist/);
  const somePaths = await importFetch(clone.root, ["--repository", group, "--paths", "pages/roster-integration.md,pages/missing.md"]);
  assert.equal(somePaths.code, 0);
  assert.match(somePaths.out, /^Read: pages\/roster-integration\.md$/m);
  assert.match(somePaths.out, /^Missing at [0-9a-f]{40}: pages\/missing\.md$/m);
  await catalog(clone.root, ["import-fetch", "--discard", somePaths.dir]);
  assert.match(skill("catalog-import"), /If you find no architecture or tooling information there, tell the maintainer so/);
});

test("B54: what a repository says about an entry the catalog holds is matched to that entry, and the skill links it by id instead of drafting a duplicate", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["managed-file-transfer", "plain-ftp"]));
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  await buildLocalIndex(clone.root);
  const page = "Files from the ground-handling partners arrive through AWS Transfer Family over SFTP. Plain FTP is not allowed.";
  const { out } = await catalog(clone.root, ["similar", "--index", "dist/semantic-index.json", "--text", page]);
  assert.match(out.split("\n")[1], /managed-file-transfer|plain-ftp/, out);
  assert.match(skill("catalog-import"), /draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source/);
});

test("B55: re-importing changed cited content proposes a change to the same entry, with each difference, and the new revision to cite", async () => {
  const clone = acceptanceClone();
  const group = join(tempDir("acceptance-group-"), "crew-systems-knowledge");
  const first = makeGroupRepository(group);
  const path = citeGroupRepository(clone, group, first);
  clone.write({ [path]: clone.read(path).replace("without polling the rostering system.", "without polling the rostering system, as the crew systems team asked.") });
  commitAll(clone, "hand edit");
  const second = changeGroupRepository(group, "b55");
  const fetched = await importFetch(clone.root, ["--repository", group]);
  const { code, out } = await catalog(clone.root, ["import-compare", "--entry", "crew-roster-feed", "--dir", fetched.dir]);
  await catalog(clone.root, ["import-fetch", "--discard", fetched.dir]);
  assert.equal(code, 0);
  assert.match(out, new RegExp(`pages/roster-integration\\.md, cited at ${first}: changed`));
  assert.match(out, /^\+.*FTPS is allowed only for the two legacy partners\.$/m);
  assert.match(out, /which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen/);
  assert.match(out, new RegExp(`Draft a change to crew-roster-feed; update each citation's revision to ${second}\\.`));
});

test("B56: re-importing when only other paths changed reports the cited content unchanged and needs no pull request", async () => {
  const clone = acceptanceClone();
  const group = join(tempDir("acceptance-group-"), "crew-systems-knowledge");
  const first = makeGroupRepository(group);
  citeGroupRepository(clone, group, first);
  commitAll(clone);
  changeGroupRepository(group, "b56");
  const fetched = await importFetch(clone.root, ["--repository", group]);
  const { code, out } = await catalog(clone.root, ["import-compare", "--entry", "crew-roster-feed", "--dir", fetched.dir]);
  await catalog(clone.root, ["import-fetch", "--discard", fetched.dir]);
  assert.equal(code, 0);
  assert.match(out, new RegExp(`pages/roster-integration\\.md, cited at ${first}: unchanged`));
  assert.match(out, /The cited content has not changed since it was cited\. No pull request is needed\./);
});

test("B57: the description states who can read an imported entry and records the maintainer's confirmation, and the reviewer notice says whether it is there", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles(["crew-roster-feed"]));
  const confirmation = join(tempDir(), "owner-team-confirmation.txt");
  writeFileSync(confirmation, "The crew systems owner team allows this to be read by everyone who can read the catalog.\n");
  const confirmed = await propose(clone.root, ["--branch", "catalog/import-crew", "--route", "RepositoryImport", "--confirmation-file", confirmation, "--dry-run"]);
  assert.equal(confirmed.code, 0, confirmed.err);
  assert.match(confirmed.out, /## Publication of group repository material\n\nOnce merged, anyone with read access to the catalog's repository can read these entries\.\n\nOwner team confirmation: The crew systems owner team allows this/);
  const body = join(tempDir(), "body.md");
  writeFileSync(body, confirmed.out);
  const recorded = await catalog(clone.root, ["notice", "--base", "origin/main", "--print", "--body-file", body]);
  assert.match(recorded.out, /Crew roster feed \(crew-roster-feed\), from example-org\/crew-systems-knowledge/);
  assert.match(recorded.out, /The description records the maintainer's confirmation/);

  const unconfirmed = await propose(clone.root, ["--branch", "catalog/import-crew", "--route", "RepositoryImport", "--dry-run"]);
  assert.match(unconfirmed.out, /Owner team confirmation: not recorded/);
  writeFileSync(body, unconfirmed.out);
  const missing = await catalog(clone.root, ["notice", "--base", "origin/main", "--print", "--body-file", body]);
  assert.match(missing.out, /The description does not record the maintainer's confirmation .* Decide whether to approve without it\./);
});

test("B58: content the import cannot read is listed by the fetch, against each draft, and in the pull request description", async () => {
  const clone = acceptanceClone();
  const group = join(tempDir("acceptance-group-"), "crew-systems-knowledge");
  makeGroupRepository(group);
  const fetched = await importFetch(clone.root, ["--repository", group]);
  await catalog(clone.root, ["import-fetch", "--discard", fetched.dir]);
  assert.match(fetched.out, /^ {2}attachments\/roster-flow\.png: an image$/m);
  assert.match(fetched.out, /^ {2}pages\/meeting-notes\.md: marked by the export as not converted, on line 9$/m);
  clone.write(sampleFiles(["crew-roster-feed"]));
  const unreadable = join(tempDir(), "unreadable.json");
  writeFileSync(unreadable, JSON.stringify({ "crew-roster-feed": [{ path: "attachments/roster-flow.png", reason: "an image" }] }));
  const { code, out, err } = await propose(clone.root, ["--branch", "catalog/import-crew", "--route", "RepositoryImport", "--unreadable-file", unreadable, "--dry-run"]);
  assert.equal(code, 0, err);
  assert.match(out, /## Content the import could not read\n\nThe import could not read this content\. Each draft makes no claim that depends on the content listed under it\.\n\n- Crew roster feed \(crew-roster-feed\):\n {2}- attachments\/roster-flow\.png: an image/);
  assert.match(skill("catalog-import"), /Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read/);
});
