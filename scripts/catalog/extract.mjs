// The extract reader (ADR 0013): reads the code extract a GroupRepository may hold under
// content/_repository/, in the closed format confluence-ontology-import's ADR 0011 sets. Each
// ExtractPage holds the ExtractedFact blocks for one architecture topic of one SourceRepository at
// one commit. The reader is as strict as the format's owner: a page is read only when it is exactly
// what that format writes for what was read, so a page with an unknown line, such as a strength or
// a rating, is refused whole (Q2). The catalog never writes the format and never runs the
// populating tool's code.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The folder of a GroupRepository that holds the extract. */
export const EXTRACT_DIR = "content/_repository";

/** The extract's own manifest, beside its pages. */
export const EXTRACT_MANIFEST = `${EXTRACT_DIR}/manifest.json`;

/** The manifest schemaVersion this reader knows. */
export const MANIFEST_VERSION = 1;

/** The version of the topic list this reader knows. */
export const TOPICS_VERSION = 1;

/** The top-level fields of a manifest at MANIFEST_VERSION, and no others. */
export const MANIFEST_FIELDS = Object.freeze([
  "changes", "disagreements", "evidenceNotFound", "nextFact", "ontology", "paths", "rules",
  "schemaVersion", "searches", "source", "totals", "unmatched", "versions",
]);

/** The architecture topics at TOPICS_VERSION, in order, with each page's title. */
export const TOPICS = Object.freeze([
  { id: "identity", title: "Identity" },
  { id: "storage", title: "Storage" },
  { id: "messaging", title: "Messaging" },
  { id: "scheduling", title: "Scheduling" },
  { id: "integration", title: "Integration" },
  { id: "mobile", title: "Mobile" },
  { id: "access", title: "Network access" },
  { id: "scaling", title: "Scaling" },
  { id: "availability", title: "Availability" },
  { id: "backup", title: "Backup" },
  { id: "security", title: "Security" },
  { id: "system", title: "The system and its parts" },
  { id: "domain", title: "Business concepts" },
]);

/** The kinds of evidence a citation on a page may have, best first. */
export const EVIDENCE_KINDS = Object.freeze(["reviewed-architecture", "declared-configuration", "code"]);

/** The causes that can supersede a fact. */
export const SUPERSEDING_CAUSES = Object.freeze(["lines-changed", "path-left", "corrected", "withheld"]);

/** The statement every ExtractPage carries under its heading. */
export const PRACTICE_STATEMENT =
  "This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.";

const GAP_OPENING = "No answer was found for this topic. That is not proof that the system lacks one. Examined: ";
const UNCONFIRMED = "read from the source; not confirmed by anyone who knows the system";
const CONFIRMED = "confirmed by someone who knows the system; record: ";
const NOT_SEARCHED = "not searched";
const FOUND = "other paths in the selection refer to ";
const NOT_FOUND = "nothing in the selection was found to refer to ";
const COMMIT = "(?:[0-9a-f]{40}|[0-9a-f]{64})";
const SOURCE = new RegExp(
  `^- Source: \`([^\`]+)@(${COMMIT})\` lines ([1-9]\\d*)-([1-9]\\d*) \\((${EVIDENCE_KINDS.join("|")}), (?:last change unknown|last changed (no later than )?(\\d{4}-\\d\\d-\\d\\d))\\)(?: \\[open\\]\\(\\S+\\))?$`,
);
const SUPERSEDED = new RegExp(`^- Superseded: (${SUPERSEDING_CAUSES.join("|")})(?:, replaced by (F[1-9]\\d*(?:, F[1-9]\\d*)*))?: (.+)$`);
const PAGE_NAME = /^([a-z]+)-(\d{2,})\.md$/;
const INVISIBLE = /[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const MARKUP = /^(?:[\\<>#+*~[_-]|```)/;

/**
 * One path and line range a fact rests on.
 * @typedef {object} FactLocation
 * @property {string} path            The path in the SourceRepository.
 * @property {string} commit          The full commit.
 * @property {[number, number]} lines First and last line, from 1.
 * @property {string} evidenceKind    One of EVIDENCE_KINDS.
 * @property {{date: string, certainty: "known"|"no-later-than"}|null} lastChanged
 */

/**
 * One ExtractedFact as a page holds it.
 * @typedef {object} ExtractedFactRecord
 * @property {string} id                 Such as "F12"; never reused.
 * @property {string} topic              The page's topic.
 * @property {string} statement          One line of text.
 * @property {FactLocation[]} citations  At least one.
 * @property {{names: string[], found: boolean|null}} reference
 * @property {string|null} confirmation  A link to who confirmed it, or null when no one has.
 * @property {{cause: string, reason: string, replacements: string[]}|null} superseded  null when in force.
 */

/**
 * One ExtractPage, read.
 * @typedef {object} ExtractPageRecord
 * @property {string} path         Repository-relative path, under EXTRACT_DIR.
 * @property {string} repository   The SourceRepository, as the page header names it.
 * @property {string|null} web     The SourceRepository's web address, or null.
 * @property {string} commit       The commit the page was read at.
 * @property {string} topic        One of the TOPICS ids.
 * @property {number} page         The page number, from 1.
 * @property {{examined: string}|null} gap  The topic's knowledge gap, on its first page only.
 * @property {ExtractedFactRecord[]} facts
 */

/**
 * A GroupRepository's extract, read.
 * @typedef {object} Extract
 * @property {boolean} present     Whether the folder holds a manifest at all.
 * @property {{repository: string, commit: string}|null} source  The SourceRepository and commit the
 *   manifest names, or null when the manifest could not be read.
 * @property {ExtractPageRecord[]} pages  Every page that was read, sorted by path.
 * @property {{path: string, reason: string}[]} problems  Every file that was refused, with the line
 *   or field and why, sorted by path; when the manifest is refused, every file of the extract is.
 */

/**
 * @param {string} id
 * @returns {{id: string, title: string}|null} The topic, or null when the id is not one.
 */
export function topicOf(id) {
  return TOPICS.find((topic) => topic.id === id) ?? null;
}

/**
 * Encodes what a code span on a page cannot hold, as the format does.
 * @param {string} text
 * @returns {string}
 */
function encoded(text) {
  return text.replace(new RegExp("[%`]|" + INVISIBLE.source, "gu"), (c) => [...Buffer.from(c)].map((byte) => "%" + byte.toString(16).padStart(2, "0")).join(""));
}

/**
 * @param {{web: string, path: string, commit: string, lines: [number, number]}} input
 * @returns {string} The address of the lines on the web host, as the format writes it.
 */
function lineLink({ web, path, commit, lines }) {
  const segment = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${web}/blob/${commit}/${path.split("/").map(segment).join("/")}#L${lines[0]}-L${lines[1]}`;
}

/**
 * @param {string[]} kinds
 * @returns {string} The best of the kinds, in EVIDENCE_KINDS order.
 */
function bestKind(kinds) {
  return EVIDENCE_KINDS.find((kind) => kinds.includes(kind));
}

/**
 * Writes a page exactly as the format does, so that a read can be checked against it.
 * @param {Omit<ExtractPageRecord, "path">} page
 * @returns {string} Markdown ending in a newline.
 */
export function renderExtractPage(page) {
  const { repository, web, commit, topic, page: number, gap, facts } = page;
  const header = ["---", ...[["repository", repository], ["web", web], ["commit", commit], ["topic", topic], ["page", number]].map(([k, v]) => `${k}: ${JSON.stringify(v)}`), "---", ""].join("\n");
  const blocks = facts.map((fact) => {
    const { superseded } = fact;
    const replaced = superseded?.replacements.length ? `, replaced by ${superseded.replacements.join(", ")}` : "";
    const reference = fact.reference.names.length === 0
      ? NOT_SEARCHED
      : (fact.reference.found ? FOUND : NOT_FOUND) + fact.reference.names.map((name) => `\`${encoded(name)}\``).join(", ");
    return [
      `## ${fact.id}`, "", MARKUP.test(fact.statement) ? `\\${fact.statement}` : fact.statement, "",
      `- Evidence: ${bestKind(fact.citations.map(({ evidenceKind }) => evidenceKind))}`,
      ...fact.citations.map((c) => {
        const age = c.lastChanged ? `last changed ${c.lastChanged.certainty === "known" ? "" : "no later than "}${c.lastChanged.date}` : "last change unknown";
        const link = web ? ` [open](${lineLink({ web, ...c })})` : "";
        return `- Source: \`${encoded(c.path)}@${c.commit}\` lines ${c.lines[0]}-${c.lines[1]} (${c.evidenceKind}, ${age})${link}`;
      }),
      `- References: ${reference}`,
      `- Confirmation: ${fact.confirmation === null ? UNCONFIRMED : CONFIRMED + fact.confirmation}`,
      ...(superseded ? [`- Superseded: ${superseded.cause}${replaced}: ${superseded.reason}`] : []),
    ].join("\n") + "\n";
  });
  return [
    header,
    `# ${topicOf(topic).title}, page ${number}\n`,
    `> ${PRACTICE_STATEMENT}\n`,
    ...(gap ? [`## Gap\n\n${GAP_OPENING}${gap.examined}\n`] : []),
    ...blocks,
  ].join("\n");
}

/** A problem with one line of a page. */
class PageProblem extends Error {}

/**
 * Reads one ExtractPage. The format is closed: the text must be exactly what renderExtractPage
 * writes for what was read, apart from line ends.
 * @param {string} text  The whole file.
 * @returns {Omit<ExtractPageRecord, "path">}
 * @throws {Error} "line <n>: expected <what>" at the first line that does not fit. The message
 *   holds no text from the file.
 */
export function parseExtractPage(text) {
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  let at = 0;
  const refuse = (expected, line = at) => { throw new PageProblem(`line ${line + 1}: expected ${expected}`); };
  const peek = () => lines[at] ?? "";
  const done = () => at >= lines.length - 1;
  const take = (pattern, expected) => {
    const match = pattern.exec(lines[at] ?? "");
    if (!match) refuse(expected);
    at++;
    return match;
  };
  const hidden = lines.findIndex((line) => INVISIBLE.test(line));
  if (hidden !== -1) refuse("no control character", hidden);
  const decoded = (value) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return refuse("a name as the export writes it");
    }
  };
  take(/^---$/, "the front matter");
  const header = {};
  const valid = {
    repository: (v) => typeof v === "string" && v !== "",
    web: (v) => v === null || (typeof v === "string" && v !== ""),
    commit: (v) => typeof v === "string" && new RegExp(`^${COMMIT}$`).test(v),
    topic: (v) => topicOf(v) !== null,
    page: (v) => Number.isSafeInteger(v) && v > 0,
  };
  for (const [name, check] of Object.entries(valid)) {
    const start = `${name}: `;
    try {
      header[name] = peek().startsWith(start) ? JSON.parse(peek().slice(start.length)) : undefined;
    } catch {
      header[name] = undefined;
    }
    if (!check(header[name])) refuse(`the field ${name}`);
    at++;
  }
  take(/^---$/, "the end of the front matter");
  const page = { ...header, gap: null, facts: [] };
  take(/^$/, "an empty line");
  take(/^# /, "the page's heading");
  take(/^$/, "an empty line");
  if (peek() !== `> ${PRACTICE_STATEMENT}`) refuse("the statement that the page is evidence of practice and not a recommendation");
  at++;
  while (!done()) {
    take(/^$/, "an empty line");
    if (peek() === "## Gap" && !page.gap && page.facts.length === 0) {
      at++;
      take(/^$/, "an empty line");
      const [line] = take(new RegExp(`^${GAP_OPENING}.+`), "what was examined for the gap");
      page.gap = { examined: line.slice(GAP_OPENING.length) };
      continue;
    }
    const [, id] = take(/^## (F[1-9]\d*)$/, "a fact's heading, such as ## F1");
    take(/^$/, "an empty line");
    const [line] = take(/^.+$/, "the fact's statement");
    const statement = line.startsWith("\\") ? line.slice(1) : line;
    take(/^$/, "an empty line");
    take(/^- Evidence: /, "the item Evidence");
    const citations = [];
    do {
      const match = SOURCE.exec(peek()) ?? refuse("the item Source");
      const [, path, commit, first, last, evidenceKind, atLatest, date] = match;
      if (Number(first) > Number(last)) refuse("a line range");
      citations.push({
        path: decoded(path), commit, lines: [Number(first), Number(last)], evidenceKind,
        lastChanged: date ? { date, certainty: atLatest ? "no-later-than" : "known" } : null,
      });
      at++;
    } while (peek().startsWith("- Source: "));
    const words = peek().startsWith("- References: ") ? peek().slice("- References: ".length) : refuse("the item References");
    const opening = [FOUND, NOT_FOUND].find((each) => words.startsWith(each));
    const names = opening ? [...words.matchAll(/`([^`]+)`/g)].map(([, name]) => decoded(name)) : [];
    if (words !== NOT_SEARCHED && names.length === 0) refuse("the item References");
    at++;
    const [, record] = take(new RegExp(`^- Confirmation: (?:${UNCONFIRMED}|${CONFIRMED}(https://[^\\s@<>()]+))$`), "the item Confirmation");
    let superseded = null;
    if (!done() && peek() !== "") {
      const [, cause, ids, reason] = take(SUPERSEDED, "the item Superseded");
      superseded = { cause, reason, replacements: ids ? ids.split(", ") : [] };
    }
    page.facts.push({
      id, topic: page.topic, statement, citations,
      reference: { names, found: names.length ? opening === FOUND : null },
      confirmation: record ?? null, superseded,
    });
  }
  const written = renderExtractPage(page).split("\n");
  for (let i = 0; i < Math.max(lines.length, written.length); i++) {
    if (lines[i] !== written[i]) refuse("exactly what the export writes for this page", i);
  }
  return page;
}

/**
 * Reads and checks the extract's manifest: only the fields this reader needs are checked in
 * depth, but an unknown top-level or source field, or an unknown version, refuses it.
 * @param {string} text
 * @returns {{repository: string, commit: string}} The SourceRepository and the commit it was read at.
 * @throws {Error} Naming the field that does not fit.
 */
export function parseExtractManifest(text) {
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw new Error("it is not JSON");
  }
  if (manifest === null || typeof manifest !== "object" || Array.isArray(manifest)) throw new Error("it is not a JSON object");
  for (const field of Object.keys(manifest)) {
    if (!MANIFEST_FIELDS.includes(field)) throw new Error(`unknown field ${field}`);
  }
  for (const field of MANIFEST_FIELDS) {
    if (!Object.hasOwn(manifest, field)) throw new Error(`missing field ${field}`);
  }
  if (manifest.schemaVersion !== MANIFEST_VERSION) throw new Error(`schemaVersion is ${JSON.stringify(manifest.schemaVersion)}; this toolkit reads only ${MANIFEST_VERSION}`);
  if (manifest.versions?.topics !== TOPICS_VERSION) throw new Error(`versions.topics is ${JSON.stringify(manifest.versions?.topics)}; this toolkit reads only ${TOPICS_VERSION}`);
  const source = manifest.source;
  const sourceFields = ["commit", "previousCommit", "revision", "url"];
  if (source === null || typeof source !== "object" || Array.isArray(source)) throw new Error("source is not an object");
  for (const field of Object.keys(source)) {
    if (!sourceFields.includes(field)) throw new Error(`unknown field source.${field}`);
  }
  if (typeof source.url !== "string" || source.url === "") throw new Error("source.url is not text");
  if (typeof source.commit !== "string" || !new RegExp(`^${COMMIT}$`).test(source.commit)) throw new Error("source.commit is not a full commit");
  return { repository: source.url, commit: source.commit };
}

/**
 * Reads a GroupRepository's extract from a folder: its manifest and every ExtractPage beside it.
 * Each page is checked against the manifest: its header must name the same SourceRepository and
 * commit (B6) and its name must match its topic and page number.
 * @param {string} dir  The folder, such as the one import-fetch made.
 * @returns {Extract}
 */
export function readExtract(dir) {
  const folder = join(dir, EXTRACT_DIR);
  if (!existsSync(join(dir, EXTRACT_MANIFEST))) return { present: false, source: null, pages: [], problems: [] };
  const files = readdirSync(folder).filter((name) => name.endsWith(".md")).sort();
  let source;
  try {
    source = parseExtractManifest(readFileSync(join(dir, EXTRACT_MANIFEST), "utf8"));
  } catch (error) {
    const reason = `the extract's manifest cannot be read (${error.message}), so no page of the extract is used`;
    return {
      present: true,
      source: null,
      pages: [],
      problems: [EXTRACT_MANIFEST, ...files.map((name) => `${EXTRACT_DIR}/${name}`)].sort().map((path) => ({ path, reason })),
    };
  }
  const pages = [];
  const problems = [];
  for (const name of files) {
    const path = `${EXTRACT_DIR}/${name}`;
    let page;
    try {
      page = parseExtractPage(readFileSync(join(folder, name), "utf8"));
    } catch (error) {
      if (!(error instanceof PageProblem)) throw error;
      problems.push({ path, reason: `an extract page the toolkit cannot read: ${error.message}` });
      continue;
    }
    if (page.repository !== source.repository || page.commit !== source.commit) {
      problems.push({ path, reason: `an extract page for ${page.repository} at ${page.commit}, but the extract's manifest names ${source.repository} at ${source.commit}` });
      continue;
    }
    const named = PAGE_NAME.exec(name);
    if (!named || named[1] !== page.topic || Number(named[2]) !== page.page) {
      problems.push({ path, reason: `an extract page whose name does not match its topic ${page.topic} and page ${page.page}` });
      continue;
    }
    pages.push({ path, ...page });
  }
  return { present: true, source, pages, problems };
}

/**
 * Finds a fact by id on the pages that were read.
 * @param {Extract} extract
 * @param {string} id  Such as "F12".
 * @returns {{page: ExtractPageRecord, fact: ExtractedFactRecord}|null}
 */
export function findFact(extract, id) {
  for (const page of extract.pages) {
    const fact = page.facts.find((each) => each.id === id);
    if (fact) return { page, fact };
  }
  return null;
}

/**
 * Builds the SourceCitation for one fact (B9).
 * @param {{repository: string, revision: string, page: ExtractPageRecord, fact: ExtractedFactRecord}} input
 *   repository and revision name the GroupRepository and the revision it was read at, as
 *   import-fetch recorded them.
 * @returns {{repository: string, path: string, revision: string, fact: string, sourceRepository: string, sourceCommit: string, sourceLocations: {path: string, lines: [number, number]}[]}}
 *   With its fields in this order.
 */
export function factCitation({ repository, revision, page, fact }) {
  return {
    repository,
    path: page.path,
    revision,
    fact: fact.id,
    sourceRepository: page.repository,
    sourceCommit: page.commit,
    sourceLocations: fact.citations.map(({ path, lines }) => ({ path, lines: [lines[0], lines[1]] })),
  };
}

/**
 * Writes a citation as YAML for an entry's sources list, one item, two-space indent.
 * @param {ReturnType<typeof factCitation>} citation
 * @returns {string} Lines starting "- repository:", ending in a newline. Every text is written as a
 *   JSON string, which is valid YAML, so the output never depends on what the text holds (Q3).
 */
export function citationYaml(citation) {
  const q = (text) => JSON.stringify(text);
  return [
    `- repository: ${q(citation.repository)}`,
    `  path: ${q(citation.path)}`,
    `  revision: ${q(citation.revision)}`,
    `  fact: ${q(citation.fact)}`,
    `  sourceRepository: ${q(citation.sourceRepository)}`,
    `  sourceCommit: ${q(citation.sourceCommit)}`,
    "  sourceLocations:",
    ...citation.sourceLocations.flatMap(({ path, lines }) => [`    - path: ${q(path)}`, `      lines: [${lines[0]}, ${lines[1]}]`]),
    "",
  ].join("\n");
}

/**
 * Summarises an extract for import-fetch's report and manifest (B1).
 * @param {Extract} extract
 * @returns {{sourceRepository: string, sourceCommit: string, pages: {path: string, topic: string, inForce: number, superseded: number, gap: boolean}[]}|null}
 *   null when there is no extract or its manifest was refused.
 */
export function extractSummary(extract) {
  if (!extract.present || extract.source === null) return null;
  return {
    sourceRepository: extract.source.repository,
    sourceCommit: extract.source.commit,
    pages: extract.pages.map((page) => ({
      path: page.path,
      topic: page.topic,
      inForce: page.facts.filter((fact) => fact.superseded === null).length,
      superseded: page.facts.filter((fact) => fact.superseded !== null).length,
      gap: page.gap !== null,
    })),
  };
}
