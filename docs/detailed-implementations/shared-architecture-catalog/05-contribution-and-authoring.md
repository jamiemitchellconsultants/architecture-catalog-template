# 05 — Contribution helper and authoring skill (Tasks 35–40)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B28, B29, B30, B31 and B51, and respects Q5 and Q9. It depends on
increment 4. When it is done, a maintainer describes a pattern or a technology in their own words
to their agentic tool, and the `catalog-author` skill turns the description into a `DraftEntry` on
the `StructuredAuthoring` route. The skill finds what the catalog already holds with the new
`similar` subcommand and refers to it by id, asks for the strength and the `GuidanceDomain` rather
than inventing them, cites each reference it drew on as a `SourceCitation` whose address the new
`check-urls` subcommand has confirmed, and shows the draft. Only when the maintainer accepts it does
the new `propose` subcommand put the draft on a new branch, bring its generated text into step,
run the validation rules, and then commit, push and open the pull request, with a description that
lists the citations for the reviewer and carries the AI-Fingerprint footer. A draft that fails
validation is not committed or pushed, and an abandoned draft pushes nothing. On every pull request,
the new `catalog-reviewer-notice` job posts one comment telling the reviewer to reject a positive
entry they judge too thin to act on.

Q9 is judged by maintainers in the user phase's acceptance walkthroughs. This increment serves it by
keeping the route to one skill and one final command, and by having the skill ask only for what it
cannot infer. For Q5, nothing here stores a credential: `similar` and `propose` use the person's own
`gh` sign-in and Git credentials, `check-urls` sends no credential, and the notice job uses only the
workflow's own token, with write access to pull requests and nothing else. No test touches the
network: `check-urls` is tested against an HTTP server on 127.0.0.1, and `propose` against a bare
repository on disk standing in for GitHub.

Every code block that holds a whole file is introduced by a `File:` line naming its path. Write
the file with exactly that content. When a task shows a file that already exists, replace the whole
file.

### Task 35: The check-urls subcommand

**Files:**
- Create: `scripts/catalog/urls.mjs`
- Create: `scripts/catalog/commands/check-urls.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/urls.test.mjs`

**Interfaces:**

Consumes `parseOptions` and `EXIT` (Task 1), `parseDocument` (Task 2), and `entryMarkdown`,
`captureIo` and `writeFiles` (Task 3). Produces the check behind B29's "each of those URLs responded
when the draft was made" (U14). Each address gets a HEAD request with a 10-second limit, following
redirects. When the server answers HEAD with 403, 405 or 501, which some servers do for every HEAD
request, it is asked again with GET, and only the status is read. A 2xx or 3xx status after
redirects counts as responding. With `--entry` the subcommand checks the `url` of each of that
entry's sources and leaves repository citations out, because they have no address.

```js
// scripts/catalog/urls.mjs
/** How long each address has to respond: 10,000 milliseconds. */
export const URL_TIMEOUT_MS = 10_000;
/**
 * @typedef {object} UrlCheck
 * @property {string} url       The address as given.
 * @property {boolean} ok       Whether it responded with a 2xx or 3xx status, after redirects.
 * @property {string} outcome   The final status, such as "200" or "404"; or "timeout", "not-http",
 *   or the network's error code, such as "ECONNREFUSED".
 */
/**
 * @param {string} url
 * @param {{timeoutMs?: number, fetch?: typeof fetch}} [options]
 * @returns {Promise<UrlCheck>} Never rejects.
 */
export async function checkUrl(url, options) {}
/** @returns {Promise<UrlCheck[]>} One outcome per address, in the order given. */
export async function checkUrls(urls, options) {}
/**
 * @param {ParsedDocument} doc  An entry's parsed file.
 * @returns {string[]} The url of each source that has one, in file order.
 */
export function citedUrls(doc) {}
/**
 * @param {UrlCheck[]} checks
 * @returns {string} "ok <status> <url>" or "fail <outcome> <url>" per address, then
 *   "<n> of <m> addresses responded." and, when any failed, what to do about it.
 */
export function formatUrlChecks(checks) {}

// scripts/catalog/commands/check-urls.mjs
export const summary = "Check that each cited address responds.";
/**
 * Addresses as positionals, or --entry <file>.
 * @returns {Promise<number>} EXIT.OK when every address responded, EXIT.FAILED when any did not.
 */
export async function run(argv, io) {}
```

- [ ] **Step 1: Write the failing test**

The test starts an HTTP server on 127.0.0.1 with a free port, so it needs no network. Its `/slow`
route never answers, and its test uses a 200-millisecond limit.

File: scripts/catalog/urls.test.mjs

```js
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { EXIT, main } from "./cli.mjs";
import { captureIo, entryMarkdown, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";
import { checkUrl } from "./urls.mjs";

/** Requests the local server received, as "METHOD path". */
const seen = [];
let server;
let base;
let closedPort;

/**
 * Starts an HTTP server on 127.0.0.1 with a free port.
 * @param {import("node:http").RequestListener} handler
 * @returns {Promise<import("node:http").Server>}
 */
function listen(handler) {
  const created = createServer(handler);
  return new Promise((done) => created.listen(0, "127.0.0.1", () => done(created)));
}

before(async () => {
  server = await listen((request, response) => {
    seen.push(`${request.method} ${request.url}`);
    if (request.url === "/ok") return response.writeHead(200).end("fine");
    if (request.url === "/moved") return response.writeHead(301, { Location: "/ok" }).end();
    if (request.url === "/no-head") return response.writeHead(request.method === "HEAD" ? 405 : 200).end();
    if (request.url === "/slow") return undefined;
    return response.writeHead(404).end();
  });
  base = `http://127.0.0.1:${server.address().port}`;
  const closed = await listen(() => {});
  closedPort = closed.address().port;
  await new Promise((done) => closed.close(done));
});

after(() => {
  server.closeAllConnections();
  server.close();
});

test("B29: an address that answers 200 responds", async () => {
  assert.deepEqual(await checkUrl(`${base}/ok`), { url: `${base}/ok`, ok: true, outcome: "200" });
});

test("B29: a redirect is followed to the page it points at", async () => {
  assert.deepEqual(await checkUrl(`${base}/moved`), { url: `${base}/moved`, ok: true, outcome: "200" });
});

test("B29: a server that refuses HEAD is asked again with GET", async () => {
  seen.length = 0;
  assert.equal((await checkUrl(`${base}/no-head`)).ok, true);
  assert.deepEqual(seen, ["HEAD /no-head", "GET /no-head"]);
});

test("B29: a missing page, a server that never answers and a closed port each fail, saying why", async () => {
  assert.deepEqual(await checkUrl(`${base}/missing`), { url: `${base}/missing`, ok: false, outcome: "404" });
  assert.deepEqual(await checkUrl(`${base}/slow`, { timeoutMs: 200 }), { url: `${base}/slow`, ok: false, outcome: "timeout" });
  const refused = `http://127.0.0.1:${closedPort}/`;
  assert.deepEqual(await checkUrl(refused), { url: refused, ok: false, outcome: "ECONNREFUSED" });
});

test("an address that is not http or https fails without a request", async () => {
  assert.deepEqual(await checkUrl("ftp://example.com/file"), { url: "ftp://example.com/file", ok: false, outcome: "not-http" });
  assert.deepEqual(await checkUrl("not an address"), { url: "not an address", ok: false, outcome: "not-http" });
});

test("B29: check-urls lists each address in order and fails when any does not respond", async () => {
  const c = captureIo();
  const code = await main(["check-urls", `${base}/ok`, `${base}/missing`], c.io);
  assert.equal(code, EXIT.FAILED);
  assert.equal(
    c.stdout(),
    [
      `ok 200 ${base}/ok`,
      `fail 404 ${base}/missing`,
      "1 of 2 addresses responded.",
      "Do not cite an address that failed: replace it with one that responds, or drop it.",
      "",
    ].join("\n"),
  );
});

test("B29: check-urls --entry checks the address of each external source and skips repository citations", async () => {
  const root = tempDir();
  writeFiles(root, {
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      {
        id: "circuit-breaker",
        kind: "ArchitecturePattern",
        title: "Circuit breaker",
        strength: "Preferred",
        domains: ["integration"],
        sources: [
          { title: "A reference", url: `${base}/ok` },
          { repository: "example-org/payments-knowledge", path: "pages/resilience.md", revision: "3f2a9c1" },
          { title: "Another reference", url: `${base}/moved` },
        ],
      },
      POSITIVE_SECTIONS,
    ),
  });
  const c = captureIo({ cwd: root });
  const code = await main(["check-urls", "--entry", "catalog/patterns/circuit-breaker.md"], c.io);
  assert.equal(code, EXIT.OK);
  assert.equal(c.stdout(), `ok 200 ${base}/ok\nok 200 ${base}/moved\n2 of 2 addresses responded.\n`);
});

test("check-urls says so when an entry cites no external address", async () => {
  const root = tempDir();
  writeFiles(root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
  });
  const c = captureIo({ cwd: root });
  assert.equal(await main(["check-urls", "--entry", "catalog/patterns/bulkhead.md"], c.io), EXIT.OK);
  assert.equal(c.stdout(), "catalog/patterns/bulkhead.md cites no external address.\n");
});

test("check-urls with no address is a usage error", async () => {
  const c = captureIo();
  assert.equal(await main(["check-urls"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /give one or more addresses, or --entry <file>/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/urls.test.mjs`
Expected: FAIL, with `Cannot find module` for `./urls.mjs`.

- [ ] **Step 3: Write the address check**

File: scripts/catalog/urls.mjs

```js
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
```

- [ ] **Step 4: Add the check-urls subcommand**

File: scripts/catalog/commands/check-urls.mjs

```js
// check-urls: confirms that each address a draft cites responds (B29). The authoring skill runs it
// on every reference it means to cite, and drops or replaces any that fail.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { parseDocument } from "../markdown.mjs";
import { checkUrls, citedUrls, formatUrlChecks } from "../urls.mjs";

/** One line for the help text. */
export const summary = "Check that each cited address responds.";

/**
 * Checks the addresses given, or those an entry cites.
 * @param {string[]} argv  Addresses as positionals, or --entry <file> to check the url of each of
 *   that entry's sources.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when every address responded, EXIT.FAILED when any did not.
 * @throws {UsageError} When there are both addresses and --entry, or neither.
 * @throws {Error} When the entry file cannot be read or parsed.
 */
export async function run(argv, io) {
  const { values, positionals } = parseOptions(argv, { entry: { type: "string" } }, { allowPositionals: true });
  if (values.entry !== undefined && positionals.length > 0) throw new UsageError("give either addresses or --entry <file>, not both");
  let urls = positionals;
  if (values.entry !== undefined) {
    const doc = parseDocument(readFileSync(resolve(io.cwd, values.entry), "utf8"));
    if (doc.error) throw new Error(`${values.entry}: ${doc.error}`);
    urls = citedUrls(doc);
    if (urls.length === 0) {
      io.stdout(`${values.entry} cites no external address.\n`);
      return EXIT.OK;
    }
  }
  if (urls.length === 0) throw new UsageError("give one or more addresses, or --entry <file>");
  const checks = await checkUrls(urls);
  io.stdout(formatUrlChecks(checks));
  return checks.every((check) => check.ok) ? EXIT.OK : EXIT.FAILED;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/urls.test.mjs`
Expected: PASS, 9 tests.

- [ ] **Step 6: Check the seed entry's real addresses**

This step needs the network. If your network reaches the web only through a proxy, set
`NODE_USE_ENV_PROXY=1` first, so that Node.js uses `HTTPS_PROXY`.

Run: `node scripts/catalog.mjs check-urls --entry catalog/patterns/circuit-breaker.md`
Expected: exit code 0, and:

```
ok 200 https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
ok 200 https://martinfowler.com/bliki/CircuitBreaker.html
2 of 2 addresses responded.
```

Run: `node scripts/catalog.mjs check-urls https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker-does-not-exist`
Expected: exit code 2, and `fail 404 <that address>`, `0 of 1 address responded.` and the line
saying not to cite it.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (266, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): add check-urls to confirm cited addresses respond"
git push
```

### Task 36: The similar subcommand

**Files:**
- Create: `scripts/catalog/similar.mjs`
- Create: `scripts/catalog/commands/similar.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/similar.test.mjs`

**Interfaces:**

Consumes `entryPassage` (Task 28), `vectorSetFor` and `chooseVectorSet` (Task 29),
`fetchLatestIndex` and `cacheRoot` (Task 30), `loadEmbedder`, `decodeVector` and `dot` (Task 26),
and `fakeIndex` and `TEST_REVISION` (Task 28). Produces the lookup behind B30: the entries closest
to a draft, so the authoring skill refers to what the catalog holds by id. The text
is embedded as a passage, exactly as publication embeds each entry (no query prefix), and a draft
file is reduced to the same passage an entry gets, with any template guidance left out, so a draft
and an entry are compared like for like. Every entry is ranked, best first, with no relevance
threshold, because the skill and the maintainer judge the scores. Domains are never listed. As with
`search`, it compares against the latest published index, or with `--index` a local index file.
Increment 7 adds the likely-duplicate mark (B32); this task adds no threshold.

```js
// scripts/catalog/similar.mjs
/** How many entries similar shows unless told otherwise: 5. */
export const SIMILAR_LIMIT = 5;
/**
 * @param {string} text  A draft entry file's text.
 * @returns {string} The passage publication would embed for it, without template guidance or a
 *   placeholder title.
 * @throws {Error} When the draft cannot be parsed.
 */
export function draftPassage(text) {}
/**
 * @param {{index: object, embedder: Embedder, text: string, limit?: number}} input
 * @returns {Promise<{results: ScoredRecord[], vectorSet: object}>} Entry records only, best first.
 */
export async function similarWith(input) {}
/**
 * @param {{index: object, source: {tag?: string, indexFile?: string}, results: ScoredRecord[]}} input
 * @returns {string} The revision compared against, then "<score> <id> — <title> (<kind>,
 *   strength: <strength>)" per entry, the score to two decimal places.
 */
export function formatSimilar(input) {}

// scripts/catalog/commands/similar.mjs
export const summary = "List the catalog entries closest to a draft's text.";
/**
 * Options: --text "<text>" or --file <draft.md>; --limit <n> (default 5); --index <file> and
 * --model-dir <folder>; --vector-set <id>.
 * @returns {Promise<number>} EXIT.OK when the comparison ran; EXIT.ERROR when the index could not be fetched.
 */
export async function run(argv, io) {}
```

For example:

```
Catalog revision 0123456 (index-0123456), entries closest to the draft:
0.56 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred)
0.17 legacy-esb — Legacy ESB (TechnologyChoice, strength: Prohibited)
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/similar.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { draftPassage, similarWith } from "./similar.mjs";
import { captureIo, fakeIndex, fakeRunner, tempDir, TEST_REVISION } from "./test-support.mjs";

/**
 * Publishes the fake index as the latest release and runs similar against it.
 * @param {string[]} argv  Arguments after "similar".
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function similar(argv) {
  const text = JSON.stringify(await fakeIndex());
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/releases/latest": {
      id: 1,
      tag_name: "index-0123456",
      target_commitish: TEST_REVISION,
      assets: [{ id: 5, name: "semantic-index.json", size: Buffer.byteLength(text) }],
    },
    "GET repos/{owner}/{repo}/releases/assets/5": text,
  });
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() }, runner });
  const code = await main(["similar", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B30: entries are ranked by similarity, best first, and domains are never listed", async () => {
  const { results } = await similarWith({ index: await fakeIndex(), embedder: fakeEmbedder(), text: "Stop calls to a failing dependency" });
  assert.deepEqual(
    results.map(({ record, score }) => [record.key, score.toFixed(2)]),
    [
      ["entry:circuit-breaker", "0.56"],
      ["entry:legacy-esb", "0.17"],
    ],
  );
});

test("the text is embedded as a passage, as publication embeds each entry, not as a query", async () => {
  const embedder = { ...fakeEmbedder(), embedQuery: async () => assert.fail("similar must not embed the text as a query") };
  const { results } = await similarWith({ index: await fakeIndex(), embedder, text: "Replace the legacy ESB with event streaming", limit: 1 });
  assert.deepEqual(results.map(({ record }) => record.id), ["legacy-esb"]);
});

test("a draft is compared without its template guidance or placeholders", () => {
  const draft = [
    "---",
    "id: retry-with-backoff",
    "kind: ArchitecturePattern",
    'title: "<Required for every entry: a short name for the pattern>"',
    "---",
    "",
    "## Description",
    "",
    "> Guidance: Required for a Preferred or Permitted entry.",
    "Retry a failed call after a growing pause.",
    "",
    "## Agent considerations",
    "",
    "> Guidance: One bullet for each element.",
    "- Cap the number of retries.",
    "",
  ].join("\n");
  assert.equal(
    draftPassage(draft),
    ["Retry a failed call after a growing pause.", "Retry a failed call after a growing pause.", "Cap the number of retries."].join("\n"),
  );
});

test("B30: similar prints each close entry's score, id, title, kind and strength, from the latest index", async () => {
  const { code, stdout } = await similar(["--text", "Stop calls to a failing dependency"]);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      "Catalog revision 0123456 (index-0123456), entries closest to the draft:",
      "0.56 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred)",
      "0.17 legacy-esb — Legacy ESB (TechnologyChoice, strength: Prohibited)",
      "",
    ].join("\n"),
  );
});

test("similar --file compares a draft entry file, here against a local index file", async () => {
  const folder = tempDir();
  writeFileSync(join(folder, "index.json"), JSON.stringify(await fakeIndex()));
  writeFileSync(
    join(folder, "draft.md"),
    "---\nid: esb-replacement\nkind: ArchitecturePattern\ntitle: Replace the legacy ESB\n---\n\n## Description\n\nMove integrations off the legacy ESB onto event streaming.\n",
  );
  const c = captureIo({ cwd: folder });
  const code = await main(["similar", "--file", "draft.md", "--index", "index.json", "--limit", "1"], c.io);
  assert.equal(code, EXIT.OK);
  assert.match(c.stdout(), /^Catalog revision 0123456 \(local index file index\.json\), entries closest to the draft:\n\d\.\d\d legacy-esb — Legacy ESB \(TechnologyChoice, strength: Prohibited\)\n$/);
});

test("similar says why when the latest index cannot be fetched, and shows nothing", async () => {
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() }, runner: fakeRunner({}).runner });
  assert.equal(await main(["similar", "--text", "anything"], c.io), EXIT.ERROR);
  assert.equal(c.stdout(), "");
  assert.match(c.stderr(), /^Could not fetch the latest catalog index: .*\nNo similar entries are shown\.\n$/);
});

test("similar needs exactly one of --text and --file", async () => {
  const c = captureIo();
  assert.equal(await main(["similar"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /give either --text "<text>" or --file <draft\.md>/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/similar.test.mjs`
Expected: FAIL, with `Cannot find module` for `./similar.mjs`.

- [ ] **Step 3: Write the comparison**

File: scripts/catalog/similar.mjs

```js
// Finds the entries closest to a draft (B30), so the authoring skill can refer to what the catalog
// already holds by id instead of drafting it again. The draft is embedded as a passage, the way
// publication embeds every entry, and compared with each entry's vector by cosine similarity.
// Every entry is ranked: there is no relevance threshold, because the skill judges the scores.

import { decodeVector, dot } from "./embedders/vectors.mjs";
import { entryPassage } from "./index-builder.mjs";
import { parseDocument } from "./markdown.mjs";
import { vectorSetFor } from "./search.mjs";

/** How many entries similar shows unless told otherwise. */
export const SIMILAR_LIMIT = 5;

const GUIDANCE_LINE = /^\s*> Guidance:/;
const PLACEHOLDER = /^<[\s\S]*>$/;

/**
 * The text a draft entry is compared from: the same passage publication embeds for an entry, with
 * any template guidance left out.
 * @param {string} text  The draft file's text.
 * @returns {string} Its title, summary, description or reason, agent considerations and when to use it.
 * @throws {Error} When the draft cannot be parsed.
 */
export function draftPassage(text) {
  const doc = parseDocument(text.split("\n").filter((line) => !GUIDANCE_LINE.test(line)).join("\n"));
  if (doc.error) throw new Error(doc.error);
  const title = doc.frontmatter.title;
  const frontmatter = typeof title === "string" && PLACEHOLDER.test(title.trim()) ? { ...doc.frontmatter, title: undefined } : doc.frontmatter;
  return entryPassage({ doc: { ...doc, frontmatter } });
}

/**
 * Ranks the index's entries by similarity to a text.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, text: string, limit?: number}} input
 *   The embedder must be the one that made the vector set with its id. limit defaults to SIMILAR_LIMIT.
 * @returns {Promise<{results: import("./search.mjs").ScoredRecord[], vectorSet: object}>} Entry
 *   records only, never domains, best first, at most the limit.
 * @throws {Error} When the index has no vector set for the embedder, or its dimensions differ.
 */
export async function similarWith({ index, embedder, text, limit = SIMILAR_LIMIT }) {
  const vectorSet = vectorSetFor(index, embedder.id);
  const [vector] = await embedder.embedPassages([text]);
  if (vector.length !== vectorSet.dimensions) {
    throw new Error(`the text has ${vector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = new Map(vectorSet.vectors.map(({ key, vector: encoded }) => [key, encoded]));
  const results = index.records
    .filter((record) => record.type === "entry" && vectors.has(record.key))
    .map((record) => ({ record, score: dot(vector, decodeVector(vectors.get(record.key))) }))
    .sort((a, b) => b.score - a.score || a.record.key.localeCompare(b.record.key))
    .slice(0, limit);
  return { results, vectorSet };
}

/**
 * Writes the closest entries as plain text, one line each.
 * @param {{index: object, source: {tag?: string, indexFile?: string}, results: import("./search.mjs").ScoredRecord[]}} input
 * @returns {string} The revision compared against, then "<score> <id> — <title> (<kind>, strength:
 *   <strength>)" for each entry, the score to two decimal places; or a line saying the index holds
 *   no entries.
 */
export function formatSimilar({ index, source, results }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const lines = [`Catalog revision ${revision} (${from}), entries closest to the draft:`];
  if (results.length === 0) lines.push("The index holds no entries.");
  for (const { record, score } of results) {
    lines.push(`${score.toFixed(2)} ${record.id} — ${record.title} (${record.kind}, strength: ${record.strength})`);
  }
  return `${lines.join("\n")}\n`;
}
```

- [ ] **Step 4: Add the similar subcommand**

File: scripts/catalog/commands/similar.mjs

```js
// similar: lists the catalog entries closest to a draft's text (B30). The authoring skill runs it to
// refer to entries the catalog already holds by id. It compares against the latest published
// index, fetched with the person's own GitHub sign-in, or with --index against a local index file.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { loadEmbedder } from "../embedders/index.mjs";
import { cacheRoot, FetchError, fetchLatestIndex } from "../fetch-index.mjs";
import { chooseVectorSet } from "../search.mjs";
import { draftPassage, formatSimilar, SIMILAR_LIMIT, similarWith } from "../similar.mjs";

/** One line for the help text. */
export const summary = "List the catalog entries closest to a draft's text.";

/**
 * Compares a text, or a draft entry file, with every entry in the index.
 * @param {string[]} argv  Options: --text "<text>" or --file <draft.md>; --limit <n> (default 5);
 *   --index <file> and --model-dir <folder> (default .cache/model) to compare against a local index
 *   file instead of the latest release; --vector-set <id> (default the first one this toolkit can run).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the comparison ran; EXIT.ERROR when the index could not
 *   be fetched.
 * @throws {UsageError} When neither or both of --text and --file are given, or an option is wrong.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    text: { type: "string" },
    file: { type: "string" },
    limit: { type: "string", default: String(SIMILAR_LIMIT) },
    index: { type: "string" },
    "model-dir": { type: "string" },
    "vector-set": { type: "string" },
  });
  if ((values.text === undefined) === (values.file === undefined)) throw new UsageError('give either --text "<text>" or --file <draft.md>');
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError("--limit must be a whole number of at least 1");
  if (values["model-dir"] !== undefined && values.index === undefined) throw new UsageError("--model-dir goes with --index");
  const text = values.text ?? draftPassage(readFileSync(resolve(io.cwd, values.file), "utf8"));
  if (text.trim() === "") throw new UsageError("the text to compare is empty");

  let index;
  let modelDir;
  let source;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
    modelDir = resolve(io.cwd, values["model-dir"] ?? ".cache/model");
    source = { indexFile: values.index };
  } else {
    try {
      const latest = fetchLatestIndex({ github: io.github, cacheDir: cacheRoot(io.env) });
      ({ index, modelDir } = latest);
      source = { tag: latest.tag };
    } catch (error) {
      if (!(error instanceof FetchError)) throw error;
      io.stderr(`Could not fetch the latest catalog index: ${error.message}\nNo similar entries are shown.\n`);
      return EXIT.ERROR;
    }
  }
  const vectorSet = chooseVectorSet(index, values["vector-set"]);
  const embedder = await loadEmbedder(vectorSet.id, { modelDir });
  const { results } = await similarWith({ index, embedder, text, limit });
  io.stdout(formatSimilar({ index, source, results }));
  return EXIT.OK;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test scripts/catalog/similar.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 6: Compare with the real model**

These commands need the model in `.cache/model`. If it is missing, run
`node scripts/catalog.mjs model-fetch` first, as in Task 27.

Run: `node scripts/catalog.mjs index --repository jamiemitchellconsultants/architecture-catalog --embedder bge-small-en-v1.5-q8`
Expected: `Wrote dist/semantic-index.json: 1 entry and 2 domains at revision <commit>, with vector set bge-small-en-v1.5-q8.`

Run: `node scripts/catalog.mjs similar --index dist/semantic-index.json --file catalog/patterns/circuit-breaker.md`
Expected: the revision line naming `local index file dist/semantic-index.json`, then
`1.00 circuit-breaker — Circuit breaker (ArchitecturePattern, strength: Preferred)`. The score is
1.00 because a draft is embedded exactly as publication embeds an entry.

Run: `node scripts/catalog.mjs similar --index dist/semantic-index.json --text "Retry a failed call to a remote service after a growing pause, so a brief outage does not fail the request"`
Expected: the circuit breaker, with a score of about 0.75: related, but not the same entry.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (273, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): add similar to find the entries closest to a draft"
git push
```

### Task 37: The pull request description and the AI-Fingerprint

**Files:**
- Create: `scripts/catalog/pr-description.mjs`
- Modify: `scripts/catalog/git.mjs`
- Modify: `scripts/catalog/test-support.mjs`
- Test: `scripts/catalog/pr-description.test.mjs`

**Interfaces:**

Consumes `git`, `catalogFrom`, `entryMarkdown` and `gitRepoWith` (Task 3). Produces the
description every catalog pull request carries (B29, B26): the `ContributionRoute`, each entry
added or changed with its path, and every `SourceCitation` those entries make, each once, so the
reviewer has the sources to hand (U15). It ends with the AI-Fingerprint footer that AGENTS.md asks
every pull request to carry and the `ai-fingerprint` check recomputes. Catalog pull requests carry
no Narrative sections. `computeFingerprint` reads the exact bytes of
`git diff $(git merge-base origin/main HEAD) HEAD`, with colour, external diff tools and personal
path prefixes switched off, so a maintainer's Git settings cannot make it differ from the check's.
Increment 6 adds a publication section to the description (B57) and increment 7 a section for
content an import could not read (B58), each after "Sources". The test helpers gain a repository
with a bare origin, which Task 38 also uses.

```js
// scripts/catalog/git.mjs (changed and added)
/**
 * @param {string[]} args
 * @param {{cwd?: string, input?: string, env?: Record<string, string|undefined>, raw?: boolean}} [options]
 * @returns {string|Buffer} Standard output: a Buffer of the exact bytes when raw is true.
 */
export function git(args, options) {}
/**
 * @param {string} cwd
 * @param {string} [baseRef]  Defaults to "origin/main".
 * @returns {string} The first 12 hexadecimal characters of the SHA-256 of
 *   `git diff $(git merge-base <baseRef> HEAD) HEAD`.
 */
export function computeFingerprint(cwd, baseRef) {}

// scripts/catalog/pr-description.mjs
/** The ContributionRoute values. */
export const ROUTES = Object.freeze(["DirectAuthoring", "StructuredAuthoring", "RepositoryImport"]);
/**
 * @typedef {object} DescribedEntry
 * @property {string} id
 * @property {string} title
 * @property {string} path
 * @property {"added"|"changed"} change
 */
/** @returns {object[]} Every SourceCitation of the entries, each once, in entry and file order. */
export function citationsOf(entries) {}
/** @returns {string} One citation as a Markdown bullet. */
export function citationLine(citation) {}
/**
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null}} input
 *   fingerprint null leaves the footer out, for a dry run.
 * @returns {string} "## Change", "## Sources", then "---" and "AI-Fingerprint: sha256:<fingerprint>".
 * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
 */
export function renderDescription(input) {}

// scripts/catalog/test-support.mjs (added)
/**
 * @param {Record<string, string|null>} files
 * @returns {ReturnType<typeof gitRepoWith> & {origin: string, remote: (...args: string[]) => string}}
 *   The repository, with a bare clone of it as its origin remote.
 */
export function gitRepoWithOrigin(files) {}
```

- [ ] **Step 1: Write the failing test**

The last test builds the expected fingerprint from the plain `git diff` that AGENTS.md describes,
then turns on two personal Git settings that change that diff's text and checks that the
fingerprint does not change.

File: scripts/catalog/pr-description.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { computeFingerprint } from "./git.mjs";
import { citationsOf, renderDescription } from "./pr-description.mjs";
import { catalogFrom, entryMarkdown, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const AZURE = { title: "Circuit Breaker pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker" };
const REPOSITORY = {
  repository: "example-org/payments-knowledge",
  path: "pages/resilience.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  confluencePageId: "123456",
  confluenceVersion: 7,
};

test("B29: the description names the route and each entry, lists every citation for the reviewer and ends with the fingerprint", () => {
  const text = renderDescription({
    route: "StructuredAuthoring",
    entries: [
      { id: "circuit-breaker", title: "Circuit breaker", path: "catalog/patterns/circuit-breaker.md", change: "added" },
      { id: "legacy-esb", title: "Legacy ESB", path: "catalog/technologies/legacy-esb.md", change: "changed" },
    ],
    citations: [AZURE, REPOSITORY, { repository: "example-org/payments-knowledge", path: "pages/timeouts.md", revision: "3f2a9c1" }],
    fingerprint: "0123456789ab",
  });
  assert.equal(
    text,
    [
      "## Change",
      "",
      "Contribution route: StructuredAuthoring",
      "",
      "- Added Circuit breaker (circuit-breaker): catalog/patterns/circuit-breaker.md",
      "- Changed Legacy ESB (legacy-esb): catalog/technologies/legacy-esb.md",
      "",
      "## Sources",
      "",
      "- [Circuit Breaker pattern, Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)",
      "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f (Confluence page 123456, version 7)",
      "- example-org/payments-knowledge, pages/timeouts.md at 3f2a9c1",
      "",
      "---",
      "",
      "AI-Fingerprint: sha256:0123456789ab",
      "",
    ].join("\n"),
  );
});

test("a description with no entry and no source says so, and a dry run leaves the footer out", () => {
  const text = renderDescription({ route: "DirectAuthoring", entries: [], citations: [], fingerprint: null });
  assert.equal(
    text,
    "## Change\n\nContribution route: DirectAuthoring\n\n- No entry is added or changed; see the files changed.\n\n## Sources\n\nNo source is cited.\n",
  );
});

test("the route must be a ContributionRoute value and the fingerprint 12 hexadecimal characters", () => {
  assert.throws(() => renderDescription({ route: "ConfluenceImport", entries: [], citations: [], fingerprint: null }), /DirectAuthoring, StructuredAuthoring, RepositoryImport/);
  assert.throws(() => renderDescription({ route: "DirectAuthoring", entries: [], citations: [], fingerprint: "XYZ" }), /12 lowercase hexadecimal/);
});

test("each citation is listed once, however many entries cite it", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"], sources: [AZURE, REPOSITORY] },
      POSITIVE_SECTIONS,
    ),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"], sources: [REPOSITORY, "not a citation"] },
      POSITIVE_SECTIONS,
    ),
  });
  // Entries are in path order, so the bulkhead's citations come first.
  assert.deepEqual(citationsOf(catalog.entries), [REPOSITORY, AZURE]);
});

test("the AI-Fingerprint is the one AGENTS.md describes, whatever the person's Git settings", () => {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  repo.run("switch", "-q", "-c", "catalog/bulkhead");
  repo.commit({ "catalog/patterns/bulkhead.md": "---\nid: bulkhead\n---\n" }, "add bulkhead");
  repo.commit({ "catalog/catalog.yml": "name: Catalog\ncontactRoute: Ask us\n" }, "rename the catalog");
  const mergeBase = repo.run("merge-base", "origin/main", "HEAD");
  const diff = execFileSync("git", ["diff", mergeBase, "HEAD"], { cwd: repo.root });
  const expected = createHash("sha256").update(diff).digest("hex").slice(0, 12);
  assert.equal(computeFingerprint(repo.root), expected);
  repo.run("config", "diff.noprefix", "true");
  repo.run("config", "color.ui", "always");
  assert.equal(computeFingerprint(repo.root), expected);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/pr-description.test.mjs`
Expected: FAIL, with `Cannot find module` for `./pr-description.mjs`.

- [ ] **Step 3: Compute the fingerprint**

File: scripts/catalog/git.mjs

```js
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
```

- [ ] **Step 4: Write the description**

File: scripts/catalog/pr-description.mjs

```js
// The description of a catalog pull request (B29, B26): the contribution route, each entry added
// or changed, every source those entries cite, for the reviewer, and the AI-Fingerprint footer
// that AGENTS.md asks every pull request to carry. Catalog content pull requests carry no
// Narrative sections (superpowers plan, global constraints).

/** The ContributionRoute values, as the ontology spells them. */
export const ROUTES = Object.freeze(["DirectAuthoring", "StructuredAuthoring", "RepositoryImport"]);

/**
 * One entry the pull request adds or changes.
 * @typedef {object} DescribedEntry
 * @property {string} id
 * @property {string} title
 * @property {string} path    Repository-relative path of the entry file.
 * @property {"added"|"changed"} change
 */

/**
 * Collects the sources the entries cite, each once.
 * @param {import("./types.mjs").EntryFile[]} entries
 * @returns {object[]} Every SourceCitation in the entries' frontmatter, in entry and file order,
 *   without repeats. Items that are not objects are left out; the validation rules report them.
 */
export function citationsOf(entries) {
  const seen = new Set();
  const citations = [];
  for (const entry of entries) {
    const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
    for (const source of sources) {
      if (source === null || typeof source !== "object") continue;
      const key = JSON.stringify(source);
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push(source);
    }
  }
  return citations;
}

/**
 * Writes one SourceCitation as a bullet.
 * @param {object} citation
 * @returns {string} "- [title](url)" for an external reference; for a repository citation,
 *   "- <title>: <repository>, <path> at <revision>" (the title only when it has one), followed by
 *   " (Confluence page <id>, version <n>)" when the original page is recorded.
 */
export function citationLine(citation) {
  if (typeof citation.url === "string") return `- [${citation.title ?? citation.url}](${citation.url})`;
  const title = citation.title ? `${citation.title}: ` : "";
  let line = `- ${title}${citation.repository}, ${citation.path} at ${citation.revision}`;
  if (citation.confluencePageId !== undefined) {
    const version = citation.confluenceVersion !== undefined ? `, version ${citation.confluenceVersion}` : "";
    line += ` (Confluence page ${citation.confluencePageId}${version})`;
  }
  return line;
}

/**
 * Renders a catalog pull request's description.
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null}} input
 *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
 *   leave the footer out, for a dry run.
 * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
 *   citation, then the footer "---" and "AI-Fingerprint: sha256:<fingerprint>".
 * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
 */
export function renderDescription({ route, entries, citations, fingerprint }) {
  if (!ROUTES.includes(route)) throw new Error(`the contribution route must be one of ${ROUTES.join(", ")}`);
  if (fingerprint !== null && !/^[0-9a-f]{12}$/.test(fingerprint)) throw new Error("the AI-Fingerprint must be 12 lowercase hexadecimal characters");
  const lines = ["## Change", "", `Contribution route: ${route}`, ""];
  if (entries.length === 0) lines.push("- No entry is added or changed; see the files changed.");
  for (const entry of entries) lines.push(`- ${entry.change === "added" ? "Added" : "Changed"} ${entry.title} (${entry.id}): ${entry.path}`);
  lines.push("", "## Sources", "");
  if (citations.length === 0) lines.push("No source is cited.");
  for (const citation of citations) lines.push(citationLine(citation));
  if (fingerprint !== null) lines.push("", "---", "", `AI-Fingerprint: sha256:${fingerprint}`);
  return `${lines.join("\n")}\n`;
}
```

- [ ] **Step 5: Add a repository with an origin to the test helpers**

The new helper is `gitRepoWithOrigin`, after `gitRepoWith`. The rest of the file is unchanged.

File: scripts/catalog/test-support.mjs

```js
// Helpers shared by the toolkit's tests. Not a test file itself: the test glob only runs
// *.test.mjs files.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { makeGitHub } from "./github.mjs";
import { buildIndex } from "./index-builder.mjs";
import { serializeDocument } from "./markdown.mjs";
import { loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";

/**
 * @param {string} [prefix]
 * @returns {string} A new empty folder under the system's temporary folder.
 */
export function tempDir(prefix = "catalog-test-") {
  return mkdtempSync(join(tmpdir(), prefix));
}

/**
 * Writes files under a root folder, creating folders as needed. A null content deletes the file.
 * @param {string} root
 * @param {Record<string, string|null>} files  Repository-relative path → content.
 * @returns {void}
 */
export function writeFiles(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    if (content === null) {
      rmSync(absolute, { force: true });
      continue;
    }
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
}

/**
 * Writes an entry file's text.
 * @param {Record<string, any>} frontmatter
 * @param {Record<string, string>} [sections]  Heading → section text, in order.
 * @returns {string}
 */
export function entryMarkdown(frontmatter, sections = {}) {
  const lines = ["", "<!-- catalog:generated:who-to-ask:start -->", "<!-- catalog:generated:who-to-ask:end -->", ""];
  for (const [heading, text] of Object.entries(sections)) lines.push(`## ${heading}`, "", text, "");
  return serializeDocument(frontmatter, lines.join("\n"));
}

/**
 * Writes a domain file's text.
 * @param {Record<string, any>} frontmatter
 * @param {string} [body]
 * @returns {string}
 */
export function domainMarkdown(frontmatter, body = "") {
  return serializeDocument(frontmatter, body ? `\n${body}\n` : "");
}

/** A Description and Agent considerations that meet B49's minimum. */
export const POSITIVE_SECTIONS = Object.freeze({
  Description: "Stops calls to a failing dependency so that its failure does not spread to the caller.",
  "Agent considerations": "- Wrap each outbound call to a remote dependency in a breaker.",
});

/**
 * @returns {Record<string, string>} A minimal valid catalog: settings, vocabulary, one domain with
 *   no authority, one Preferred pattern and one Prohibited technology choice.
 */
export function minimalCatalogFiles() {
  return {
    "catalog/catalog.yml": "name: Architecture catalog\ncontactRoute: Raise an issue in the catalog repository\n",
    "catalog/applicability-vocabulary.yml":
      "dimensions:\n  workload-type:\n    description: The kind of workload.\n    values:\n      - online\n      - batch\n",
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
    }),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ),
    "catalog/technologies/legacy-esb.md": entryMarkdown(
      { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] },
      { Reason: "Replaced by event streaming and out of vendor support." },
    ),
  };
}

/**
 * Loads a catalog from files written to a new temporary working tree.
 * @param {Record<string, string|null>} files
 * @returns {import("./types.mjs").Catalog}
 */
export function catalogFrom(files) {
  const root = tempDir();
  writeFiles(root, files);
  return loadCatalog(workingTreeSource(root));
}

/** catalog/search.yml with thresholds for the fake embedder, which tests use in place of the model. */
export const FAKE_SEARCH_SETTINGS =
  "embedders:\n  fake-test:\n    relevanceThreshold: 0.3\n    tieMargin: 0.02\n    duplicateThreshold: 0.9\n";

/** The revision test indexes name. */
export const TEST_REVISION = "0123456789abcdef0123456789abcdef01234567";

/**
 * @returns {Record<string, string>} minimalCatalogFiles with search settings for the fake embedder
 *   and a second domain, identity and access, that has an authority and a contact route.
 */
export function searchCatalogFiles() {
  return {
    ...minimalCatalogFiles(),
    "catalog/search.yml": FAKE_SEARCH_SETTINGS,
    "catalog/domains/identity-and-access.md": domainMarkdown({
      id: "identity-and-access",
      name: "Identity and access",
      description: "Identity providers, single sign-on and authorisation.",
      authority: "Identity design authority",
      contactRoute: "#identity-design-authority on Slack",
    }),
  };
}

/**
 * Builds an index with the fake embedder, as publication builds one with the model.
 * @param {Record<string, string|null>} [files]  Defaults to searchCatalogFiles().
 * @returns {Promise<object>} A SemanticIndexFile at TEST_REVISION with one vector set, "fake-test".
 */
export async function fakeIndex(files = searchCatalogFiles()) {
  return buildIndex({
    catalog: catalogFrom(files),
    revision: TEST_REVISION,
    repository: "example-org/architecture-catalog",
    generatedAt: "2026-12-05T10:00:00.000Z",
    embedders: [fakeEmbedder()],
  });
}

/**
 * Creates a Git repository on branch main with one commit holding the files.
 * @param {Record<string, string|null>} files
 * @returns {{root: string, run: (...args: string[]) => string, commit: (changes: Record<string, string|null>, message?: string) => string, first: string}}
 *   run runs git in the repository; commit writes changes, commits them and returns the commit.
 */
export function gitRepoWith(files) {
  const root = tempDir("catalog-git-");
  const run = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  run("init", "-q", "-b", "main");
  run("config", "user.email", "catalog-test@example.com");
  run("config", "user.name", "Catalog Test");
  run("config", "commit.gpgsign", "false");
  const commit = (changes, message = "change") => {
    writeFiles(root, changes);
    run("add", "-A");
    run("commit", "-q", "--allow-empty", "-m", message);
    return run("rev-parse", "HEAD");
  };
  const first = commit(files, "initial");
  return { root, run, commit, first };
}

/**
 * Creates a Git repository as gitRepoWith does, with a bare clone of it as its origin remote, as a
 * maintainer's clone of the catalog has. Pushes from the repository go to the bare clone.
 * @param {Record<string, string|null>} files
 * @returns {ReturnType<typeof gitRepoWith> & {origin: string, remote: (...args: string[]) => string}}
 *   origin is the bare repository's folder; remote runs git in it.
 */
export function gitRepoWithOrigin(files) {
  const repo = gitRepoWith(files);
  const origin = tempDir("catalog-origin-");
  execFileSync("git", ["clone", "-q", "--bare", repo.root, origin]);
  repo.run("remote", "add", "origin", origin);
  repo.run("fetch", "-q", "origin");
  const remote = (...args) => execFileSync("git", args, { cwd: origin, encoding: "utf8" }).trim();
  return { ...repo, origin, remote };
}

/**
 * Makes an io that records what a subcommand writes.
 * @param {{cwd?: string, env?: Record<string, string>, runner?: Function}} [options]
 *   runner replaces gh; without one, any GitHub call fails.
 * @returns {{io: import("./types.mjs").Io, stdout: () => string, stderr: () => string}}
 */
export function captureIo({ cwd = process.cwd(), env = {}, runner } = {}) {
  let out = "";
  let err = "";
  const refuse = () => {
    throw Object.assign(new Error("no GitHub in tests"), { stderr: "no GitHub in tests" });
  };
  const io = {
    stdout: (text) => { out += text; },
    stderr: (text) => { err += text; },
    cwd,
    env,
    github: makeGitHub(runner ?? refuse),
  };
  return { io, stdout: () => out, stderr: () => err };
}

/**
 * A fake gh runner that answers from a table and records every call.
 * @param {Record<string, unknown>} responses  "METHOD path" → response. A function is called with
 *   (args, options) and its result used. Strings and Buffers are returned as they are; anything
 *   else as JSON. A missing key fails like gh does for HTTP 404.
 * @returns {{runner: Function, calls: {args: string[], options: object}[]}}
 */
export function fakeRunner(responses) {
  const calls = [];
  const runner = (args, options = {}) => {
    calls.push({ args, options });
    const key = `${args[2]} ${args[3]}`;
    if (!Object.hasOwn(responses, key)) {
      throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { stderr: "gh: Not Found (HTTP 404)" });
    }
    let value = responses[key];
    if (typeof value === "function") value = value(args, options);
    if (typeof value === "string" || Buffer.isBuffer(value)) return value;
    return JSON.stringify(value);
  };
  return { runner, calls };
}
```

- [ ] **Step 6: Run the test and see it pass**

Run: `node --test scripts/catalog/pr-description.test.mjs`
Expected: PASS, 5 tests.

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (278, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): render the catalog pull request description with its fingerprint"
git push
```

### Task 38: The propose subcommand

**Files:**
- Create: `scripts/catalog/commands/propose.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Test: `scripts/catalog/commands/propose.test.mjs`

**Interfaces:**

Consumes the build subcommand (Task 25), `changesBetween` (Task 14), `loadCatalog`,
`workingTreeSource`, `gitSource`, `classifyPath` and `git` (Task 3), `validateCatalog` (Task 4),
`formatFindings` (Task 6), `computeFingerprint`, `citationsOf`, `renderDescription`, `ROUTES` and
`gitRepoWithOrigin` (Task 37), and `fakeRunner` (Task 3). Produces B31's save step, which the
skills run only once the maintainer accepts a draft:

1. Refuse to start, changing nothing, when files outside `catalog/` are staged, when the branch
   already has commits changing files outside `catalog/`, when the branch name exists locally (other
   than as the current branch) or on origin, or when nothing under `catalog/` differs from the base.
2. Fetch the base branch from origin, and switch to the new branch, carrying the draft with it.
3. Bring the generated text into step, as `build` does, and run the validation rules against the
   merge base, as the `catalog-validation` check will.
4. When any rule fails, print the findings and say that nothing was committed or pushed. The draft
   stays on its branch for the maintainer to fix, and running the same command again carries on.
5. Otherwise commit `catalog/` only, push the branch with the maintainer's own Git credentials,
   compute the AI-Fingerprint, and open the pull request with `POST repos/{owner}/{repo}/pulls`
   through their own `gh` sign-in. When that call fails, the branch is pushed, so it says so and
   prints the title and description to open the pull request by hand.

`--dry-run` stops after validation, on the current branch, and prints the title and the description
without the footer. `--base` names the branch the pull request merges into (default `main`); the
fingerprint uses `origin/<base>`.

```js
// scripts/catalog/commands/propose.mjs
export const summary = "Save an accepted draft: new branch, generated text and validation, then commit, push and open the pull request.";
/** What propose says when validation fails. */
export const NOTHING_SAVED = "Nothing was committed or pushed. Fix the findings and run propose again.";
/**
 * @param {Catalog} head
 * @param {Change[]} changes
 * @returns {{entries: DescribedEntry[], files: EntryFile[]}} The entries added or changed, not deleted.
 */
export function changedEntries(head, changes) {}
/**
 * @param {DescribedEntry[]} entries
 * @returns {string} "Add <title> to the catalog", "Change <title> in the catalog",
 *   "Add or change <n> catalog entries" or "Change the catalog".
 */
export function defaultTitle(entries) {}
/**
 * Options: --branch <name> (required); --title; --message; --route (default DirectAuthoring);
 * --base <branch> (default main); --dry-run.
 * @returns {Promise<number>} EXIT.OK when the pull request is open, or the dry run passed;
 *   EXIT.FAILED when validation fails; EXIT.ERROR when propose refuses to start or the pull
 *   request could not be opened.
 */
export async function run(argv, io) {}
```

A successful run prints, for example:

```
Updated catalog/patterns/bulkhead.md
Generated text: 1 file updated
Validation rules: 0 errors, 0 warnings
Pushed catalog/add-bulkhead and opened pull request https://github.com/jamiemitchellconsultants/architecture-catalog/pull/<n>
```

- [ ] **Step 1: Write the failing test**

Each test makes a maintainer's clone: a repository whose `main` holds the minimal catalog with its
generated text in step, pushed to a bare repository that stands in for GitHub's copy. A fake `gh`
runner answers the pull request call and records it.

File: scripts/catalog/commands/propose.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { captureIo, entryMarkdown, fakeRunner, gitRepoWithOrigin, minimalCatalogFiles, writeFiles } from "../test-support.mjs";

const BRANCH = "catalog/add-bulkhead";
const PULL_URL = "https://github.com/example-org/architecture-catalog/pull/7";
const SOURCE = { title: "Bulkhead pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead" };

/**
 * @param {Record<string, unknown>} [changes]  Frontmatter to change or, with undefined, remove.
 * @returns {string} A valid Preferred pattern, unless changes say otherwise.
 */
function bulkhead(changes = {}) {
  const frontmatter = { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"], sources: [SOURCE], ...changes };
  for (const [key, value] of Object.entries(frontmatter)) if (value === undefined) delete frontmatter[key];
  return entryMarkdown(frontmatter, {
    Description: "Isolates each dependency in its own pool so that one failing dependency cannot use up every thread.",
    "Agent considerations": "- Give each remote dependency its own connection pool.",
  });
}

/**
 * A maintainer's clone of the catalog: main holds the minimal catalog with its generated text in
 * step, and is pushed to a bare origin.
 * @returns {Promise<ReturnType<typeof gitRepoWithOrigin>>}
 */
async function catalogClone() {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  return repo;
}

/**
 * Runs propose with a fake GitHub that opens pull request 7 and records each request.
 * @param {string} cwd
 * @param {string[]} argv  Arguments after "propose".
 * @param {{failPulls?: boolean}} [options]  failPulls makes opening the pull request fail.
 * @returns {Promise<{code: number, stdout: string, stderr: string, pulls: object[]}>}
 */
async function propose(cwd, argv, { failPulls = false } = {}) {
  const pulls = [];
  const { runner } = fakeRunner(
    failPulls
      ? {}
      : {
          "POST repos/{owner}/{repo}/pulls": (args, options) => {
            pulls.push(JSON.parse(options.input));
            return { number: 7, html_url: PULL_URL };
          },
        },
  );
  const c = captureIo({ cwd, runner });
  const code = await main(["propose", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr(), pulls };
}

/**
 * @param {ReturnType<typeof gitRepoWithOrigin>} repo
 * @returns {boolean} Whether the branch exists on origin.
 */
function pushed(repo) {
  return repo.remote("branch", "--list", BRANCH) !== "";
}

test("B31: an accepted draft is saved on a new branch, validated, then pushed and proposed with its sources and fingerprint", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const { code, stdout, pulls } = await propose(repo.root, ["--branch", BRANCH, "--route", "StructuredAuthoring"]);
  assert.equal(code, EXIT.OK);
  assert.match(stdout, /Validation rules: 0 errors, 0 warnings\n/);
  assert.ok(stdout.endsWith(`Pushed ${BRANCH} and opened pull request ${PULL_URL}\n`));
  assert.equal(repo.run("branch", "--show-current"), BRANCH);
  assert.equal(repo.remote("rev-parse", BRANCH), repo.run("rev-parse", "HEAD"));
  assert.equal(repo.remote("rev-parse", "main"), repo.run("rev-parse", "main"), "main is unchanged");
  assert.match(readFileSync(join(repo.root, "catalog/patterns/bulkhead.md"), "utf8"), /\*\*Who to ask\*\*/, "the generated text is in step");
  assert.equal(repo.run("status", "--porcelain"), "", "everything is committed");

  assert.equal(pulls.length, 1);
  const [pull] = pulls;
  assert.deepEqual({ ...pull, body: undefined }, { title: "Add Bulkhead to the catalog", head: BRANCH, base: "main", draft: false, body: undefined });
  assert.match(pull.body, /^## Change\n\nContribution route: StructuredAuthoring\n\n- Added Bulkhead \(bulkhead\): catalog\/patterns\/bulkhead\.md\n/);
  assert.match(pull.body, /\n## Sources\n\n- \[Bulkhead pattern, Azure Architecture Center\]\(https:\/\/learn\.microsoft\.com\/en-us\/azure\/architecture\/patterns\/bulkhead\)\n/);
  const mergeBase = repo.run("merge-base", "origin/main", "HEAD");
  const diff = execFileSync("git", ["diff", mergeBase, "HEAD"], { cwd: repo.root });
  const fingerprint = createHash("sha256").update(diff).digest("hex").slice(0, 12);
  assert.ok(pull.body.endsWith(`\n---\n\nAI-Fingerprint: sha256:${fingerprint}\n`));
});

test("B31: a draft that fails validation is neither committed nor pushed, and can be fixed and proposed again", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead({ strength: undefined }) });
  const first = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(first.code, EXIT.FAILED);
  assert.match(first.stdout, /error {3}catalog\/patterns\/bulkhead\.md {2}strength: /);
  assert.ok(first.stdout.endsWith("Nothing was committed or pushed. Fix the findings and run propose again.\n"));
  assert.equal(first.pulls.length, 0);
  assert.equal(pushed(repo), false);
  assert.equal(repo.run("log", "-1", "--format=%s"), "generated text", "nothing is committed");
  assert.equal(repo.run("branch", "--show-current"), BRANCH, "the draft is left on its branch for the maintainer");

  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const second = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(second.code, EXIT.OK);
  assert.equal(second.pulls.length, 1);
  assert.equal(pushed(repo), true);
});

test("propose refuses to start when other files are staged or already committed on the branch", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead(), "README.md": "# Changed\n" });
  repo.run("add", "README.md");
  const staged = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(staged.code, EXIT.ERROR);
  assert.match(staged.stderr, /these other files are staged:\n {2}README\.md\n/);

  repo.run("commit", "-q", "-m", "change the readme");
  const committed = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(committed.code, EXIT.ERROR);
  assert.match(committed.stderr, /already has commits changing others:\n {2}README\.md\n/);
  assert.equal(repo.run("branch", "--show-current"), "main");
  assert.equal(pushed(repo), false);
});

test("propose refuses a branch that already exists, and a change with nothing in the catalog", async () => {
  const repo = await catalogClone();
  const nothing = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(nothing.code, EXIT.ERROR);
  assert.equal(nothing.stderr, "Nothing under catalog/ differs from origin/main, so there is nothing to propose.\n");

  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  repo.run("branch", BRANCH);
  const exists = await propose(repo.root, ["--branch", BRANCH]);
  assert.equal(exists.code, EXIT.ERROR);
  assert.equal(exists.stderr, `A branch named ${BRANCH} already exists. Choose another name with --branch.\n`);
  assert.equal(pushed(repo), false);
});

test("propose --dry-run validates and prints the description, and saves nothing", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const { code, stdout, pulls } = await propose(repo.root, ["--branch", BRANCH, "--dry-run"]);
  assert.equal(code, EXIT.OK);
  assert.match(stdout, /\nTitle: Add Bulkhead to the catalog\n\n## Change\n\nContribution route: DirectAuthoring\n/);
  assert.ok(stdout.endsWith(`- [${SOURCE.title}](${SOURCE.url})\n\nDry run: nothing was committed or pushed.\n`));
  assert.doesNotMatch(stdout, /AI-Fingerprint/);
  assert.equal(pulls.length, 0);
  assert.equal(repo.run("branch", "--show-current"), "main");
  assert.equal(repo.run("branch", "--list", BRANCH), "");
});

test("when the pull request cannot be opened, propose says the branch is pushed and gives the description", async () => {
  const repo = await catalogClone();
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": bulkhead() });
  const { code, stderr } = await propose(repo.root, ["--branch", BRANCH], { failPulls: true });
  assert.equal(code, EXIT.ERROR);
  assert.equal(pushed(repo), true);
  assert.match(stderr, /^Pushed catalog\/add-bulkhead, but the pull request could not be opened: .*HTTP 404/);
  assert.match(stderr, /with the title "Add Bulkhead to the catalog" and this description:\n\n## Change\n/);
  assert.match(stderr, /AI-Fingerprint: sha256:[0-9a-f]{12}\n$/);
});

test("propose needs a branch name and a known route", async () => {
  const c = captureIo();
  assert.equal(await main(["propose"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /--branch <name> is required/);
  const d = captureIo();
  assert.equal(await main(["propose", "--branch", BRANCH, "--route", "ConfluenceImport"], d.io), EXIT.ERROR);
  assert.match(d.stderr(), /--route must be one of DirectAuthoring, StructuredAuthoring, RepositoryImport/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/commands/propose.test.mjs`
Expected: FAIL, 7 tests, because `propose` is not a subcommand yet: each run returns 1 with
`unknown subcommand "propose"` on standard error.

- [ ] **Step 3: Write the propose subcommand**

File: scripts/catalog/commands/propose.mjs

```js
// propose: saves a draft the maintainer has accepted (B31). It puts the catalog changes on a new
// branch, brings the generated text into step, runs the validation rules against the base, and
// only when they pass commits, pushes and opens the pull request through REST, with a description
// that lists the sources for the reviewer and carries the AI-Fingerprint (B29, B26). It uses the
// maintainer's own Git credentials and gh sign-in, and stores neither (Q5).

import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { computeFingerprint, git } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { CATALOG_DIR, classifyPath } from "../paths.mjs";
import { citationsOf, renderDescription, ROUTES } from "../pr-description.mjs";
import { formatFindings } from "../report.mjs";
import { gitSource, workingTreeSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";
import { run as build } from "./build.mjs";

/** One line for the help text. */
export const summary = "Save an accepted draft: new branch, generated text and validation, then commit, push and open the pull request.";

/** What propose says when validation fails. */
export const NOTHING_SAVED = "Nothing was committed or pushed. Fix the findings and run propose again.";

/**
 * @param {string} output  Git output with one path per line.
 * @returns {string[]} The paths that are not under catalog/.
 */
function outsideCatalog(output) {
  return output.split("\n").filter((path) => path !== "" && !path.startsWith(`${CATALOG_DIR}/`));
}

/**
 * Describes the entries a change adds or changes.
 * @param {import("../types.mjs").Catalog} head  The catalog in the working tree.
 * @param {import("../types.mjs").Change[]} changes  The changes from the base.
 * @returns {{entries: import("../pr-description.mjs").DescribedEntry[], files: import("../types.mjs").EntryFile[]}}
 *   entries for the description, and the entry files themselves, in path order. Deleted entries
 *   are left out.
 */
export function changedEntries(head, changes) {
  const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
  const files = changes
    .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry" && byPath.has(change.path))
    .map((change) => ({ change, entry: byPath.get(change.path) }));
  return {
    entries: files.map(({ change, entry }) => ({
      id: entry.id,
      title: typeof entry.doc.frontmatter.title === "string" ? entry.doc.frontmatter.title : entry.id,
      path: entry.path,
      change: change.status === "A" ? "added" : "changed",
    })),
    files: files.map(({ entry }) => entry),
  };
}

/**
 * @param {import("../pr-description.mjs").DescribedEntry[]} entries
 * @returns {string} "Add <title> to the catalog" or "Change <title> in the catalog" for one entry;
 *   "Add or change <n> catalog entries" for several; "Change the catalog" for none.
 */
export function defaultTitle(entries) {
  if (entries.length === 1) {
    const [entry] = entries;
    return entry.change === "added" ? `Add ${entry.title} to the catalog` : `Change ${entry.title} in the catalog`;
  }
  return entries.length === 0 ? "Change the catalog" : `Add or change ${entries.length} catalog entries`;
}

/**
 * Proposes the catalog changes in the working tree as a pull request.
 * @param {string[]} argv  Options: --branch <name> (required); --title <title> (default from the
 *   entries); --message <commit message> (default the title); --route DirectAuthoring|
 *   StructuredAuthoring|RepositoryImport (default DirectAuthoring); --base <branch> (default main),
 *   the branch the pull request merges into; --dry-run, which stops after validation, on the
 *   current branch, and prints the description.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when the pull request is open (or the dry run passed);
 *   EXIT.FAILED when validation fails, with nothing committed or pushed; EXIT.ERROR when propose
 *   refuses to start, or the pull request could not be opened after the push.
 * @throws {UsageError} When an option is missing or not allowed.
 * @throws {import("../git.mjs").GitError} When fetching, committing or pushing fails.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    branch: { type: "string" },
    title: { type: "string" },
    message: { type: "string" },
    route: { type: "string", default: "DirectAuthoring" },
    base: { type: "string", default: "main" },
    "dry-run": { type: "boolean", default: false },
  });
  if (!values.branch) throw new UsageError("--branch <name> is required, for example --branch catalog/add-retry-with-backoff");
  if (!ROUTES.includes(values.route)) throw new UsageError(`--route must be one of ${ROUTES.join(", ")}`);
  const cwd = io.cwd;
  const run = (...args) => git(args, { cwd });
  try {
    run("check-ref-format", "--branch", values.branch);
  } catch {
    throw new UsageError(`--branch ${values.branch} is not a valid branch name`);
  }

  const staged = outsideCatalog(run("diff", "--cached", "--name-only"));
  if (staged.length > 0) {
    io.stderr(`propose saves only catalog/ files, and these other files are staged:\n${staged.map((path) => `  ${path}`).join("\n")}\nUnstage them with: git restore --staged <file>\n`);
    return EXIT.ERROR;
  }
  run("fetch", "--quiet", "origin", values.base);
  const baseRef = `origin/${values.base}`;
  const mergeBase = run("merge-base", baseRef, "HEAD").trim();
  const committed = outsideCatalog(run("diff", "--name-only", mergeBase, "HEAD"));
  if (committed.length > 0) {
    io.stderr(`propose saves only catalog/ files, and this branch already has commits changing others:\n${committed.map((path) => `  ${path}`).join("\n")}\nStart from ${baseRef}, with only the catalog changes.\n`);
    return EXIT.ERROR;
  }
  const onBranch = run("branch", "--show-current").trim() === values.branch;
  const local = run("branch", "--list", values.branch).trim() !== "";
  if (!onBranch && local) {
    io.stderr(`A branch named ${values.branch} already exists. Choose another name with --branch.\n`);
    return EXIT.ERROR;
  }
  if (run("ls-remote", "--heads", "origin", `refs/heads/${values.branch}`).trim() !== "") {
    io.stderr(`A branch named ${values.branch} already exists on origin. Choose another name with --branch.\n`);
    return EXIT.ERROR;
  }
  if (changesBetween(mergeBase, null, cwd).length === 0) {
    io.stderr(`Nothing under ${CATALOG_DIR}/ differs from ${baseRef}, so there is nothing to propose.\n`);
    return EXIT.ERROR;
  }

  if (!values["dry-run"] && !onBranch) run("switch", "--quiet", "--create", values.branch);
  await build([], io);
  const changes = changesBetween(mergeBase, null, cwd);
  const head = loadCatalog(workingTreeSource(cwd));
  const result = validateCatalog({ head, base: loadCatalog(gitSource(mergeBase, cwd)), changes });
  io.stdout(formatFindings("Validation rules", result));
  if (result.errors.length > 0) {
    io.stdout(`${NOTHING_SAVED}\n`);
    return EXIT.FAILED;
  }
  const { entries, files } = changedEntries(head, changes);
  const citations = citationsOf(files);
  const title = values.title ?? defaultTitle(entries);
  if (values["dry-run"]) {
    io.stdout(`\nTitle: ${title}\n\n${renderDescription({ route: values.route, entries, citations, fingerprint: null })}\nDry run: nothing was committed or pushed.\n`);
    return EXIT.OK;
  }

  run("add", "--all", "--", `${CATALOG_DIR}/`);
  run("commit", "--quiet", "--message", values.message ?? title);
  run("push", "--quiet", "--set-upstream", "origin", values.branch);
  const body = renderDescription({ route: values.route, entries, citations, fingerprint: computeFingerprint(cwd, baseRef) });
  let pull;
  try {
    pull = io.github.json("repos/{owner}/{repo}/pulls", {
      method: "POST",
      body: { title, head: values.branch, base: values.base, body, draft: false },
    });
  } catch (error) {
    io.stderr(`Pushed ${values.branch}, but the pull request could not be opened: ${error.message}\nOpen it on GitHub with the title "${title}" and this description:\n\n${body}`);
    return EXIT.ERROR;
  }
  io.stdout(`Pushed ${values.branch} and opened pull request ${pull.html_url}\n`);
  return EXIT.OK;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  propose: () => import("./propose.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/commands/propose.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: See propose refuse on the build branch**

Run: `node scripts/catalog.mjs propose --branch catalog/try --dry-run`
Expected: exit code 1, and `propose saves only catalog/ files, and this branch already has commits
changing others:` followed by the toolkit's files, then `Start from origin/main, with only the
catalog changes.` The build branch changes the toolkit itself, so `propose` will not carry it into a
catalog pull request. Once this work is merged, maintainers run `propose` on a clone of `main`.

- [ ] **Step 6: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (285, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): add propose to save an accepted draft as a pull request"
git push
```

### Task 39: The reviewer notice

**Files:**
- Create: `scripts/catalog/notice.mjs`
- Create: `scripts/catalog/commands/notice.mjs`
- Modify: `scripts/catalog/commands/registry.mjs`
- Modify: `.github/workflows/catalog-check.yml`
- Test: `scripts/catalog/notice.test.mjs`
- Test: `scripts/catalog/catalog-check-workflow.test.mjs`

**Interfaces:**

Consumes `changesBetween` (Task 14), `loadCatalog`, `isPositive`, `classifyPath`, `resolveCommit`,
`fakeRunner` and `gitRepoWith` (Task 3), and `REQUIRED_CHECKS` (Tasks 13 and 25). Produces B51:
when a pull request adds or changes a `Preferred` or `Permitted` entry, one comment on it, marked
with a hidden HTML comment, gives the reviewer the instructions to reject the entry if they judge it
too thin to act on, and names each such entry.
Each run updates the same comment rather than adding another, reading every page of the pull
request's comments to find it. When the pull request no longer adds or changes a positive entry,
the comment says no notice applies; when it never did, nothing is posted. Validation never measures
length (U46). The `catalog-reviewer-notice` job runs it on every pull request with write access to
pull requests only, and is not a required check, because it has nothing to fail on.

```js
// scripts/catalog/notice.mjs
/** The hidden line that marks the reviewer notice comment. */
export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";
/** The comment's text once no notice applies. */
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a Preferred or Permitted entry.\n`;
/**
 * @param {{head: Catalog, changes: Change[]}} input
 * @returns {string|null} The notice, starting with NOTICE_MARKER, or null when no positive entry
 *   is added or changed.
 */
export function buildNotice(input) {}
/**
 * @param {GitHub} github
 * @param {number} pr
 * @returns {{id: number, body: string}|null} The first comment holding NOTICE_MARKER.
 */
export function findNoticeComment(github, pr) {}
/**
 * @param {GitHub} github
 * @param {number} pr
 * @param {string|null} notice
 * @returns {"posted"|"updated"|"unchanged"|"none"}
 */
export function publishNotice(github, pr, notice) {}

// scripts/catalog/commands/notice.mjs
export const summary = "Post or update the reviewer notice for positive entries on a pull request.";
/**
 * Options: --base <ref> (required); --pr <number> (required unless --print); --print.
 * @returns {Promise<number>} EXIT.OK; the notice never fails a pull request.
 */
export async function run(argv, io) {}
```

The notice reads, for a pull request adding the bulkhead:

```md
<!-- catalog-reviewer-notice -->
**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:

- Bulkhead (bulkhead), strength: Permitted

Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.
```

- [ ] **Step 1: Write the failing tests**

File: scripts/catalog/notice.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { buildNotice, NO_NOTICE, NOTICE_MARKER } from "./notice.mjs";
import { captureIo, catalogFrom, entryMarkdown, fakeRunner, gitRepoWith, minimalCatalogFiles, POSITIVE_SECTIONS, writeFiles } from "./test-support.mjs";

const NOTICE = [
  NOTICE_MARKER,
  "**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:",
  "",
  "- Bulkhead (bulkhead), strength: Permitted",
  "- Circuit breaker (circuit-breaker), strength: Preferred",
  "",
  "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
  "",
].join("\n");

const BULKHEAD = entryMarkdown(
  { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
  POSITIVE_SECTIONS,
);

/**
 * @param {Record<string, string|null>} files  Changes to the minimal catalog.
 * @returns {import("./types.mjs").Catalog}
 */
function headWith(files) {
  return catalogFrom({ ...minimalCatalogFiles(), ...files });
}

test("B51: a pull request that adds or changes a positive entry gets the reviewer instructions, naming each entry", () => {
  const notice = buildNotice({
    head: headWith({ "catalog/patterns/bulkhead.md": BULKHEAD }),
    changes: [
      { status: "A", path: "catalog/patterns/bulkhead.md", oldPath: null },
      { status: "M", path: "catalog/patterns/circuit-breaker.md", oldPath: null },
    ],
  });
  assert.equal(notice, NOTICE);
});

test("B51: no notice applies to negative entries, domains, the vocabulary or a deletion", () => {
  const head = headWith({
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Replaced by the service mesh's own breaker." },
    ),
  });
  const changes = [
    { status: "M", path: "catalog/patterns/circuit-breaker.md", oldPath: null },
    { status: "M", path: "catalog/technologies/legacy-esb.md", oldPath: null },
    { status: "M", path: "catalog/domains/integration.md", oldPath: null },
    { status: "M", path: "catalog/applicability-vocabulary.yml", oldPath: null },
    { status: "D", path: "catalog/patterns/bulkhead.md", oldPath: null },
  ];
  assert.equal(buildNotice({ head, changes }), null);
});

/**
 * A pull request's checkout: the base commit, and the working tree with the bulkhead added.
 * @returns {{root: string, base: string}}
 */
function pullRequestCheckout() {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/patterns/bulkhead.md": BULKHEAD });
  return { root: repo.root, base: repo.first };
}

/**
 * Runs notice for pull request 7 against a fake GitHub holding the given comments.
 * @param {string} cwd
 * @param {string} base
 * @param {object[][]} pages  The pull request's comments, page by page.
 * @returns {Promise<{code: number, stdout: string, calls: {args: string[], options: object}[]}>}
 */
async function notice(cwd, base, pages) {
  const responses = {
    "POST repos/{owner}/{repo}/issues/7/comments": { id: 99 },
    "PATCH repos/{owner}/{repo}/issues/comments/12": { id: 12 },
  };
  pages.forEach((comments, i) => {
    responses[`GET repos/{owner}/{repo}/issues/7/comments?per_page=100&page=${i + 1}`] = comments;
  });
  const { runner, calls } = fakeRunner(responses);
  const c = captureIo({ cwd, runner });
  const code = await main(["notice", "--base", base, "--pr", "7"], c.io);
  return { code, stdout: c.stdout(), calls };
}

/**
 * @param {{args: string[], options: object}[]} calls
 * @returns {{call: string, body: string}[]} Each write to GitHub, as "METHOD path" and the comment body.
 */
function writes(calls) {
  return calls.filter(({ args }) => args[2] !== "GET").map(({ args, options }) => ({ call: `${args[2]} ${args[3]}`, body: JSON.parse(options.input).body }));
}

test("B51: notice posts the instructions as a new comment when the pull request has none", async () => {
  const { root, base } = pullRequestCheckout();
  const { code, stdout, calls } = await notice(root, base, [[{ id: 3, body: "Looks good" }]]);
  assert.equal(code, EXIT.OK);
  assert.equal(stdout, "Posted the reviewer notice on pull request #7.\n");
  const posted = writes(calls);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].call, "POST repos/{owner}/{repo}/issues/7/comments");
  assert.match(posted[0].body, /- Bulkhead \(bulkhead\), strength: Permitted\n/);
});

test("B51: notice updates its own comment, found on any page, instead of adding another", async () => {
  const { root, base } = pullRequestCheckout();
  const firstPage = Array.from({ length: 100 }, (_, i) => ({ id: 1000 + i, body: `comment ${i}` }));
  const { stdout, calls } = await notice(root, base, [firstPage, [{ id: 12, body: `${NOTICE_MARKER}\nan older notice` }]]);
  assert.equal(stdout, "Updated the reviewer notice on pull request #7.\n");
  assert.deepEqual(writes(calls).map(({ call }) => call), ["PATCH repos/{owner}/{repo}/issues/comments/12"]);
});

test("B51: once no positive entry is added or changed, the comment says no notice applies; with no comment, nothing is posted", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  writeFiles(repo.root, { "catalog/technologies/legacy-esb.md": null });
  const withComment = await notice(repo.root, repo.first, [[{ id: 12, body: `${NOTICE_MARKER}\nan older notice` }]]);
  assert.deepEqual(writes(withComment.calls), [{ call: "PATCH repos/{owner}/{repo}/issues/comments/12", body: NO_NOTICE }]);

  const without = await notice(repo.root, repo.first, [[]]);
  assert.equal(without.stdout, "No reviewer notice applies to pull request #7; nothing was posted.\n");
  assert.deepEqual(writes(without.calls), []);
});

test("notice --print shows the notice and calls nothing", async () => {
  const { root, base } = pullRequestCheckout();
  const c = captureIo({ cwd: root });
  assert.equal(await main(["notice", "--base", base, "--print"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^<!-- catalog-reviewer-notice -->\n\*\*Reviewer instructions for positive entries\.\*\*/);
});
```

The workflow test is shown in full. It gains the reviewer-notice test and imports
`REQUIRED_CHECKS`; the second test's name changes, and the rest is unchanged.

File: scripts/catalog/catalog-check-workflow.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { REQUIRED_CHECKS } from "./required-checks.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => parse(readFileSync(`${ROOT}${path}`, "utf8"));

test("catalog-check runs on every pull request, including when its description is edited", () => {
  const workflow = read(".github/workflows/catalog-check.yml");
  assert.equal(workflow.name, "catalog-check");
  assert.deepEqual(workflow.on.pull_request.types, ["opened", "synchronize", "reopened", "edited"]);
  assert.equal(workflow.on.pull_request.paths, undefined, "a required check must run on every pull request");
});

test("catalog-check reads contents only, unless a job says otherwise", () => {
  assert.deepEqual(read(".github/workflows/catalog-check.yml").permissions, { contents: "read" });
});

test("each job's check name is its job id", () => {
  const { jobs } = read(".github/workflows/catalog-check.yml");
  for (const [id, job] of Object.entries(jobs)) assert.equal(job.name, id);
});

test("Q1: the validation job runs only the rules against the pull request's base, on Node.js 24, within five minutes", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  assert.equal(job["timeout-minutes"], 5);
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
  assert.equal(node.with["node-version"], 24);
  assert.ok(
    job.steps.some((s) =>
      (s.run ?? "").includes('node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}"'),
    ),
  );
});

test("Q5: the secret-scan job scans the pull request's commits with the pinned gitleaks", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-secret-scan"];
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  assert.ok(job.steps.some((s) => s.uses === "./.github/actions/install-gitleaks"));
  const scan = job.steps.find((s) => /gitleaks git/.test(s.run ?? ""));
  assert.match(scan.run, /--log-opts=.*base\.sha.*\.\..*head\.sha/);
  assert.match(scan.run, /--redact/);
});

test("the generated-text job checks the generated text on Node.js 24, separately from the validation rules", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-generated-text"];
  assert.equal(job["timeout-minutes"], 5);
  const node = job.steps.find((s) => String(s.uses).startsWith("actions/setup-node"));
  assert.equal(node.with["node-version"], 24);
  assert.ok(job.steps.some((s) => s.run === "node scripts/catalog.mjs build --check"));
  const validation = read(".github/workflows/catalog-check.yml").jobs["catalog-validation"];
  assert.ok(!validation.steps.some((s) => /\bbuild\b/.test(s.run ?? "")), "B7: validation passes on the rules alone");
});

test("B51: the reviewer-notice job posts the notice with write access to pull requests only, and is not a required check", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-reviewer-notice"];
  assert.deepEqual(job.permissions, { contents: "read", "pull-requests": "write" });
  assert.equal(job.env.GH_TOKEN, "${{ github.token }}");
  assert.equal(job.steps.find((s) => String(s.uses).startsWith("actions/checkout")).with["fetch-depth"], 0);
  assert.ok(
    job.steps.some(
      (s) => s.run === 'node scripts/catalog.mjs notice --base "${{ github.event.pull_request.base.sha }}" --pr "${{ github.event.pull_request.number }}"',
    ),
  );
  assert.ok(!REQUIRED_CHECKS.includes("catalog-reviewer-notice"));
  for (const [id, other] of Object.entries(read(".github/workflows/catalog-check.yml").jobs)) {
    if (id !== "catalog-reviewer-notice") assert.equal(other.permissions, undefined, `${id} keeps read-only contents`);
  }
});

test("the toolkit's own tests run on every pull request", () => {
  const job = read(".github/workflows/catalog-check.yml").jobs["catalog-toolkit-tests"];
  assert.ok(job.steps.some((s) => s.run === "npm test"));
});

test("gitleaks is installed at a pinned version and checked against its published checksums", () => {
  const action = read(".github/actions/install-gitleaks/action.yml");
  assert.match(action.inputs.version.default, /^\d+\.\d+\.\d+$/);
  const script = action.runs.steps.map((s) => s.run).join("\n");
  assert.match(script, /checksums\.txt/);
  assert.match(script, /sha256sum --check --strict/);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test scripts/catalog/notice.test.mjs scripts/catalog/catalog-check-workflow.test.mjs`
Expected: FAIL: `notice.test.mjs` with `Cannot find module` for `./notice.mjs`, and the
reviewer-notice workflow test; the other eight workflow tests pass.

- [ ] **Step 3: Write the notice**

File: scripts/catalog/notice.mjs

```js
// The reviewer notice (B51): when a pull request adds or changes a positive entry, one comment on
// the pull request tells the reviewer to reject the entry if they judge it too thin to act on.
// Validation never measures length; the notice puts the judgement with the reviewer (U46). The
// comment carries a marker, so each run updates the same comment instead of adding another.

import { classifyPath } from "./paths.mjs";
import { isPositive } from "./model.mjs";

/** The hidden line that marks the reviewer notice comment. */
export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";

/** What the comment says once no notice applies, for example after the entry became negative. */
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a Preferred or Permitted entry.\n`;

/**
 * Builds the reviewer notice for a pull request.
 * @param {{head: import("./types.mjs").Catalog, changes: import("./types.mjs").Change[]}} input
 *   head is the catalog at the pull request's head; changes are its changes from the base.
 * @returns {string|null} The comment's Markdown, starting with NOTICE_MARKER, listing each
 *   Preferred or Permitted entry the pull request adds or changes; or null when it adds or changes
 *   none.
 */
export function buildNotice({ head, changes }) {
  const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
  const positive = changes
    .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry")
    .map((change) => byPath.get(change.path))
    .filter((entry) => entry !== undefined && isPositive(entry.doc.frontmatter.strength));
  if (positive.length === 0) return null;
  const items = positive.map((entry) => `- ${entry.doc.frontmatter.title ?? entry.id} (${entry.id}), strength: ${entry.doc.frontmatter.strength}`);
  return [
    NOTICE_MARKER,
    "**Reviewer instructions for positive entries.** This pull request adds or changes a Preferred or Permitted entry:",
    "",
    ...items,
    "",
    "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
    "",
  ].join("\n");
}

/**
 * Finds the reviewer notice comment on a pull request, reading every page of its comments.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} pr  The pull request's number.
 * @returns {{id: number, body: string}|null} The first comment whose body holds NOTICE_MARKER.
 * @throws {import("./github.mjs").GitHubError} When the comments cannot be read.
 */
export function findNoticeComment(github, pr) {
  for (let page = 1; ; page += 1) {
    const comments = github.json(`repos/{owner}/{repo}/issues/${pr}/comments?per_page=100&page=${page}`) ?? [];
    const found = comments.find((comment) => String(comment.body ?? "").includes(NOTICE_MARKER));
    if (found) return { id: found.id, body: found.body };
    if (comments.length < 100) return null;
  }
}

/**
 * Posts the notice, updates the existing one, or does nothing, so the pull request has at most one.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} pr
 * @param {string|null} notice  From buildNotice.
 * @returns {"posted"|"updated"|"unchanged"|"none"} What was done: "none" when no notice applies and
 *   the pull request has none.
 * @throws {import("./github.mjs").GitHubError} When a call fails.
 */
export function publishNotice(github, pr, notice) {
  const existing = findNoticeComment(github, pr);
  if (notice === null && existing === null) return "none";
  const body = notice ?? NO_NOTICE;
  if (existing === null) {
    github.json(`repos/{owner}/{repo}/issues/${pr}/comments`, { method: "POST", body: { body } });
    return "posted";
  }
  if (existing.body === body) return "unchanged";
  github.json(`repos/{owner}/{repo}/issues/comments/${existing.id}`, { method: "PATCH", body: { body } });
  return "updated";
}
```

- [ ] **Step 4: Add the notice subcommand**

File: scripts/catalog/commands/notice.mjs

```js
// notice: posts or updates the reviewer notice on a pull request (B51). The catalog-reviewer-notice
// job runs it on every pull request; with --print it shows the notice and posts nothing.

import { changesBetween } from "../changes.mjs";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { resolveCommit } from "../git.mjs";
import { loadCatalog } from "../model.mjs";
import { buildNotice, publishNotice } from "../notice.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Post or update the reviewer notice for positive entries on a pull request.";

/** What each outcome of publishNotice prints. */
const OUTCOMES = Object.freeze({
  posted: (pr) => `Posted the reviewer notice on pull request #${pr}.`,
  updated: (pr) => `Updated the reviewer notice on pull request #${pr}.`,
  unchanged: (pr) => `The reviewer notice on pull request #${pr} is already up to date.`,
  none: (pr) => `No reviewer notice applies to pull request #${pr}; nothing was posted.`,
});

/**
 * Compares the working tree with the base and posts the notice the change calls for.
 * @param {string[]} argv  Options: --base <ref> (required), the pull request's base commit; --pr
 *   <number>, the pull request (required unless --print); --print, which writes the notice to
 *   standard output and posts nothing.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK; the notice never fails a pull request.
 * @throws {UsageError} When an option is missing or not allowed.
 * @throws {import("../github.mjs").GitHubError} When GitHub cannot be read or written.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    base: { type: "string" },
    pr: { type: "string" },
    print: { type: "boolean", default: false },
  });
  if (values.base === undefined) throw new UsageError("--base <ref> is required: the pull request's base commit");
  if (!values.print && !/^[1-9]\d*$/.test(values.pr ?? "")) throw new UsageError("--pr <number> is required unless --print is given");
  let base;
  try {
    base = resolveCommit(values.base, io.cwd);
  } catch {
    throw new UsageError(`--base ${values.base} is not a commit in this repository`);
  }
  const notice = buildNotice({ head: loadCatalog(workingTreeSource(io.cwd)), changes: changesBetween(base, null, io.cwd) });
  if (values.print) {
    io.stdout(notice ?? "No reviewer notice applies.\n");
    return EXIT.OK;
  }
  const outcome = publishNotice(io.github, Number(values.pr), notice);
  io.stdout(`${OUTCOMES[outcome](values.pr)}\n`);
  return EXIT.OK;
}
```

File: scripts/catalog/commands/registry.mjs

```js
// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  notice: () => import("./notice.mjs"),
  propose: () => import("./propose.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  validate: () => import("./validate.mjs"),
};
```

- [ ] **Step 5: Add the reviewer-notice job**

The new job sits before `catalog-toolkit-tests`, and the header comment gains its last sentence.
The pull request's number and base commit are GitHub's own values, not text a person wrote, so they
are safe to put in the command line.

File: .github/workflows/catalog-check.yml

```yaml
# The catalog's pull request check (C13). catalog-validation, catalog-secret-scan and
# catalog-generated-text are required checks; with code-owner review a pull request cannot merge
# without them (B26). They run on every pull request, with no path filter, because a required
# check that does not run blocks the merge. catalog-reviewer-notice is not required: it posts the
# reviewer instructions for positive entries (B51) and has nothing to fail on.

name: catalog-check

on:
  pull_request:
    types: [opened, synchronize, reopened, edited]

permissions:
  contents: read

jobs:
  catalog-validation:
    name: catalog-validation
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Validate the catalog against the pull request's base
        run: node scripts/catalog.mjs validate --only rules --format github --base "${{ github.event.pull_request.base.sha }}"

  catalog-secret-scan:
    name: catalog-secret-scan
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: ./.github/actions/install-gitleaks
      - name: Scan the pull request's commits for secrets
        run: gitleaks git --redact --no-banner --log-opts="${{ github.event.pull_request.base.sha }}..${{ github.event.pull_request.head.sha }}" .

  catalog-generated-text:
    name: catalog-generated-text
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Check the generated text is in step with the catalog
        run: node scripts/catalog.mjs build --check

  catalog-reviewer-notice:
    name: catalog-reviewer-notice
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      pull-requests: write
    env:
      GH_REPO: ${{ github.repository }}
      GH_TOKEN: ${{ github.token }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - name: Post or update the reviewer notice for positive entries
        run: node scripts/catalog.mjs notice --base "${{ github.event.pull_request.base.sha }}" --pr "${{ github.event.pull_request.number }}"

  catalog-toolkit-tests:
    name: catalog-toolkit-tests
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm test
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `node --test scripts/catalog/notice.test.mjs scripts/catalog/catalog-check-workflow.test.mjs`
Expected: PASS, 15 tests.

Run: `node scripts/catalog.mjs notice --base origin/main --print`
Expected: while the build pull request is open, the notice above with
`- Circuit breaker (circuit-breaker), strength: Preferred` as its only item, because the build
branch adds that seed entry. Once `main` holds it, `No reviewer notice applies.`

- [ ] **Step 7: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (292, of which the five real-model tests are skipped), and the ontology
check passes.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(catalog): post the reviewer notice for positive entries"
git push
```

### Task 40: The catalog-author skill

**Files:**
- Create: `.claude/skills/catalog-author/SKILL.md`
- Create: `.agents/skills/catalog-author/SKILL.md`
- Create: `.kiro/skills/catalog-author/SKILL.md`
- Test: `scripts/catalog/skills.test.mjs`

**Interfaces:**

Consumes the `similar` (Task 36), `new` (Task 19), `check-urls` (Task 35), `validate` (Tasks 6 and
14) and `propose` (Task 38) subcommands. Produces C11, the authoring skill (ADR 0006): an agent's
instructions whose fixed steps go through the toolkit, so every judgement stays with the maintainer
and every check is the same code CI runs. It structures a broad description into every required
section and proposes the kind, asking for the strength, the `GuidanceDomain` and any other required
item it cannot infer (B28). For a positive entry it proposes agent considerations for the
maintainer to confirm or change (B28). It cites each reference it drew on, and every cited address
has passed `check-urls` (B29). It refers to entries the catalog holds by id and lists the rest as
candidate future entries, and records an alternative to a negative entry (B30). It saves only on
acceptance, through `propose`, and an abandoned draft pushes nothing (B31). The same file sits in
the three skill folders this repository keeps, as the feature skills do.

```js
// No code interface. The skill is Markdown with name and description frontmatter.
// scripts/catalog/skills.test.mjs checks the three copies agree and carry the required steps.
```

- [ ] **Step 1: Write the failing test**

File: scripts/catalog/skills.test.mjs

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDocument } from "./markdown.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The folders every agent skill is kept in, one copy in each (C11, C12). */
const FOLDERS = [".claude/skills", ".agents/skills", ".kiro/skills"];

/**
 * @param {string} name  The skill's folder name.
 * @returns {string[]} The text of each copy of its SKILL.md, in FOLDERS order.
 */
function copies(name) {
  return FOLDERS.map((folder) => readFileSync(`${ROOT}${folder}/${name}/SKILL.md`, "utf8"));
}

test("C11: the catalog-author skill is the same in all three skill folders", () => {
  const [first, ...others] = copies("catalog-author");
  for (const other of others) assert.equal(other, first);
});

test("C11: the catalog-author skill names itself and says when to use it", () => {
  const { frontmatter, error } = parseDocument(copies("catalog-author")[0]);
  assert.equal(error, null);
  assert.equal(frontmatter.name, "catalog-author");
  assert.match(frontmatter.description, /^Use when /);
});

test("B28: the skill structures the description and asks for the strength and the GuidanceDomain rather than inventing them", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /Never invent the strength or the `GuidanceDomain`/);
  assert.match(text, /node scripts\/catalog\.mjs new --kind/);
  assert.match(text, /propose "Agent considerations"/);
  assert.match(text, /confirm or change/);
});

test("B29: the skill cites what it drew on and checks every address with check-urls", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /`SourceCitation` with `title` and `url`/);
  assert.match(text, /node scripts\/catalog\.mjs check-urls --entry/);
});

test("B30: the skill finds what the catalog holds with similar, links it by id and lists the rest as candidate future entries", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs similar --text/);
  assert.match(text, /candidate future entries/);
  assert.match(text, /alternative to an existing `Discouraged` or `Prohibited` entry/);
});

test("B31: the skill proposes only on acceptance, through propose, and never pushes an abandoned draft", () => {
  const text = copies("catalog-author")[0];
  assert.match(text, /node scripts\/catalog\.mjs propose --branch catalog\/add-<id> --route StructuredAuthoring/);
  assert.match(text, /When they abandon the draft, push nothing\./);
  assert.match(text, /Never push anything for an abandoned draft\./);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test scripts/catalog/skills.test.mjs`
Expected: FAIL, 6 tests, each with `ENOENT` for `.claude/skills/catalog-author/SKILL.md`.

- [ ] **Step 3: Write the skill**

Write the same text to all three files. Only the first is shown.

File: .claude/skills/catalog-author/SKILL.md

```md
---
name: catalog-author
description: Use when a catalog maintainer describes a pattern or technology in their own words and wants it turned into a catalog entry, structured into the required sections, with cited sources, and proposed as a pull request.
---

# Author a catalog entry

You turn a maintainer's description into a `DraftEntry` for the architecture catalog. This is the `StructuredAuthoring` route. The maintainer is in charge: you structure, relate and cite; they decide. Nothing is saved until they accept the draft.

Run every command from the root of the catalog's clone, with Node.js 24 and `npm ci` run once. The commands use the maintainer's own `gh` sign-in and Git credentials. Without Node.js, every command but `propose` also runs through Docker Compose, as `GH_TOKEN=$(gh auth token) docker compose run --rm catalog <subcommand>`. Run `propose` with Node.js, because it commits and pushes with the maintainer's own Git credentials.

## Rules

- Never invent the strength or the `GuidanceDomain`, or any other required item you cannot infer from the description. Ask for it.
- Never cite an address that `check-urls` has not confirmed responds in this session.
- Never put a credential, token, password or internal host name in a draft, a command line or a pull request.
- Never commit, push or open a pull request until the maintainer accepts the draft. If they abandon it, never push anything.
- Never change another entry's file to record a relationship. A newer entry records that it is an alternative to an older one.

## Steps

1. Take the maintainer's description in their own words. Ask a question only when a later step needs the answer.
2. Run `node scripts/catalog.mjs similar --text "<the description>"`. It lists the entries closest to the description, with their ids, kinds and strengths, from the latest published index. Also list `catalog/patterns/` and `catalog/technologies/`, because entries merged since that index was published are not in it. If an entry already describes the same thing, name it and ask whether the maintainer means to change that entry instead. To change an entry, edit its file and keep its id; do not run `new`.
3. Propose the kind: `ArchitecturePattern` for a way of building something, `TechnologyChoice` for a product, service, tool or library. Propose an id of lowercase letters, digits and hyphens, such as `retry-with-backoff`, and a title. Ask the maintainer to confirm them.
4. Ask for the strength: `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. Ask for the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Ask for any other required item you cannot infer. A technology's category is optional: propose one of `SaasApplication`, `TechnicalTooling`, `PlatformService` or `SoftwareComponent` only when the description makes it clear.
5. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`. It creates the entry file from the template, with guidance under every section saying which entries need it.
6. Structure the description into the file. Fill in the frontmatter: strength, domains, and applicability tags only from `catalog/applicability-vocabulary.yml`. For a `Preferred` or `Permitted` entry, write "Description" and propose "Agent considerations": one bullet for each element an agentic tool working on a developer's behalf should consider, drawn from the description and the references you used. Ask the maintainer to confirm or change each bullet. For a `Discouraged` or `Prohibited` entry, write "Reason". Fill in an optional section only where the description or a cited reference supports it. Delete every line starting with "> Guidance:", every section left empty, and every frontmatter key still holding a placeholder in angle brackets.
7. Relate the draft to what the catalog holds. For each pattern, technology or alternative the description mentions:
   - if the catalog holds it, link to it by its file under "Included technology choices", "Related patterns" or "Alternative to", such as `- [Event streaming](../technologies/event-streaming.md)`;
   - if it does not, name it only as a cited external reference, and keep it on a list of candidate future entries for the maintainer.
   Where the description is an alternative to an existing `Discouraged` or `Prohibited` entry, list that entry under "Alternative to" in the draft.
8. Cite what you drew on. Add a `SourceCitation` with `title` and `url` under `sources` for each well-known pattern, technology or published pattern catalog the draft draws on. Run `node scripts/catalog.mjs check-urls --entry <the entry file>`. Replace or drop each address that failed, and run it again until every address responds.
9. Run `node scripts/catalog.mjs validate`. Fix each finding, asking the maintainer whenever the fix needs a decision.
10. Show the maintainer the draft in full, the citations, and the candidate future entries. Ask them to accept it, change it, or abandon it.
11. When they accept it, run `node scripts/catalog.mjs propose --branch catalog/add-<id> --route StructuredAuthoring` (for a change, `catalog/change-<id>`). It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, listing the citations for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.
12. When they abandon the draft, push nothing. If `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first. Then run `git status`: delete each new file under `catalog/` the draft added, and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
```

Then copy it to the other two folders:

```
mkdir -p .agents/skills/catalog-author .kiro/skills/catalog-author
cp .claude/skills/catalog-author/SKILL.md .agents/skills/catalog-author/SKILL.md
cp .claude/skills/catalog-author/SKILL.md .kiro/skills/catalog-author/SKILL.md
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test scripts/catalog/skills.test.mjs`
Expected: PASS, 6 tests.

- [ ] **Step 5: Run the full suite and the ontology check**

Run: `npm test && node scripts/check-ontology-terms.mjs`
Expected: every test passes (298, of which the five real-model tests are skipped), and the ontology
check passes, including the three new skill files.

Run: `CATALOG_MODEL_DIR=.cache/model CATALOG_INDEX=dist/semantic-index.json npm test`
Expected: every test passes, none skipped.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the catalog-author skill"
git push
```

## End of increment 5

When Task 40 is pushed and CI is green on the branch:

1. Check that the build pull request from `feature/shared-architecture-catalog/dev-build` is still
   open as a draft. The new `catalog-reviewer-notice` job runs on it and posts the notice for the
   circuit breaker. It is not a required check, so there is no owner action in this increment.
2. Post the increment handoff on issue #1 with
   `node scripts/feature.mjs handoff --feature 1 --body-file <file>`, saying: increment 5 is done
   (B28, B29, B30, B31, B51); once this work is merged, a maintainer asks their agentic tool to add
   a catalog entry from a description in their own words, and the `catalog-author` skill drafts it,
   checks its citations, shows it, and on acceptance opens the pull request with
   `node scripts/catalog.mjs propose`; every catalog pull request gets the reviewer notice when it
   adds or changes a positive entry; Q9 is for the maintainers to judge in the user phase's
   acceptance walkthroughs; and the next increment is
   [06 — Repository import](06-repository-import.md).
3. Stop. Pencils down.
