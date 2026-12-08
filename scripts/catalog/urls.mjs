// Checks that the addresses a draft cites respond, so a structured draft never cites a reference
// that does not exist (B29, U14). Each address gets a HEAD request, and a GET when the server
// refuses HEAD; redirects are followed, and only the status is read.

/** How long each address has to respond, in milliseconds. */
export const URL_TIMEOUT_MS = 10_000;

/** Statuses after which a HEAD request is retried as a GET, because some servers refuse HEAD. */
const RETRY_WITH_GET = new Set([403, 405, 501]);

/**
 * The outcome for one address.
 * @typedef {object} UrlCheck
 * @property {string} url       The address as given.
 * @property {boolean} ok       Whether it responded with a 2xx or 3xx status, after redirects.
 * @property {string} outcome   The final HTTP status, such as "200" or "404"; or "timeout" when
 *   nothing came back in time, "not-http" for an address that is not http or https, or the
 *   network's error code, such as "ECONNREFUSED" or "ENOTFOUND".
 */

/**
 * Sends one request and reads only its status.
 * @param {string} url
 * @param {"HEAD"|"GET"} method
 * @param {number} timeoutMs
 * @param {typeof fetch} fetchFn
 * @returns {Promise<number>} The final status, after following redirects.
 */
async function statusOf(url, method, timeoutMs, fetchFn) {
  const response = await fetchFn(url, { method, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  await response.body?.cancel();
  return response.status;
}

/**
 * Checks that one address responds.
 * @param {string} url
 * @param {{timeoutMs?: number, fetch?: typeof fetch}} [options]  timeoutMs defaults to
 *   URL_TIMEOUT_MS; fetch defaults to the global fetch.
 * @returns {Promise<UrlCheck>} Never rejects: a failure is reported in the outcome.
 */
export async function checkUrl(url, { timeoutMs = URL_TIMEOUT_MS, fetch: fetchFn = globalThis.fetch } = {}) {
  let protocol;
  try {
    protocol = new URL(url).protocol;
  } catch {
    protocol = "";
  }
  if (protocol !== "http:" && protocol !== "https:") return { url, ok: false, outcome: "not-http" };
  try {
    let status = await statusOf(url, "HEAD", timeoutMs, fetchFn);
    if (RETRY_WITH_GET.has(status)) status = await statusOf(url, "GET", timeoutMs, fetchFn);
    return { url, ok: status >= 200 && status < 400, outcome: String(status) };
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") return { url, ok: false, outcome: "timeout" };
    return { url, ok: false, outcome: error?.cause?.code ?? error?.code ?? "unreachable" };
  }
}

/**
 * Checks several addresses at once.
 * @param {string[]} urls
 * @param {{timeoutMs?: number, fetch?: typeof fetch}} [options]  As for checkUrl.
 * @returns {Promise<UrlCheck[]>} One outcome for each address, in the order given.
 */
export async function checkUrls(urls, options = {}) {
  return Promise.all(urls.map((url) => checkUrl(url, options)));
}

/**
 * Reads the external references an entry cites.
 * @param {import("./types.mjs").ParsedDocument} doc  The entry's parsed file.
 * @returns {string[]} The url of each source that has one, in file order. Repository citations
 *   have no url and are left out.
 */
export function citedUrls(doc) {
  const sources = Array.isArray(doc.frontmatter.sources) ? doc.frontmatter.sources : [];
  return sources.filter((source) => typeof source?.url === "string").map((source) => source.url);
}

/**
 * Writes the outcomes as plain text.
 * @param {UrlCheck[]} checks
 * @returns {string} One line for each address, "ok <status> <url>" or "fail <outcome> <url>",
 *   then a line saying how many responded and, when any did not, what to do about it.
 */
export function formatUrlChecks(checks) {
  const lines = checks.map((check) => `${check.ok ? "ok" : "fail"} ${check.outcome} ${check.url}`);
  const passed = checks.filter((check) => check.ok).length;
  lines.push(`${passed} of ${checks.length} ${checks.length === 1 ? "address" : "addresses"} responded.`);
  if (passed < checks.length) lines.push("Do not cite an address that failed: replace it with one that responds, or drop it.");
  return `${lines.join("\n")}\n`;
}
