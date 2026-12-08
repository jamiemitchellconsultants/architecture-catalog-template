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
