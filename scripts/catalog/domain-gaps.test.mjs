import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { entryCounts, GAPS_HEADING, renderDomainDirectory } from "./generate.mjs";
import { captureIo, catalogFrom, domainMarkdown, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PAYMENTS = domainMarkdown({
  id: "payments",
  name: "Payments",
  description: "Taking and refunding payments.",
  authority: "Payments design authority",
  contactRoute: "#payments-design-authority on Slack",
});

/**
 * @returns {Record<string, string>} The minimal catalog, whose integration domain has no authority
 *   and two entries, with payments, which has one, a data domain with none and no entries, and a
 *   bulkhead pattern in both integration and payments.
 */
function files() {
  return {
    ...minimalCatalogFiles(),
    "catalog/domains/payments.md": PAYMENTS,
    "catalog/domains/data.md": domainMarkdown({ id: "data", name: "Data", description: "Stores, streams and reports." }),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration", "payments", "integration"] },
      POSITIVE_SECTIONS,
    ),
  };
}

/**
 * @param {string} text  The directory.
 * @returns {string[]} The lines of its section on domains with no authority, up to the blank line
 *   before the catalog's contact route.
 */
function gapSection(text) {
  const lines = text.split("\n");
  const start = lines.indexOf(GAPS_HEADING);
  assert.ok(start > 0, "the directory has the section");
  return lines.slice(start, lines.findIndex((line, i) => i > start && line.startsWith("Where a domain has no authority")) - 1);
}

test("B47: the directory shows which domains have no authority and how many entries each holds, most entries first", () => {
  assert.deepEqual(gapSection(renderDomainDirectory(catalogFrom(files()))), [
    "## Domains with no authority yet",
    "",
    "2 of 3 domains have no authority yet. Each is listed with how many entries belong to it.",
    "",
    "- [Integration](integration.md): 3 entries",
    "- [Data](data.md): 0 entries",
  ]);
});

test("B47: entries of both kinds are counted, once each, however often an entry names the domain", () => {
  const counts = entryCounts(catalogFrom(files()));
  assert.deepEqual(Object.fromEntries(counts), { integration: 3, payments: 1 });
});

test("B47: when every domain has an authority, the directory says so", () => {
  const catalog = catalogFrom({ ...minimalCatalogFiles(), "catalog/domains/integration.md": PAYMENTS.replaceAll("payments", "integration") });
  assert.deepEqual(gapSection(renderDomainDirectory(catalog)), [GAPS_HEADING, "", "Every domain has an authority."]);
});

test("B47: one domain with no authority is counted in the singular, and the catalog's contact route still ends the file", () => {
  const text = renderDomainDirectory(catalogFrom(minimalCatalogFiles()));
  assert.deepEqual(gapSection(text).slice(2), ["1 of 1 domain has no authority yet. Each is listed with how many entries belong to it.", "", "- [Integration](integration.md): 2 entries"]);
  assert.ok(text.endsWith("\nWhere a domain has no authority assigned yet, ask the catalog first: Raise an issue in the catalog repository.\n"));
});

test("B47: build writes the section into the directory, and build --check fails until it is there", async () => {
  const root = tempDir();
  writeFiles(root, files());
  const check = captureIo({ cwd: root });
  assert.equal(await main(["build", "--check"], check.io), EXIT.FAILED);
  assert.equal(await main(["build"], captureIo({ cwd: root }).io), EXIT.OK);
  assert.match(readFileSync(join(root, "catalog/domains/README.md"), "utf8"), /\n## Domains with no authority yet\n\n2 of 3 domains have no authority yet\./);
  assert.equal(await main(["build", "--check"], captureIo({ cwd: root }).io), EXIT.OK);
});
