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
