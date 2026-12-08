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
