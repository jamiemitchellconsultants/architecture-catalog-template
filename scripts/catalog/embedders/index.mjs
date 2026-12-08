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
