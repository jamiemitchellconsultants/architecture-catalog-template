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
