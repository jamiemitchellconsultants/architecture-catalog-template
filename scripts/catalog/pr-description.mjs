// The description of a catalog pull request (B29, B26): the contribution route, each entry added
// or changed, every source those entries cite, for the reviewer, the content an import could not
// read, against each draft (B58), the publication statement with the maintainer's confirmation
// when an entry draws on a GroupRepository (B57), and the
// AI-Fingerprint footer that AGENTS.md asks every pull request to carry. Catalog content pull
// requests carry no Narrative sections (superpowers plan, global constraints).

import { isRepositoryCitation } from "./rules/citations.mjs";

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

/** The heading of the section listing the content an import could not read (B58). */
export const UNREADABLE_HEADING = "## Content the import could not read";

/**
 * The content an import could not read, for one draft entry (B58).
 * @typedef {object} UnreadableForEntry
 * @property {string} id     The entry's id.
 * @property {string} title  The entry's title.
 * @property {{path: string, reason: string}[]} items  Each file and what it is.
 */

/**
 * Reads the file in which the import skill lists, for each draft, the content it could not read.
 * @param {string} text  JSON: an object whose keys are entry ids and whose values are lists of
 *   {"path": "<file in the repository>", "reason": "<what it is>"}, as import-fetch listed them.
 * @returns {Map<string, {path: string, reason: string}[]>} Entry id → its items, leaving out entries
 *   with none.
 * @throws {Error} When the text is not JSON of that shape.
 */
export function parseUnreadable(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`it is not JSON: ${error.message}`);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error('expected an object of entry ids, each with a list of {"path", "reason"} items');
  }
  const result = new Map();
  for (const [id, items] of Object.entries(value)) {
    const valid = Array.isArray(items) && items.every((item) => item !== null && typeof item === "object" && typeof item.path === "string" && item.path.trim() !== "" && typeof item.reason === "string" && item.reason.trim() !== "");
    if (!valid) throw new Error(`the items for "${id}" must be a list of {"path", "reason"} items, each with text`);
    if (items.length > 0) result.set(id, items.map(({ path, reason }) => ({ path: path.trim(), reason: reason.replace(/\s+/g, " ").trim() })));
  }
  return result;
}

/** The heading of the publication section (B57). */
export const PUBLICATION_HEADING = "## Publication of group repository material";

/** What the publication section states (B57, B11). */
export const PUBLICATION_STATEMENT = "Once merged, anyone with read access to the catalog's repository can read these entries.";

/** The start of the line that records the maintainer's confirmation. */
export const CONFIRMATION_LABEL = "Owner team confirmation:";

/** What the confirmation line says when the maintainer gave none. */
export const NOT_RECORDED = "not recorded";

/** The heading of the mandate section (B25). */
export const MANDATE_HEADING = "## Mandate";

/** What the mandate section says before the statement (B25). */
export const MANDATE_LEAD = "This pull request sets the strength `Required`, which the catalog uses only for a stated mandate. The mandate, as stated:";

/**
 * Turns the maintainer's words into the one line the description records.
 * @param {string} text  The confirmation as the maintainer gave it, on one or more lines.
 * @returns {string|null} The words on one line, or null when there are none.
 */
export function confirmationLine(text) {
  const line = text.replace(/\s+/g, " ").trim();
  return line === "" ? null : line;
}

/**
 * Says whether a pull request description records the owner team's confirmation (B57).
 * @param {string|null} body  The description, or null when it is not known.
 * @returns {boolean} Whether a line starts with CONFIRMATION_LABEL and records something other
 *   than NOT_RECORDED.
 */
export function recordsConfirmation(body) {
  if (body === null) return false;
  return body.split(/\r?\n/).some((line) => {
    if (!line.startsWith(CONFIRMATION_LABEL)) return false;
    const words = line.slice(CONFIRMATION_LABEL.length).trim();
    return words !== "" && words.toLowerCase() !== NOT_RECORDED;
  });
}

/**
 * Renders a catalog pull request's description.
 * @param {{route: string, entries: DescribedEntry[], citations: object[], fingerprint: string|null, confirmation?: string|null, unreadable?: UnreadableForEntry[], mandate?: string|null}} input
 *   route is a ContributionRoute value; fingerprint is the 12-character AI-Fingerprint, or null to
 *   leave the footer out, for a dry run; confirmation is the maintainer's confirmation that the
 *   GroupRepository's owner team allows publication, from confirmationLine, or null; unreadable is
 *   the content an import could not read, for each draft that has some.
 *   mandate is the statement that a Required entry's choice is mandatory, on one line, or null
 *   (B25); when given, a "## Mandate" section quotes it after the unreadable-content section.
 * @returns {string} Markdown: "## Change" with the route and each entry, "## Sources" with each
 *   citation, then, when there is unreadable content, its section with each draft and the files
 *   under it, then, when any citation is a repository citation, the publication section with the
 *   statement and the confirmation line, then the footer "---" and
 *   "AI-Fingerprint: sha256:<fingerprint>".
 * @throws {Error} When the route is not a ContributionRoute value or the fingerprint is malformed.
 */
export function renderDescription({ route, entries, citations, fingerprint, confirmation = null, unreadable = [], mandate = null }) {
  if (!ROUTES.includes(route)) throw new Error(`the contribution route must be one of ${ROUTES.join(", ")}`);
  if (fingerprint !== null && !/^[0-9a-f]{12}$/.test(fingerprint)) throw new Error("the AI-Fingerprint must be 12 lowercase hexadecimal characters");
  const lines = ["## Change", "", `Contribution route: ${route}`, ""];
  if (entries.length === 0) lines.push("- No entry is added or changed; see the files changed.");
  for (const entry of entries) lines.push(`- ${entry.change === "added" ? "Added" : "Changed"} ${entry.title} (${entry.id}): ${entry.path}`);
  lines.push("", "## Sources", "");
  if (citations.length === 0) lines.push("No source is cited.");
  for (const citation of citations) lines.push(citationLine(citation));
  const unread = unreadable.filter((entry) => entry.items.length > 0);
  if (unread.length > 0) {
    lines.push("", UNREADABLE_HEADING, "", "The import could not read this content. Each draft makes no claim that depends on the content listed under it.", "");
    for (const entry of unread) {
      lines.push(`- ${entry.title} (${entry.id}):`, ...entry.items.map(({ path, reason }) => `  - ${path}: ${reason}`));
    }
  }
  if (mandate !== null) lines.push("", MANDATE_HEADING, "", MANDATE_LEAD, "", `> ${mandate}`);
  if (citations.some(isRepositoryCitation)) {
    lines.push("", PUBLICATION_HEADING, "", PUBLICATION_STATEMENT, "", `${CONFIRMATION_LABEL} ${confirmation ?? NOT_RECORDED}`);
  }
  if (fingerprint !== null) lines.push("", "---", "", `AI-Fingerprint: sha256:${fingerprint}`);
  return `${lines.join("\n")}\n`;
}
