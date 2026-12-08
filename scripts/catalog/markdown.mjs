// Parses catalog Markdown documents: YAML frontmatter and level-2 sections (C2, ADR 0002), and
// reads and replaces the generated blocks between marker lines (C4).

import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

const FRONTMATTER = /^---\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const ITEM = /^[-*] /;
const LINK = /^\[([^\]]*)\]\(([^)\s]+)\)/;

/**
 * Parses YAML frontmatter and level-2 sections. Never throws: a malformed document comes back
 * with `error` set and empty frontmatter.
 * @param {string} text  The whole file.
 * @returns {import("./types.mjs").ParsedDocument}
 */
export function parseDocument(text) {
  const source = text.replace(/\r\n/g, "\n");
  let frontmatter = {};
  let body = source;
  let error = null;
  if (source.startsWith("---\n")) {
    const match = source.match(FRONTMATTER);
    if (!match) {
      error = "the frontmatter has no closing --- line";
      body = "";
    } else {
      body = source.slice(match[0].length);
      try {
        const parsed = parseYaml(match[1] ?? "");
        if (parsed === null || parsed === undefined) {
          frontmatter = {};
        } else if (typeof parsed !== "object" || Array.isArray(parsed)) {
          error = "the frontmatter is not a set of key: value lines";
        } else {
          frontmatter = parsed;
        }
      } catch (yamlError) {
        error = `the frontmatter is not valid YAML: ${String(yamlError.message).split("\n")[0]}`;
      }
    }
  }
  return { frontmatter, body, sections: parseSections(body), error };
}

/**
 * Splits a body into level-2 sections, ignoring headings inside code fences. Text before the
 * first level-2 heading belongs to no section.
 * @param {string} body
 * @returns {import("./types.mjs").Section[]}
 */
export function parseSections(body) {
  /** @type {{heading: string, lines: string[]}[]} */
  const raw = [];
  let current = null;
  let fence = null;
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const fenceMatch = line.match(FENCE);
    if (fenceMatch) {
      const char = fenceMatch[1][0];
      if (fence === null) fence = char;
      else if (char === fence) fence = null;
    } else if (fence === null && line.startsWith("## ")) {
      current = { heading: line.slice(3).trim(), lines: [] };
      raw.push(current);
      continue;
    }
    if (current) current.lines.push(line);
  }
  return raw.map(({ heading, lines }) => ({
    heading,
    text: lines.join("\n").trim(),
    items: lines.filter((line) => ITEM.test(line)).map((line) => line.slice(2).trim()),
  }));
}

/**
 * Finds a section by its exact heading.
 * @param {import("./types.mjs").ParsedDocument} doc
 * @param {string} heading  Exact heading text, for example "Agent considerations".
 * @returns {import("./types.mjs").Section|null} The first section with that heading, or null.
 */
export function findSection(doc, heading) {
  return doc.sections.find((section) => section.heading === heading) ?? null;
}

/**
 * Reads a section's text.
 * @param {import("./types.mjs").ParsedDocument} doc
 * @param {string} heading  Exact heading text.
 * @returns {string} The section's trimmed text, or "" when there is no such section.
 */
export function sectionText(doc, heading) {
  return findSection(doc, heading)?.text ?? "";
}

/**
 * Reads a Markdown link at the start of a bullet item.
 * @param {string} item  For example "[Legacy ESB](../technologies/legacy-esb.md) — replaced".
 * @returns {{text: string, target: string}|null} The link text and target, or null when the
 *   item does not start with a link.
 */
export function parseLink(item) {
  const match = item.match(LINK);
  return match ? { text: match[1], target: match[2] } : null;
}

/**
 * Writes a document as YAML frontmatter followed by its body.
 * @param {Record<string, any>} frontmatter  Written in key order.
 * @param {string} body  Written as given, after a blank line when it does not start with one.
 * @returns {string} The file's text.
 */
export function serializeDocument(frontmatter, body) {
  const yaml = stringifyYaml(frontmatter).trimEnd();
  const separator = body.startsWith("\n") ? "" : "\n";
  return `---\n${yaml}\n---\n${separator}${body}`;
}

/**
 * The marker lines around a generated block. Each is an HTML comment, which GitHub does not show.
 * @param {string} name  The block's name, for example "who-to-ask".
 * @returns {{start: string, end: string}} The start and end lines.
 */
export function generatedMarkers(name) {
  return { start: `<!-- catalog:generated:${name}:start -->`, end: `<!-- catalog:generated:${name}:end -->` };
}

/**
 * Finds a generated block's marker lines.
 * @param {string} text  The whole file.
 * @param {string} name  The block's name.
 * @returns {{lines: string[], start: number, end: number}|null} The file's lines and the line
 *   numbers (from 0) of the two markers, or null when the file has neither marker.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
function locateBlock(text, name) {
  const markers = generatedMarkers(name);
  const lines = text.split("\n");
  const at = (marker) => lines.flatMap((line, number) => (line.trim() === marker ? [number] : []));
  const starts = at(markers.start);
  const ends = at(markers.end);
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) {
    throw new Error(`the ${name} block needs one start marker line and, after it, one end marker line: ${markers.start} then ${markers.end}`);
  }
  return { lines, start: starts[0], end: ends[0] };
}

/**
 * Reads the content of a generated block.
 * @param {string} text  The whole file.
 * @param {string} name  The block's name, for example "who-to-ask".
 * @returns {string|null} The trimmed text between the markers ("" for an empty block), or null
 *   when the file has no such block.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
export function readGeneratedBlock(text, name) {
  const block = locateBlock(text, name);
  return block ? block.lines.slice(block.start + 1, block.end).join("\n").trim() : null;
}

/**
 * Replaces the content of a generated block, leaving every other line as it is. A file with no
 * such block gets one right after its frontmatter, or at the top when it has none.
 * @param {string} text     The whole file.
 * @param {string} name     The block's name, for example "who-to-ask".
 * @param {string} content  The new content; "" leaves the markers with nothing between them.
 * @returns {string} The file's new text. Replacing with the same content again changes nothing.
 * @throws {Error} When a marker is missing, repeated or out of order.
 */
export function replaceGeneratedBlock(text, name, content) {
  const markers = generatedMarkers(name);
  const inner = content.trim();
  const block = inner ? [markers.start, "", ...inner.split("\n"), "", markers.end] : [markers.start, markers.end];
  const found = locateBlock(text, name);
  if (found) return [...found.lines.slice(0, found.start), ...block, ...found.lines.slice(found.end + 1)].join("\n");
  const match = text.match(FRONTMATTER);
  const head = match ? match[0] : "";
  const rest = text.slice(head.length);
  const before = head === "" || head.endsWith("\n") ? head : `${head}\n`;
  return `${before}${head ? "\n" : ""}${block.join("\n")}\n${rest.startsWith("\n") ? "" : "\n"}${rest}`;
}
