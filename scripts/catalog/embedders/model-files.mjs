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
