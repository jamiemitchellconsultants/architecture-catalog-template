// Source citations (B52, B29): each SourceCitation is either an external reference, with a title
// and an https:// address, or a repository citation, with the GroupRepository, the path and the
// revision it drew on, and the original Confluence page where the repository records one. A
// citation that is neither fails, naming its place in the list and what is expected.

import { describeValue, finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";

const RULE = "citations";

/** The fields of an external reference. */
export const EXTERNAL_FIELDS = Object.freeze(["title", "url"]);

/** The fields of a repository citation; repository, path and revision are required. */
export const REPOSITORY_FIELDS = Object.freeze(["repository", "path", "revision", "title", "confluencePageId", "confluenceVersion"]);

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
            add(`unknown field ${field}; ${external ? "an external reference" : "a repository citation"} has only ${allowed.join(", ")}`);
          }
        }
        if (external) checkExternal(source, add);
        else checkRepository(source, add);
      });
    }
    return findings;
  },
};
