# 04 — Search by meaning (Tasks 26–34)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B14, B15, B16, B17, B41 and B42, and respects Q3, Q4, Q5 and Q7. It
depends on increment 3. When it is done, publication embeds every entry and every
`GuidanceDomain` with the pinned `bge-small-en-v1.5` 8-bit model, checks the B14 and B42 searches
with that model, measures the reference query set, and attaches the index, the model files, the
format specification and the quality report to each `index-<short commit>` release. A developer
runs `node scripts/catalog.mjs search "<what they need>"`, from a clone or through Docker Compose,
with their own `gh` sign-in. The search asks GitHub which release is latest, uses its cached copy
only when that copy is the latest release's, embeds the query on the developer's own CPU, and
prints plain-text `SearchResult`s that name the `CatalogRevision` searched. When nothing matches
it says so plainly and names the closest domains to ask, and when the index cannot be fetched it
says why and shows nothing. The index's format version stays 1.0.0, because increment 1 already
defined vector sets.

The model is `Xenova/bge-small-en-v1.5` at revision `ea104dacec62c0de699686887e3f920caeb4f3e3`,
run through `@huggingface/transformers` 4.3.2 with remote downloads switched off. Task 27 gives
its pin file with the real SHA-256 of every file. Fetching it needs `huggingface.co` and its
download host; nothing else in this increment does, and no test touches the network. The tests
that run the real model are skipped unless `CATALOG_MODEL_DIR` is set, and the steps below run
them once the model is fetched. Publication runs them on every release.

Every code block that holds a whole file is introduced by a `File:` line naming its path. Write
the file with exactly that content. When a task shows a file that already exists, replace the whole
file.

### Task 26: Embedder interface and vector helpers

**Files:**
- Create: `scripts/catalog/embedders/vectors.mjs`
- Create: `scripts/catalog/embedders/fake.mjs`
- Create: `scripts/catalog/embedders/index.mjs`
- Test: `scripts/catalog/embedders/embedders.test.mjs`

**Interfaces:**

Consumes nothing from earlier tasks. Produces the embedder interface (C6, ADR 0005) that the index
builder (Task 28), the search (Tasks 29 and 31) and the quality measure (Task 32) use, the vector
helpers behind cosine similarity and the index's base64 vectors, and a deterministic fake embedder
that every later test uses in place of the model. Embedders are named by id, and a vector set in
the index carries the id of the embedder that made it.

```js
// scripts/catalog/embedders/vectors.mjs
/**
 * Scales a vector to length 1.
 * @param {ArrayLike<number>} vector
 * @returns {Float32Array} A new vector of length 1, or all zeros when the input is all zeros.
 */
export function normalise(vector) {}
/**
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @returns {number} The dot product: the cosine similarity of normalised vectors.
 * @throws {Error} When the lengths differ.
 */
export function dot(a, b) {}
/**
 * @param {ArrayLike<number>} vector
 * @returns {string} Base64 of the values as little-endian 32-bit floats.
 */
export function encodeVector(vector) {}
/**
 * @param {string} text  Base64 of little-endian 32-bit floats.
 * @returns {Float32Array}
 * @throws {Error} When the decoded length is not a whole number of 32-bit floats.
 */
export function decodeVector(text) {}

// scripts/catalog/embedders/fake.mjs
/** The fake embedder's id, "fake-test". */
export const FAKE_EMBEDDER_ID = "fake-test";
/**
 * @param {string} text
 * @returns {string[]} The text's lowercase words, without a few very common ones.
 */
export function words(text) {}
/**
 * A deterministic embedder with no model: each word adds one to a bucket chosen by its hash.
 * @param {{dimensions?: number}} [options]  dimensions defaults to 64.
 * @returns {Embedder}
 */
export function fakeEmbedder(options) {}

// scripts/catalog/embedders/index.mjs
/**
 * Turns text into L2-normalised vectors.
 * @typedef {object} Embedder
 * @property {string} id             Names the embedder and its vector sets, for example "bge-small-en-v1.5-q8".
 * @property {string} model          The model's name.
 * @property {string} modelRevision  The model revision it runs.
 * @property {string} modelSha256    SHA-256 of the model's weights file.
 * @property {number} dimensions     Length of every vector it makes.
 * @property {string} queryPrefix    Text it puts before a query, and never before a passage; "" for none.
 * @property {(texts: string[]) => Promise<Float32Array[]>} embedPassages  One vector per passage, in order.
 * @property {(text: string) => Promise<Float32Array>} embedQuery  The vector of a query, with queryPrefix.
 */
/** @type {Record<string, (options: {modelDir?: string}) => Promise<Embedder>>} Loaders by embedder id. */
export const EMBEDDERS = {};
/**
 * @param {string} id
 * @returns {boolean} Whether this toolkit can run the embedder with that id.
 */
export function canRun(id) {}
/**
 * @param {string} id
 * @param {{modelDir?: string}} [options]  The folder holding the model's files, for a model embedder.
 * @returns {Promise<Embedder>}
 * @throws {Error} When the id is not one this toolkit can run.
 */
export async function loadEmbedder(id, options) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/embedders/embedders.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeEmbedder, words } from "./fake.mjs";
import { canRun, loadEmbedder } from "./index.mjs";
import { decodeVector, dot, encodeVector, normalise } from "./vectors.mjs";

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

test("normalise scales a vector to length 1 and leaves a zero vector at zero", () => {
  const vector = normalise([3, 4]);
  close(vector[0], 0.6);
  close(vector[1], 0.8);
  assert.deepEqual([...normalise([0, 0])], [0, 0]);
});

test("the dot product of normalised vectors is their cosine similarity", () => {
  close(dot(normalise([1, 0]), normalise([1, 0])), 1);
  close(dot(normalise([1, 0]), normalise([0, 2])), 0);
  close(dot(normalise([1, 1]), normalise([1, 0])), Math.SQRT1_2);
  close(dot(normalise([1, 0]), normalise([-1, 0])), -1);
  assert.throws(() => dot([1, 0], [1, 0, 0]), /2 and 3 dimensions/);
});

test("a vector survives encoding as base64 little-endian 32-bit floats", () => {
  assert.equal(encodeVector([1, 0]), "AACAPwAAAAA=");
  const vector = normalise([0.1, -0.7, 0.25, 3]);
  assert.deepEqual(decodeVector(encodeVector(vector)), vector);
  assert.throws(() => decodeVector("AAA="), /whole number of 32-bit floats/);
});

test("the fake embedder is deterministic, normalised and close only for shared words", async () => {
  const embedder = fakeEmbedder();
  assert.equal(embedder.id, "fake-test");
  assert.equal(embedder.queryPrefix, "");
  const [a, b, c] = await embedder.embedPassages(["Stop calls to a failing dependency", "a failing dependency", "Rostering approvals"]);
  assert.equal(a.length, 64);
  close(dot(a, a), 1);
  assert.deepEqual(await embedder.embedQuery("Stop calls to a failing dependency"), a);
  assert.ok(dot(a, b) > 0.7, "shared words make texts close");
  assert.ok(dot(a, c) < 0.3, "texts with no shared words are far apart");
  assert.deepEqual(words("Stop the calls, to a failing dependency!"), ["stop", "calls", "failing", "dependency"]);
});

test("embedders are loaded by id, and an unknown id is refused", async () => {
  assert.ok(canRun("fake-test"));
  assert.ok(!canRun("no-such-model"));
  assert.equal((await loadEmbedder("fake-test")).dimensions, 64);
  await assert.rejects(loadEmbedder("no-such-model"), /unknown embedder "no-such-model"; this toolkit can run: .*fake-test/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/embedders/embedders.test.mjs`
Expected: FAIL, with `Cannot find module` for `./fake.mjs`.

- [ ] **Step 3: Write the vector helpers**

File: scripts/catalog/embedders/vectors.mjs

```js
// Vector helpers for searching by meaning (C6, ADR 0005). Similarity is cosine similarity between
// L2-normalised vectors, which for normalised vectors is their dot product. Vectors travel in the
// index as base64 of little-endian 32-bit floats, as docs/semantic-index-format.md describes.

/**
 * Scales a vector to length 1.
 * @param {ArrayLike<number>} vector
 * @returns {Float32Array} A new vector of length 1, or all zeros when the input is all zeros.
 */
export function normalise(vector) {
  const out = Float32Array.from(vector);
  let sum = 0;
  for (const value of out) sum += value * value;
  const length = Math.sqrt(sum);
  if (length === 0) return out;
  for (let i = 0; i < out.length; i++) out[i] /= length;
  return out;
}

/**
 * The dot product of two vectors of the same length: their cosine similarity when both are
 * normalised.
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @returns {number}
 * @throws {Error} When the lengths differ.
 */
export function dot(a, b) {
  if (a.length !== b.length) throw new Error(`cannot compare vectors of ${a.length} and ${b.length} dimensions`);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/**
 * Encodes a vector for the index.
 * @param {ArrayLike<number>} vector
 * @returns {string} Base64 of the values as little-endian 32-bit floats.
 */
export function encodeVector(vector) {
  const view = new DataView(new ArrayBuffer(vector.length * 4));
  for (let i = 0; i < vector.length; i++) view.setFloat32(i * 4, vector[i], true);
  return Buffer.from(view.buffer).toString("base64");
}

/**
 * Decodes a vector from the index.
 * @param {string} text  Base64 of little-endian 32-bit floats.
 * @returns {Float32Array}
 * @throws {Error} When the decoded length is not a whole number of 32-bit floats.
 */
export function decodeVector(text) {
  const bytes = Buffer.from(text, "base64");
  if (bytes.length % 4 !== 0) throw new Error("a vector must be a whole number of 32-bit floats");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const out = new Float32Array(bytes.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = view.getFloat32(i * 4, true);
  return out;
}
```

- [ ] **Step 4: Write the fake embedder and the embedder registry**

The fake embedder is a model of shared words, not of meaning, so tests can say which records a
query should find. It is registered like a real embedder, so a test index built with it can be
searched end to end through the same command a developer runs.

File: scripts/catalog/embedders/fake.mjs

```js
// A deterministic embedder for tests (C6). It needs no model: each lowercase word, except a few
// very common ones, adds one to a bucket chosen by the word's hash, and the result is normalised.
// Texts that share words are close; texts that share none are not. It is not a model of meaning.

import { normalise } from "./vectors.mjs";

/** The fake embedder's id. Its vector sets are named by it, as a real embedder's are. */
export const FAKE_EMBEDDER_ID = "fake-test";

const STOPWORDS = new Set(["a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "i", "in", "is", "it", "its", "my", "of", "on", "or", "our", "so", "that", "the", "to", "we", "with"]);

/**
 * @param {string} word
 * @returns {number} The word's 32-bit FNV-1a hash.
 */
function hash(word) {
  let value = 0x811c9dc5;
  for (const char of word) {
    value ^= char.codePointAt(0);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

/**
 * @param {string} text
 * @returns {string[]} The text's lowercase words, without the common ones.
 */
export function words(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => !STOPWORDS.has(word));
}

/**
 * Makes the fake embedder.
 * @param {{dimensions?: number}} [options]  dimensions defaults to 64.
 * @returns {import("./index.mjs").Embedder}
 */
export function fakeEmbedder({ dimensions = 64 } = {}) {
  const embed = (text) => {
    const vector = new Float32Array(dimensions);
    for (const word of words(text)) vector[hash(word) % dimensions] += 1;
    return normalise(vector);
  };
  return {
    id: FAKE_EMBEDDER_ID,
    model: "fake-test",
    modelRevision: "none",
    modelSha256: "0".repeat(64),
    dimensions,
    queryPrefix: "",
    embedPassages: async (texts) => texts.map(embed),
    embedQuery: async (text) => embed(text),
  };
}
```

File: scripts/catalog/embedders/index.mjs

```js
// The embedder interface (C6, ADR 0005): turns text into vectors, so the index builder and the
// search never depend on a particular model. Embedders are named by id; a vector set in the index
// carries the id of the embedder that made it, and only that embedder can search it.

/**
 * Turns text into L2-normalised vectors.
 * @typedef {object} Embedder
 * @property {string} id             Names the embedder and its vector sets, for example "bge-small-en-v1.5-q8".
 * @property {string} model          The model's name.
 * @property {string} modelRevision  The model revision it runs.
 * @property {string} modelSha256    SHA-256 of the model's weights file.
 * @property {number} dimensions     Length of every vector it makes.
 * @property {string} queryPrefix    Text it puts before a query, and never before a passage; "" for none.
 * @property {(texts: string[]) => Promise<Float32Array[]>} embedPassages  One vector per passage, in order.
 * @property {(text: string) => Promise<Float32Array>} embedQuery  The vector of a query, with queryPrefix.
 */

/**
 * Loads each embedder this toolkit can run, by id. Loaders import lazily, so a model's library
 * loads only when its embedder is used.
 * @type {Record<string, (options: {modelDir?: string}) => Promise<Embedder>>}
 */
export const EMBEDDERS = {
  "fake-test": async () => (await import("./fake.mjs")).fakeEmbedder(),
};

/**
 * @param {string} id
 * @returns {boolean} Whether this toolkit can run the embedder with that id.
 */
export function canRun(id) {
  return Object.hasOwn(EMBEDDERS, id);
}

/**
 * Loads an embedder.
 * @param {string} id
 * @param {{modelDir?: string}} [options]  modelDir is the folder holding the model's files, for
 *   embedders that run a model.
 * @returns {Promise<Embedder>}
 * @throws {Error} When the id is not one this toolkit can run.
 */
export async function loadEmbedder(id, options = {}) {
  if (!canRun(id)) throw new Error(`unknown embedder "${id}"; this toolkit can run: ${Object.keys(EMBEDDERS).join(", ")}`);
  return EMBEDDERS[id](options);
}
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/embedders/embedders.test.mjs`
Expected: PASS, 5 tests.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes and the ontology check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the embedder interface, vector helpers and a fake embedder"
git push
```

### Task 27: Local model embedder and model-fetch

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json` (updated by `npm install`)
- Modify: `.gitignore`
- Create: `.gitleaks.toml`
- Create: `scripts/catalog/embedders/bge-small-en-v1.5-q8.json`
- Create: `scripts/catalog/embedders/model-files.mjs`
- Create: `scripts/catalog/embedders/bge.mjs`
- Modify: `scripts/catalog/embedders/index.mjs`
- Create: `scripts/catalog/commands/model-fetch.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/embedders/model-files.test.mjs`
- Test: `scripts/catalog/embedders/bge.model.test.mjs`

**Interfaces:**

Consumes the embedder interface (Task 26), `parseOptions` and `EXIT` (Task 1). Produces the
model embedder with id `bge-small-en-v1.5-q8`, its pin file, and `model-fetch`, which publication
(Task 33) runs to fill its model cache and to attach the model files to each release. The pin
file records the model, its revision and every file's SHA-256, so the files publication attaches
are the files that were pinned. A model folder holds the model's files as Hugging Face lays them
out (`config.json`, `onnx/model_quantized.onnx`, and so on), and a file's release asset name is
`model__` followed by its path with `/` as `__`, as 00-overview.md gives. `@huggingface/transformers`
is pinned to an exact version, because publication and every laptop must embed with the same code
for their vectors to be comparable.

```js
// scripts/catalog/embedders/model-files.mjs
/** The absolute path of the pin file of the bge-small-en-v1.5 8-bit model. */
export const PIN_FILE = fileURLToPath(new URL("./bge-small-en-v1.5-q8.json", import.meta.url));
/** Where model files are downloaded from: "https://huggingface.co". */
export const HUB = "https://huggingface.co";
/**
 * What a pin file holds.
 * @typedef {object} ModelPin
 * @property {string} id           The embedder's id.
 * @property {string} model        The model's name on Hugging Face, owner/name.
 * @property {string} revision     The full commit of the model's repository on Hugging Face.
 * @property {string} dtype        The transformers.js data type, "q8" for the 8-bit weights.
 * @property {number} dimensions   Length of every vector the model makes.
 * @property {string} pooling      How token vectors become one vector, "cls" for this model.
 * @property {string} queryPrefix  Text put before a query, never before a passage.
 * @property {string} weights      The path, among files, of the weights file.
 * @property {Record<string, string>} files  Path within the model folder → SHA-256 in hex.
 */
/** A downloaded file that does not match its pinned SHA-256; `file` names it. */
export class ChecksumError extends Error {
  /** @param {string} file @param {string} expected @param {string} actual */
  constructor(file, expected, actual) {}
}
/** @param {string} [path] Defaults to PIN_FILE. @returns {ModelPin} */
export function readPin(path) {}
/** @param {Buffer} bytes @returns {string} SHA-256 in hex. */
export function sha256(bytes) {}
/** @param {string} path @returns {string|null} The file's SHA-256, or null when there is no such file. */
export function sha256OfFile(path) {}
/** @param {ModelPin} pin @param {string} file @param {string} [revision] @returns {string} The file's download address at that revision. */
export function fileUrl(pin, file, revision) {}
/** @param {string} file @returns {string} Its release asset name, "model__" and the path with "/" as "__". */
export function assetName(file) {}
/**
 * Makes sure the model folder holds every pinned file with its pinned hash, downloading only what
 * is missing or wrong. A download is moved into place only once its hash matches.
 * @param {{pin: ModelPin, dir: string, fetch: typeof fetch}} input
 * @returns {Promise<{downloaded: string[], present: string[]}>}
 * @throws {ChecksumError} When a download does not match its pin; nothing of it is left behind.
 */
export async function fetchModelFiles(input) {}
/**
 * Pins the model's current revision: asks Hugging Face for it, downloads every file at it into
 * the model folder and records each file's hash.
 * @param {{pin: ModelPin, dir: string, fetch: typeof fetch}} input
 * @returns {Promise<ModelPin>} The new pin.
 */
export async function pinModel(input) {}
/**
 * Copies every pinned file from the model folder into a folder of release assets.
 * @param {{pin: ModelPin, dir: string, outDir: string}} input
 * @returns {string[]} The asset names written.
 * @throws {ChecksumError} When a file in the model folder does not match its pin.
 */
export function exportModelFiles(input) {}

// scripts/catalog/embedders/bge.mjs
/**
 * Loads the bge-small-en-v1.5 8-bit embedder from a model folder, with remote downloads off.
 * @param {{modelDir?: string, pin?: ModelPin}} options  pin defaults to the pin file.
 * @returns {Promise<Embedder>}
 * @throws {Error} When no folder is given or a pinned file is missing from it.
 */
export async function loadBgeEmbedder(options) {}

// scripts/catalog/embedders/index.mjs (changed)
/** Loaders by embedder id: "bge-small-en-v1.5-q8" and "fake-test". */
export const EMBEDDERS = {};

// scripts/catalog/commands/model-fetch.mjs
export const summary = "Download the pinned search model and check its files, or pin its current revision.";
/**
 * Options: --dir <folder> (default .cache/model); --pin; --export <folder>.
 * @param {{fetch?: typeof fetch, pinFile?: string}} [deps]  Replaced in tests.
 * @returns {Promise<number>} EXIT.OK when every file matches its pin; EXIT.FAILED when a download does not.
 */
export async function run(argv, io, deps) {}
```

- [ ] **Step 1: Write the failing tests**

The model-files test serves the Hugging Face addresses from a fake fetch, so it never touches the
network. The real-model test runs only when `CATALOG_MODEL_DIR` names a folder that `model-fetch`
has filled.

File: scripts/catalog/embedders/model-files.test.mjs

```js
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
```

File: scripts/catalog/embedders/bge.model.test.mjs

```js
// Runs the real search model. Skipped unless CATALOG_MODEL_DIR names a folder that
// "node scripts/catalog.mjs model-fetch --dir <folder>" has filled.

import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEmbedder } from "./index.mjs";
import { readPin } from "./model-files.mjs";
import { dot } from "./vectors.mjs";

const MODEL_DIR = process.env.CATALOG_MODEL_DIR;
const skip = MODEL_DIR ? false : "set CATALOG_MODEL_DIR to a folder filled by model-fetch to run the real model";

test("the real model makes normalised 384-dimension vectors and describes itself from the pin", { skip }, async () => {
  const embedder = await loadEmbedder("bge-small-en-v1.5-q8", { modelDir: MODEL_DIR });
  const pin = readPin();
  assert.equal(embedder.modelRevision, pin.revision);
  assert.equal(embedder.modelSha256, pin.files["onnx/model_quantized.onnx"]);
  const [vector] = await embedder.embedPassages(["A circuit breaker stops calls to a failing service."]);
  assert.equal(vector.length, 384);
  assert.ok(Math.abs(dot(vector, vector) - 1) < 1e-4);
});

test("the real model puts a query closer to a passage about it than to an unrelated one", { skip }, async () => {
  const embedder = await loadEmbedder("bge-small-en-v1.5-q8", { modelDir: MODEL_DIR });
  const [breaker, rostering] = await embedder.embedPassages([
    "Circuit breaker. Stops an application calling a remote service that keeps failing or timing out.",
    "Crew rostering. Plans which crew members work which flights.",
  ]);
  const query = await embedder.embedQuery("stop one slow downstream service from taking my whole app down");
  assert.ok(dot(query, breaker) > dot(query, rostering));
  assert.deepEqual(await embedder.embedQuery("stop one slow downstream service from taking my whole app down"), query);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/embedders/model-files.test.mjs`
Expected: FAIL, with `Cannot find module` for `../commands/model-fetch.mjs`.

- [ ] **Step 3: Add the model library**

File: package.json

```json
{
  "name": "architecture-catalog-toolkit",
  "version": "0.1.0",
  "private": true,
  "description": "Validates, indexes and searches the shared architecture catalog.",
  "type": "module",
  "engines": {
    "node": ">=24"
  },
  "scripts": {
    "test": "node --test \"scripts/**/*.test.mjs\"",
    "catalog": "node scripts/catalog.mjs"
  },
  "dependencies": {
    "@huggingface/transformers": "4.3.2",
    "ajv": "^8.17.1",
    "ajv-formats": "^3.0.1",
    "yaml": "^2.8.1"
  }
}
```

The model folder `model-fetch` fills by default is `.cache/model`, which is never committed.

File: .gitignore

```
node_modules/
dist/
.cache/
```

Run: `npm install`
Expected: `package-lock.json` gains `@huggingface/transformers` 4.3.2 and its dependencies,
among them `onnxruntime-node`.

- [ ] **Step 4: Write the secret-scan allowlist, the pin file and the model files module**

The pin file records each model file's SHA-256 under its file name, such as `"tokenizer.json"`, and
gitleaks 8.21.2's `generic-api-key` rule flags three of those hashes. `.gitleaks.toml` keeps the
default rules and allows only a whole line of the form `"<name>.json": "<64 hex>"`. It is an
allowlist by line, not by path: gitleaks 8.21.2 ignores `condition = "AND"`, so a path allowlist
would let anything in the folder through. Write it first, so `catalog-secret-scan` passes for the
pin file's commit and for every re-pin.

File: .gitleaks.toml

```toml
# Gitleaks settings for catalog-secret-scan (Q5). gitleaks reads this file from the repository root.
# It keeps every default rule and allows only one known false positive: the model pin files in
# scripts/catalog/embedders/ record each public model file's SHA-256 under its file name, and names
# such as "tokenizer.json" make the generic-api-key rule read the hash as a key. Only a whole line
# of exactly that shape, a JSON key ending ".json" whose value is 64 lowercase hex digits, is
# allowed; anything else on such a line, or in those files, is still reported.

[extend]
useDefault = true

[allowlist]
description = "Model pin file lines: SHA-256 hashes of public model files, not secrets"
regexTarget = "line"
regexes = ['''^\s*"[A-Za-z0-9_./-]+\.json":\s*"[0-9a-f]{64}",?\s*$''']
```

These are the real values for revision `ea104dacec62c0de699686887e3f920caeb4f3e3`, the revision
`model-fetch --pin` recorded. Run `--pin` again only to move to a newer revision, and commit the
pin file it writes.

File: scripts/catalog/embedders/bge-small-en-v1.5-q8.json

```json
{
  "id": "bge-small-en-v1.5-q8",
  "model": "Xenova/bge-small-en-v1.5",
  "revision": "ea104dacec62c0de699686887e3f920caeb4f3e3",
  "dtype": "q8",
  "dimensions": 384,
  "pooling": "cls",
  "queryPrefix": "Represent this sentence for searching relevant passages: ",
  "weights": "onnx/model_quantized.onnx",
  "files": {
    "config.json": "fa73f90bf92c8cace1fbcb709626306f2bdbc9ea3e5b5f94b440df9b6aa56350",
    "tokenizer.json": "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66",
    "tokenizer_config.json": "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
    "special_tokens_map.json": "b6d346be366a7d1d48332dbc9fdf3bf8960b5d879522b7799ddba59e76237ee3",
    "onnx/model_quantized.onnx": "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4"
  }
}
```

File: scripts/catalog/embedders/model-files.mjs

```js
// The search model's files (C6, C14): a pin file records the model, its revision on Hugging Face
// and every file's SHA-256. Publication downloads the files once per pin, checks every hash and
// attaches the files to each index release, so a developer's laptop never reaches Hugging Face.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The pin file of the bge-small-en-v1.5 8-bit model, the one model this release searches with. */
export const PIN_FILE = fileURLToPath(new URL("./bge-small-en-v1.5-q8.json", import.meta.url));

/** Where model files are downloaded from. */
export const HUB = "https://huggingface.co";

/**
 * What a pin file holds.
 * @typedef {object} ModelPin
 * @property {string} id           The embedder's id.
 * @property {string} model        The model's name on Hugging Face, owner/name.
 * @property {string} revision     The full commit of the model's repository on Hugging Face.
 * @property {string} dtype        The transformers.js data type, "q8" for the 8-bit weights.
 * @property {number} dimensions   Length of every vector the model makes.
 * @property {string} pooling      How token vectors become one vector, "cls" for this model.
 * @property {string} queryPrefix  Text put before a query, never before a passage.
 * @property {string} weights      The path, among files, of the weights file.
 * @property {Record<string, string>} files  Path within the model folder → SHA-256 in hex.
 */

/** A downloaded file that does not match its pinned SHA-256. */
export class ChecksumError extends Error {
  /**
   * @param {string} file      The file's path within the model folder.
   * @param {string} expected  The pinned SHA-256.
   * @param {string} actual    The downloaded file's SHA-256.
   */
  constructor(file, expected, actual) {
    super(`${file} does not match its pinned SHA-256 (expected ${expected}, got ${actual}); the download was deleted`);
    this.name = "ChecksumError";
    this.file = file;
  }
}

/**
 * @param {string} [path]  Defaults to PIN_FILE.
 * @returns {ModelPin}
 */
export function readPin(path = PIN_FILE) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * @param {Buffer} bytes
 * @returns {string} SHA-256 in hex.
 */
export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * @param {string} path
 * @returns {string|null} The file's SHA-256 in hex, or null when there is no such file.
 */
export function sha256OfFile(path) {
  return existsSync(path) ? sha256(readFileSync(path)) : null;
}

/**
 * @param {ModelPin} pin
 * @param {string} file  A path within the model folder.
 * @param {string} [revision]  Defaults to the pinned revision.
 * @returns {string} The file's download address at that revision.
 */
export function fileUrl(pin, file, revision = pin.revision) {
  return `${HUB}/${pin.model}/resolve/${revision}/${file}`;
}

/**
 * @param {string} file  A path within the model folder, such as "onnx/model_quantized.onnx".
 * @returns {string} Its release asset name, "model__" and the path with "/" as "__".
 */
export function assetName(file) {
  return `model__${file.replaceAll("/", "__")}`;
}

/**
 * Downloads one address.
 * @param {typeof fetch} fetchFn
 * @param {string} url
 * @returns {Promise<Buffer>}
 * @throws {Error} When the response is not 2xx.
 */
async function download(fetchFn, url) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`could not download ${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Makes sure the model folder holds every pinned file with its pinned hash. A file already there
 * with the right hash is not downloaded again. A download is written beside its place and moved
 * into it only once its hash matches.
 * @param {{pin: ModelPin, dir: string, fetch: typeof fetch}} input  dir is the model folder.
 * @returns {Promise<{downloaded: string[], present: string[]}>} The files downloaded and those
 *   already in place.
 * @throws {ChecksumError} When a download does not match its pin; nothing of it is left behind.
 */
export async function fetchModelFiles({ pin, dir, fetch: fetchFn }) {
  const downloaded = [];
  const present = [];
  for (const [file, expected] of Object.entries(pin.files)) {
    const target = join(dir, file);
    if (sha256OfFile(target) === expected) {
      present.push(file);
      continue;
    }
    const bytes = await download(fetchFn, fileUrl(pin, file));
    const partial = `${target}.partial`;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(partial, bytes);
    const actual = sha256(bytes);
    if (actual !== expected) {
      rmSync(partial, { force: true });
      throw new ChecksumError(file, expected, actual);
    }
    renameSync(partial, target);
    downloaded.push(file);
  }
  return { downloaded, present };
}

/**
 * Pins the model's current revision: asks Hugging Face for it, downloads every file at it into
 * the model folder and records each file's hash.
 * @param {{pin: ModelPin, dir: string, fetch: typeof fetch}} input  pin supplies the model and the
 *   list of files; its revision and hashes are replaced.
 * @returns {Promise<ModelPin>} The new pin.
 * @throws {Error} When Hugging Face does not give a full commit, or a download fails.
 */
export async function pinModel({ pin, dir, fetch: fetchFn }) {
  const info = JSON.parse((await download(fetchFn, `${HUB}/api/models/${pin.model}`)).toString("utf8"));
  const revision = info.sha;
  if (!/^[0-9a-f]{40}$/.test(String(revision))) throw new Error(`Hugging Face gave no full commit for ${pin.model}`);
  const files = {};
  for (const file of Object.keys(pin.files)) {
    const bytes = await download(fetchFn, fileUrl(pin, file, revision));
    const target = join(dir, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    files[file] = sha256(bytes);
  }
  return { ...pin, revision, files };
}

/**
 * Copies every pinned file from the model folder into a folder of release assets.
 * @param {{pin: ModelPin, dir: string, outDir: string}} input
 * @returns {string[]} The asset names written, in pin order.
 * @throws {ChecksumError} When a file in the model folder does not match its pin.
 */
export function exportModelFiles({ pin, dir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  const names = [];
  for (const [file, expected] of Object.entries(pin.files)) {
    const actual = sha256OfFile(join(dir, file));
    if (actual !== expected) throw new ChecksumError(file, expected, actual ?? "no file");
    const name = assetName(file);
    copyFileSync(join(dir, file), join(outDir, name));
    names.push(name);
  }
  return names;
}
```

- [ ] **Step 5: Write the model embedder and register it**

transformers.js finds a local model at `<localModelPath>/<model id>/`, so the embedder points
`localModelPath` at the model folder's parent and names the folder itself as the model. Every
vector is pooled from the first token and normalised, as `bge-small-en-v1.5` expects. A query
gets the model's query prefix; a passage never does.

File: scripts/catalog/embedders/bge.mjs

```js
// The local model embedder (C6, ADR 0005): bge-small-en-v1.5 with 8-bit weights, run on the CPU
// through transformers.js with remote downloads switched off. It reads the model only from a
// folder that model-fetch or the search's fetch of the latest release has filled.

import { existsSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { PIN_FILE, readPin } from "./model-files.mjs";

/** How many passages are embedded in one call to the model. */
const BATCH_SIZE = 32;

/**
 * Loads the embedder from a model folder.
 * @param {{modelDir?: string, pin?: import("./model-files.mjs").ModelPin}} options  modelDir holds
 *   the model's files as Hugging Face lays them out (config.json, onnx/model_quantized.onnx, ...);
 *   pin defaults to the pin file.
 * @returns {Promise<import("./index.mjs").Embedder>}
 * @throws {Error} When no folder is given or a pinned file is missing from it.
 */
export async function loadBgeEmbedder({ modelDir, pin = readPin(PIN_FILE) } = {}) {
  if (!modelDir) throw new Error(`the ${pin.id} embedder needs the folder that holds its model files`);
  const folder = resolve(modelDir);
  const missing = Object.keys(pin.files).filter((file) => !existsSync(join(folder, file)));
  if (missing.length > 0) {
    throw new Error(`the model folder ${modelDir} has no ${missing.join(", ")}; run: node scripts/catalog.mjs model-fetch --dir ${modelDir}`);
  }
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = dirname(folder);
  const extractor = await pipeline("feature-extraction", basename(folder), { dtype: pin.dtype });

  /**
   * @param {string[]} texts
   * @returns {Promise<Float32Array[]>} One normalised vector per text.
   */
  async function embed(texts) {
    const vectors = [];
    for (let start = 0; start < texts.length; start += BATCH_SIZE) {
      const output = await extractor(texts.slice(start, start + BATCH_SIZE), { pooling: pin.pooling, normalize: true });
      const [rows, dimensions] = output.dims;
      for (let row = 0; row < rows; row++) vectors.push(output.data.slice(row * dimensions, (row + 1) * dimensions));
    }
    return vectors;
  }

  return {
    id: pin.id,
    model: pin.model,
    modelRevision: pin.revision,
    modelSha256: pin.files[pin.weights],
    dimensions: pin.dimensions,
    queryPrefix: pin.queryPrefix,
    embedPassages: (texts) => embed(texts),
    embedQuery: async (text) => (await embed([`${pin.queryPrefix}${text}`]))[0],
  };
}
```

File: scripts/catalog/embedders/index.mjs

```js
// The embedder interface (C6, ADR 0005): turns text into vectors, so the index builder and the
// search never depend on a particular model. Embedders are named by id; a vector set in the index
// carries the id of the embedder that made it, and only that embedder can search it.

/**
 * Turns text into L2-normalised vectors.
 * @typedef {object} Embedder
 * @property {string} id             Names the embedder and its vector sets, for example "bge-small-en-v1.5-q8".
 * @property {string} model          The model's name.
 * @property {string} modelRevision  The model revision it runs.
 * @property {string} modelSha256    SHA-256 of the model's weights file.
 * @property {number} dimensions     Length of every vector it makes.
 * @property {string} queryPrefix    Text it puts before a query, and never before a passage; "" for none.
 * @property {(texts: string[]) => Promise<Float32Array[]>} embedPassages  One vector per passage, in order.
 * @property {(text: string) => Promise<Float32Array>} embedQuery  The vector of a query, with queryPrefix.
 */

/**
 * Loads each embedder this toolkit can run, by id. Loaders import lazily, so a model's library
 * loads only when its embedder is used.
 * @type {Record<string, (options: {modelDir?: string}) => Promise<Embedder>>}
 */
export const EMBEDDERS = {
  "bge-small-en-v1.5-q8": async ({ modelDir }) => (await import("./bge.mjs")).loadBgeEmbedder({ modelDir }),
  "fake-test": async () => (await import("./fake.mjs")).fakeEmbedder(),
};

/**
 * @param {string} id
 * @returns {boolean} Whether this toolkit can run the embedder with that id.
 */
export function canRun(id) {
  return Object.hasOwn(EMBEDDERS, id);
}

/**
 * Loads an embedder.
 * @param {string} id
 * @param {{modelDir?: string}} [options]  modelDir is the folder holding the model's files, for
 *   embedders that run a model.
 * @returns {Promise<Embedder>}
 * @throws {Error} When the id is not one this toolkit can run.
 */
export async function loadEmbedder(id, options = {}) {
  if (!canRun(id)) throw new Error(`unknown embedder "${id}"; this toolkit can run: ${Object.keys(EMBEDDERS).join(", ")}`);
  return EMBEDDERS[id](options);
}
```

- [ ] **Step 6: Add the model-fetch subcommand**

File: scripts/catalog/commands/model-fetch.mjs

```js
// model-fetch: downloads the pinned search model and checks every file's SHA-256 (C6, C14). The
// publish-index workflow runs it to fill its model cache and to add the model files to the
// release. Maintainers run it with --pin once, to pin a model revision.

import { writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { EXIT, parseOptions } from "../cli.mjs";
import { ChecksumError, exportModelFiles, fetchModelFiles, PIN_FILE, pinModel, readPin } from "../embedders/model-files.mjs";

/** One line for the help text. */
export const summary = "Download the pinned search model and check its files, or pin its current revision.";

/**
 * Downloads and checks the model files, optionally pinning first and exporting after.
 * @param {string[]} argv  Options: --dir <folder> (default .cache/model), the model folder;
 *   --pin, which records the model's current revision and hashes in the pin file;
 *   --export <folder>, which copies the files there as model__ release assets.
 * @param {import("../types.mjs").Io} io
 * @param {{fetch?: typeof fetch, pinFile?: string}} [deps]  Replaced in tests; the defaults are
 *   the global fetch and PIN_FILE.
 * @returns {Promise<number>} EXIT.OK when every file is in place and matches its pin;
 *   EXIT.FAILED when a download does not match.
 */
export async function run(argv, io, { fetch: fetchFn = globalThis.fetch, pinFile = PIN_FILE } = {}) {
  const { values } = parseOptions(argv, {
    dir: { type: "string", default: ".cache/model" },
    pin: { type: "boolean", default: false },
    export: { type: "string" },
  });
  const dir = resolve(io.cwd, values.dir);
  let pin = readPin(pinFile);
  try {
    if (values.pin) {
      pin = await pinModel({ pin, dir, fetch: fetchFn });
      writeFileSync(pinFile, `${JSON.stringify(pin, null, 2)}\n`);
      io.stdout(`Pinned ${pin.model} at ${pin.revision} in ${relative(io.cwd, pinFile)}. Commit that file.\n`);
    }
    const { downloaded } = await fetchModelFiles({ pin, dir, fetch: fetchFn });
    const count = Object.keys(pin.files).length;
    io.stdout(`Model ${pin.model} at ${pin.revision.slice(0, 7)}: ${count} files match their pins in ${values.dir} (${downloaded.length} downloaded).\n`);
    if (values.export !== undefined) {
      const names = exportModelFiles({ pin, dir, outDir: resolve(io.cwd, values.export) });
      io.stdout(`Exported ${names.length} model files to ${values.export}: ${names.join(", ")}\n`);
    }
    return EXIT.OK;
  } catch (error) {
    if (!(error instanceof ChecksumError)) throw error;
    io.stderr(`${error.message}\n`);
    return EXIT.FAILED;
  }
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 7: Run the tests and see them pass**

Run: `node --test scripts/catalog/embedders/model-files.test.mjs scripts/catalog/embedders/bge.model.test.mjs scripts/catalog/embedders/embedders.test.mjs`
Expected: PASS, 16 tests, of which the 2 real-model tests are skipped.

- [ ] **Step 8: Fetch the model and run the real-model tests**

Run: `node scripts/catalog.mjs model-fetch`
Expected: `Model Xenova/bge-small-en-v1.5 at ea104da: 5 files match their pins in .cache/model (5 downloaded).`
Run it again and it reports `(0 downloaded)`.

Run: `CATALOG_MODEL_DIR=.cache/model node --test scripts/catalog/embedders/bge.model.test.mjs`
Expected: PASS, 2 tests, none skipped.

- [ ] **Step 9: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 10: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the pinned bge-small-en-v1.5 embedder and model-fetch"
git push
```

### Task 28: Search thresholds and vector sets in the index

**Files:**
- Create: `catalog/search.yml`
- Modify: `scripts/catalog/index-builder.mjs`
- Modify: `scripts/catalog/commands/index.mjs`
- Modify: `scripts/catalog/test-support.mjs`
- Test: `scripts/catalog/index-vectors.test.mjs`

**Interfaces:**

Consumes the embedder interface and `encodeVector` (Task 26), `loadEmbedder` (Task 27), and
`buildIndex` (Tasks 9 and 22). Produces one vector set per embedder in the index, carrying that
embedder's thresholds from `catalog/search.yml` in the shape 00-overview.md gives (B17, U19, U44),
and the test helpers that build an index with the fake embedder for Tasks 29 to 32. Each record is
embedded from a passage: an entry's title, summary, description or reason, agent considerations
and "When to use"; a domain's name and description and "Who decides" with its name, so a question
about who has authority finds the domain (B42). Vectors follow the records' order.

```js
// scripts/catalog/index-builder.mjs (added)
/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string} The text an entry is embedded from: its title, summary, description or
 *   reason, agent considerations and when to use it, one per line.
 */
export function entryPassage(entry) {}
/**
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string} Its name, its description and "Who decides <name>", one per line.
 */
export function domainPassage(domain) {}
/**
 * @param {import("./types.mjs").Catalog} catalog
 * @param {string} id  The embedder's id.
 * @returns {{relevance: number, tieMargin: number, duplicate: number}}
 * @throws {Error} "catalog/search.yml has no thresholds for <id>".
 */
export function thresholdsFor(catalog, id) {}

// scripts/catalog/index-builder.mjs (changed)
/**
 * @param {{catalog: import("./types.mjs").Catalog, revision: string, repository: string, generatedAt?: string, embedders?: Embedder[]}} input
 *   Each embedder adds one vector set.
 * @returns {Promise<object>} A SemanticIndexFile as 00-overview.md describes.
 * @throws {Error} When catalog/search.yml has no thresholds for one of the embedders.
 */
export async function buildIndex(input) {}

// scripts/catalog/commands/index.mjs (changed)
/** Adds --embedder <id> (repeatable, default none) and --model-dir <folder> (default .cache/model). */
export async function run(argv, io) {}

// scripts/catalog/test-support.mjs (added)
/** catalog/search.yml with thresholds for the fake embedder: relevance 0.3, tie margin 0.02, duplicate 0.9. */
export const FAKE_SEARCH_SETTINGS = "";
/** The revision test indexes name: "0123456789abcdef0123456789abcdef01234567". */
export const TEST_REVISION = "";
/** @returns {Record<string, string>} minimalCatalogFiles, the fake search settings and an identity and access domain with an authority. */
export function searchCatalogFiles() {}
/**
 * @param {Record<string, string|null>} [files]  Defaults to searchCatalogFiles().
 * @returns {Promise<object>} An index at TEST_REVISION with one vector set, "fake-test".
 */
export async function fakeIndex(files) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/index-vectors.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { decodeVector } from "./embedders/vectors.mjs";
import { buildIndex, checkIndex, domainPassage, entryPassage } from "./index-builder.mjs";
import { domainMap, entryMap } from "./model.mjs";
import {
  captureIo,
  catalogFrom,
  entryMarkdown,
  fakeIndex,
  gitRepoWith,
  minimalCatalogFiles,
  searchCatalogFiles,
  TEST_REVISION,
} from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("each embedder adds one vector set, with one vector per record and the thresholds from search.yml", async () => {
  const index = await fakeIndex();
  assert.equal(index.vectorSets.length, 1);
  const [set] = index.vectorSets;
  assert.deepEqual(
    { ...set, vectors: undefined },
    {
      id: "fake-test",
      model: "fake-test",
      modelRevision: "none",
      modelSha256: "0".repeat(64),
      dimensions: 64,
      metric: "cosine",
      queryPrefix: "",
      thresholds: { relevance: 0.3, tieMargin: 0.02, duplicate: 0.9 },
      vectors: undefined,
    },
  );
  assert.deepEqual(set.vectors.map((v) => v.key), index.records.map((r) => r.key));
  assert.deepEqual(index.records.map((r) => r.key), ["entry:circuit-breaker", "entry:legacy-esb", "domain:identity-and-access", "domain:integration"]);
  assert.deepEqual(checkIndex(index, { pathExists: () => true }), []);
});

test("each vector is the embedding of its record's passage text", async () => {
  const files = searchCatalogFiles();
  const catalog = catalogFrom(files);
  const index = await fakeIndex(files);
  const embedder = fakeEmbedder();
  const vector = (key) => decodeVector(index.vectorSets[0].vectors.find((v) => v.key === key).vector);
  assert.deepEqual(vector("entry:circuit-breaker"), await embedder.embedQuery(entryPassage(entryMap(catalog).get("circuit-breaker"))));
  assert.deepEqual(vector("domain:integration"), await embedder.embedQuery(domainPassage(domainMap(catalog).get("integration"))));
});

test("an entry's passage holds its title, summary, description, agent considerations and when to use it", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      {
        Description: "Stops calls to a failing dependency. It reopens after a pause.",
        "Agent considerations": "- Wrap each call.\n- One breaker per dependency.",
        "When to use": "Calls to remote services.",
        "When not to use": "In-process calls.",
      },
    ),
  });
  const entries = entryMap(catalog);
  assert.equal(
    entryPassage(entries.get("circuit-breaker")),
    [
      "Circuit breaker",
      "Stops calls to a failing dependency.",
      "Stops calls to a failing dependency. It reopens after a pause.",
      "Wrap each call.",
      "One breaker per dependency.",
      "Calls to remote services.",
    ].join("\n"),
  );
  assert.equal(
    entryPassage(entries.get("legacy-esb")),
    ["Legacy ESB", "Replaced by event streaming and out of vendor support.", "Replaced by event streaming and out of vendor support."].join("\n"),
  );
});

test("B42: a domain's passage names who decides for it", () => {
  const domain = domainMap(catalogFrom(searchCatalogFiles())).get("identity-and-access");
  assert.equal(
    domainPassage(domain),
    "Identity and access\nIdentity providers, single sign-on and authorisation.\nWho decides Identity and access",
  );
});

test("an embedder with no thresholds in catalog/search.yml is refused", async () => {
  await assert.rejects(
    buildIndex({ catalog: catalogFrom(minimalCatalogFiles()), revision: TEST_REVISION, repository: "o/r", embedders: [fakeEmbedder()] }),
    /^Error: catalog\/search\.yml has no thresholds for fake-test$/,
  );
});

test("the index subcommand adds a vector set for each --embedder", async () => {
  const repo = gitRepoWith(searchCatalogFiles());
  const c = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: "o/r" } });
  assert.equal(await main(["index", "--embedder", "fake-test"], c.io), EXIT.OK);
  assert.equal(c.stdout(), `Wrote dist/semantic-index.json: 2 entries and 2 domains at revision ${repo.first}, with vector set fake-test.\n`);
  const written = JSON.parse(readFileSync(join(repo.root, "dist/semantic-index.json"), "utf8"));
  assert.deepEqual(written.vectorSets.map((set) => set.id), ["fake-test"]);

  const unknown = captureIo({ cwd: repo.root, env: { GITHUB_REPOSITORY: "o/r" } });
  assert.equal(await main(["index", "--embedder", "no-such-model"], unknown.io), EXIT.ERROR);
  assert.match(unknown.stderr(), /unknown embedder "no-such-model"/);
});

test("the repository's search settings hold the model's thresholds", () => {
  const settings = parse(readFileSync(`${ROOT}catalog/search.yml`, "utf8"));
  assert.deepEqual(settings, {
    embedders: { "bge-small-en-v1.5-q8": { relevanceThreshold: 0.55, tieMargin: 0.02, duplicateThreshold: 0.9 } },
  });
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/index-vectors.test.mjs`
Expected: FAIL, with a syntax error saying `./test-support.mjs` does not provide an export named
`TEST_REVISION`.

- [ ] **Step 3: Add the search settings**

The values are the ones 00-overview.md gives. With the real model, the B14 query scores 0.645
against the circuit breaker, the B42 query 0.783 against the identity and access domain, and the
B41 query below 0.48 against every record, so 0.55 separates them.

File: catalog/search.yml

```yaml
# Search settings for each embedder, by the embedder's id (B17, B23, B32, U19, U44). Each value is
# a cosine similarity between L2-normalised embeddings, and holds only for the model that made the
# vectors. Tune them by pull request against the quality report each publication attaches (Q3).
# Publication copies them into the embedder's vector set in the index; search reads them from there.
embedders:
  bge-small-en-v1.5-q8:
    relevanceThreshold: 0.55
    tieMargin: 0.02
    duplicateThreshold: 0.9
```

- [ ] **Step 4: Write a vector set for each embedder**

File: scripts/catalog/index-builder.mjs

```js
// The index builder (C7): builds the SemanticIndex for one CatalogRevision and checks it before
// it can be published (B12, B19, B50, Q6, ADR 0004). Each entry's record carries its links both
// ways and each of its domains with the authority and contact route (B21, B24, B38, B39, B46).
// Each embedder adds one vector set, carrying its search thresholds from catalog/search.yml (C6).

import { encodeVector } from "./embedders/vectors.mjs";
import { findSection, sectionText } from "./markdown.mjs";
import { deriveRelationships, domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
import { FILES } from "./paths.mjs";
import { indexValidator } from "./schema.mjs";

/** The format version this builder writes. */
export const FORMAT_VERSION = "1.0.0";

const SUMMARY_LIMIT = 200;

/**
 * Makes a one-line summary.
 * @param {string} text  Section text, possibly several lines.
 * @returns {string} The first sentence with whitespace collapsed, cut to at most 200 characters
 *   (ending in "…" when cut).
 */
export function summarise(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  const sentence = flat.match(/^(.+?[.!?])(?:\s|$)/);
  const first = sentence ? sentence[1] : flat;
  return first.length > SUMMARY_LIMIT ? `${first.slice(0, SUMMARY_LIMIT - 1).trimEnd()}…` : first;
}

/**
 * @param {string} repository  owner/name.
 * @param {string} revision    Full commit.
 * @param {string} path        Repository-relative path.
 * @returns {string} A link to the file at that revision on GitHub.
 */
export function fileLink(repository, revision, path) {
  return `https://github.com/${repository}/blob/${revision}/${path}`;
}

/**
 * The text an entry is embedded from: its title, summary, description or reason, agent
 * considerations and when to use it, one per line, leaving out what the entry does not have.
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string}
 */
export function entryPassage(entry) {
  const { doc } = entry;
  const parts = [
    doc.frontmatter.title,
    summarise(sectionText(doc, "Description") || sectionText(doc, "Reason")),
    sectionText(doc, "Description"),
    sectionText(doc, "Reason"),
    ...(findSection(doc, "Agent considerations")?.items ?? []),
    sectionText(doc, "When to use"),
  ];
  return parts.filter((part) => typeof part === "string" && part.trim() !== "").join("\n");
}

/**
 * The text a domain is embedded from: its name, its description, and "Who decides <name>", so a
 * question about who has authority finds the domain (B42).
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string}
 */
export function domainPassage(domain) {
  const name = domain.doc.frontmatter.name ?? domain.id;
  return [name, domain.doc.frontmatter.description ?? "", `Who decides ${name}`].filter((part) => part.trim() !== "").join("\n");
}

/**
 * Reads an embedder's thresholds from catalog/search.yml.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {string} id  The embedder's id.
 * @returns {{relevance: number, tieMargin: number, duplicate: number}}
 * @throws {Error} When catalog/search.yml has no thresholds for the embedder.
 */
export function thresholdsFor(catalog, id) {
  const settings = catalog.search?.embedders?.[id];
  if (!settings) throw new Error(`${FILES.search} has no thresholds for ${id}`);
  return { relevance: settings.relevanceThreshold, tieMargin: settings.tieMargin, duplicate: settings.duplicateThreshold };
}

/**
 * Builds the index for one CatalogRevision.
 * @param {{catalog: import("./types.mjs").Catalog, revision: string, repository: string, generatedAt?: string, embedders?: import("./embedders/index.mjs").Embedder[]}} input
 *   catalog must be loaded from that revision; each embedder adds one vector set.
 * @returns {Promise<object>} A SemanticIndexFile as 00-overview.md describes.
 * @throws {Error} When catalog/search.yml has no thresholds for one of the embedders.
 */
export async function buildIndex({ catalog, revision, repository, generatedAt = new Date().toISOString(), embedders = [] }) {
  const thresholds = embedders.map((embedder) => thresholdsFor(catalog, embedder.id));
  const domains = domainMap(catalog);
  const relationships = deriveRelationships(catalog);
  const entries = [...readableEntries(catalog)].sort((a, b) => a.id.localeCompare(b.id));
  const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
  const entryRecords = entries.map((entry) => {
    const { frontmatter } = entry.doc;
    const isPattern = entry.kind === "ArchitecturePattern";
    const derived = relationships.get(entry.id) ?? { includedBy: [], alternatives: [] };
    return {
      type: "entry",
      key: `entry:${entry.id}`,
      id: entry.id,
      kind: entry.kind,
      title: frontmatter.title,
      strength: frontmatter.strength,
      summary: summarise(sectionText(entry.doc, "Description") || sectionText(entry.doc, "Reason")),
      path: entry.path,
      link: fileLink(repository, revision, entry.path),
      domains: (frontmatter.domains ?? []).map((id) => {
        const domain = domains.get(id);
        return { id, name: domain?.doc.frontmatter.name ?? id, ...domainAuthority(domain) };
      }),
      owner: typeof frontmatter.owner === "string" ? frontmatter.owner : null,
      applicability: frontmatter.applicability ?? [],
      category: frontmatter.category ?? null,
      agentConsiderations: findSection(entry.doc, "Agent considerations")?.items ?? [],
      includedChoices: isPattern ? entry.links.includedChoices : [],
      relatedPatterns: isPattern ? entry.links.relatedPatterns : [],
      alternativeTo: entry.links.alternativeTo,
      includedBy: derived.includedBy,
      alternatives: derived.alternatives.map((id) => ({ id, strength: strengths.get(id) })),
      sources: frontmatter.sources ?? [],
    };
  });
  const domainFiles = [...readableDomains(catalog)].sort((a, b) => a.id.localeCompare(b.id));
  const domainRecords = domainFiles.map((domain) => {
    const { frontmatter } = domain.doc;
    return {
      type: "domain",
      key: `domain:${domain.id}`,
      id: domain.id,
      name: frontmatter.name ?? domain.id,
      description: frontmatter.description ?? "",
      ...domainAuthority(domain),
      lastConfirmed: frontmatter.lastConfirmed ? String(frontmatter.lastConfirmed) : null,
      entryCount: entries.filter((entry) => (entry.doc.frontmatter.domains ?? []).includes(domain.id)).length,
      path: domain.path,
      link: fileLink(repository, revision, domain.path),
    };
  });
  const records = [...entryRecords, ...domainRecords];
  const passages = [...entries.map(entryPassage), ...domainFiles.map(domainPassage)];
  const vectorSets = [];
  for (const [at, embedder] of embedders.entries()) {
    const vectors = await embedder.embedPassages(passages);
    vectorSets.push({
      id: embedder.id,
      model: embedder.model,
      modelRevision: embedder.modelRevision,
      modelSha256: embedder.modelSha256,
      dimensions: embedder.dimensions,
      metric: "cosine",
      queryPrefix: embedder.queryPrefix,
      thresholds: thresholds[at],
      vectors: records.map((record, i) => ({ key: record.key, vector: encodeVector(vectors[i]) })),
    });
  }
  return {
    formatVersion: FORMAT_VERSION,
    catalogRevision: revision,
    repository,
    generatedAt,
    catalog: { name: catalog.settings.name ?? "Architecture catalog", contactRoute: catalog.settings.contactRoute ?? "" },
    records,
    vectorSets,
  };
}

/**
 * Checks an index before it can be published: it matches its schema (B19), and every record's
 * file exists at the index's revision (Q6).
 * @param {object} index
 * @param {{pathExists: (path: string) => boolean}} options  pathExists says whether a file exists
 *   at the index's revision.
 * @returns {string[]} One message per problem; [] when the index can be published.
 */
export function checkIndex(index, { pathExists }) {
  const problems = indexValidator()(index).map((message) => `schema: ${message}`);
  for (const record of index.records ?? []) {
    if (!pathExists(record.path)) problems.push(`record ${record.key}: ${record.path} does not exist at ${index.catalogRevision}`);
  }
  return problems;
}
```

- [ ] **Step 5: Name embedders on the index subcommand**

File: scripts/catalog/commands/index.mjs

```js
// index: builds the SemanticIndex for one catalog revision and writes it to a file (C7, C14), with
// one vector set for each embedder named (C6).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { pathExistsAt, resolveCommit } from "../git.mjs";
import { buildIndex, checkIndex } from "../index-builder.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { gitSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";

/** One line for the help text. */
export const summary = "Build the SemanticIndex for one catalog revision.";

/**
 * Builds, checks and writes the index. Nothing is written unless the catalog validates and the
 * index passes its checks.
 * @param {string[]} argv  Options: --revision <ref> (default HEAD); --repository owner/name
 *   (default GITHUB_REPOSITORY); --out <file> (default dist/semantic-index.json); --embedder <id>,
 *   repeatable, one vector set each (default none); --model-dir <folder> (default .cache/model),
 *   the model folder model-fetch fills.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when written, EXIT.FAILED when refused.
 * @throws {UsageError} When no repository is given.
 * @throws {Error} When an embedder is unknown, its model is missing, or catalog/search.yml has no
 *   thresholds for it.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    revision: { type: "string", default: "HEAD" },
    repository: { type: "string" },
    out: { type: "string", default: "dist/semantic-index.json" },
    embedder: { type: "string", multiple: true, default: [] },
    "model-dir": { type: "string", default: ".cache/model" },
  });
  const repository = values.repository ?? io.env.GITHUB_REPOSITORY;
  if (!repository) throw new UsageError("--repository owner/name is required outside GitHub Actions");
  const revision = resolveCommit(values.revision, io.cwd);
  const catalog = loadCatalog(gitSource(revision, io.cwd));
  const validation = validateCatalog({ head: catalog });
  if (validation.errors.length > 0) {
    io.stderr(formatFindings("Validation rules", validation));
    io.stderr(`The catalog at ${revision} does not validate, so no index was built.\n`);
    return EXIT.FAILED;
  }
  const modelDir = resolve(io.cwd, values["model-dir"]);
  const embedders = [];
  for (const id of values.embedder) embedders.push(await loadEmbedder(id, { modelDir }));
  const index = await buildIndex({ catalog, revision, repository, embedders });
  const problems = checkIndex(index, { pathExists: (path) => pathExistsAt(revision, path, io.cwd) });
  if (problems.length > 0) {
    io.stderr(`The index for ${revision} failed its checks, so it was not written:\n${problems.map((p) => `  ${p}`).join("\n")}\n`);
    return EXIT.FAILED;
  }
  const out = resolve(io.cwd, values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(index, null, 2)}\n`);
  const entries = index.records.filter((r) => r.type === "entry").length;
  const domains = index.records.length - entries;
  const entryWord = entries === 1 ? "entry" : "entries";
  const domainWord = domains === 1 ? "domain" : "domains";
  const sets = index.vectorSets.map((set) => set.id);
  const withSets = sets.length === 0 ? "" : `, with vector ${sets.length === 1 ? "set" : "sets"} ${sets.join(", ")}`;
  io.stdout(`Wrote ${values.out}: ${entries} ${entryWord} and ${domains} ${domainWord} at revision ${revision}${withSets}.\n`);
  return EXIT.OK;
}
```

- [ ] **Step 6: Add the test helpers for search**

File: scripts/catalog/test-support.mjs

```js
// Helpers shared by the toolkit's tests. Not a test file itself: the test glob only runs
// *.test.mjs files.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { makeGitHub } from "./github.mjs";
import { buildIndex } from "./index-builder.mjs";
import { serializeDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";

/**
 * @param {string} [prefix]
 * @returns {string} A new empty folder under the system's temporary folder.
 */
export function tempDir(prefix = "catalog-test-") {
  return mkdtempSync(join(tmpdir(), prefix));
}

/**
 * Writes files under a root folder, creating folders as needed. A null content deletes the file.
 * @param {string} root
 * @param {Record<string, string|null>} files  Repository-relative path → content.
 * @returns {void}
 */
export function writeFiles(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    if (content === null) {
      rmSync(absolute, { force: true });
      continue;
    }
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
}

/**
 * Writes an entry file's text.
 * @param {Record<string, any>} frontmatter
 * @param {Record<string, string>} [sections]  Heading → section text, in order.
 * @returns {string}
 */
export function entryMarkdown(frontmatter, sections = {}) {
  const lines = ["", "<!-- catalog:generated:who-to-ask:start -->", "<!-- catalog:generated:who-to-ask:end -->", ""];
  for (const [heading, text] of Object.entries(sections)) lines.push(`## ${heading}`, "", text, "");
  return serializeDocument(frontmatter, lines.join("\n"));
}

/**
 * Writes a domain file's text.
 * @param {Record<string, any>} frontmatter
 * @param {string} [body]
 * @returns {string}
 */
export function domainMarkdown(frontmatter, body = "") {
  return serializeDocument(frontmatter, body ? `\n${body}\n` : "");
}

/** A Description and Agent considerations that meet B49's minimum. */
export const POSITIVE_SECTIONS = Object.freeze({
  Description: "Stops calls to a failing dependency so that its failure does not spread to the caller.",
  "Agent considerations": "- Wrap each outbound call to a remote dependency in a breaker.",
});

/**
 * @returns {Record<string, string>} A minimal valid catalog: settings, vocabulary, one domain with
 *   no authority, one Preferred pattern and one Prohibited technology choice.
 */
export function minimalCatalogFiles() {
  return {
    "catalog/catalog.yml": "name: Architecture catalog\ncontactRoute: Raise an issue in the catalog repository\n",
    "catalog/applicability-vocabulary.yml":
      "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n",
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
    }),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
    "catalog/technologies/legacy-esb.md": entryMarkdown(
      { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Replaced by event streaming and out of vendor support." },
    ),
  };
}

/**
 * Loads a catalog from files written to a new temporary working tree.
 * @param {Record<string, string|null>} files
 * @returns {import("./types.mjs").Catalog}
 */
export function catalogFrom(files) {
  const root = tempDir();
  writeFiles(root, files);
  return loadCatalog(workingTreeSource(root));
}

/** catalog/search.yml with thresholds for the fake embedder, which tests use in place of the model. */
export const FAKE_SEARCH_SETTINGS =
  "embedders:\n  fake-test:\n    relevanceThreshold: 0.3\n    tieMargin: 0.02\n    duplicateThreshold: 0.9\n";

/** The revision test indexes name. */
export const TEST_REVISION = "0123456789abcdef0123456789abcdef01234567";

/**
 * @returns {Record<string, string>} minimalCatalogFiles with search settings for the fake embedder
 *   and a second domain, identity and access, that has an authority and a contact route.
 */
export function searchCatalogFiles() {
  return {
    ...minimalCatalogFiles(),
    "catalog/search.yml": FAKE_SEARCH_SETTINGS,
    "catalog/domains/identity-and-access.md": domainMarkdown({
      id: "identity-and-access",
      name: "Identity and access",
      description: "Identity providers, single sign-on and authorisation.",
      authority: "Identity design authority",
      contactRoute: "#identity-design-authority on Slack",
    }),
  };
}

/**
 * Builds an index with the fake embedder, as publication builds one with the model.
 * @param {Record<string, string|null>} [files]  Defaults to searchCatalogFiles().
 * @returns {Promise<object>} A SemanticIndexFile at TEST_REVISION with one vector set, "fake-test".
 */
export async function fakeIndex(files = searchCatalogFiles()) {
  return buildIndex({
    catalog: catalogFrom(files),
    revision: TEST_REVISION,
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-05T10:00:00.000Z",
    embedders: [fakeEmbedder()],
  });
}

/**
 * Creates a Git repository on branch main with one commit holding the files.
 * @param {Record<string, string|null>} files
 * @returns {{root: string, run: (...args: string[]) => string, commit: (changes: Record<string, string|null>, message?: string) => string, first: string}}
 *   run runs git in the repository; commit writes changes, commits them and returns the commit.
 */
export function gitRepoWith(files) {
  const root = tempDir("catalog-git-");
  const run = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  run("init", "-q", "-b", "main");
  run("config", "user.email", "catalog-test@example.com");
  run("config", "user.name", "Catalog Test");
  run("config", "commit.gpgsign", "false");
  const commit = (changes, message = "change") => {
    writeFiles(root, changes);
    run("add", "-A");
    run("commit", "-q", "--allow-empty", "-m", message);
    return run("rev-parse", "HEAD");
  };
  const first = commit(files, "initial");
  return { root, run, commit, first };
}

/**
 * Makes an io that records what a subcommand writes.
 * @param {{cwd?: string, env?: Record<string, string>, runner?: Function}} [options]
 *   runner replaces gh; without one, any GitHub call fails.
 * @returns {{io: import("./types.mjs").Io, stdout: () => string, stderr: () => string}}
 */
export function captureIo({ cwd = process.cwd(), env = {}, runner } = {}) {
  let out = "";
  let err = "";
  const refuse = () => {
    throw Object.assign(new Error("no GitHub in tests"), { stderr: "no GitHub in tests" });
  };
  const io = {
    stdout: (text) => { out += text; },
    stderr: (text) => { err += text; },
    cwd,
    env,
    github: makeGitHub(runner ?? refuse),
  };
  return { io, stdout: () => out, stderr: () => err };
}

/**
 * A fake gh runner that answers from a table and records every call.
 * @param {Record<string, unknown>} responses  "METHOD path" → response. A function is called with
 *   (args, options) and its result used. Strings and Buffers are returned as they are; anything
 *   else as JSON. A missing key fails like gh does for HTTP 404.
 * @returns {{runner: Function, calls: {args: string[], options: object}[]}}
 */
export function fakeRunner(responses) {
  const calls = [];
  const runner = (args, options = {}) => {
    calls.push({ args, options });
    const key = `${args[2]} ${args[3]}`;
    if (!Object.hasOwn(responses, key)) {
      throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { stderr: "gh: Not Found (HTTP 404)" });
    }
    let value = responses[key];
    if (typeof value === "function") value = value(args, options);
    if (typeof value === "string" || Buffer.isBuffer(value)) return value;
    return JSON.stringify(value);
  };
  return { runner, calls };
}
```

- [ ] **Step 7: Run the tests and see them pass**

Run: `node --test scripts/catalog/index-vectors.test.mjs scripts/catalog/index-builder.test.mjs scripts/catalog/index-relationships.test.mjs scripts/catalog/index-format.test.mjs`
Expected: PASS, 27 tests.

The index subcommand reads the catalog at a commit, so the first index with the real model's
vectors is built in Task 31, once `catalog/search.yml` is committed.

- [ ] **Step 8: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(catalog): add a vector set for each embedder to the index"
git push
```

### Task 29: Ranking

**Files:**
- Create: `scripts/catalog/search.mjs`
- Test: `scripts/catalog/search.test.mjs`

**Interfaces:**

Consumes `decodeVector`, `dot` and `canRun` (Tasks 26 and 27) and `fakeIndex` (Task 28).
Produces the core of the reference search (C9): entries and domains ranked together by cosine
similarity, results below the vector set's relevance threshold left out (B17), a domain returned as
a domain (B42), and the one to three closest domains named when no entry passes the threshold
(B41). The thresholds are read from the vector set in the index searched, never from the clone.

```js
// scripts/catalog/search.mjs
/** How many results a search shows unless told otherwise: 5. */
export const DEFAULT_LIMIT = 5;
/** How many domains are named when no entry passes the relevance threshold: 3. */
export const CLOSEST_DOMAINS = 3;
/**
 * @typedef {object} ScoredRecord
 * @property {object} record  An entry or domain record from the index.
 * @property {number} score   Its cosine similarity to the query.
 */
/**
 * @typedef {object} Ranking
 * @property {ScoredRecord[]} results         At or above the relevance threshold, best first, at most the limit.
 * @property {ScoredRecord[]} closestDomains  When no entry passes the threshold, the closest domains, at most three; otherwise [].
 * @property {object} vectorSet               The vector set searched.
 */
/** @returns {object} The index's vector set with that id. @throws {Error} When there is none. */
export function vectorSetFor(index, id) {}
/**
 * @param {object} index
 * @param {string} [wanted]  A vector set's id; by default, the first one this toolkit can run.
 * @returns {object} The vector set to search.
 * @throws {Error} When the wanted set is missing, or the index has none this toolkit can run.
 */
export function chooseVectorSet(index, wanted) {}
/**
 * @param {object} index
 * @param {string} vectorSetId
 * @param {ArrayLike<number>} queryVector  Normalised, made by that set's embedder.
 * @param {{limit?: number}} [options]
 * @returns {Ranking}
 * @throws {Error} When the vector set is missing or its dimensions differ from the query's.
 */
export function rank(index, vectorSetId, queryVector, options) {}
/**
 * Embeds a query with the embedder and ranks the index's vector set of the same id against it.
 * @param {{index: object, embedder: Embedder, query: string, limit?: number}} input
 * @returns {Promise<Ranking>}
 */
export async function searchWith(input) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/search.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { normalise } from "./embedders/vectors.mjs";
import { chooseVectorSet, rank, searchWith } from "./search.mjs";
import { domainMarkdown, fakeIndex, searchCatalogFiles } from "./test-support.mjs";

const embedder = fakeEmbedder();
const keys = (scored) => scored.map(({ record }) => record.key);

test("B14: a query in the developer's own words finds the entry that answers it first", async () => {
  const { results } = await searchWith({ index: await fakeIndex(), embedder, query: "stop calls to a failing dependency" });
  assert.equal(results[0].record.key, "entry:circuit-breaker");
  assert.equal(results[0].record.title, "Circuit breaker");
});

test("B17: only results at or above the relevance threshold are returned, best first", async () => {
  const index = await fakeIndex();
  const vector = await embedder.embedQuery("calls to a failing dependency, replaced by event streaming");
  const all = rank(index, "fake-test", vector, { limit: 10 });
  assert.deepEqual(keys(all.results), ["entry:legacy-esb", "entry:circuit-breaker"], "neither domain reaches the threshold");
  for (const { score } of all.results) assert.ok(score >= 0.3);
  const scores = all.results.map(({ score }) => score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  assert.equal(rank(index, "fake-test", vector, { limit: 1 }).results.length, 1);
});

test("B42: a domain is ranked with the entries and returned as a domain", async () => {
  const { results, closestDomains } = await searchWith({ index: await fakeIndex(), embedder, query: "who decides on identity providers" });
  assert.deepEqual(keys(results), ["domain:identity-and-access"]);
  assert.equal(results[0].record.type, "domain");
  assert.equal(results[0].record.authority, "Identity design authority");
  assert.deepEqual(keys(closestDomains), ["domain:identity-and-access", "domain:integration"], "no entry passed, so the closest domains are named too");
});

test("B41: when no entry passes the threshold, the one to three closest domains are named", async () => {
  const query = "can I use a low-code workflow SaaS for our crew rostering approvals";
  const { results, closestDomains } = await searchWith({ index: await fakeIndex(), embedder, query });
  assert.deepEqual(results, []);
  assert.deepEqual(keys(closestDomains), ["domain:integration", "domain:identity-and-access"]);
  assert.ok(closestDomains[0].score >= closestDomains[1].score);
});

test("B41: no more than three domains are named", async () => {
  const files = searchCatalogFiles();
  for (const id of ["data", "hosting", "payments"]) {
    files[`catalog/domains/${id}.md`] = domainMarkdown({ id, name: id, description: `The ${id} domain.` });
  }
  const { closestDomains } = await searchWith({ index: await fakeIndex(files), embedder, query: "crew rostering" });
  assert.equal(closestDomains.length, 3);
});

test("when an entry passes the threshold, no closest domains are added", async () => {
  const { closestDomains } = await searchWith({ index: await fakeIndex(), embedder, query: "stop calls to a failing dependency" });
  assert.deepEqual(closestDomains, []);
});

test("the vector set searched is the first one this toolkit can run, unless one is named", async () => {
  const index = await fakeIndex();
  const unknown = { ...index.vectorSets[0], id: "some-future-model" };
  const both = { ...index, vectorSets: [unknown, index.vectorSets[0]] };
  assert.equal(chooseVectorSet(both).id, "fake-test");
  assert.equal(chooseVectorSet(both, "some-future-model").id, "some-future-model");
  assert.throws(() => chooseVectorSet(both, "missing"), /the index has no vector set "missing"; it has: some-future-model, fake-test/);
  assert.throws(() => chooseVectorSet({ ...index, vectorSets: [unknown] }), /no vector set this toolkit can search \(it has: some-future-model\)/);
});

test("a query vector of the wrong length is refused", async () => {
  const index = await fakeIndex();
  assert.throws(() => rank(index, "fake-test", normalise([1, 0])), /the query has 2 dimensions but vector set "fake-test" has 64/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/search.test.mjs`
Expected: FAIL, with `Cannot find module` for `./search.mjs`.

- [ ] **Step 3: Write the ranking**

Ties in score are broken by record key, so the order never depends on the order of the records.

File: scripts/catalog/search.mjs

```js
// Ranking for the reference search (C9 core): entries and domains are ranked together by cosine
// similarity to the query, results below the vector set's relevance threshold are left out (B17),
// a domain is returned as a domain (B42), and when no entry passes, the closest domains are named
// so the developer knows whom to ask (B41).

import { canRun } from "./embedders/index.mjs";
import { decodeVector, dot } from "./embedders/vectors.mjs";

/** How many results a search shows unless told otherwise. */
export const DEFAULT_LIMIT = 5;

/** How many domains are named when no entry passes the relevance threshold (B41). */
export const CLOSEST_DOMAINS = 3;

/** @type {WeakMap<object, Map<string, Float32Array>>} Decoded vectors, by vector set. */
const decoded = new WeakMap();

/**
 * One ranked record.
 * @typedef {object} ScoredRecord
 * @property {object} record  An entry or domain record from the index.
 * @property {number} score   Its cosine similarity to the query.
 */

/**
 * What a search found.
 * @typedef {object} Ranking
 * @property {ScoredRecord[]} results         Records at or above the relevance threshold, best
 *   first, at most the limit.
 * @property {ScoredRecord[]} closestDomains  When no entry passes the threshold, the domains
 *   closest to the query, best first, at most three; otherwise [].
 * @property {object} vectorSet               The vector set searched.
 */

/**
 * @param {object} index  A SemanticIndexFile.
 * @param {string} id     A vector set's id.
 * @returns {object} The vector set.
 * @throws {Error} When the index has no vector set with that id.
 */
export function vectorSetFor(index, id) {
  const set = (index.vectorSets ?? []).find((candidate) => candidate.id === id);
  if (!set) throw new Error(`the index has no vector set "${id}"; it has: ${vectorSetIds(index)}`);
  return set;
}

/**
 * Chooses the vector set to search.
 * @param {object} index      A SemanticIndexFile.
 * @param {string} [wanted]   A vector set's id; by default, the first one this toolkit can run.
 * @returns {object} The vector set.
 * @throws {Error} When the wanted set is missing, or the index has none this toolkit can run.
 */
export function chooseVectorSet(index, wanted) {
  if (wanted !== undefined) return vectorSetFor(index, wanted);
  const set = (index.vectorSets ?? []).find((candidate) => canRun(candidate.id));
  if (!set) {
    throw new Error(
      `the index has no vector set this toolkit can search (it has: ${vectorSetIds(index)}). An index with none was published before search by meaning; otherwise pull the catalog repository for a newer toolkit`,
    );
  }
  return set;
}

/**
 * @param {object} index
 * @returns {string} The ids of the index's vector sets, or "none".
 */
function vectorSetIds(index) {
  const ids = (index.vectorSets ?? []).map((set) => set.id);
  return ids.length > 0 ? ids.join(", ") : "none";
}

/**
 * @param {object} vectorSet
 * @returns {Map<string, Float32Array>} Record key → vector, decoded once per vector set.
 */
function vectorsOf(vectorSet) {
  if (!decoded.has(vectorSet)) decoded.set(vectorSet, new Map(vectorSet.vectors.map(({ key, vector }) => [key, decodeVector(vector)])));
  return decoded.get(vectorSet);
}

/**
 * Ranks the index's records against a query vector.
 * @param {object} index            A SemanticIndexFile.
 * @param {string} vectorSetId      The vector set the query vector belongs to.
 * @param {ArrayLike<number>} queryVector  The normalised query vector, made by that set's embedder.
 * @param {{limit?: number}} [options]  limit defaults to DEFAULT_LIMIT.
 * @returns {Ranking}
 * @throws {Error} When the vector set is missing or its dimensions differ from the query's.
 */
export function rank(index, vectorSetId, queryVector, { limit = DEFAULT_LIMIT } = {}) {
  const vectorSet = vectorSetFor(index, vectorSetId);
  if (queryVector.length !== vectorSet.dimensions) {
    throw new Error(`the query has ${queryVector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = vectorsOf(vectorSet);
  const scored = index.records
    .filter((record) => vectors.has(record.key))
    .map((record) => ({ record, score: dot(queryVector, vectors.get(record.key)) }))
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key));
  const passing = scored.filter(({ score }) => score >= vectorSet.thresholds.relevance);
  const anyEntry = passing.some(({ record }) => record.type === "entry");
  return {
    results: passing.slice(0, limit),
    closestDomains: anyEntry ? [] : scored.filter(({ record }) => record.type === "domain").slice(0, CLOSEST_DOMAINS),
    vectorSet,
  };
}

/**
 * Embeds a query and ranks the index against it.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, query: string, limit?: number}} input
 *   The embedder must be the one that made the vector set with its id.
 * @returns {Promise<Ranking>}
 * @throws {Error} When the index has no vector set for the embedder.
 */
export async function searchWith({ index, embedder, query, limit = DEFAULT_LIMIT }) {
  const vector = await embedder.embedQuery(query);
  return rank(index, embedder.id, vector, { limit });
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/search.test.mjs`
Expected: PASS, 8 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): rank entries and domains by meaning against the relevance threshold"
git push
```

### Task 30: Fetch the latest index and cache it

**Files:**
- Create: `scripts/catalog/fetch-index.mjs`
- Test: `scripts/catalog/fetch-index.test.mjs`

**Interfaces:**

Consumes `makeGitHub` and `fakeRunner` (Task 1) and the release and asset names (Tasks 10 and
33). Produces the fetch the search runs first (C9, B16, ADR 0001). It asks GitHub which release is
latest with the developer's own `gh` sign-in. It uses the cached copy under
`<cache root>/indexes/<tag>/` only when that copy holds every asset at its full size and its index
names the release's revision. Otherwise it downloads every asset into a new folder beside the cache
and moves it into place, putting each `model__` asset in the copy's `model/` folder by its path.
When the latest release cannot be found or fetched, it says why. It never falls back to an older
cached copy, and it removes older copies once a newer one is in place.

```js
// scripts/catalog/fetch-index.mjs
/** The index's asset name in each release: "semantic-index.json". */
export const INDEX_ASSET = "semantic-index.json";
/** Model files are attached as assets whose names start with "model__". */
export const MODEL_ASSET_PREFIX = "model__";
/** The latest index could not be found or fetched (B16); the message says why. */
export class FetchError extends Error {
  /** @param {string} message */
  constructor(message) {}
}
/**
 * @param {Record<string, string|undefined>} env
 * @param {string} [platform]  Defaults to process.platform.
 * @param {string} [homedir]   Defaults to the user's home folder.
 * @returns {string} CATALOG_CACHE_DIR when set; on Windows %LOCALAPPDATA%\architecture-catalog;
 *   elsewhere $XDG_CACHE_HOME/architecture-catalog or ~/.cache/architecture-catalog.
 */
export function cacheRoot(env, platform, homedir) {}
/**
 * @param {string} name  An asset's name.
 * @returns {string} model/<path> for a model file named model__<path with / as __>; otherwise the name.
 */
export function assetPath(name) {}
/**
 * @param {{github: ReturnType<typeof makeGitHub>, cacheDir: string}} input  cacheDir is the cache root.
 * @returns {{index: object, modelDir: string, tag: string, cached: boolean}}
 * @throws {FetchError} When the latest release cannot be found, is not an index release, or
 *   cannot be fetched.
 */
export function fetchLatestIndex(input) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/fetch-index.test.mjs

```js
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
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/fetch-index.test.mjs`
Expected: FAIL, with `Cannot find module` for `./fetch-index.mjs`.

- [ ] **Step 3: Write the fetch**

File: scripts/catalog/fetch-index.mjs

```js
// Fetching the latest published index for the reference search (C9, B16, ADR 0001, ADR 0004).
// Each search first asks GitHub which release is latest, with the developer's own sign-in. A
// cached copy is used only when it is that release's, complete and naming that release's
// revision. When the latest release cannot be found or fetched, the search is told why; it never
// falls back to an older cached index.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir as userHome } from "node:os";
import { dirname, join } from "node:path";

/** The index's asset name in each release. */
export const INDEX_ASSET = "semantic-index.json";

/** Model files are attached as assets whose names start with this. */
export const MODEL_ASSET_PREFIX = "model__";

/** The latest index could not be found or fetched (B16). */
export class FetchError extends Error {
  /** @param {string} message  Why, in words a developer can act on. */
  constructor(message) {
    super(message);
    this.name = "FetchError";
  }
}

/**
 * The folder the search caches indexes and models in.
 * @param {Record<string, string|undefined>} env  The environment.
 * @param {string} [platform]  Defaults to process.platform.
 * @param {string} [homedir]   Defaults to the user's home folder.
 * @returns {string} CATALOG_CACHE_DIR when set; on Windows %LOCALAPPDATA%\architecture-catalog;
 *   elsewhere $XDG_CACHE_HOME/architecture-catalog or ~/.cache/architecture-catalog.
 */
export function cacheRoot(env, platform = process.platform, homedir = userHome()) {
  if (env.CATALOG_CACHE_DIR) return env.CATALOG_CACHE_DIR;
  if (platform === "win32") return join(env.LOCALAPPDATA || join(homedir, "AppData", "Local"), "architecture-catalog");
  return join(env.XDG_CACHE_HOME || join(homedir, ".cache"), "architecture-catalog");
}

/**
 * Where an asset is kept within a release's cache folder.
 * @param {string} name  The asset's name.
 * @returns {string} model/<path> for a model file named model__<path with / as __>; otherwise the name.
 */
export function assetPath(name) {
  if (!name.startsWith(MODEL_ASSET_PREFIX)) return name;
  return join("model", ...name.slice(MODEL_ASSET_PREFIX.length).split("__"));
}

/**
 * @param {string} folder  A release's cache folder.
 * @returns {object|null} The cached index, or null when it is missing or unreadable.
 */
function readCachedIndex(folder) {
  try {
    return JSON.parse(readFileSync(join(folder, INDEX_ASSET), "utf8"));
  } catch {
    return null;
  }
}

/**
 * @param {string} folder
 * @param {object} release  The release, as the GitHub REST API returns it.
 * @returns {boolean} Whether the folder holds every asset at its full size, and an index naming
 *   the release's revision.
 */
function isCurrent(folder, release) {
  for (const asset of release.assets) {
    const path = join(folder, assetPath(asset.name));
    if (!existsSync(path) || statSync(path).size !== asset.size) return false;
  }
  return readCachedIndex(folder)?.catalogRevision === release.target_commitish;
}

/**
 * Downloads every asset of a release into a new folder beside the cache, then moves it into place.
 * Other releases' folders are removed, since the search never uses them.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {object} release
 * @param {string} indexes  The folder holding one folder per release tag.
 * @returns {void}
 * @throws {FetchError} When an asset cannot be downloaded or is incomplete, or the index does not
 *   name the release's revision. Nothing is left behind.
 */
function download(github, release, indexes) {
  mkdirSync(indexes, { recursive: true });
  const staging = mkdtempSync(join(indexes, `.${release.tag_name}-`));
  try {
    for (const asset of release.assets) {
      let bytes;
      try {
        bytes = github.api(`repos/{owner}/{repo}/releases/assets/${asset.id}`, {
          headers: { Accept: "application/octet-stream" },
          binary: true,
        });
      } catch (error) {
        throw new FetchError(`could not download ${asset.name} from ${release.tag_name}: ${error.message}`);
      }
      if (Buffer.byteLength(bytes) !== asset.size) {
        throw new FetchError(`${asset.name} from ${release.tag_name} arrived incomplete (${Buffer.byteLength(bytes)} of ${asset.size} bytes)`);
      }
      const path = join(staging, assetPath(asset.name));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
    }
    const revision = readCachedIndex(staging)?.catalogRevision;
    if (revision !== release.target_commitish) {
      throw new FetchError(`the index in ${release.tag_name} names revision ${revision ?? "none"}, not the release's ${release.target_commitish}`);
    }
    for (const name of readdirSync(indexes)) {
      if (join(indexes, name) !== staging) rmSync(join(indexes, name), { recursive: true, force: true });
    }
    renameSync(staging, join(indexes, release.tag_name));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/**
 * Fetches the latest published index and its model, or uses the cached copy of that same release.
 * @param {{github: ReturnType<typeof import("./github.mjs").makeGitHub>, cacheDir: string}} input
 *   cacheDir is the cache root, from cacheRoot.
 * @returns {{index: object, modelDir: string, tag: string, cached: boolean}} The index, the folder
 *   holding its model's files, the release tag, and whether the cache was used.
 * @throws {FetchError} When the latest release cannot be found, is not an index release, or
 *   cannot be fetched.
 */
export function fetchLatestIndex({ github, cacheDir }) {
  let release;
  try {
    release = github.json("repos/{owner}/{repo}/releases/latest");
  } catch (error) {
    throw new FetchError(`could not find the latest index release: ${error.message}`);
  }
  const tag = String(release?.tag_name ?? "");
  if (!tag.startsWith("index-")) {
    throw new FetchError(`could not find the latest index release: the latest release is ${tag || "missing"}, not an index release`);
  }
  release.assets = release.assets ?? [];
  if (!release.assets.some((asset) => asset.name === INDEX_ASSET)) throw new FetchError(`${tag} has no ${INDEX_ASSET}`);
  const indexes = join(cacheDir, "indexes");
  const folder = join(indexes, tag);
  const cached = isCurrent(folder, release);
  if (!cached) download(github, release, indexes);
  return { index: readCachedIndex(folder), modelDir: join(folder, "model"), tag, cached };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/fetch-index.test.mjs`
Expected: PASS, 9 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): fetch the latest index release and cache it by revision"
git push
```

### Task 31: The search subcommand

**Files:**
- Modify: `scripts/catalog/search.mjs`
- Create: `scripts/catalog/commands/search.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/commands/search.test.mjs`

**Interfaces:**

Consumes `fetchLatestIndex` and `cacheRoot` (Task 30), `chooseVectorSet` and `searchWith`
(Task 29), and `loadEmbedder` (Task 27). Produces the reference search a developer runs (C9): plain
text that names the `CatalogRevision` and the release searched, and for each `SearchResult` its
title, kind, `GuidanceStrength` in words, id, summary, each `GuidanceDomain` with its authority and
contact route or the catalog's contact route, any recorded alternatives, and the link to its file at
that revision (B15, B38, B39, B46, Q7). A domain result is shown as a domain (B42). When no entry
passes the threshold the output says so plainly, suggests describing the need differently and
names the closest domains to ask (B17, B41). When the index cannot be fetched it says why on
standard error, shows no results and exits 1 (B16). A search that runs and finds nothing exits 0.
With `--index` it searches a local index file, and says so.

```js
// scripts/catalog/search.mjs (added)
/** The no-match message (B17). */
export const NO_MATCH = "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";
/**
 * @param {{authority: string|null, contactRoute: string|null}} domain
 * @param {string} catalogRoute  The catalog's own contact route (B46).
 * @returns {string} "<authority>, through <route>", "<authority>", or "no authority assigned yet;
 *   ask the catalog: <catalog route>".
 */
export function authorityText(domain, catalogRoute) {}
/**
 * @param {{index: object, source: {tag?: string, indexFile?: string}, query: string, ranking: Ranking}} input
 * @returns {string} Whole lines of plain text, as the tests below show.
 */
export function formatResults(input) {}

// scripts/catalog/commands/search.mjs
export const summary = "Search the latest published catalog index in your own words.";
/**
 * The query is the positional words. Options: --limit <n> (default 5); --index <file> and
 * --model-dir <folder> (default .cache/model) for a local index file; --vector-set <id>.
 * @returns {Promise<number>} EXIT.OK when the search ran; EXIT.ERROR when the index could not be fetched.
 * @throws {UsageError} When there is no query or an option is wrong.
 */
export async function run(argv, io) {}
```

A search that finds the circuit breaker prints, for example:

```
Catalog revision 0123456 (index-0123456), searched for: "stop one slow downstream service from taking my whole app down"

1. Circuit breaker — ArchitecturePattern, strength: Preferred
   id: circuit-breaker
   A circuit breaker stops an application calling a remote service that keeps failing or timing out.
   Who to ask: Integration — no authority assigned yet; ask the catalog: Raise an issue in the architecture-catalog repository
   https://github.com/jamiemitchellconsultants/architecture-catalog/blob/<commit>/catalog/patterns/circuit-breaker.md
```

- [ ] **Step 1: Write the failing test**

The test publishes the fake index as the latest release through a fake runner, so the whole path a
developer takes runs: fetch, cache, choose the vector set, load its embedder, rank and print.

File: scripts/catalog/commands/search.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { formatResults } from "../search.mjs";
import { captureIo, fakeIndex, fakeRunner, tempDir, TEST_REVISION } from "../test-support.mjs";

const LINK = `https://github.com/example-org/architecture-catalog/blob/${TEST_REVISION}/catalog`;
const NO_MATCH = "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";

/**
 * Publishes the fake index as the latest release and runs a search against it.
 * @param {string[]} argv  Arguments after "search".
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function search(argv) {
  const text = JSON.stringify(await fakeIndex());
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/latest": {
      id: 1,
      tag_name: "index-0123456",
      target_commitish: TEST_REVISION,
      assets: [{ id: 5, name: "semantic-index.json", size: Buffer.byteLength(text) }],
    },
    "GET repos/{owner}/{repo}/releases/assets/5": text,
  });
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() }, runner });
  const code = await main(["search", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B15: each result says what it is, its strength in words, whom to ask and where it is, at the revision searched", async () => {
  const { code, stdout } = await search(["stop calls to a failing dependency"]);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      'Catalog revision 0123456 (index-0123456), searched for: "stop calls to a failing dependency"',
      "",
      "1. Circuit breaker — ArchitecturePattern, strength: Preferred",
      "   id: circuit-breaker",
      "   Stops calls to a failing dependency so that its failure does not spread to the caller.",
      "   Who to ask: Integration — no authority assigned yet; ask the catalog: Raise an issue in the catalog repository",
      `   ${LINK}/patterns/circuit-breaker.md`,
      "",
    ].join("\n"),
  );
});

test("B42: a domain is shown as a domain, with its authority and contact route", async () => {
  const { stdout } = await search(["who decides on identity providers"]);
  assert.equal(
    stdout,
    [
      'Catalog revision 0123456 (index-0123456), searched for: "who decides on identity providers"',
      "",
      "1. Domain: Identity and access",
      "   Identity providers, single sign-on and authorisation.",
      "   Authority: Identity design authority, through #identity-design-authority on Slack",
      `   ${LINK}/domains/identity-and-access.md`,
      "",
      NO_MATCH,
      "Closest guidance domains to ask:",
      "  - Identity and access: Identity design authority, through #identity-design-authority on Slack",
      "  - Integration: no authority assigned yet; ask the catalog: Raise an issue in the catalog repository",
      "",
    ].join("\n"),
  );
});

test("B17, B41: no match is stated plainly, with the revision searched and the closest domains to ask", async () => {
  const { code, stdout } = await search(["can I use a low-code workflow SaaS for our crew rostering approvals"]);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      'Catalog revision 0123456 (index-0123456), searched for: "can I use a low-code workflow SaaS for our crew rostering approvals"',
      "",
      NO_MATCH,
      "Closest guidance domains to ask:",
      "  - Integration: no authority assigned yet; ask the catalog: Raise an issue in the catalog repository",
      "  - Identity and access: Identity design authority, through #identity-design-authority on Slack",
      "",
    ].join("\n"),
  );
});

test("B16: when the index cannot be fetched, the search says why and shows no results", async () => {
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() } });
  assert.equal(await main(["search", "stop calls to a failing dependency"], c.io), EXIT.ERROR);
  assert.equal(c.stdout(), "");
  assert.match(c.stderr(), /^Could not fetch the latest catalog index: could not find the latest index release: .*no GitHub in tests\nNo results are shown\.\n$/);
  assert.doesNotMatch(c.stderr(), /matched/);
});

test("a local index file can be searched, and the output says so", async () => {
  const root = tempDir();
  writeFileSync(join(root, "index.json"), JSON.stringify(await fakeIndex()));
  const c = captureIo({ cwd: root });
  assert.equal(await main(["search", "--index", "index.json", "--limit", "1", "replaced by event streaming"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Catalog revision 0123456 \(local index file index\.json\), searched for: "replaced by event streaming"\n\n1\. Legacy ESB — TechnologyChoice, strength: Prohibited\n/);
});

test("B38: an entry's recorded alternatives are named with their strength", () => {
  const record = {
    type: "entry",
    id: "legacy-esb",
    title: "Legacy ESB",
    kind: "TechnologyChoice",
    strength: "Prohibited",
    summary: "Out of vendor support.",
    domains: [{ id: "integration", name: "Integration", authority: "Integration design authority", contactRoute: null }],
    alternatives: [{ id: "event-streaming", strength: "Preferred" }],
    link: "https://example.test/legacy-esb.md",
  };
  const text = formatResults({
    index: { catalogRevision: TEST_REVISION, catalog: { contactRoute: "Ask the catalog" } },
    source: { tag: "index-0123456" },
    query: "esb",
    ranking: { results: [{ record, score: 0.9 }], closestDomains: [] },
  });
  assert.match(text, /^ {3}Who to ask: Integration — Integration design authority$/m);
  assert.match(text, /^ {3}Recorded alternatives: event-streaming \(Preferred\)$/m);
});

test("Q7: the output is plain text with no colour codes", async () => {
  const { stdout } = await search(["stop calls to a failing dependency"]);
  assert.doesNotMatch(stdout, /\x1b\[/);
});

test("a search needs a query and a sensible limit", async () => {
  for (const argv of [["search"], ["search", "x", "--limit", "0"], ["search", "x", "--model-dir", "m"]]) {
    const c = captureIo();
    assert.equal(await main(argv, c.io), EXIT.ERROR);
  }
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/commands/search.test.mjs`
Expected: FAIL, with a syntax error saying `../search.mjs` does not provide an export named
`formatResults`.

- [ ] **Step 3: Write the output**

File: scripts/catalog/search.mjs

```js
// The reference search (C9): entries and domains are ranked together by cosine similarity to the
// query, results below the vector set's relevance threshold are left out (B17), a domain is
// returned as a domain (B42), and when no entry passes, the closest domains are named so the
// developer knows whom to ask (B41). Results are written as plain text that states strength in
// words and names the CatalogRevision searched (B15, Q7).

import { canRun } from "./embedders/index.mjs";
import { decodeVector, dot } from "./embedders/vectors.mjs";

/** How many results a search shows unless told otherwise. */
export const DEFAULT_LIMIT = 5;

/** How many domains are named when no entry passes the relevance threshold (B41). */
export const CLOSEST_DOMAINS = 3;

/** @type {WeakMap<object, Map<string, Float32Array>>} Decoded vectors, by vector set. */
const decoded = new WeakMap();

/**
 * One ranked record.
 * @typedef {object} ScoredRecord
 * @property {object} record  An entry or domain record from the index.
 * @property {number} score   Its cosine similarity to the query.
 */

/**
 * What a search found.
 * @typedef {object} Ranking
 * @property {ScoredRecord[]} results         Records at or above the relevance threshold, best
 *   first, at most the limit.
 * @property {ScoredRecord[]} closestDomains  When no entry passes the threshold, the domains
 *   closest to the query, best first, at most three; otherwise [].
 * @property {object} vectorSet               The vector set searched.
 */

/**
 * @param {object} index  A SemanticIndexFile.
 * @param {string} id     A vector set's id.
 * @returns {object} The vector set.
 * @throws {Error} When the index has no vector set with that id.
 */
export function vectorSetFor(index, id) {
  const set = (index.vectorSets ?? []).find((candidate) => candidate.id === id);
  if (!set) throw new Error(`the index has no vector set "${id}"; it has: ${vectorSetIds(index)}`);
  return set;
}

/**
 * Chooses the vector set to search.
 * @param {object} index      A SemanticIndexFile.
 * @param {string} [wanted]   A vector set's id; by default, the first one this toolkit can run.
 * @returns {object} The vector set.
 * @throws {Error} When the wanted set is missing, or the index has none this toolkit can run.
 */
export function chooseVectorSet(index, wanted) {
  if (wanted !== undefined) return vectorSetFor(index, wanted);
  const set = (index.vectorSets ?? []).find((candidate) => canRun(candidate.id));
  if (!set) {
    throw new Error(
      `the index has no vector set this toolkit can search (it has: ${vectorSetIds(index)}). An index with none was published before search by meaning; otherwise pull the catalog repository for a newer toolkit`,
    );
  }
  return set;
}

/**
 * @param {object} index
 * @returns {string} The ids of the index's vector sets, or "none".
 */
function vectorSetIds(index) {
  const ids = (index.vectorSets ?? []).map((set) => set.id);
  return ids.length > 0 ? ids.join(", ") : "none";
}

/**
 * @param {object} vectorSet
 * @returns {Map<string, Float32Array>} Record key → vector, decoded once per vector set.
 */
function vectorsOf(vectorSet) {
  if (!decoded.has(vectorSet)) decoded.set(vectorSet, new Map(vectorSet.vectors.map(({ key, vector }) => [key, decodeVector(vector)])));
  return decoded.get(vectorSet);
}

/**
 * Ranks the index's records against a query vector.
 * @param {object} index            A SemanticIndexFile.
 * @param {string} vectorSetId      The vector set the query vector belongs to.
 * @param {ArrayLike<number>} queryVector  The normalised query vector, made by that set's embedder.
 * @param {{limit?: number}} [options]  limit defaults to DEFAULT_LIMIT.
 * @returns {Ranking}
 * @throws {Error} When the vector set is missing or its dimensions differ from the query's.
 */
export function rank(index, vectorSetId, queryVector, { limit = DEFAULT_LIMIT } = {}) {
  const vectorSet = vectorSetFor(index, vectorSetId);
  if (queryVector.length !== vectorSet.dimensions) {
    throw new Error(`the query has ${queryVector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = vectorsOf(vectorSet);
  const scored = index.records
    .filter((record) => vectors.has(record.key))
    .map((record) => ({ record, score: dot(queryVector, vectors.get(record.key)) }))
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key));
  const passing = scored.filter(({ score }) => score >= vectorSet.thresholds.relevance);
  const anyEntry = passing.some(({ record }) => record.type === "entry");
  return {
    results: passing.slice(0, limit),
    closestDomains: anyEntry ? [] : scored.filter(({ record }) => record.type === "domain").slice(0, CLOSEST_DOMAINS),
    vectorSet,
  };
}

/**
 * Embeds a query and ranks the index against it.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, query: string, limit?: number}} input
 *   The embedder must be the one that made the vector set with its id.
 * @returns {Promise<Ranking>}
 * @throws {Error} When the index has no vector set for the embedder.
 */
export async function searchWith({ index, embedder, query, limit = DEFAULT_LIMIT }) {
  const vector = await embedder.embedQuery(query);
  return rank(index, embedder.id, vector, { limit });
}

/** What the search says when no entry passes the relevance threshold (B17). */
export const NO_MATCH =
  "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";

/**
 * Says who answers for a domain.
 * @param {{authority: string|null, contactRoute: string|null}} domain
 * @param {string} catalogRoute  The catalog's own contact route, for a domain with no authority (B46).
 * @returns {string} "<authority>, through <route>", "<authority>", or "no authority assigned yet;
 *   ask the catalog: <catalog route>".
 */
export function authorityText(domain, catalogRoute) {
  if (!domain.authority) return `no authority assigned yet; ask the catalog: ${catalogRoute}`;
  return domain.contactRoute ? `${domain.authority}, through ${domain.contactRoute}` : domain.authority;
}

/**
 * @param {object} record  An entry or domain record.
 * @param {number} position  Its place in the results, from 1.
 * @param {string} catalogRoute
 * @returns {string[]} The result's lines: a numbered first line, then lines indented to match.
 */
function resultLines(record, position, catalogRoute) {
  const pad = " ".repeat(`${position}. `.length);
  if (record.type === "domain") {
    const authority = authorityText(record, catalogRoute);
    return [
      `${position}. Domain: ${record.name}`,
      ...(record.description ? [`${pad}${record.description}`] : []),
      `${pad}${record.authority ? "Authority" : "Who to ask"}: ${authority}`,
      `${pad}${record.link}`,
    ];
  }
  const lines = [`${position}. ${record.title} — ${record.kind}, strength: ${record.strength}`, `${pad}id: ${record.id}`];
  if (record.summary) lines.push(`${pad}${record.summary}`);
  for (const domain of record.domains) lines.push(`${pad}Who to ask: ${domain.name} — ${authorityText(domain, catalogRoute)}`);
  if (record.alternatives?.length > 0) {
    lines.push(`${pad}Recorded alternatives: ${record.alternatives.map((alt) => `${alt.id} (${alt.strength})`).join(", ")}`);
  }
  lines.push(`${pad}${record.link}`);
  return lines;
}

/**
 * Writes a search's results as plain text (B15, B17, B41, B42, Q7).
 * @param {{index: object, source: {tag?: string, indexFile?: string}, query: string, ranking: Ranking}} input
 *   source names the release the index came from, or the local index file.
 * @returns {string} Whole lines: the revision searched and the query, then the results; when no
 *   entry passed, the no-match message and the closest domains with whom to ask.
 */
export function formatResults({ index, source, query, ranking }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const catalogRoute = index.catalog?.contactRoute ?? "";
  const blocks = [`Catalog revision ${revision} (${from}), searched for: "${query}"`];
  ranking.results.forEach(({ record }, i) => blocks.push(resultLines(record, i + 1, catalogRoute).join("\n")));
  if (!ranking.results.some(({ record }) => record.type === "entry")) {
    const domains = ranking.closestDomains.map(({ record }) => `  - ${record.name}: ${authorityText(record, catalogRoute)}`);
    blocks.push([NO_MATCH, ...(domains.length > 0 ? ["Closest guidance domains to ask:", ...domains] : [])].join("\n"));
  }
  return `${blocks.join("\n\n")}\n`;
}
```

- [ ] **Step 4: Add the search subcommand**

File: scripts/catalog/commands/search.mjs

```js
// search: the reference search (C9). Fetches the latest published index and its model with the
// developer's own GitHub sign-in, embeds the query locally and prints the closest entries and
// domains as plain text (B14 to B17, B41, B42, Q7). With --index it searches a local index file.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { cacheRoot, FetchError, fetchLatestIndex } from "../fetch-index.mjs";
import { chooseVectorSet, DEFAULT_LIMIT, formatResults, searchWith } from "../search.mjs";

/** One line for the help text. */
export const summary = "Search the latest published catalog index in your own words.";

/**
 * Runs one search.
 * @param {string[]} argv  The query, in words; options: --limit <n> (default 5); --index <file>
 *   and --model-dir <folder> (default .cache/model) to search a local index file instead of the
 *   latest release; --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the search ran, whether or not anything matched;
 *   EXIT.ERROR when the index could not be fetched (B16).
 * @throws {UsageError} When there is no query or an option is wrong.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(
    argv,
    {
      limit: { type: "string", default: String(DEFAULT_LIMIT) },
      index: { type: "string" },
      "model-dir": { type: "string" },
      "vector-set": { type: "string" },
    },
    { allowPositionals: true },
  );
  const query = positionals.join(" ").trim();
  if (query === "") throw new UsageError('say what you need in your own words, for example: node scripts/catalog.mjs search "stop one slow service taking my app down"');
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError("--limit must be a whole number of at least 1");
  if (values["model-dir"] !== undefined && values.index === undefined) throw new UsageError("--model-dir goes with --index");

  let index;
  let modelDir;
  let source;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
    modelDir = resolve(io.cwd, values["model-dir"] ?? ".cache/model");
    source = { indexFile: values.index };
  } else {
    try {
      const latest = fetchLatestIndex({ github: io.github, cacheDir: cacheRoot(io.env) });
      ({ index, modelDir } = latest);
      source = { tag: latest.tag };
    } catch (error) {
      if (!(error instanceof FetchError)) throw error;
      io.stderr(`Could not fetch the latest catalog index: ${error.message}\nNo results are shown.\n`);
      return EXIT.ERROR;
    }
  }
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir });
  const ranking = await searchWith({ index, embedder, query, limit });
  io.stdout(formatResults({ index, source, query, ranking }));
  return EXIT.OK;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `node --test scripts/catalog/commands/search.test.mjs scripts/catalog/search.test.mjs`
Expected: PASS, 16 tests.

- [ ] **Step 6: Search the real catalog with the real model**

Run: `node scripts/catalog.mjs index --repository jamiemitchellconsultants/architecture-catalog --embedder bge-small-en-v1.5-q8`
Expected: `Wrote dist/semantic-index.json: 1 entry and 2 domains at revision <commit>, with vector set bge-small-en-v1.5-q8.`

Run: `node scripts/catalog.mjs search --index dist/semantic-index.json "stop one slow downstream service from taking my whole app down"`
Expected: the circuit breaker as result 1, in the format above, with `(local index file
dist/semantic-index.json)` in place of the release tag (B14, B15).

Run: `node scripts/catalog.mjs search --index dist/semantic-index.json "who decides whether we can use a new identity provider"`
Expected: `1. Domain: Identity and access`, then `2. Domain: Integration`, then the no-match message
and both domains under `Closest guidance domains to ask:`, because no entry is about identity yet
(B42, B41).

Run: `node scripts/catalog.mjs search --index dist/semantic-index.json "can I use a low-code workflow SaaS for our crew rostering approvals"`
Expected: no numbered results; the no-match message, then `Closest guidance domains to ask:` with
Integration and Identity and access, each with the catalog's contact route (B17, B41).

Run: `node scripts/catalog.mjs search "stop one slow downstream service from taking my whole app down"`
Expected, until this work is merged and publication has made a release with a vector set: exit
code 1. With no release yet, standard error reads `Could not fetch the latest catalog index: could
not find the latest index release: ...` ending in the HTTP status, then `No results are shown.`
(B16). With a release published before this increment, it reads `catalog search: the index has no
vector set this toolkit can search (it has: none). ...`.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the search subcommand with plain-text results"
git push
```

### Task 32: Reference queries and the quality report

**Files:**
- Create: `catalog/reference-queries.yml`
- Create: `scripts/catalog/quality.mjs`
- Create: `scripts/catalog/commands/quality.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/quality.test.mjs`

**Interfaces:**

Consumes `searchWith` and `chooseVectorSet` (Task 29), `loadEmbedder` (Task 27), and
`FILES.referenceQueries` (Task 3, which already treats `catalog/reference-queries.yml` as a known
file). Produces the Q3 measure: for each reference query, its expected record's place among the
first five `SearchResult`s, and a Markdown report that publication attaches to each release
(Task 33). The score never fails the command, so a weak score never stops publication;
maintainers tune `catalog/search.yml` and the queries by pull request. The seed set holds the B14
and B42 queries and four more. Q3 needs at least 30, and the report says how far the set is from
that.

```js
// scripts/catalog/quality.mjs
/** A query counts as found when its record is among this many results: 5. */
export const TOP = 5;
/** Q3's target share of queries found: 0.8. */
export const TARGET = 0.8;
/** Q3's smallest reference set: 30. */
export const MINIMUM_QUERIES = 30;
/**
 * @typedef {object} ReferenceQuery
 * @property {string} query   The query, in a developer's words.
 * @property {string} expect  The record that should be found: entry:<id> or domain:<id>.
 */
/**
 * @typedef {object} QueryOutcome
 * @property {string} query
 * @property {string} expect
 * @property {number|null} rank  Its place among the first five results from 1, or null.
 * @property {boolean} inIndex   Whether the index holds the expected record at all.
 */
/**
 * @param {string} text  The text of catalog/reference-queries.yml.
 * @returns {ReferenceQuery[]}
 * @throws {Error} When the file has no queries, or a query has no text or a malformed expect.
 */
export function readQueries(text) {}
/**
 * @param {{index: object, embedder: Embedder, queries: ReferenceQuery[]}} input
 * @returns {Promise<{outcomes: QueryOutcome[], found: number}>}
 */
export async function measureQuality(input) {}
/**
 * @param {{index: object, vectorSet: object, outcomes: QueryOutcome[], found: number}} input
 * @returns {string} The report's Markdown.
 */
export function renderQualityReport(input) {}

// scripts/catalog/commands/quality.mjs
export const summary = "Measure the reference queries against an index and write the quality report.";
/**
 * Options: --index (default dist/semantic-index.json), --model-dir (default .cache/model),
 * --queries (default catalog/reference-queries.yml), --out (default dist/quality-report.md),
 * --vector-set.
 * @returns {Promise<number>} EXIT.OK once the report is written, whatever the score.
 */
export async function run(argv, io) {}
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/quality.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { loadCatalog } from "./model.mjs";
import { measureQuality, readQueries, renderQualityReport } from "./quality.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, fakeIndex, tempDir, TEST_REVISION } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const QUERIES = [
  { query: "stop calls to a failing dependency", expect: "entry:circuit-breaker" },
  { query: "who decides on identity providers", expect: "domain:identity-and-access" },
  { query: "crew rostering approvals", expect: "entry:circuit-breaker" },
  { query: "low-code workflow", expect: "entry:workflow-saas" },
];
const QUERIES_YAML = `queries:\n${QUERIES.map((q) => `  - query: ${q.query}\n    expect: ${q.expect}\n`).join("")}`;

test("the reference query set is read, and a malformed one is refused", () => {
  assert.deepEqual(readQueries(QUERIES_YAML), QUERIES);
  assert.throws(() => readQueries("queries: []\n"), /has no queries/);
  assert.throws(() => readQueries("queries:\n  - expect: entry:x\n"), /reference query 1 has no query text/);
  assert.throws(() => readQueries("queries:\n  - query: q\n    expect: circuit-breaker\n"), /must expect entry:<id> or domain:<id>, not "circuit-breaker"/);
});

test("Q3: each query's rank among the first five is measured, or why it was not found", async () => {
  const { outcomes, found } = await measureQuality({ index: await fakeIndex(), embedder: fakeEmbedder(), queries: QUERIES });
  assert.deepEqual(outcomes.map((o) => [o.rank, o.inIndex]), [[1, true], [1, true], [null, true], [null, false]]);
  assert.equal(found, 2);
});

test("Q3: the report gives the share found, the notes on the set's size and target, and every query", async () => {
  const index = await fakeIndex();
  const { outcomes, found } = await measureQuality({ index, embedder: fakeEmbedder(), queries: QUERIES });
  assert.equal(
    renderQualityReport({ index, vectorSet: index.vectorSets[0], outcomes, found }),
    [
      "# Search quality report",
      "",
      `Catalog revision ${TEST_REVISION}, vector set fake-test, relevance threshold 0.3.`,
      "",
      "Reference queries: 4. Found in the first 5 results: 2 (50%).",
      "",
      "- Q3 needs at least 30 queries; this set has 4.",
      "- The 80% target is not met.",
      "",
      "| Query | Expected | Rank |",
      "| --- | --- | --- |",
      "| stop calls to a failing dependency | entry:circuit-breaker | 1 |",
      "| who decides on identity providers | domain:identity-and-access | 1 |",
      "| crew rostering approvals | entry:circuit-breaker | not in top 5 |",
      "| low-code workflow | entry:workflow-saas | not in the index |",
      "",
    ].join("\n"),
  );
});

test("the quality subcommand writes the report and succeeds whatever the score", async () => {
  const root = tempDir();
  writeFileSync(join(root, "index.json"), JSON.stringify(await fakeIndex()));
  writeFileSync(join(root, "queries.yml"), QUERIES_YAML);
  const c = captureIo({ cwd: root });
  assert.equal(await main(["quality", "--index", "index.json", "--queries", "queries.yml", "--out", "out/report.md"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Search quality: 2 of 4 reference queries found in the first 5 (50%). Wrote out/report.md.\n");
  assert.match(readFileSync(join(root, "out/report.md"), "utf8"), /^# Search quality report\n/);

  const missing = captureIo({ cwd: root });
  assert.equal(await main(["quality", "--index", "index.json", "--queries", "none.yml"], missing.io), EXIT.ERROR);
});

test("Q3: the repository's reference queries each expect a record the catalog holds, without naming its title or id", () => {
  const queries = readQueries(readFileSync(`${ROOT}catalog/reference-queries.yml`, "utf8"));
  const catalog = loadCatalog(workingTreeSource(ROOT));
  const names = new Map([
    ...catalog.entries.map((entry) => [`entry:${entry.id}`, [entry.id, entry.doc.frontmatter.title]]),
    ...catalog.domains.map((domain) => [`domain:${domain.id}`, [domain.id, domain.doc.frontmatter.name]]),
  ]);
  assert.ok(queries.some((q) => q.query === "stop one slow downstream service from taking my whole app down" && q.expect === "entry:circuit-breaker"), "B14's query");
  assert.ok(queries.some((q) => q.query === "who decides whether we can use a new identity provider" && q.expect === "domain:identity-and-access"), "B42's query");
  for (const { query, expect } of queries) {
    assert.ok(names.has(expect), `${expect} is in the catalog`);
    for (const name of names.get(expect)) assert.ok(!query.toLowerCase().includes(String(name).toLowerCase()), `"${query}" names ${name}`);
  }
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/quality.test.mjs`
Expected: FAIL, with `Cannot find module` for `./quality.mjs`.

- [ ] **Step 3: Seed the reference query set**

Each query was checked against the real model: all six find their record first.

File: catalog/reference-queries.yml

```yaml
# The reference query set (Q3). Each query is written the way a developer would ask it, never with
# the expected record's title or id, and names the record that should be among the first five
# results: entry:<id> or domain:<id>. Publication measures the set against every new index and
# attaches the quality report to the release. Q3 needs at least 30 queries: add some with each
# entry or domain you add.
queries:
  - query: stop one slow downstream service from taking my whole app down
    expect: entry:circuit-breaker
  - query: keep my app working when a partner's API keeps timing out
    expect: entry:circuit-breaker
  - query: fail fast instead of waiting on a broken dependency
    expect: entry:circuit-breaker
  - query: who decides whether we can use a new identity provider
    expect: domain:identity-and-access
  - query: who can approve a new single sign-on provider
    expect: domain:identity-and-access
  - query: who owns decisions about APIs and messaging between applications
    expect: domain:integration
```

- [ ] **Step 4: Write the measure and the report**

File: scripts/catalog/quality.mjs

```js
// The search quality measure (Q3): how many reference queries find their expected record among
// the first five results of the index just built. Publication attaches the report to every
// release; it never fails publication on the score, so maintainers tune by pull request.

import { parse } from "yaml";
import { searchWith } from "./search.mjs";

/** A query counts as found when its record is among this many results. */
export const TOP = 5;

/** Q3's target share of queries found. */
export const TARGET = 0.8;

/** Q3's smallest reference set. */
export const MINIMUM_QUERIES = 30;

/**
 * One reference query.
 * @typedef {object} ReferenceQuery
 * @property {string} query   The query, in a developer's words.
 * @property {string} expect  The record that should be found: entry:<id> or domain:<id>.
 */

/**
 * One query's outcome.
 * @typedef {object} QueryOutcome
 * @property {string} query
 * @property {string} expect
 * @property {number|null} rank  Its place among the first five results from 1, or null.
 * @property {boolean} inIndex   Whether the index holds the expected record at all.
 */

/**
 * Reads the reference query set.
 * @param {string} text  The text of catalog/reference-queries.yml.
 * @returns {ReferenceQuery[]}
 * @throws {Error} When the file has no queries, or a query has no text or a malformed expect.
 */
export function readQueries(text) {
  const queries = parse(text)?.queries;
  if (!Array.isArray(queries) || queries.length === 0) throw new Error("the reference query set has no queries");
  return queries.map((item, at) => {
    if (typeof item?.query !== "string" || item.query.trim() === "") throw new Error(`reference query ${at + 1} has no query text`);
    if (!/^(entry|domain):[a-z][a-z0-9-]*$/.test(String(item.expect))) {
      throw new Error(`reference query ${at + 1} must expect entry:<id> or domain:<id>, not "${item.expect}"`);
    }
    return { query: item.query, expect: item.expect };
  });
}

/**
 * Runs every reference query against an index.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, queries: ReferenceQuery[]}} input
 * @returns {Promise<{outcomes: QueryOutcome[], found: number}>} One outcome per query, in order,
 *   and how many were found in the first five.
 */
export async function measureQuality({ index, embedder, queries }) {
  const keys = new Set(index.records.map((record) => record.key));
  const outcomes = [];
  for (const { query, expect } of queries) {
    const { results } = await searchWith({ index, embedder, query, limit: TOP });
    const at = results.findIndex(({ record }) => record.key === expect);
    outcomes.push({ query, expect, rank: at === -1 ? null : at + 1, inIndex: keys.has(expect) });
  }
  return { outcomes, found: outcomes.filter((outcome) => outcome.rank !== null).length };
}

/**
 * Writes the quality report.
 * @param {{index: object, vectorSet: object, outcomes: QueryOutcome[], found: number}} input
 * @returns {string} Markdown: the revision and vector set, the share found, the notes on Q3's
 *   size and target, and one table row per query.
 */
export function renderQualityReport({ index, vectorSet, outcomes, found }) {
  const total = outcomes.length;
  const percent = Math.round((found / total) * 100);
  const cell = (text) => String(text).replaceAll("|", "\\|");
  const rank = (outcome) => (outcome.rank !== null ? String(outcome.rank) : outcome.inIndex ? `not in top ${TOP}` : "not in the index");
  return [
    "# Search quality report",
    "",
    `Catalog revision ${index.catalogRevision}, vector set ${vectorSet.id}, relevance threshold ${vectorSet.thresholds.relevance}.`,
    "",
    `Reference queries: ${total}. Found in the first ${TOP} results: ${found} (${percent}%).`,
    "",
    `- Q3 needs at least ${MINIMUM_QUERIES} queries; this set has ${total}.`,
    `- The ${Math.round(TARGET * 100)}% target is ${found / total >= TARGET ? "met" : "not met"}.`,
    "",
    "| Query | Expected | Rank |",
    "| --- | --- | --- |",
    ...outcomes.map((outcome) => `| ${cell(outcome.query)} | ${outcome.expect} | ${rank(outcome)} |`),
    "",
  ].join("\n");
}
```

- [ ] **Step 5: Add the quality subcommand**

File: scripts/catalog/commands/quality.mjs

```js
// quality: measures the reference query set against an index and writes the quality report (Q3).
// The publish-index workflow runs it on every new index and attaches the report to the release.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { EXIT, parseOptions } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { FILES } from "../paths.mjs";
import { measureQuality, readQueries, renderQualityReport, TOP } from "../quality.mjs";
import { chooseVectorSet } from "../search.mjs";

/** One line for the help text. */
export const summary = "Measure the reference queries against an index and write the quality report.";

/**
 * Measures and reports. The score never fails the command, so a weak score never stops
 * publication; maintainers act on the report.
 * @param {string[]} argv  Options: --index <file> (default dist/semantic-index.json);
 *   --model-dir <folder> (default .cache/model); --queries <file> (default
 *   catalog/reference-queries.yml); --out <file> (default dist/quality-report.md);
 *   --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK once the report is written, whatever the score.
 * @throws {Error} When a file cannot be read or the query set is malformed.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    index: { type: "string", default: "dist/semantic-index.json" },
    "model-dir": { type: "string", default: ".cache/model" },
    queries: { type: "string", default: FILES.referenceQueries },
    out: { type: "string", default: "dist/quality-report.md" },
    "vector-set": { type: "string" },
  });
  const index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
  const queries = readQueries(readFileSync(resolve(io.cwd, values.queries), "utf8"));
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir: resolve(io.cwd, values["model-dir"]) });
  const { outcomes, found } = await measureQuality({ index, embedder, queries });
  const out = resolve(io.cwd, values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderQualityReport({ index, vectorSet, outcomes, found }));
  const percent = Math.round((found / outcomes.length) * 100);
  io.stdout(`Search quality: ${found} of ${outcomes.length} reference queries found in the first ${TOP} (${percent}%). Wrote ${values.out}.\n`);
  return EXIT.OK;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/quality.test.mjs`
Expected: PASS, 5 tests.

Run: `node scripts/catalog.mjs quality`
Expected, with the index Task 31 built in `dist/` and the model in `.cache/model`:
`Search quality: 6 of 6 reference queries found in the first 5 (100%). Wrote dist/quality-report.md.`
The report's notes read `- Q3 needs at least 30 queries; this set has 6.` and
`- The 80% target is met.`

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the reference queries and the search quality report"
git push
```

### Task 33: Publication carries the model and the quality report

**Files:**
- Modify: `.github/workflows/publish-index.yml`
- Create: `scripts/catalog/search.model.test.mjs`
- Test: `scripts/catalog/publish-workflow.test.mjs`

**Interfaces:**

Consumes `model-fetch` (Task 27), the index subcommand's `--embedder` (Task 28), `searchWith`
(Task 29) and `quality` (Task 32). Produces publication with search (C14): the build job restores
the model from the Actions cache, keyed by the pin file's hash, so a cold cache costs one download
per pin (Q2). It fetches and checks the pinned files and builds the index with the model's vector
set. It runs B14 and B42 as written against that index with the real model and measures the
reference queries (Q3). It scans the built files for secrets (Q5), adds the model files as
`model__` assets, and creates the release. The model files are added after the scan, because they
are the pinned files, checked against their hashes, not text this repository produced. A failing
real-model search fails the run, and the previous release stays latest (B13).

```js
// No code interface. scripts/catalog/search.model.test.mjs holds B14 and B42 as tests, run when
// CATALOG_MODEL_DIR and CATALOG_INDEX are set.
```

- [ ] **Step 1: Write the failing tests**

The workflow test is shown in full. Its first four tests and its last two are unchanged.

File: scripts/catalog/publish-workflow.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const workflow = () => parse(readFileSync(`${ROOT}.github/workflows/publish-index.yml`, "utf8"));
const runs = (job) => job.steps.map((s) => s.run ?? "").join("\n");

test("B2: publication runs only for pushes to the default branch, or by hand", () => {
  const { on } = workflow();
  assert.deepEqual(Object.keys(on).sort(), ["push", "workflow_dispatch"]);
  assert.deepEqual(on.push.branches, ["main"]);
});

test("publication runs when anything the index is built from changes", () => {
  assert.deepEqual(workflow().on.push.paths, [
    "catalog/**",
    "scripts/catalog/**",
    "scripts/catalog.mjs",
    "package.json",
    "package-lock.json",
    "docs/semantic-index-format.md",
    "schemas/**",
    ".github/workflows/publish-index.yml",
    ".github/actions/install-gitleaks/**",
  ]);
});

test("Q2: the build is never cancelled; only promotion runs one at a time", () => {
  const wf = workflow();
  assert.equal(wf.concurrency, undefined);
  assert.equal(wf.jobs.build.concurrency, undefined);
  assert.deepEqual(wf.jobs.promote.concurrency, { group: "publish-index-promote", "cancel-in-progress": false });
  assert.deepEqual(wf.jobs.promote.needs, "build");
});

test("least permission: read by default, write only where releases are made", () => {
  const wf = workflow();
  assert.deepEqual(wf.permissions, { contents: "read" });
  assert.deepEqual(wf.jobs.build.permissions, { contents: "write" });
  assert.deepEqual(wf.jobs.promote.permissions, { contents: "write" });
});

test("B12, Q3, Q5, Q6: the build validates, embeds, checks the search, measures it, scans and then publishes", () => {
  const script = runs(workflow().jobs.build);
  const order = [
    "validate --only rules",
    "model-fetch --dir .cache/model\n",
    "index --revision \"$GITHUB_SHA\"",
    "node --test scripts/catalog/search.model.test.mjs",
    "quality --index dist/semantic-index.json --model-dir .cache/model --out dist/quality-report.md",
    "cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/",
    "gitleaks dir",
    "model-fetch --dir .cache/model --export dist",
    "publish create --revision \"$GITHUB_SHA\" --dir dist",
  ].map((fragment) => script.indexOf(fragment));
  assert.ok(order.every((at) => at >= 0), script);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("the index carries one vector set, made with the pinned model", () => {
  assert.match(runs(workflow().jobs.build), /index --revision "\$GITHUB_SHA" --repository "\$GITHUB_REPOSITORY" --embedder bge-small-en-v1\.5-q8 --model-dir \.cache\/model --out dist\/semantic-index\.json/);
});

test("Q2: the model is kept in the Actions cache, keyed by its pin file, and restored before it is fetched", () => {
  const steps = workflow().jobs.build.steps;
  const cache = steps.findIndex((s) => String(s.uses).startsWith("actions/cache"));
  const fetch = steps.findIndex((s) => (s.run ?? "").includes("model-fetch --dir .cache/model") && !s.run.includes("--export"));
  assert.ok(cache >= 0 && cache < fetch);
  assert.equal(steps[cache].with.path, ".cache/model");
  assert.equal(steps[cache].with.key, "catalog-model-${{ hashFiles('scripts/catalog/embedders/bge-small-en-v1.5-q8.json') }}");
});

test("B14, B42: the real-model search test runs against the index just built", () => {
  const step = workflow().jobs.build.steps.find((s) => (s.run ?? "").includes("search.model.test.mjs"));
  assert.deepEqual(step.env, { CATALOG_MODEL_DIR: ".cache/model", CATALOG_INDEX: "dist/semantic-index.json" });
});

test("B13: promotion marks latest only through publish promote, then prunes to ten", () => {
  const script = runs(workflow().jobs.promote);
  assert.match(script, /publish promote --revision "\$GITHUB_SHA"/);
  assert.match(script, /publish prune --keep 10/);
});

test("every job runs Node.js 24 and names the repository for gh", () => {
  for (const job of Object.values(workflow().jobs)) {
    const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
    assert.equal(node.with["node-version"], 24);
    assert.equal(job.env.GH_REPO, "${{ github.repository }}");
    assert.equal(job.env.GH_TOKEN, "${{ github.token }}");
  }
});
```

File: scripts/catalog/search.model.test.mjs

```js
// B14 and B42 as written, with the real model against a built index. Skipped unless
// CATALOG_MODEL_DIR names a folder that model-fetch has filled and CATALOG_INDEX names an index
// built with --embedder bge-small-en-v1.5-q8. The publish-index workflow sets both, so a release
// is never made from an index that fails them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadEmbedder } from "./embedders/index.mjs";
import { searchWith } from "./search.mjs";

const MODEL_DIR = process.env.CATALOG_MODEL_DIR;
const INDEX = process.env.CATALOG_INDEX;
const skip = MODEL_DIR && INDEX ? false : "set CATALOG_MODEL_DIR and CATALOG_INDEX to run the real-model search";

/**
 * Searches the built index with the real model.
 * @param {string} query
 * @returns {Promise<import("./search.mjs").Ranking>}
 */
async function search(query) {
  const index = JSON.parse(readFileSync(INDEX, "utf8"));
  const embedder = await loadEmbedder("bge-small-en-v1.5-q8", { modelDir: MODEL_DIR });
  return searchWith({ index, embedder, query, limit: 5 });
}

test("B14: the circuit breaker is among the first five results for the developer's own words", { skip }, async () => {
  const { results } = await search("stop one slow downstream service from taking my whole app down");
  const found = results.find(({ record }) => record.key === "entry:circuit-breaker");
  assert.ok(found, results.map(({ record, score }) => `${record.key} ${score.toFixed(3)}`).join("\n"));
  assert.equal(found.record.title, "Circuit breaker");
});

test("B42: the identity and access domain is among the first five results, shown as a domain", { skip }, async () => {
  const { results } = await search("who decides whether we can use a new identity provider");
  const found = results.find(({ record }) => record.key === "domain:identity-and-access");
  assert.ok(found, results.map(({ record, score }) => `${record.key} ${score.toFixed(3)}`).join("\n"));
  assert.equal(found.record.type, "domain");
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/publish-workflow.test.mjs`
Expected: FAIL: the build-order test, the vector set test, the model cache test and the
real-model step test fail; the other six pass.

- [ ] **Step 3: Extend the build job**

File: .github/workflows/publish-index.yml

```yaml
# Index publication (C14, ADR 0004). Every push to the default branch that changes anything the
# index is built from gets its own release, index-<short commit>, naming its own CatalogRevision.
# The release carries the index, the search model it was embedded with, the format specification
# and the search quality report. The build job is never cancelled. Only the promote job runs one
# at a time, and it never replaces a newer commit's release. A failure fails the run on that
# commit and leaves the previous release as latest (B13).

name: publish-index

on:
  push:
    branches: [main]
    paths:
      - "catalog/**"
      - "scripts/catalog/**"
      - "scripts/catalog.mjs"
      - "package.json"
      - "package-lock.json"
      - "docs/semantic-index-format.md"
      - "schemas/**"
      - ".github/workflows/publish-index.yml"
      - ".github/actions/install-gitleaks/**"
  workflow_dispatch:

permissions:
  contents: read

jobs:
  build:
    name: publish-index-build
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: write
    env:
      GH_REPO: ${{ github.repository }}
      GH_TOKEN: ${{ github.token }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Validate the catalog
        run: node scripts/catalog.mjs validate --only rules --format github
      - name: Restore the search model
        uses: actions/cache@v4
        with:
          path: .cache/model
          key: catalog-model-${{ hashFiles('scripts/catalog/embedders/bge-small-en-v1.5-q8.json') }}
      - name: Fetch the pinned search model and check every file's hash
        run: node scripts/catalog.mjs model-fetch --dir .cache/model
      - name: Build the index for this commit
        run: node scripts/catalog.mjs index --revision "$GITHUB_SHA" --repository "$GITHUB_REPOSITORY" --embedder bge-small-en-v1.5-q8 --model-dir .cache/model --out dist/semantic-index.json
      - name: Search the new index with the real model
        run: node --test scripts/catalog/search.model.test.mjs
        env:
          CATALOG_MODEL_DIR: .cache/model
          CATALOG_INDEX: dist/semantic-index.json
      - name: Measure search quality against the reference queries
        run: node scripts/catalog.mjs quality --index dist/semantic-index.json --model-dir .cache/model --out dist/quality-report.md
      - name: Add the format specification
        run: cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/
      - uses: ./.github/actions/install-gitleaks
      - name: Scan the built files for secrets
        run: gitleaks dir --redact --no-banner dist
      # The model files are added after the scan: they are the pinned files from Hugging Face,
      # checked against their SHA-256 hashes, not text this repository produced.
      - name: Add the model files
        run: node scripts/catalog.mjs model-fetch --dir .cache/model --export dist
      - name: Create the release
        run: node scripts/catalog.mjs publish create --revision "$GITHUB_SHA" --dir dist

  promote:
    name: publish-index-promote
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 5
    concurrency:
      group: publish-index-promote
      cancel-in-progress: false
    permissions:
      contents: write
    env:
      GH_REPO: ${{ github.repository }}
      GH_TOKEN: ${{ github.token }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Mark this release latest unless a newer one is
        run: node scripts/catalog.mjs publish promote --revision "$GITHUB_SHA"
      - name: Keep the ten most recent index releases
        run: node scripts/catalog.mjs publish prune --keep 10
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/publish-workflow.test.mjs scripts/catalog/search.model.test.mjs`
Expected: PASS, 12 tests, of which the 2 real-model tests are skipped.

Run: `CATALOG_MODEL_DIR=.cache/model CATALOG_INDEX=dist/semantic-index.json node --test scripts/catalog/search.model.test.mjs`
Expected, with the index Task 31 built: PASS, 2 tests, none skipped.

Run the build job's own steps, without the scan and the release:
`node scripts/catalog.mjs model-fetch --dir .cache/model && node scripts/catalog.mjs index --repository jamiemitchellconsultants/architecture-catalog --embedder bge-small-en-v1.5-q8 --model-dir .cache/model && node scripts/catalog.mjs quality && cp docs/semantic-index-format.md schemas/semantic-index.v1.schema.json dist/ && node scripts/catalog.mjs model-fetch --dir .cache/model --export dist && ls dist`
Expected: the last line lists `model__config.json`, `model__onnx__model_quantized.onnx`,
`model__special_tokens_map.json`, `model__tokenizer.json`, `model__tokenizer_config.json`,
`quality-report.md`, `semantic-index-format.md`, `semantic-index.json` and
`semantic-index.v1.schema.json`: the assets of one release.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the real-model tests are skipped, and the ontology check passes.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): publish the index with the search model and the quality report"
git push
```

### Task 34: Search in Docker and the Q4 timing test

**Files:**
- Modify: Dockerfile
- Create: `scripts/catalog/search.timing.model.test.mjs`
- Test: `scripts/catalog/docker.test.mjs`

**Interfaces:**

Consumes the search subcommand (Task 31), the Compose service and its cache volume (Task 12),
and `encodeVector` (Task 26). Produces search in Docker (C15): the image installs `gh` from
GitHub's own apt repository, whose signing keyring is checked against a pinned SHA-256 before
anything is installed from it. The search then fetches the latest index with the `GH_TOKEN` given
at run time (Q5) and keeps it in the `catalog-cache` volume. It also produces the Q4 check: 20
searches of a 1,000-entry index, each in a new process as a developer runs it, so each time
includes starting Node.js and loading the model, must answer within 3 seconds at the 95th
percentile.

```js
// No code interface. scripts/catalog/search.timing.model.test.mjs holds Q4 as a test, run when
// CATALOG_MODEL_DIR is set.
```

- [ ] **Step 1: Write the failing tests**

The Docker test is shown in full. Only its second test is new.

File: scripts/catalog/docker.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const text = (path) => readFileSync(`${ROOT}${path}`, "utf8");

test("the image runs Node.js 24 with git and installs the locked dependencies", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^FROM node:24-bookworm-slim$/m);
  assert.match(dockerfile, /git/);
  assert.match(dockerfile, /npm ci --omit=dev/);
});

test("the image carries gh from GitHub's apt repository, with the repository's signing key pinned by hash", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^ARG GH_KEYRING_SHA256=[0-9a-f]{64}$/m);
  assert.match(dockerfile, /curl -fsSL -o \/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg https:\/\/cli\.github\.com\/packages\/githubcli-archive-keyring\.gpg/);
  assert.match(dockerfile, /echo "\$\{GH_KEYRING_SHA256\}  \/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg" \| sha256sum -c -/);
  assert.match(dockerfile, /signed-by=\/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg\] https:\/\/cli\.github\.com\/packages stable main/);
  assert.match(dockerfile, /apt-get install -y --no-install-recommends gh/);
  assert.ok(dockerfile.indexOf("sha256sum -c -") < dockerfile.indexOf("install -y --no-install-recommends gh"), "the key is checked before gh is installed");
});

test("the catalog service mounts the clone, hides the host's node_modules and keeps a cache volume", () => {
  const compose = parse(text("compose.yaml"));
  const service = compose.services.catalog;
  assert.ok(service.volumes.includes(".:/workspace"));
  assert.ok(service.volumes.includes("/workspace/node_modules"));
  assert.ok(service.volumes.includes("catalog-cache:/cache"));
  assert.equal(service.environment.CATALOG_CACHE_DIR, "/cache");
  assert.ok("catalog-cache" in compose.volumes);
});

test("Q5: the service takes the GitHub token from the developer's environment at run time", () => {
  const service = parse(text("compose.yaml")).services.catalog;
  assert.equal(service.environment.GH_TOKEN, "${GH_TOKEN:-}");
});

test("the entrypoint refuses to run on a stale image and keeps Unix line endings", () => {
  assert.match(text("docker/entrypoint.sh"), /docker compose build catalog/);
  assert.match(text(".gitattributes"), /^docker\/entrypoint\.sh text eol=lf$/m);
});
```

File: scripts/catalog/search.timing.model.test.mjs

```js
// Q4: once the index has been fetched, a search answers within 3 seconds at the 95th percentile
// for a catalog of 1,000 entries. Each search runs the command in a new process, as a developer
// runs it, so each time includes starting Node.js and loading the model. The records' vectors are
// random, since only the work done per search matters here; the queries are embedded by the real
// model. Skipped unless CATALOG_MODEL_DIR names a folder that model-fetch has filled.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeVector, normalise } from "./embedders/vectors.mjs";
import { tempDir, TEST_REVISION } from "./test-support.mjs";

const MODEL_DIR = process.env.CATALOG_MODEL_DIR;
const skip = MODEL_DIR ? false : "set CATALOG_MODEL_DIR to a folder filled by model-fetch to time the real model";
const CLI = fileURLToPath(new URL("../catalog.mjs", import.meta.url));
const QUERIES = [
  "stop one slow downstream service from taking my whole app down",
  "who decides whether we can use a new identity provider",
  "can I use a low-code workflow SaaS for our crew rostering approvals",
  "how should two services exchange events",
  "which database should a new internal tool use",
  "retry a call to a flaky partner API",
  "where do we keep secrets for a batch job",
  "can I store passenger data in a SaaS analytics tool",
  "how do I log in to an internal web app with single sign-on",
  "what message broker is approved",
  "should I build a microservice or extend the monolith",
  "how do I cache reference data that rarely changes",
  "is a spreadsheet macro allowed for fare calculations",
  "what is the preferred way to schedule nightly jobs",
  "how do we version a public API",
  "can my app call the legacy ESB",
  "how do I make an upload resumable",
  "who approves a new cloud service",
  "best way to send emails from an internal app",
  "how should mobile apps talk to our back end",
];

/**
 * @param {number} seed
 * @returns {() => number} A small deterministic generator of numbers in [-1, 1).
 */
function random(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/**
 * @param {number} entries  How many entry records.
 * @param {number} dimensions
 * @returns {object} An index of that many entries and ten domains, with one vector set of random
 *   normalised vectors carrying the real model's id and thresholds.
 */
function syntheticIndex(entries, dimensions) {
  const next = random(42);
  const domains = Array.from({ length: 10 }, (_, i) => ({
    type: "domain",
    key: `domain:domain-${i}`,
    id: `domain-${i}`,
    name: `Domain ${i}`,
    description: `Guidance domain number ${i}.`,
    authority: null,
    contactRoute: null,
    link: `https://example.test/domains/domain-${i}.md`,
  }));
  const records = [
    ...Array.from({ length: entries }, (_, i) => ({
      type: "entry",
      key: `entry:entry-${i}`,
      id: `entry-${i}`,
      title: `Entry ${i}`,
      kind: "ArchitecturePattern",
      strength: "Preferred",
      summary: `Synthetic entry number ${i}.`,
      domains: [{ id: "domain-0", name: "Domain 0", authority: null, contactRoute: null }],
      alternatives: [],
      link: `https://example.test/patterns/entry-${i}.md`,
    })),
    ...domains,
  ];
  return {
    formatVersion: "1.0.0",
    catalogRevision: TEST_REVISION,
    catalog: { name: "Architecture catalog", contactRoute: "Ask the catalog" },
    records,
    vectorSets: [
      {
        id: "bge-small-en-v1.5-q8",
        dimensions,
        metric: "cosine",
        thresholds: { relevance: 0.55, tieMargin: 0.02, duplicate: 0.9 },
        vectors: records.map((record) => ({ key: record.key, vector: encodeVector(normalise(Array.from({ length: dimensions }, next))) })),
      },
    ],
  };
}

test("Q4: a search of 1,000 entries answers within 3 seconds at the 95th percentile", { skip, timeout: 300_000 }, (t) => {
  const folder = tempDir();
  const indexFile = join(folder, "semantic-index.json");
  writeFileSync(indexFile, JSON.stringify(syntheticIndex(1000, 384)));
  const times = [];
  for (const query of QUERIES) {
    const start = performance.now();
    const output = execFileSync(process.execPath, [CLI, "search", "--index", indexFile, "--model-dir", resolve(MODEL_DIR), query], { encoding: "utf8" });
    times.push(performance.now() - start);
    assert.match(output, /^Catalog revision 0123456 /);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1];
  t.diagnostic(`95th percentile ${Math.round(p95)} ms over ${times.length} searches`);
  assert.ok(p95 < 3000, `95th percentile ${Math.round(p95)} ms; each search: ${times.map(Math.round).join(", ")} ms`);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/docker.test.mjs`
Expected: FAIL: the test for `gh` fails, and the other four pass.

- [ ] **Step 3: Install gh in the image**

File: Dockerfile

```dockerfile
# The catalog toolkit in a container (C15). Dependencies are installed at the image's root, so the
# mounted clone's own node_modules (built for the host) is never used; Node.js finds /node_modules
# when /workspace/node_modules is empty. gh, from GitHub's own apt repository, lets the search
# fetch the latest index with the GH_TOKEN given at run time. Rebuild with
# "docker compose build catalog" after the lockfile changes.
FROM node:24-bookworm-slim

# SHA-256 of the GitHub CLI apt repository's signing keyring. If GitHub replaces the key, the build
# stops here: check the new keyring's source at https://cli.github.com/packages before changing it.
ARG GH_KEYRING_SHA256=6084d5d7bd8e288441e0e94fc6275570895da18e6751f70f057485dc2d1a811b

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl \
 && mkdir -p -m 755 /etc/apt/keyrings \
 && curl -fsSL -o /etc/apt/keyrings/githubcli-archive-keyring.gpg https://cli.github.com/packages/githubcli-archive-keyring.gpg \
 && echo "${GH_KEYRING_SHA256}  /etc/apt/keyrings/githubcli-archive-keyring.gpg" | sha256sum -c - \
 && chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/* \
 && git config --system --add safe.directory /workspace

COPY package.json package-lock.json /
RUN cd / && npm ci --omit=dev --no-audit --no-fund

COPY docker/entrypoint.sh /usr/local/bin/catalog-entrypoint
RUN chmod 0755 /usr/local/bin/catalog-entrypoint

WORKDIR /workspace
ENV CATALOG_CACHE_DIR=/cache
ENTRYPOINT ["/usr/local/bin/catalog-entrypoint"]
CMD ["help"]
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test scripts/catalog/docker.test.mjs scripts/catalog/search.timing.model.test.mjs`
Expected: PASS, 6 tests, of which the timing test is skipped.

Run: `CATALOG_MODEL_DIR=.cache/model node --test scripts/catalog/search.timing.model.test.mjs`
Expected: PASS, 1 test, with a diagnostic line giving the 95th percentile. It was about 500 ms on a
four-core Linux machine.

Run: `docker compose build catalog && docker compose run --rm --entrypoint gh catalog --version`
Expected: the build checks the keyring (`githubcli-archive-keyring.gpg: OK`), and the second
command prints `gh version` and its number.

Run: `docker compose run --rm catalog search --index dist/semantic-index.json "stop one slow downstream service from taking my whole app down"`
Expected: the same circuit breaker result as in Task 31, from the image's own Node.js and
model library.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes, the five real-model tests are skipped, and the ontology check passes.

Run: `CATALOG_MODEL_DIR=.cache/model CATALOG_INDEX=dist/semantic-index.json npm test`
Expected: every test passes, none skipped.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): add gh to the image and the Q4 search timing test"
git push
```

## End of increment 4

When Task 34 is pushed and CI is green on the branch:

1. Check that the build pull request from `feature/shared-architecture-catalog/dev-build` is still
   open as a draft. This increment adds no required check.
2. Post the increment handoff on issue #1 with
   `node scripts/feature.mjs handoff --feature 1 --body-file <file>`, saying: increment 4 is done
   (B14, B15, B16, B17, B41, B42); once this work is merged, every release carries the index with
   the model's vector set, the model files and the quality report, and developers search with
   `node scripts/catalog.mjs search "<what they need>"`, or with
   `GH_TOKEN=$(gh auth token) docker compose run --rm catalog search "<what they need>"` after
   `docker compose build catalog`; the reference query set holds 6 queries and Q3 needs at least
   30, so the quality report on each release says how far it has to go; and the next increment is
   [05 — Contribution helper and authoring skill](05-contribution-and-authoring.md).
3. Stop. Pencils down.
