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
