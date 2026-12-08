import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeGitHub } from "./github.mjs";
import { assetPath, cacheRoot, FetchError, fetchLatestIndex } from "./fetch-index.mjs";
import { fakeRunner, tempDir } from "./test-support.mjs";

const OLD = "1".repeat(40);
const NEW = "2".repeat(40);
const LATEST = "GET repos/{owner}/{repo}/releases/latest";

/**
 * A release as the REST API describes it, and the bytes of each of its assets.
 * @param {string} revision
 * @param {number} firstId  The first asset's id; the others follow.
 * @returns {{release: object, bodies: Record<string, string>}} bodies is keyed "GET <asset path>".
 */
function published(revision, firstId) {
  const files = {
    "semantic-index.json": JSON.stringify({ catalogRevision: revision, records: [], vectorSets: [] }),
    "model__config.json": "{}",
    "model__onnx__model_quantized.onnx": `weights for ${revision}`,
    "quality-report.md": "# Search quality report\n",
  };
  const assets = Object.entries(files).map(([name, text], i) => ({ id: firstId + i, name, size: Buffer.byteLength(text) }));
  const bodies = Object.fromEntries(assets.map((asset) => [`GET repos/{owner}/{repo}/releases/assets/${asset.id}`, files[asset.name]]));
  return { release: { id: firstId, tag_name: `index-${revision.slice(0, 7)}`, target_commitish: revision, assets }, bodies };
}

/**
 * @param {Record<string, unknown>} responses
 * @returns {{github: ReturnType<typeof makeGitHub>, calls: {args: string[]}[]}}
 */
function gitHubWith(responses) {
  const { runner, calls } = fakeRunner(responses);
  return { github: makeGitHub(runner), calls };
}

const assetCalls = (calls) => calls.filter((call) => call.args[3].includes("/releases/assets/"));

test("the cache lives under CATALOG_CACHE_DIR, or the platform's user cache folder", () => {
  assert.equal(cacheRoot({ CATALOG_CACHE_DIR: "/cache" }, "linux", "/home/dev"), "/cache");
  assert.equal(cacheRoot({ LOCALAPPDATA: "C:/Users/dev/AppData/Local" }, "win32", "C:/Users/dev"), join("C:/Users/dev/AppData/Local", "architecture-catalog"));
  assert.equal(cacheRoot({}, "win32", "C:/Users/dev"), join("C:/Users/dev", "AppData", "Local", "architecture-catalog"));
  assert.equal(cacheRoot({ XDG_CACHE_HOME: "/xdg" }, "linux", "/home/dev"), join("/xdg", "architecture-catalog"));
  assert.equal(cacheRoot({}, "darwin", "/Users/dev"), join("/Users/dev", ".cache", "architecture-catalog"));
});

test("model assets are kept in the release's model folder, by their path", () => {
  assert.equal(assetPath("model__onnx__model_quantized.onnx"), join("model", "onnx", "model_quantized.onnx"));
  assert.equal(assetPath("model__config.json"), join("model", "config.json"));
  assert.equal(assetPath("semantic-index.json"), "semantic-index.json");
});

test("the latest release is downloaded with gh, then used from the cache while it stays latest", () => {
  const cacheDir = tempDir();
  const { release, bodies } = published(NEW, 10);
  const { github, calls } = gitHubWith({ [LATEST]: release, ...bodies });
  const first = fetchLatestIndex({ github, cacheDir });
  assert.equal(first.tag, "index-2222222");
  assert.equal(first.cached, false);
  assert.equal(first.index.catalogRevision, NEW);
  assert.equal(readFileSync(join(first.modelDir, "onnx", "model_quantized.onnx"), "utf8"), `weights for ${NEW}`);
  assert.equal(assetCalls(calls).length, 4);
  assert.deepEqual(assetCalls(calls)[0].args.slice(4), ["-H", "Accept: application/octet-stream"]);
  assert.equal(assetCalls(calls)[0].options.binary, true);

  const second = fetchLatestIndex({ github, cacheDir });
  assert.equal(second.cached, true);
  assert.equal(second.index.catalogRevision, NEW);
  assert.equal(assetCalls(calls).length, 4, "nothing is downloaded again");
  assert.equal(calls.filter((call) => call.args[3].endsWith("/releases/latest")).length, 2, "each search asks which release is latest");
});

test("B16: when the latest release cannot be found, no cached index stands in for it", () => {
  const cacheDir = tempDir();
  const { release, bodies } = published(OLD, 10);
  fetchLatestIndex({ github: gitHubWith({ [LATEST]: release, ...bodies }).github, cacheDir });
  const offline = makeGitHub(() => {
    throw Object.assign(new Error("gh failed"), { stderr: "error connecting to api.github.com" });
  });
  assert.throws(
    () => fetchLatestIndex({ github: offline, cacheDir }),
    (error) => error instanceof FetchError && /^could not find the latest index release: .*error connecting to api\.github\.com/.test(error.message),
  );
  assert.throws(() => fetchLatestIndex({ github: gitHubWith({}).github, cacheDir }), /could not find the latest index release: .*HTTP 404/);
});

test("B16: a newer release is fetched in place of the cached one, and the older copy is removed", () => {
  const cacheDir = tempDir();
  const old = published(OLD, 10);
  fetchLatestIndex({ github: gitHubWith({ [LATEST]: old.release, ...old.bodies }).github, cacheDir });
  const fresh = published(NEW, 20);
  const result = fetchLatestIndex({ github: gitHubWith({ [LATEST]: fresh.release, ...fresh.bodies }).github, cacheDir });
  assert.equal(result.index.catalogRevision, NEW);
  assert.deepEqual(readdirSync(join(cacheDir, "indexes")), ["index-2222222"]);
});

test("B16: when an asset of the latest release cannot be downloaded, the search is told why and nothing is kept", () => {
  const cacheDir = tempDir();
  const old = published(OLD, 10);
  fetchLatestIndex({ github: gitHubWith({ [LATEST]: old.release, ...old.bodies }).github, cacheDir });
  const fresh = published(NEW, 20);
  delete fresh.bodies["GET repos/{owner}/{repo}/releases/assets/22"];
  assert.throws(
    () => fetchLatestIndex({ github: gitHubWith({ [LATEST]: fresh.release, ...fresh.bodies }).github, cacheDir }),
    /^FetchError: could not download model__onnx__model_quantized\.onnx from index-2222222: .*HTTP 404/,
  );
  assert.deepEqual(readdirSync(join(cacheDir, "indexes")), ["index-1111111"], "the older copy stays, unused, and no partial copy is left");
});

test("an incomplete or altered cached copy is downloaded again", () => {
  const cacheDir = tempDir();
  const { release, bodies } = published(NEW, 10);
  const { github, calls } = gitHubWith({ [LATEST]: release, ...bodies });
  const { modelDir } = fetchLatestIndex({ github, cacheDir });
  writeFileSync(join(modelDir, "onnx", "model_quantized.onnx"), "cut");
  assert.equal(fetchLatestIndex({ github, cacheDir }).cached, false);
  const indexFile = join(cacheDir, "indexes", "index-2222222", "semantic-index.json");
  writeFileSync(indexFile, JSON.stringify({ catalogRevision: OLD }).padEnd(Buffer.byteLength(bodies["GET repos/{owner}/{repo}/releases/assets/10"])));
  assert.equal(fetchLatestIndex({ github, cacheDir }).cached, false);
  assert.equal(assetCalls(calls).length, 12);
});

test("a release whose index names another revision is refused", () => {
  const cacheDir = tempDir();
  const { release, bodies } = published(NEW, 10);
  release.target_commitish = OLD;
  assert.throws(() => fetchLatestIndex({ github: gitHubWith({ [LATEST]: release, ...bodies }).github, cacheDir }), /the index in index-2222222 names revision 2{40}, not the release's 1{40}/);
  assert.ok(!existsSync(join(cacheDir, "indexes", "index-2222222")));
});

test("a latest release that is not an index release is refused", () => {
  const github = gitHubWith({ [LATEST]: { tag_name: "v1.0.0", assets: [] } }).github;
  assert.throws(() => fetchLatestIndex({ github, cacheDir: tempDir() }), /the latest release is v1\.0\.0, not an index release/);
});
