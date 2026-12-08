import { test } from "node:test";
import assert from "node:assert/strict";
import { findSection, parseDocument, parseLink, parseSections, sectionText, serializeDocument } from "./markdown.mjs";

const ENTRY = `---
id: circuit-breaker
kind: ArchitecturePattern
title: Circuit breaker
strength: Preferred
domains:
  - integration
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

Stops calls to a failing dependency.
More text.

## Agent considerations

- Wrap each outbound call in a breaker.
* Expose the breaker's state as a metric.
  continuation line, not an item

## Related patterns

- [Retry with backoff](../patterns/retry-with-backoff.md)
`;

test("frontmatter is parsed into an object", () => {
  const doc = parseDocument(ENTRY);
  assert.equal(doc.error, null);
  assert.deepEqual(doc.frontmatter, {
    id: "circuit-breaker",
    kind: "ArchitecturePattern",
    title: "Circuit breaker",
    strength: "Preferred",
    domains: ["integration"],
  });
});

test("dates in frontmatter stay as text", () => {
  const doc = parseDocument("---\nlastConfirmed: 2026-11-30\n---\n");
  assert.equal(doc.frontmatter.lastConfirmed, "2026-11-30");
});

test("sections are split on level-2 headings, with text and top-level bullet items", () => {
  const doc = parseDocument(ENTRY);
  assert.deepEqual(doc.sections.map((s) => s.heading), ["Description", "Agent considerations", "Related patterns"]);
  assert.equal(sectionText(doc, "Description"), "Stops calls to a failing dependency.\nMore text.");
  assert.deepEqual(findSection(doc, "Agent considerations").items, [
    "Wrap each outbound call in a breaker.",
    "Expose the breaker's state as a metric.",
  ]);
  assert.equal(findSection(doc, "Problem"), null);
  assert.equal(sectionText(doc, "Problem"), "");
});

test("Windows line endings are read the same way", () => {
  const doc = parseDocument(ENTRY.replace(/\n/g, "\r\n"));
  assert.equal(doc.error, null);
  assert.equal(doc.frontmatter.title, "Circuit breaker");
  assert.equal(sectionText(doc, "Description"), "Stops calls to a failing dependency.\nMore text.");
});

test("a document without frontmatter has empty frontmatter and no error", () => {
  const doc = parseDocument("## Reason\n\nToo old.\n");
  assert.equal(doc.error, null);
  assert.deepEqual(doc.frontmatter, {});
  assert.equal(sectionText(doc, "Reason"), "Too old.");
});

test("empty frontmatter is allowed", () => {
  const doc = parseDocument("---\n---\nBody\n");
  assert.equal(doc.error, null);
  assert.deepEqual(doc.frontmatter, {});
});

test("unclosed frontmatter is reported, not thrown", () => {
  const doc = parseDocument("---\nid: x\n");
  assert.match(doc.error, /no closing --- line/);
});

test("invalid YAML is reported, not thrown", () => {
  const doc = parseDocument("---\nid: [unclosed\n---\n");
  assert.match(doc.error, /not valid YAML/);
});

test("frontmatter that is a list is reported", () => {
  const doc = parseDocument("---\n- a\n- b\n---\n");
  assert.match(doc.error, /not a set of key: value lines/);
});

test("headings inside a code fence do not start a section", () => {
  const sections = parseSections("## Solution\n\n```md\n## Not a heading\n```\n\nAfter.\n");
  assert.equal(sections.length, 1);
  assert.match(sections[0].text, /## Not a heading/);
  assert.match(sections[0].text, /After\./);
});

test("parseLink reads a Markdown link at the start of an item", () => {
  assert.deepEqual(parseLink("[Legacy ESB](../technologies/legacy-esb.md) — replaced"), {
    text: "Legacy ESB",
    target: "../technologies/legacy-esb.md",
  });
  assert.equal(parseLink("legacy-esb"), null);
});

test("serializeDocument round-trips through parseDocument", () => {
  const text = serializeDocument({ id: "x", domains: ["a"] }, "\n## Reason\n\nOld.\n");
  const doc = parseDocument(text);
  assert.deepEqual(doc.frontmatter, { id: "x", domains: ["a"] });
  assert.equal(sectionText(doc, "Reason"), "Old.");
  assert.ok(text.startsWith("---\nid: x\n"));
});
