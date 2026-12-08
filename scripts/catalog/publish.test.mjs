import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { makeGitHub } from "./github.mjs";
import { createOrRefreshRelease, discardRelease, promoteRelease, pruneReleases, releaseBody, releaseTag, revisionProblems } from "./publish.mjs";
import { captureIo, fakeRunner, tempDir, writeFiles } from "./test-support.mjs";

const NEW = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const OLD = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const CHECK = "4f711add33108434004a6a8fe0068a5b89d6716d";
const UPLOAD = "https://uploads.github.com/repos/o/r/releases/7/assets";
const BOTH = [{ id: 1, name: "semantic-index.json" }, { id: 2, name: "catalog-snapshot.json" }];

function release(id, revision, extra = {}) {
  return {
    id,
    tag_name: releaseTag(revision),
    target_commitish: revision,
    upload_url: `https://uploads.github.com/repos/o/r/releases/${id}/assets{?name,label}`,
    assets: [],
    created_at: "2026-12-05T10:00:00Z",
    ...extra,
  };
}

/**
 * @param {{indexRevision?: string, snapshotRevision?: string}} [revisions]
 * @returns {string} A dist folder with the index, the snapshot and the format document.
 */
function distFolder({ indexRevision = NEW, snapshotRevision = NEW } = {}) {
  const dir = tempDir();
  writeFiles(dir, {
    "semantic-index.json": JSON.stringify({ catalogRevision: indexRevision }),
    "catalog-snapshot.json": JSON.stringify({ revision: snapshotRevision }),
    "semantic-index-format.md": "# Format\n",
  });
  return dir;
}

const FILES = (dir) => ["catalog-snapshot.json", "semantic-index-format.md", "semantic-index.json"].map((name) => join(dir, name));

test("releaseTag uses the first seven characters of the revision", () => {
  assert.equal(releaseTag(NEW), "index-bbbbbbb");
});

test("ADR 0009: the release description names the revision and the contract check commit", () => {
  assert.equal(
    releaseBody(NEW, CHECK),
    `Catalog revision: ${NEW}\n\nThe SemanticIndex and CatalogSnapshot of the architecture catalog at this revision, built by the publish-index workflow.\n\nContract check: pencils-down@${CHECK} (catalog-contract-v1)`,
  );
});

test("B5, Q6: the index, the snapshot and the release must name one commit", () => {
  assert.deepEqual(revisionProblems({ revision: NEW, index: { catalogRevision: NEW }, snapshot: { revision: NEW } }), []);
  assert.deepEqual(revisionProblems({ revision: NEW, index: { catalogRevision: OLD }, snapshot: { revision: NEW } }), [`semantic-index.json names catalogRevision ${OLD}, not ${NEW}`]);
  assert.deepEqual(revisionProblems({ revision: NEW, index: { catalogRevision: NEW }, snapshot: null }), [`catalog-snapshot.json names revision nothing, not ${NEW}`]);
});

test("B1, B12: a new release is created for the revision, not marked latest, and every file is uploaded", () => {
  const dir = distFolder();
  const { runner, calls } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": (args, options) => {
      const body = JSON.parse(options.input);
      assert.equal(body.tag_name, "index-bbbbbbb");
      assert.equal(body.target_commitish, NEW);
      assert.equal(body.make_latest, "false");
      assert.equal(body.body, releaseBody(NEW, CHECK));
      return release(7, NEW);
    },
    [`POST ${UPLOAD}?name=catalog-snapshot.json`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index-format.md`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index.json`]: "{}",
  });
  const result = createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK });
  assert.deepEqual(result, { tag: "index-bbbbbbb", id: 7, uploaded: ["catalog-snapshot.json", "semantic-index-format.md", "semantic-index.json"] });
  const upload = calls.find((c) => c.args[3] === `${UPLOAD}?name=semantic-index.json`);
  assert.deepEqual(upload.args.slice(4), ["-H", "Content-Type: application/json", "--input", join(dir, "semantic-index.json")]);
});

test("a re-run for a release that is not latest replaces assets of the same name and the description", () => {
  const dir = distFolder();
  const deleted = [];
  const patched = [];
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: [{ id: 99, name: "semantic-index.json" }] }),
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    "PATCH repos/{owner}/{repo}/releases/7": (args, options) => { patched.push(JSON.parse(options.input)); return "{}"; },
    "DELETE repos/{owner}/{repo}/releases/assets/99": () => { deleted.push(99); return ""; },
    [`POST ${UPLOAD}?name=semantic-index.json`]: "{}",
  });
  createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: [join(dir, "semantic-index.json")], contractCommit: CHECK });
  assert.deepEqual(deleted, [99]);
  assert.deepEqual(patched, [{ body: releaseBody(NEW, CHECK) }]);
});

test("ADR 0009: the latest release is never refreshed, so a re-run cannot strip a file from it", () => {
  const dir = distFolder();
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(7, NEW, { assets: BOTH }),
  });
  assert.throws(() => createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK }), /index-bbbbbbb is already the latest release, so it is not refreshed/);
  assert.ok(!calls.some((c) => ["POST", "PATCH", "DELETE"].includes(c.args[2])));
});

test("B1, Q6, ADR 0009: a failed upload deletes the release and its tag, then fails", () => {
  const dir = distFolder();
  const deleted = [];
  let lookups = 0;
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": release(7, NEW),
    [`POST ${UPLOAD}?name=catalog-snapshot.json`]: "{}",
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": () => {
      lookups += 1;
      if (lookups === 1) throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { stderr: "gh: Not Found (HTTP 404)" });
      return release(7, NEW);
    },
    "DELETE repos/{owner}/{repo}/releases/7": () => { deleted.push("release"); return ""; },
    "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": () => { deleted.push("tag"); return ""; },
  });
  assert.throws(
    () => createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK }),
    /index-bbbbbbb could not be completed, so the release and its tag were deleted: .*semantic-index-format\.md/,
  );
  assert.deepEqual(deleted, ["release", "tag"]);
});

test("ADR 0009: a failed creation still deletes a tag it may have left", () => {
  const dir = distFolder();
  const deleted = [];
  const { runner } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": () => { throw Object.assign(new Error("boom"), { stderr: "HTTP 502" }); },
    "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": () => { deleted.push("tag"); return ""; },
  });
  assert.throws(() => createOrRefreshRelease(makeGitHub(runner), { revision: NEW, files: FILES(dir), contractCommit: CHECK }), /could not be completed/);
  assert.deepEqual(deleted, ["tag"]);
});

test("ADR 0009: discarding never touches the latest release", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(7, NEW, { assets: BOTH }),
  });
  assert.deepEqual(discardRelease(makeGitHub(runner), NEW), { removed: false, message: "index-bbbbbbb is the latest release, so it was kept" });
  assert.ok(!calls.some((c) => c.args[2] === "DELETE"));
});

test("promotion marks the release latest when there is no latest release", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "PATCH repos/{owner}/{repo}/releases/7": "{}",
  });
  assert.equal(promoteRelease(makeGitHub(runner), NEW).promoted, true);
  const patch = calls.find((c) => c.args[2] === "PATCH");
  assert.deepEqual(JSON.parse(patch.options.input), { make_latest: "true" });
});

test("promotion marks the release latest when the latest is from an older commit", () => {
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    [`GET repos/{owner}/{repo}/compare/${OLD}...${NEW}`]: { status: "ahead" },
    "PATCH repos/{owner}/{repo}/releases/7": "{}",
  });
  assert.equal(promoteRelease(makeGitHub(runner), NEW).promoted, true);
});

test("B13: promotion never replaces a newer commit's release", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-aaaaaaa": release(6, OLD, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(7, NEW),
    [`GET repos/{owner}/{repo}/compare/${NEW}...${OLD}`]: { status: "behind" },
  });
  const result = promoteRelease(makeGitHub(runner), OLD);
  assert.equal(result.promoted, false);
  assert.match(result.message, /index-bbbbbbb .*stays latest/);
  assert.ok(!calls.some((c) => c.args[2] === "PATCH"));
});

test("promotion of a revision that has diverged from the latest's fails and changes nothing", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, { assets: BOTH }),
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    [`GET repos/{owner}/{repo}/compare/${OLD}...${NEW}`]: { status: "diverged" },
  });
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /diverged/);
  assert.ok(!calls.some((c) => c.args[2] === "PATCH"));
});

test("promotion without a release for the revision fails", () => {
  const { runner } = fakeRunner({});
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /no release index-bbbbbbb/);
});

test("pruning keeps the newest ten index releases and the latest, and deletes the rest with their tags", () => {
  const releases = Array.from({ length: 12 }, (_, i) =>
    release(100 + i, `${String(i).padStart(2, "0")}${"c".repeat(38)}`, { created_at: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z` }),
  );
  releases.push({ id: 1, tag_name: "v1.0.0", created_at: "2026-01-01T00:00:00Z" });
  const deleted = [];
  const responses = {
    "GET repos/{owner}/{repo}/releases?per_page=100&page=1": releases,
    "GET repos/{owner}/{repo}/releases/latest": releases[0],
  };
  for (const r of releases) {
    responses[`DELETE repos/{owner}/{repo}/releases/${r.id}`] = () => { deleted.push(r.tag_name); return ""; };
    responses[`DELETE repos/{owner}/{repo}/git/refs/tags/${r.tag_name}`] = "";
  }
  const { runner } = fakeRunner(responses);
  const removed = pruneReleases(makeGitHub(runner), 10);
  assert.deepEqual(removed, [releases[1].tag_name]);
  assert.deepEqual(deleted, [releases[1].tag_name]);
});

test("the publish subcommand creates a release from a folder, with the contract check commit", async () => {
  const dir = distFolder();
  const { runner, calls } = fakeRunner({
    "POST repos/{owner}/{repo}/releases": release(7, NEW),
    [`POST ${UPLOAD}?name=catalog-snapshot.json`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index-format.md`]: "{}",
    [`POST ${UPLOAD}?name=semantic-index.json`]: "{}",
  });
  const c = captureIo({ cwd: dir, runner });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", ".", "--contract-commit", CHECK], c.io), EXIT.OK);
  assert.match(c.stdout(), /index-bbbbbbb: uploaded catalog-snapshot\.json, semantic-index-format\.md, semantic-index\.json/);
  for (const call of calls) {
    assert.equal(call.args[0], "api");
    assert.ok(!call.args.includes("graphql"));
  }
});

test("B5, Q6: publish create refuses files that name another commit, before calling GitHub", async () => {
  const { runner, calls } = fakeRunner({});
  const c = captureIo({ cwd: distFolder({ snapshotRevision: OLD }), runner });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", ".", "--contract-commit", CHECK], c.io), EXIT.FAILED);
  assert.match(c.stderr(), new RegExp(`catalog-snapshot\\.json names revision ${OLD}, not ${NEW}`));
  assert.deepEqual(calls, []);
});

test("B1: publish create refuses a folder without the snapshot", async () => {
  const dir = distFolder();
  writeFiles(dir, { "catalog-snapshot.json": null });
  const c = captureIo({ cwd: dir, runner: fakeRunner({}).runner });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", ".", "--contract-commit", CHECK], c.io), EXIT.FAILED);
  assert.match(c.stderr(), /has no catalog-snapshot\.json/);
});

test("publish create needs the contract check commit", async () => {
  const c = captureIo({ cwd: distFolder() });
  assert.equal(await main(["publish", "create", "--revision", NEW, "--dir", "."], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--contract-commit must be a full 40-character commit/);
});

test("the publish subcommand needs a known action", async () => {
  const c = captureIo();
  assert.equal(await main(["publish", "upload"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /create, discard, promote or prune/);
});

test("B30: the description says how many entries are sample content, and nothing when none are", () => {
  assert.doesNotMatch(releaseBody(NEW, CHECK), /sample content/);
  assert.doesNotMatch(releaseBody(NEW, CHECK, 0), /sample content/);
  assert.match(releaseBody(NEW, CHECK, 1), /^Sample content: 1 entry in this release is invented sample content from architecture-catalog-template, not guidance about a real organisation\.$/m);
  assert.match(releaseBody(NEW, CHECK, 6), /^Sample content: 6 entries in this release are invented sample content from architecture-catalog-template, not guidance about a real organisation\.$/m);
});
