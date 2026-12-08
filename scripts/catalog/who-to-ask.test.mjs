import { test } from "node:test";
import assert from "node:assert/strict";
import { renderWhoToAsk } from "./generate.mjs";
import { parseDocument, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
import { entryMap } from "./model.mjs";
import { catalogFrom, domainMarkdown, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const PAYMENTS = domainMarkdown({
  id: "payments",
  name: "Payments",
  description: "Taking and refunding payments.",
  authority: "Payments design authority",
  contactRoute: "#payments-design-authority on Slack",
});

/**
 * Loads the minimal catalog with the circuit breaker in the given domains.
 * @param {string[]} domains
 * @returns {{catalog: import("./types.mjs").Catalog, entry: import("./types.mjs").EntryFile}}
 */
function circuitBreakerIn(domains) {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/domains/payments.md": PAYMENTS,
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains },
      POSITIVE_SECTIONS,
    ),
  });
  return { catalog, entry: entryMap(catalog).get("circuit-breaker") };
}

test("B39: an entry shows its domain, the domain's authority and the contact route", () => {
  const { catalog, entry } = circuitBreakerIn(["payments"]);
  assert.equal(
    renderWhoToAsk(entry, catalog),
    "**Who to ask**\n\n- Payments: Payments design authority, through #payments-design-authority on Slack",
  );
});

test("B46: where the domain has no authority, the entry says so and gives the catalog's own contact route", () => {
  const { catalog, entry } = circuitBreakerIn(["integration"]);
  assert.equal(
    renderWhoToAsk(entry, catalog),
    "**Who to ask**\n\n- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the catalog repository",
  );
});

test("each domain the entry names has its own line, in the entry's order, and an unknown id is named as such", () => {
  const { catalog, entry } = circuitBreakerIn(["integration", "payments", "unknown-domain"]);
  assert.deepEqual(renderWhoToAsk(entry, catalog).split("\n").slice(2), [
    "- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the catalog repository",
    "- Payments: Payments design authority, through #payments-design-authority on Slack",
    "- unknown-domain: not a guidance domain in this catalog",
  ]);
});

test("a generated block is read between its markers, and is empty or missing when it is", () => {
  const empty = entryMarkdown({ id: "x" }, { Description: "Text." });
  assert.equal(readGeneratedBlock(empty, "who-to-ask"), "");
  assert.equal(readGeneratedBlock("---\nid: x\n---\n\n## Description\n", "who-to-ask"), null);
  const filled = replaceGeneratedBlock(empty, "who-to-ask", "**Who to ask**\n\n- One line");
  assert.equal(readGeneratedBlock(filled, "who-to-ask"), "**Who to ask**\n\n- One line");
});

test("Q7: replacing a block changes only the lines between its markers, keeps them apart from the text, and is stable", () => {
  const before = entryMarkdown(
    { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
    POSITIVE_SECTIONS,
  );
  const after = replaceGeneratedBlock(before, "who-to-ask", "**Who to ask**\n\n- Integration: someone");
  assert.equal(
    after,
    before.replace(
      "<!-- catalog:generated:who-to-ask:start -->\n<!-- catalog:generated:who-to-ask:end -->",
      "<!-- catalog:generated:who-to-ask:start -->\n\n**Who to ask**\n\n- Integration: someone\n\n<!-- catalog:generated:who-to-ask:end -->",
    ),
  );
  assert.equal(replaceGeneratedBlock(after, "who-to-ask", "**Who to ask**\n\n- Integration: someone"), after);
  assert.deepEqual(parseDocument(after).frontmatter, parseDocument(before).frontmatter);
  assert.deepEqual(parseDocument(after).sections, parseDocument(before).sections);
  assert.equal(replaceGeneratedBlock(after, "who-to-ask", ""), before);
});

test("a file with no block gets one right after its frontmatter", () => {
  const before = "---\nid: x\n---\n\n## Description\n\nText.\n";
  assert.equal(
    replaceGeneratedBlock(before, "who-to-ask", "**Who to ask**"),
    "---\nid: x\n---\n\n<!-- catalog:generated:who-to-ask:start -->\n\n**Who to ask**\n\n<!-- catalog:generated:who-to-ask:end -->\n\n## Description\n\nText.\n",
  );
});

test("a block whose markers are missing, repeated or out of order is refused, naming the markers", () => {
  const start = "<!-- catalog:generated:who-to-ask:start -->";
  const end = "<!-- catalog:generated:who-to-ask:end -->";
  for (const text of [`${start}\n\n## Description\n`, `${end}\n${start}\n`, `${start}\n${end}\n${start}\n${end}\n`]) {
    assert.throws(() => replaceGeneratedBlock(text, "who-to-ask", "x"), /who-to-ask block needs one start marker line/);
    assert.throws(() => readGeneratedBlock(text, "who-to-ask"), /who-to-ask block needs one start marker line/);
  }
});
