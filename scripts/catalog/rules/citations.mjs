// Source citations (B52, B29): each SourceCitation is either an external reference, with a title
// and an https:// address, or a repository citation, with the GroupRepository, the path and the
// revision it drew on, and the original Confluence page where the repository records one. A
// citation of an ExtractPage under content/_repository/ also names the ExtractedFact, its
// SourceRepository, the full commit and each path and line range the fact rests on (B11), and no
// other citation may carry those fields (B12). A citation that fits none of these fails, naming
// its place in the list and what is expected. The rule checks shape only and reads nothing.

import { describeValue, finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";

const RULE = "citations";

/** The fields of an external reference. */
export const EXTERNAL_FIELDS = Object.freeze(["title", "url"]);

/** The fields that cite an ExtractedFact; all are required on a citation of an ExtractPage, and none is allowed on any other. */
export const FACT_FIELDS = Object.freeze(["fact", "sourceRepository", "sourceCommit", "sourceLocations"]);

/** The fields of a repository citation; repository, path and revision are required. */
export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion", ...FACT_FIELDS]);

/** The folder of a GroupRepository that holds ExtractPage files. */
export const EXTRACT_PREFIX = "content/_repository/";

/** A full commit: 40 or 64 lowercase hexadecimal characters. */
export const FULL_COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** A commit, abbreviated to at least 7 hexadecimal characters or written in full. */
export const REVISION_PATTERN = /^[0-9a-f]{7,40}$/;

/** What every citation message says is expected. */
const EXPECTED =
  "a SourceCitation is either an external reference (title and url) or a repository citation (repository, path and revision)";

/**
 * @param {unknown} source  One item of an entry's sources.
 * @returns {boolean} Whether it is a repository citation: an object with a repository field.
 */
export function isRepositoryCitation(source) {
  return source !== null && typeof source === "object" && !Array.isArray(source) && Object.hasOwn(source, "repository");
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether the value is text with something other than spaces in it.
 */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * @param {object} source
 * @returns {boolean} Whether any field still holds a template placeholder, which the guidance-text
 *   rule reports, so this rule leaves the item alone.
 */
function holdsPlaceholder(source) {
  return Object.values(source).some((value) => typeof value === "string" && /^<[\s\S]*>$/.test(value.trim()));
}

/**
 * Checks one external reference.
 * @param {object} source
 * @param {(message: string) => void} add
 * @returns {void}
 */
function checkExternal(source, add) {
  if (!isText(source.title)) add(`an external reference needs a title; found ${describeValue(source.title)}`);
  if (typeof source.url !== "string" || !/^https:\/\/\S+$/.test(source.url)) {
    add(`expected url to be an address starting https://; found ${describeValue(source.url)}`);
  }
}

/**
 * Checks one repository citation.
 * @param {object} source
 * @param {(message: string) => void} add
 * @returns {void}
 */
function checkRepository(source, add) {
  if (!isText(source.repository)) {
    add(`expected repository to name the GroupRepository, such as example-org/payments-knowledge; found ${describeValue(source.repository)}`);
  }
  if (!isText(source.path) || source.path.startsWith("/")) {
    add(`expected path to be a path inside the repository, such as pages/resilience.md; found ${describeValue(source.path)}`);
  }
  if (typeof source.revision === "number") {
    add(`expected revision to be text; write it in quotes, as revision: "${source.revision}"`);
  } else if (typeof source.revision !== "string" || !REVISION_PATTERN.test(source.revision)) {
    add(`expected revision to be the commit the content was taken from, 7 to 40 lowercase hexadecimal characters; found ${describeValue(source.revision)}`);
  }
  if (source.title !== undefined && !isText(source.title)) add(`expected title to be text; found ${describeValue(source.title)}`);
  if (source.confluencePageId !== undefined && !isText(source.confluencePageId)) {
    add(`expected confluencePageId to be text; write it in quotes, as confluencePageId: "123456"; found ${describeValue(source.confluencePageId)}`);
  }
  const version = source.confluenceVersion;
  if (version !== undefined && !Number.isInteger(version) && !isText(version)) {
    add(`expected confluenceVersion to be a whole number or text; found ${describeValue(version)}`);
  }
  if (typeof source.path === "string" && source.path.startsWith(EXTRACT_PREFIX)) checkFact(source, add);
  else for (const field of FACT_FIELDS.filter((name) => Object.hasOwn(source, name))) {
    add(`${field} belongs only on a citation of an extract page under ${EXTRACT_PREFIX}; this citation's path is ${describeValue(source.path)}`);
  }
}

/**
 * Checks the fields that cite an ExtractedFact (B11).
 * @param {object} source  A repository citation whose path is under EXTRACT_PREFIX.
 * @param {(message: string) => void} add
 * @returns {void}
 */
function checkFact(source, add) {
  const cite = "a citation of an extract page names the fact and the code behind it, as import-cite prints it";
  if (typeof source.fact !== "string" || !/^F[1-9]\d*$/.test(source.fact)) add(`expected fact to be a fact id such as F12; ${cite}; found ${describeValue(source.fact)}`);
  if (!isText(source.sourceRepository)) add(`expected sourceRepository to name the SourceRepository; ${cite}; found ${describeValue(source.sourceRepository)}`);
  if (typeof source.sourceCommit !== "string" || !FULL_COMMIT_PATTERN.test(source.sourceCommit)) {
    add(`expected sourceCommit to be the full commit, 40 or 64 lowercase hexadecimal characters; ${cite}; found ${describeValue(source.sourceCommit)}`);
  }
  const locations = source.sourceLocations;
  if (!Array.isArray(locations) || locations.length === 0) {
    add(`expected sourceLocations to list at least one path with its lines; ${cite}; found ${describeValue(locations)}`);
    return;
  }
  locations.forEach((location, index) => {
    const place = `sourceLocations item ${index + 1}`;
    const path = location?.path;
    if (!isText(path) || path.startsWith("/")) add(`expected ${place} to have a path inside the SourceRepository; found ${describeValue(path)}`);
    const lines = location?.lines;
    const valid = Array.isArray(lines) && lines.length === 2 && lines.every((line) => Number.isInteger(line) && line >= 1) && lines[0] <= lines[1];
    if (!valid) add(`expected ${place} to have lines: [first, last], whole numbers from 1 with first not after last; found ${describeValue(lines)}`);
    for (const field of Object.keys(location ?? {}).filter((name) => name !== "path" && name !== "lines")) add(`unknown field ${field} in ${place}; a location has only path and lines`);
  });
}

/** B52, B29: each SourceCitation has one of the two shapes. */
export const citationsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    for (const entry of readableEntries(head)) {
      const { sources } = entry.doc.frontmatter;
      if (sources === undefined || sources === null) continue;
      if (!Array.isArray(sources)) {
        findings.push(finding(RULE, entry.path, "sources", `expected a list of SourceCitations; ${EXPECTED}`));
        continue;
      }
      sources.forEach((source, index) => {
        const item = `sources item ${index + 1}`;
        const add = (message) => findings.push(finding(RULE, entry.path, item, message));
        if (source === null || typeof source !== "object" || Array.isArray(source)) {
          add(`expected a SourceCitation; ${EXPECTED}; found ${describeValue(source)}`);
          return;
        }
        if (holdsPlaceholder(source)) return;
        const external = Object.hasOwn(source, "url");
        const repository = REPOSITORY_FIELDS.slice(0, 3).some((field) => Object.hasOwn(source, field));
        if (external && repository) {
          add(`has both url and repository fields; ${EXPECTED}`);
          return;
        }
        if (!external && !repository) {
          add(`has neither url nor repository; ${EXPECTED}`);
          return;
        }
        const allowed = external ? EXTERNAL_FIELDS : REPOSITORY_FIELDS;
        for (const field of Object.keys(source)) {
          if (!allowed.includes(field)) {
            const listed = external ? EXTERNAL_FIELDS : String(source.path).startsWith(EXTRACT_PREFIX) ? REPOSITORY_FIELDS : REPOSITORY_FIELDS.filter((name) => !FACT_FIELDS.includes(name));
            add(`unknown field ${field}; ${external ? "an external reference" : "a repository citation"} has only ${listed.join(", ")}`);
          }
        }
        if (external) checkExternal(source, add);
        else checkRepository(source, add);
      });
    }
    return findings;
  },
};
