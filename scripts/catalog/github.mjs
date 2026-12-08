// The one way the toolkit reaches GitHub: `gh api` REST calls through an injectable runner, so
// tests never touch the network and nothing uses GraphQL (ADR 0003).

import { execFileSync } from "node:child_process";

/**
 * Runs the real gh CLI.
 * @param {string[]} args  Arguments after "gh".
 * @param {{input?: string, binary?: boolean}} [options]  Standard input, and whether to return a Buffer.
 * @returns {string|Buffer} Standard output.
 * @throws {Error} With a `stderr` property when gh exits non-zero.
 */
export function defaultRunner(args, { input, binary = false } = {}) {
  return execFileSync("gh", args, {
    input,
    encoding: binary ? "buffer" : "utf8",
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

/** A failed GitHub call. */
export class GitHubError extends Error {
  /**
   * @param {string} message     What failed, with gh's own explanation.
   * @param {number|null} httpStatus  The HTTP status gh reported, or null.
   */
  constructor(message, httpStatus) {
    super(message);
    this.name = "GitHubError";
    this.httpStatus = httpStatus;
  }
}

/**
 * Makes the GitHub client every subcommand uses.
 * @param {(args: string[], options: {input?: string, binary?: boolean}) => string|Buffer} [runner]
 *   Runs gh; replaced by a fake in tests.
 * @returns {{
 *   api: (path: string, options?: {method?: string, body?: unknown, inputFile?: string, headers?: Record<string, string>, binary?: boolean}) => string|Buffer,
 *   json: (path: string, options?: {method?: string, body?: unknown, inputFile?: string, headers?: Record<string, string>}) => any
 * }}
 */
export function makeGitHub(runner = defaultRunner) {
  /**
   * Calls one REST endpoint.
   * @param {string} path  An API path such as "repos/{owner}/{repo}/releases", or a full URL.
   * @param {{method?: string, body?: unknown, inputFile?: string, headers?: Record<string, string>, binary?: boolean}} [options]
   *   method defaults to GET; body is sent as JSON on standard input; inputFile is sent as the raw
   *   request body; binary returns a Buffer.
   * @returns {string|Buffer} The response body.
   * @throws {GitHubError} When the call fails.
   */
  function api(path, { method = "GET", body, inputFile, headers = {}, binary = false } = {}) {
    const args = ["api", "-X", method, path];
    for (const [name, value] of Object.entries(headers)) args.push("-H", `${name}: ${value}`);
    let input;
    if (body !== undefined) {
      args.push("--input", "-");
      input = JSON.stringify(body);
    } else if (inputFile !== undefined) {
      args.push("--input", inputFile);
    }
    try {
      return runner(args, { input, binary });
    } catch (error) {
      const detail = String(error.stderr ?? error.message ?? error).trim();
      const status = detail.match(/HTTP (\d{3})/);
      throw new GitHubError(`gh api ${method} ${path} failed: ${detail}`, status ? Number(status[1]) : null);
    }
  }

  /**
   * Calls one REST endpoint and parses its JSON response.
   * @param {string} path
   * @param {{method?: string, body?: unknown, inputFile?: string, headers?: Record<string, string>}} [options]
   * @returns {any} The parsed response, or null when the response is empty.
   * @throws {GitHubError} When the call fails.
   */
  function json(path, options = {}) {
    const text = String(api(path, { ...options, binary: false }));
    return text.trim().length === 0 ? null : JSON.parse(text);
  }

  return { api, json };
}
