// Reads the text of an ExtractRecord file (ADR 0015). import-record writes every record in one
// fixed layout, a line per fact and per review, and a catalog may hold a hundred records of a
// thousand facts each (Q5), which a general YAML parser reads too slowly. So a record in that
// layout is read line by line here, and any other text, such as a record edited by hand, falls
// back to the YAML parser and gives exactly what it would give.

import { parse as parseYaml } from "yaml";

/** A JSON string, as the record's writer quotes every value. */
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;

/** A top-level line holding one quoted value. */
const VALUE_LINE = new RegExp(String.raw`^([A-Za-z]+): (${STRING})$`);

/** A nested line, two spaces in, holding one quoted value. */
const NESTED_LINE = new RegExp(String.raw`^  ([A-Za-z]+): (${STRING})$`);

/** A fact line. */
const FACT_LINE = new RegExp(String.raw`^  - \{id: (${STRING}), topic: (${STRING})(?:, superseded: \{cause: (${STRING}), replacedBy: \[((?:${STRING}(?:, ${STRING})*)?)\]\})?\}$`);

/** A review line; a review may leave out its reason, its reviewer and its date (B7, B23). */
const REVIEW_LINE = new RegExp(String.raw`^  - \{fact: (${STRING})(?:, reason: (${STRING}))?(?:, reviewer: (${STRING}))?(?:, date: (${STRING}))?\}$`);

/**
 * Reads a record in import-record's own layout.
 * @param {string} text
 * @returns {Record<string, any>|null} The record's content, or null when any line is not in that
 *   layout.
 */
function readLayout(text) {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  let at = 0;
  while (at < lines.length && lines[at].startsWith("#")) at += 1;
  const record = {};
  const version = /^schemaVersion: (0|[1-9][0-9]*)$/.exec(lines[at] ?? "");
  if (version === null) return null;
  record.schemaVersion = Number(version[1]);
  at += 1;
  /** @returns {Record<string, string>|null} The two nested values under a section line. */
  const pinned = () => {
    const out = {};
    for (const name of ["repository", "commit"]) {
      const match = NESTED_LINE.exec(lines[at] ?? "");
      if (match === null || match[1] !== name) return null;
      out[name] = JSON.parse(match[2]);
      at += 1;
    }
    return out;
  };
  for (const name of ["repository", "revision"]) {
    const match = VALUE_LINE.exec(lines[at] ?? "");
    if (match === null || match[1] !== name) return null;
    record[name] = JSON.parse(match[2]);
    at += 1;
  }
  if (lines[at] !== "source:") return null;
  at += 1;
  record.source = pinned();
  if (record.source === null) return null;
  const exported = VALUE_LINE.exec(lines[at] ?? "");
  if (exported === null || exported[1] !== "exportedOn") return null;
  record.exportedOn = JSON.parse(exported[2]);
  at += 1;
  if (lines[at] === "division:") {
    at += 1;
    record.division = pinned();
    if (record.division === null) return null;
  }
  record.facts = [];
  if (lines[at] === "facts: []") at += 1;
  else if (lines[at] === "facts:") {
    at += 1;
    for (let match = FACT_LINE.exec(lines[at] ?? ""); match !== null; match = FACT_LINE.exec(lines[at] ?? "")) {
      const fact = { id: JSON.parse(match[1]), topic: JSON.parse(match[2]) };
      if (match[3] !== undefined) fact.superseded = { cause: JSON.parse(match[3]), replacedBy: JSON.parse(`[${match[4] ?? ""}]`) };
      record.facts.push(fact);
      at += 1;
    }
    if (record.facts.length === 0) return null;
  } else return null;
  record.reviews = [];
  if (lines[at] === "reviews: []") at += 1;
  else if (lines[at] === "reviews:") {
    at += 1;
    for (let match = REVIEW_LINE.exec(lines[at] ?? ""); match !== null; match = REVIEW_LINE.exec(lines[at] ?? "")) {
      const review = { fact: JSON.parse(match[1]) };
      ["reason", "reviewer", "date"].forEach((field, i) => {
        if (match[i + 2] !== undefined) review[field] = JSON.parse(match[i + 2]);
      });
      record.reviews.push(review);
      at += 1;
    }
    if (record.reviews.length === 0) return null;
  } else return null;
  return at === lines.length ? record : null;
}

/**
 * Parses the text of an ExtractRecord file.
 * @param {string} text  The file's whole text.
 * @returns {any} What the YAML parser gives for the text: the record's content when it is in
 *   import-record's layout, read line by line, or the YAML parser's own result otherwise.
 * @throws {Error} The YAML parser's error, when the text is not in that layout and not valid YAML.
 */
export function parseRecordText(text) {
  return readLayout(text) ?? parseYaml(text);
}
