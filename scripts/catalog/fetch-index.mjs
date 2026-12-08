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
