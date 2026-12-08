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
