// Release operations for index publication (C14, ADR 0004, ADR 0009): every merge gets its own
// release index-<short commit>, carrying the SemanticIndex and the CatalogSnapshot at one revision
// or nothing: a release that cannot be completed is deleted with its tag. Only promotion marks one
// latest, only when it carries both files, and it never replaces a newer commit's release (B13).
// The latest release is never refreshed or deleted. Only the newest ten are kept.

import { basename, extname } from "node:path";
import { CONTRACT_TAG } from "./contract.mjs";
import { compareOrdinal } from "./order.mjs";

/** How many index releases are kept. */
export const KEEP_RELEASES = 10;

const TAG_PREFIX = "index-";

/** The index's asset name. */
export const INDEX_ASSET = "semantic-index.json";

/** The snapshot's asset name. */
export const SNAPSHOT_ASSET = "catalog-snapshot.json";

/** The assets every index release must carry (B1, Q6). */
export const REQUIRED_ASSETS = Object.freeze([INDEX_ASSET, SNAPSHOT_ASSET]);

/**
 * @param {string} revision  Full commit.
 * @returns {string} The release tag, index-<first 7 characters>.
 */
export function releaseTag(revision) {
  return `${TAG_PREFIX}${revision.slice(0, 7)}`;
}

/**
 * @param {string} name  A file name.
 * @returns {string} The content type to upload it with.
 */
function contentType(name) {
  const types = { ".json": "application/json", ".md": "text/markdown" };
  return types[extname(name)] ?? "application/octet-stream";
}

/**
 * Calls the API and turns a 404 into null.
 * @param {() => any} call
 * @returns {any}
 */
function orNull(call) {
  try {
    return call();
  } catch (error) {
    if (error.httpStatus === 404) return null;
    throw error;
  }
}

/**
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @returns {object|null} The repository's latest release, or null when it has none.
 */
export function getLatestRelease(github) {
  return orNull(() => github.json("repos/{owner}/{repo}/releases/latest"));
}

/**
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} tag
 * @returns {object|null} The release with that tag, or null.
 */
export function getReleaseByTag(github, tag) {
  return orNull(() => github.json(`repos/{owner}/{repo}/releases/tags/${tag}`));
}

/**
 * @param {string} revision        Full commit.
 * @param {string} contractCommit  The commit of the contract check that passed.
 * @param {number} [sampleEntries]  How many released entries are SampleCatalog entries (B30).
 * @returns {string} The release description; with sampleEntries above 0 it ends with a line saying so.
 */
export function releaseBody(revision, contractCommit, sampleEntries = 0) {
  const lines = [
    `Catalog revision: ${revision}`,
    "",
    "The SemanticIndex and CatalogSnapshot of the architecture catalog at this revision, built by the publish-index workflow.",
    "",
    `Contract check: pencils-down@${contractCommit} (${CONTRACT_TAG})`,
  ];
  if (sampleEntries > 0) {
    const count = sampleEntries === 1 ? "1 entry in this release is" : `${sampleEntries} entries in this release are`;
    lines.push("", `Sample content: ${count} invented sample content from architecture-catalog-template, not guidance about a real organisation.`);
  }
  return lines.join("\n");
}

/**
 * Checks that the index, the snapshot and the release name one commit (B5, Q6).
 * @param {{revision: string, index: any, snapshot: any}} input
 * @returns {string[]} One message per disagreement; [] when all three agree.
 */
export function revisionProblems({ revision, index, snapshot }) {
  const problems = [];
  if (index?.catalogRevision !== revision) problems.push(`${INDEX_ASSET} names catalogRevision ${index?.catalogRevision ?? "nothing"}, not ${revision}`);
  if (snapshot?.revision !== revision) problems.push(`${SNAPSHOT_ASSET} names revision ${snapshot?.revision ?? "nothing"}, not ${revision}`);
  return problems;
}

/**
 * Deletes a tag, treating one that is already gone as deleted.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} tag
 * @returns {boolean} Whether a tag was deleted.
 */
function deleteTag(github, tag) {
  try {
    github.api(`repos/{owner}/{repo}/git/refs/tags/${tag}`, { method: "DELETE" });
    return true;
  } catch (error) {
    if (error.httpStatus === 404 || error.httpStatus === 422) return false;
    throw error;
  }
}

/**
 * Deletes a revision's release and its tag, unless that release is the latest (ADR 0009).
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} revision  Full commit.
 * @returns {{removed: boolean, message: string}}
 */
export function discardRelease(github, revision) {
  const tag = releaseTag(revision);
  const latest = getLatestRelease(github);
  if (latest && latest.tag_name === tag) return { removed: false, message: `${tag} is the latest release, so it was kept` };
  const release = getReleaseByTag(github, tag);
  if (release) github.api(`repos/{owner}/{repo}/releases/${release.id}`, { method: "DELETE" });
  const tagDeleted = deleteTag(github, tag);
  if (!release && !tagDeleted) return { removed: false, message: `${tag}: nothing to discard` };
  return { removed: true, message: `${tag}: deleted ${release ? "the release and its tag" : "the tag; there was no release"}` };
}

/**
 * Deletes what a failed run made, and says what happened, without throwing.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} revision
 * @returns {string} For the error message.
 */
function cleanUp(github, revision) {
  try {
    discardRelease(github, revision);
    return "the release and its tag were deleted";
  } catch (error) {
    return `deleting the release and its tag failed too (${error.message}); the cleanup step tries again`;
  }
}

/**
 * Creates the release for a revision, never marked latest, or refreshes one that is not latest,
 * and uploads every file. If any step fails, the release and its tag are deleted first.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {{revision: string, files: string[], contractCommit: string, sampleEntries?: number}} input
 *   sampleEntries: how many released entries are SampleCatalog entries (B30); 0 when omitted.
 * @returns {{tag: string, id: number, uploaded: string[]}}
 * @throws {Error} When the release is already the latest, or when creating or uploading failed
 *   (after deleting what was made).
 */
export function createOrRefreshRelease(github, { revision, files, contractCommit, sampleEntries = 0 }) {
  const tag = releaseTag(revision);
  const existing = getReleaseByTag(github, tag);
  if (existing) {
    const latest = getLatestRelease(github);
    if (latest && latest.id === existing.id) {
      throw new Error(`${tag} is already the latest release, so it is not refreshed; publish a new commit to change it`);
    }
  }
  const body = releaseBody(revision, contractCommit, sampleEntries);
  try {
    const release =
      existing ??
      github.json("repos/{owner}/{repo}/releases", {
        method: "POST",
        body: { tag_name: tag, target_commitish: revision, name: `Catalog index ${revision.slice(0, 7)}`, body, draft: false, prerelease: false, make_latest: "false" },
      });
    if (existing) github.json(`repos/{owner}/{repo}/releases/${existing.id}`, { method: "PATCH", body: { body } });
    const uploadBase = release.upload_url.replace(/\{.*\}$/, "");
    const uploaded = [];
    for (const file of files) {
      const name = basename(file);
      const asset = (release.assets ?? []).find((item) => item.name === name);
      if (asset) github.api(`repos/{owner}/{repo}/releases/assets/${asset.id}`, { method: "DELETE" });
      github.api(`${uploadBase}?name=${encodeURIComponent(name)}`, { method: "POST", headers: { "Content-Type": contentType(name) }, inputFile: file });
      uploaded.push(name);
    }
    return { tag, id: release.id, uploaded };
  } catch (error) {
    throw new Error(`${tag} could not be completed, so ${cleanUp(github, revision)}: ${error.message}`);
  }
}

/**
 * Marks the revision's release latest, unless the latest release is from a newer commit (B13),
 * and only when it carries semantic-index.json and catalog-snapshot.json (ADR 0009).
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} revision  Full commit whose release to promote.
 * @returns {{promoted: boolean, message: string}}
 * @throws {Error} When the revision has no release, lacks a required file, or has diverged.
 */
export function promoteRelease(github, revision) {
  const tag = releaseTag(revision);
  const release = getReleaseByTag(github, tag);
  if (!release) throw new Error(`no release ${tag} to promote; the build job creates it first`);
  const latest = getLatestRelease(github);
  if (latest && latest.id === release.id) return { promoted: true, message: `${tag} is already the latest release` };
  const names = (release.assets ?? []).map((asset) => asset.name);
  const missing = REQUIRED_ASSETS.filter((name) => !names.includes(name));
  if (missing.length > 0) throw new Error(`${tag} does not carry ${missing.join(" and ")}, so it is not marked latest`);
  if (latest && String(latest.tag_name).startsWith(TAG_PREFIX)) {
    const { status } = github.json(`repos/{owner}/{repo}/compare/${latest.target_commitish}...${revision}`);
    if (status === "behind") {
      return { promoted: false, message: `${latest.tag_name} is from a newer commit and stays latest; ${tag} was not promoted` };
    }
    if (status === "diverged") {
      throw new Error(`${revision} has diverged from ${latest.target_commitish}; ${latest.tag_name} stays latest`);
    }
  }
  github.json(`repos/{owner}/{repo}/releases/${release.id}`, { method: "PATCH", body: { make_latest: "true" } });
  return { promoted: true, message: `${tag} is now the latest release` };
}

/**
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @returns {object[]} Every release whose tag starts with "index-", across all pages.
 */
export function listIndexReleases(github) {
  const releases = [];
  for (let page = 1; ; page++) {
    const batch = github.json(`repos/{owner}/{repo}/releases?per_page=100&page=${page}`) ?? [];
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  return releases.filter((release) => String(release.tag_name).startsWith(TAG_PREFIX));
}

/**
 * Deletes index releases and their tags beyond the newest `keep`, never the latest release.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} [keep]  Defaults to KEEP_RELEASES.
 * @returns {string[]} The tags removed, newest first.
 */
export function pruneReleases(github, keep = KEEP_RELEASES) {
  const latest = getLatestRelease(github);
  const releases = listIndexReleases(github).sort((a, b) => compareOrdinal(String(b.created_at), String(a.created_at)));
  const removed = [];
  for (const release of releases.slice(keep)) {
    if (latest && release.id === latest.id) continue;
    github.api(`repos/{owner}/{repo}/releases/${release.id}`, { method: "DELETE" });
    github.api(`repos/{owner}/{repo}/git/refs/tags/${release.tag_name}`, { method: "DELETE" });
    removed.push(release.tag_name);
  }
  return removed;
}
