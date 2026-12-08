import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../commands/model-fetch.mjs";
import { captureIo, tempDir, writeFiles } from "../test-support.mjs";
import { loadBgeEmbedder } from "./bge.mjs";
import { assetName, ChecksumError, exportModelFiles, fetchModelFiles, pinModel, readPin, sha256 } from "./model-files.mjs";

const REVISION = "a".repeat(40);
const CONTENT = { "config.json": "{}", "onnx/model_quantized.onnx": "weights" };

/**
 * @param {Record<string, string>} [content]  Path → the text the pin's hash is made from.
 * @returns {import("./model-files.mjs").ModelPin}
 */
function pinFor(content = CONTENT) {
  return {
    id: "bge-small-en-v1.5-q8",
    model: "Xenova/bge-small-en-v1.5",
    revision: REVISION,
    dtype: "q8",
    dimensions: 384,
    pooling: "cls",
    queryPrefix: "Represent this sentence for searching relevant passages: ",
    weights: "onnx/model_quantized.onnx",
    files: Object.fromEntries(Object.entries(content).map(([file, text]) => [file, sha256(Buffer.from(text))])),
  };
}

/**
 * A fake fetch that serves the Hugging Face addresses from a table and records each request.
 * @param {Record<string, string>} served  Path within the model folder → the text served.
 * @param {string} [revision]  The revision the model API reports.
 * @returns {{fetch: Function, urls: string[]}}
 */
function fakeFetch(served, revision = REVISION) {
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    let body;
    if (url === "https://huggingface.co/api/models/Xenova/bge-small-en-v1.5") body = JSON.stringify({ sha: revision });
    for (const [file, text] of Object.entries(served)) {
      if (url === `https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/${revision}/${file}`) body = text;
    }
    if (body === undefined) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    const bytes = Buffer.from(body);
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
  };
  return { fetch, urls };
}

test("model-fetch downloads each pinned file at the pinned revision and checks its hash", async () => {
  const dir = tempDir();
  const { fetch, urls } = fakeFetch(CONTENT);
  assert.deepEqual(await fetchModelFiles({ pin: pinFor(), dir, fetch }), { downloaded: ["config.json", "onnx/model_quantized.onnx"], present: [] });
  assert.equal(readFileSync(join(dir, "onnx/model_quantized.onnx"), "utf8"), "weights");
  assert.deepEqual(urls, [
    `https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/${REVISION}/config.json`,
    `https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/${REVISION}/onnx/model_quantized.onnx`,
  ]);
});

test("model-fetch skips files already in place with the right hash", async () => {
  const dir = tempDir();
  writeFiles(dir, CONTENT);
  const { fetch, urls } = fakeFetch({});
  assert.deepEqual(await fetchModelFiles({ pin: pinFor(), dir, fetch }), { downloaded: [], present: ["config.json", "onnx/model_quantized.onnx"] });
  assert.deepEqual(urls, []);
});

test("a download that does not match its pin fails and leaves nothing behind", async () => {
  const dir = tempDir();
  const { fetch } = fakeFetch({ ...CONTENT, "onnx/model_quantized.onnx": "tampered" });
  await assert.rejects(fetchModelFiles({ pin: pinFor(), dir, fetch }), (error) => {
    assert.ok(error instanceof ChecksumError);
    assert.match(error.message, /^onnx\/model_quantized\.onnx does not match its pinned SHA-256/);
    return true;
  });
  assert.deepEqual(readdirSync(join(dir, "onnx")), []);
});

test("a file already in place with the wrong hash is downloaded again", async () => {
  const dir = tempDir();
  writeFiles(dir, { ...CONTENT, "config.json": "stale" });
  const { fetch } = fakeFetch(CONTENT);
  assert.deepEqual((await fetchModelFiles({ pin: pinFor(), dir, fetch })).downloaded, ["config.json"]);
  assert.equal(readFileSync(join(dir, "config.json"), "utf8"), "{}");
});

test("pinning records the model's current revision and every file's hash", async () => {
  const dir = tempDir();
  const latest = "b".repeat(40);
  const { fetch } = fakeFetch({ "config.json": "new", "onnx/model_quantized.onnx": "new weights" }, latest);
  const pin = await pinModel({ pin: pinFor(), dir, fetch });
  assert.equal(pin.revision, latest);
  assert.deepEqual(pin.files, pinFor({ "config.json": "new", "onnx/model_quantized.onnx": "new weights" }).files);
  assert.equal(readFileSync(join(dir, "config.json"), "utf8"), "new");
});

test("model files are exported as model__ release assets", () => {
  const dir = tempDir();
  const out = tempDir();
  writeFiles(dir, CONTENT);
  assert.equal(assetName("onnx/model_quantized.onnx"), "model__onnx__model_quantized.onnx");
  assert.deepEqual(exportModelFiles({ pin: pinFor(), dir, outDir: out }), ["model__config.json", "model__onnx__model_quantized.onnx"]);
  assert.equal(readFileSync(join(out, "model__onnx__model_quantized.onnx"), "utf8"), "weights");
  writeFiles(dir, { "config.json": "changed" });
  assert.throws(() => exportModelFiles({ pin: pinFor(), dir, outDir: out }), ChecksumError);
});

test("the model-fetch subcommand fetches, pins and exports, and fails with exit code 2 on a mismatch", async () => {
  const root = tempDir();
  const pinFile = join(root, "pin.json");
  writeFileSync(pinFile, JSON.stringify(pinFor()));
  const good = fakeFetch(CONTENT);
  let c = captureIo({ cwd: root });
  assert.equal(await run(["--dir", "model", "--export", "dist"], c.io, { fetch: good.fetch, pinFile }), 0);
  assert.equal(c.stdout(), [
    "Model Xenova/bge-small-en-v1.5 at aaaaaaa: 2 files match their pins in model (2 downloaded).",
    "Exported 2 model files to dist: model__config.json, model__onnx__model_quantized.onnx",
    "",
  ].join("\n"));
  assert.ok(existsSync(join(root, "dist/model__config.json")));

  c = captureIo({ cwd: root });
  assert.equal(await run(["--dir", "other"], c.io, { fetch: fakeFetch({ ...CONTENT, "config.json": "x" }).fetch, pinFile }), 2);
  assert.match(c.stderr(), /^config\.json does not match its pinned SHA-256/);

  const latest = "c".repeat(40);
  c = captureIo({ cwd: root });
  assert.equal(await run(["--dir", "model", "--pin"], c.io, { fetch: fakeFetch({ "config.json": "1", "onnx/model_quantized.onnx": "2" }, latest).fetch, pinFile }), 0);
  assert.match(c.stdout(), /^Pinned Xenova\/bge-small-en-v1\.5 at c{40} in pin\.json\. Commit that file\.$/m);
  assert.equal(readPin(pinFile).revision, latest);
});

test("the committed pin names a full revision and a SHA-256 for every model file", () => {
  const pin = readPin();
  assert.equal(pin.id, "bge-small-en-v1.5-q8");
  assert.equal(pin.model, "Xenova/bge-small-en-v1.5");
  assert.match(pin.revision, /^[0-9a-f]{40}$/);
  assert.deepEqual(Object.keys(pin.files), ["config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "onnx/model_quantized.onnx"]);
  for (const hash of Object.values(pin.files)) assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(pin.weights, "onnx/model_quantized.onnx");
});

test("the model embedder refuses a folder without the model and says how to fetch it", async () => {
  await assert.rejects(loadBgeEmbedder({ modelDir: tempDir() }), /has no config\.json, .*; run: node scripts\/catalog\.mjs model-fetch --dir /);
  await assert.rejects(loadBgeEmbedder({}), /needs the folder that holds its model files/);
});
