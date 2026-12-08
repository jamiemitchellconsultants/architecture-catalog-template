import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { makeGitHub } from "./github.mjs";
import { promoteRelease, releaseTag } from "./publish.mjs";
import { captureIo, fakeRunner } from "./test-support.mjs";

const NEW = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const OLD = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

const release = (id, revision, assets = []) => ({ id, tag_name: releaseTag(revision), target_commitish: revision, assets });

test("ADR 0009: discard deletes a release that is not latest, and its tag", async () => {
  const deleted = [];
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/latest": release(6, OLD),
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW),
    "DELETE repos/{owner}/{repo}/releases/7": () => { deleted.push("release"); return ""; },
    "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": () => { deleted.push("tag"); return ""; },
  });
  const c = captureIo({ runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.deepEqual(deleted, ["release", "tag"]);
  assert.equal(c.stdout(), "index-bbbbbbb: deleted the release and its tag\n");
});

test("ADR 0009: discard deletes a tag left without a release", async () => {
  const { runner } = fakeRunner({ "DELETE repos/{owner}/{repo}/git/refs/tags/index-bbbbbbb": "" });
  const c = captureIo({ runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.equal(c.stdout(), "index-bbbbbbb: deleted the tag; there was no release\n");
});

test("discard with nothing to discard says so and succeeds", async () => {
  const c = captureIo({ runner: fakeRunner({}).runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.equal(c.stdout(), "index-bbbbbbb: nothing to discard\n");
});

test("ADR 0009: discard keeps the latest release", async () => {
  const { runner, calls } = fakeRunner({ "GET repos/{owner}/{repo}/releases/latest": release(7, NEW) });
  const c = captureIo({ runner });
  assert.equal(await main(["publish", "discard", "--revision", NEW], c.io), EXIT.OK);
  assert.equal(c.stdout(), "index-bbbbbbb is the latest release, so it was kept\n");
  assert.ok(!calls.some((call) => call.args[2] === "DELETE"));
});

test("B1, Q6: promote refuses a release without the snapshot, naming it", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW, [{ id: 1, name: "semantic-index.json" }]),
  });
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /index-bbbbbbb does not carry catalog-snapshot\.json, so it is not marked latest/);
  assert.ok(!calls.some((call) => call.args[2] === "PATCH"));
});

test("B1, Q6: promote refuses a release with neither file, naming both", () => {
  const { runner } = fakeRunner({ "GET repos/{owner}/{repo}/releases/tags/index-bbbbbbb": release(7, NEW) });
  assert.throws(() => promoteRelease(makeGitHub(runner), NEW), /does not carry semantic-index\.json and catalog-snapshot\.json/);
});
