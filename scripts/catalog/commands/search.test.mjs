import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "../cli.mjs";
import { formatResults } from "../search.mjs";
import { captureIo, fakeIndex, fakeRunner, tempDir, TEST_REVISION } from "../test-support.mjs";

const LINK = `https://github.com/example-org/architecture-catalog/blob/${TEST_REVISION}/catalog`;
const NO_MATCH = "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";

/**
 * Publishes the fake index as the latest release and runs a search against it.
 * @param {string[]} argv  Arguments after "search".
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function search(argv) {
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
  const code = await main(["search", ...argv], c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

test("B15: each result says what it is, its strength in words, whom to ask and where it is, at the revision searched", async () => {
  const { code, stdout } = await search(["stop calls to a failing dependency"]);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      'Catalog revision 0123456 (index-0123456), searched for: "stop calls to a failing dependency"',
      "",
      "1. Circuit breaker — ArchitecturePattern, strength: Preferred",
      "   id: circuit-breaker",
      "   Stops calls to a failing dependency so that its failure does not spread to the caller.",
      "   Who to ask: Integration — no authority assigned yet; ask the catalog: Raise an issue in the catalog repository",
      `   ${LINK}/patterns/circuit-breaker.md`,
      "",
    ].join("\n"),
  );
});

test("B42: a domain is shown as a domain, with its authority and contact route", async () => {
  const { stdout } = await search(["who decides on identity providers"]);
  assert.equal(
    stdout,
    [
      'Catalog revision 0123456 (index-0123456), searched for: "who decides on identity providers"',
      "",
      "1. Domain: Identity and access",
      "   Identity providers, single sign-on and authorisation.",
      "   Authority: Identity design authority, through #identity-design-authority on Slack",
      `   ${LINK}/domains/identity-and-access.md`,
      "",
      NO_MATCH,
      "Closest guidance domains to ask:",
      "  - Identity and access: Identity design authority, through #identity-design-authority on Slack",
      "  - Integration: no authority assigned yet; ask the catalog: Raise an issue in the catalog repository",
      "",
    ].join("\n"),
  );
});

test("B17, B41: no match is stated plainly, with the revision searched and the closest domains to ask", async () => {
  const { code, stdout } = await search(["can I use a low-code workflow SaaS for our crew rostering approvals"]);
  assert.equal(code, EXIT.OK);
  assert.equal(
    stdout,
    [
      'Catalog revision 0123456 (index-0123456), searched for: "can I use a low-code workflow SaaS for our crew rostering approvals"',
      "",
      NO_MATCH,
      "Closest guidance domains to ask:",
      "  - Integration: no authority assigned yet; ask the catalog: Raise an issue in the catalog repository",
      "  - Identity and access: Identity design authority, through #identity-design-authority on Slack",
      "",
    ].join("\n"),
  );
});

test("B16: when the index cannot be fetched, the search says why and shows no results", async () => {
  const c = captureIo({ env: { CATALOG_CACHE_DIR: tempDir() } });
  assert.equal(await main(["search", "stop calls to a failing dependency"], c.io), EXIT.ERROR);
  assert.equal(c.stdout(), "");
  assert.match(c.stderr(), /^Could not fetch the latest catalog index: could not find the latest index release: .*no GitHub in tests\nNo results are shown\.\n$/);
  assert.doesNotMatch(c.stderr(), /matched/);
});

test("a local index file can be searched, and the output says so", async () => {
  const root = tempDir();
  writeFileSync(join(root, "index.json"), JSON.stringify(await fakeIndex()));
  const c = captureIo({ cwd: root });
  assert.equal(await main(["search", "--index", "index.json", "--limit", "1", "replaced by event streaming"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Catalog revision 0123456 \(local index file index\.json\), searched for: "replaced by event streaming"\n\n1\. Legacy ESB — TechnologyChoice, strength: Prohibited\n/);
});

test("B38: an entry's recorded alternatives are named with their strength", () => {
  const record = {
    type: "entry",
    id: "legacy-esb",
    title: "Legacy ESB",
    kind: "TechnologyChoice",
    strength: "Prohibited",
    summary: "Out of vendor support.",
    domains: [{ id: "integration", name: "Integration", authority: "Integration design authority", contactRoute: null }],
    alternatives: [{ id: "event-streaming", strength: "Preferred" }],
    link: "https://example.test/legacy-esb.md",
  };
  const text = formatResults({
    index: { catalogRevision: TEST_REVISION, catalog: { contactRoute: "Ask the catalog" } },
    source: { tag: "index-0123456" },
    query: "esb",
    ranking: { results: [{ record, score: 0.9 }], closestDomains: [] },
  });
  assert.match(text, /^ {3}Who to ask: Integration — Integration design authority$/m);
  assert.match(text, /^ {3}Recorded alternatives: event-streaming \(Preferred\)$/m);
});

test("Q7: the output is plain text with no colour codes", async () => {
  const { stdout } = await search(["stop calls to a failing dependency"]);
  assert.doesNotMatch(stdout, /\x1b\[/);
});

test("a search needs a query and a sensible limit", async () => {
  for (const argv of [["search"], ["search", "x", "--limit", "0"], ["search", "x", "--model-dir", "m"]]) {
    const c = captureIo();
    assert.equal(await main(argv, c.io), EXIT.ERROR);
  }
});
