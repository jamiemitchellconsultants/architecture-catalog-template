// Runs git for the toolkit. Every git call goes through here so failures read the same way.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

/** A git command that failed. */
export class GitError extends Error {
  /** @param {string} message  The command and git's own explanation. */
  constructor(message) {
    super(message);
    this.name = "GitError";
  }
}

/**
 * Runs git and returns its standard output.
 * @param {string[]} args  Arguments after "git".
 * @param {{cwd?: string, input?: string, env?: Record<string, string|undefined>, raw?: boolean}} [options]
 *   Working directory, standard input, the environment git runs with (defaults to the process's
 *   own), and whether to return the exact bytes instead of text.
 * @returns {string|Buffer} Standard output, unchanged: a string, or a Buffer when raw is true.
 * @throws {GitError} When git exits non-zero.
 */
export function git(args, { cwd, input, env, raw = false } = {}) {
  try {
    return execFileSync("git", args, {
      cwd,
      input,
      env,
      encoding: raw ? "buffer" : "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (error) {
    throw new GitError(`git ${args.join(" ")} failed: ${String(error.stderr ?? error.message).trim()}`);
  }
}

/**
 * Resolves a ref to a full commit.
 * @param {string} ref   A branch, tag, commit or expression such as HEAD.
 * @param {string} cwd   Repository folder.
 * @returns {string} The 40-character commit.
 * @throws {GitError} When the ref names no commit.
 */
export function resolveCommit(ref, cwd) {
  return git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { cwd }).trim();
}

/**
 * Says whether a file exists at a revision.
 * @param {string} revision  A commit.
 * @param {string} path      Repository-relative path.
 * @param {string} cwd       Repository folder.
 * @returns {boolean}
 */
export function pathExistsAt(revision, path, cwd) {
  try {
    git(["cat-file", "-e", `${revision}:${path}`], { cwd });
    return true;
  } catch {
    return false;
  }
}

/**
 * Computes the AI-Fingerprint that AGENTS.md asks every pull request body to carry: the first 12
 * hexadecimal characters of the SHA-256 of `git diff $(git merge-base <base> HEAD) HEAD`. The
 * ai-fingerprint check recomputes it from the pull request's base and head and compares. The diff
 * is read as exact bytes, with colour, external diff tools and personal path prefixes switched
 * off, so a person's Git settings cannot change it.
 * @param {string} cwd  Repository folder, with the pull request's commits checked out.
 * @param {string} [baseRef]  The base the pull request merges into; defaults to "origin/main".
 * @returns {string} 12 lowercase hexadecimal characters.
 * @throws {GitError} When the base does not exist or shares no history with HEAD.
 */
export function computeFingerprint(cwd, baseRef = "origin/main") {
  const mergeBase = git(["merge-base", baseRef, "HEAD"], { cwd }).trim();
  const diff = git(["diff", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/", mergeBase, "HEAD"], { cwd, raw: true });
  return createHash("sha256").update(diff).digest("hex").slice(0, 12);
}

const GITHUB_REMOTE = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

/**
 * Reads the GitHub repository the clone's origin remote points at.
 * @param {string} cwd  Repository folder.
 * @returns {string|null} owner/name, or null when there is no origin or it is not on github.com.
 */
export function originRepository(cwd) {
  let url;
  try {
    url = git(["remote", "get-url", "origin"], { cwd }).trim();
  } catch {
    return null;
  }
  const match = url.match(GITHUB_REMOTE);
  return match ? `${match[1]}/${match[2]}` : null;
}

/**
 * Says which repository the links in an index or snapshot name.
 * @param {{given?: string, env: Record<string, string|undefined>, cwd: string}} input  given is
 *   the --repository option.
 * @returns {{repository: string, from: "option"|"environment"|"origin"|"none"}} When nothing names
 *   one, repository is "local/catalog" and from is "none".
 */
export function linkRepository({ given, env, cwd }) {
  if (given) return { repository: given, from: "option" };
  if (env.GITHUB_REPOSITORY) return { repository: env.GITHUB_REPOSITORY, from: "environment" };
  const origin = originRepository(cwd);
  if (origin) return { repository: origin, from: "origin" };
  return { repository: "local/catalog", from: "none" };
}

/**
 * Says whether a path has changes that are not committed: modified, staged or untracked.
 * @param {string} cwd   Repository folder.
 * @param {string} path  Repository-relative path, such as "catalog".
 * @returns {boolean} False also when cwd is not a Git repository.
 */
export function hasUncommittedChanges(cwd, path) {
  try {
    return String(git(["status", "--porcelain", "--", path], { cwd })).trim() !== "";
  } catch {
    return false;
  }
}
