// References between entries resolve (B10): link sections hold links to existing entries of the
// right kind, and every GuidanceDomain an entry names exists (B45). A link must point at the
// entry's real file, relative to the linking entry, so it also opens in the GitHub web view (Q7).

import { basename, posix } from "node:path";
import { describeValue, finding } from "../findings.mjs";
import { findSection, parseLink } from "../markdown.mjs";
import { domainMap, entryMap, LINK_SECTIONS, readableEntries } from "../model.mjs";
import { domainPath } from "../paths.mjs";

const RULE = "references";

/** The kind each link section must name; null means either kind. */
const EXPECTED_KIND = Object.freeze({ includedChoices: "TechnologyChoice", relatedPatterns: "ArchitecturePattern", alternativeTo: null });

/** Link sections only an ArchitecturePattern has. */
const PATTERN_ONLY = Object.freeze(["includedChoices", "relatedPatterns"]);

/**
 * @param {string} kind
 * @returns {string} The kind with its article, for messages.
 */
function aKind(kind) {
  return kind === "ArchitecturePattern" ? "an ArchitecturePattern" : "a TechnologyChoice";
}

/**
 * Checks one link section of one entry.
 * @param {import("../types.mjs").EntryFile} entry
 * @param {string} key      Key of LINK_SECTIONS.
 * @param {import("../types.mjs").Section} section
 * @param {Map<string, import("../types.mjs").EntryFile>} entries
 * @param {(item: string, message: string) => void} add
 * @returns {void}
 */
function checkLinkSection(entry, key, section, entries, add) {
  const heading = section.heading;
  if (entry.kind === "TechnologyChoice" && PATTERN_ONLY.includes(key)) {
    add(heading, `only an ArchitecturePattern has a ${heading} section; a TechnologyChoice links to other entries only under Alternative to`);
    return;
  }
  const folder = posix.dirname(entry.path);
  for (const item of section.items) {
    const link = parseLink(item);
    if (!link) {
      add(heading, `each item in ${heading} must be a link to another entry's file, such as [Legacy ESB](../technologies/legacy-esb.md); found "${item}"`);
      continue;
    }
    const id = basename(link.target).replace(/\.md$/, "");
    const target = entries.get(id);
    if (!target) {
      add(heading, `links to "${id}", but no entry has that id; link to an entry in catalog/patterns/ or catalog/technologies/`);
      continue;
    }
    if (target.id === entry.id) {
      add(heading, "an entry cannot link to itself");
      continue;
    }
    const wanted = EXPECTED_KIND[key];
    if (wanted && target.kind !== wanted) {
      add(heading, `${heading} must link to ${aKind(wanted)}; "${id}" is ${aKind(target.kind)}`);
      continue;
    }
    const resolved = posix.normalize(posix.join(folder, link.target));
    if (resolved !== target.path) {
      add(heading, `the link to "${id}" points to ${resolved}, which is not its file; link to ${posix.relative(folder, target.path)}`);
    }
  }
}

/** B10: links and domains resolve at head. */
export const referencesRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    const entries = entryMap(head);
    const domains = domainMap(head);
    const known = [...domains.keys()].sort().join(", ") || "none yet";
    for (const entry of readableEntries(head)) {
      const add = (item, message) => findings.push(finding(RULE, entry.path, item, message));
      const named = entry.doc.frontmatter.domains;
      for (const id of Array.isArray(named) ? named : []) {
        if (typeof id !== "string") {
          add("domains", `each GuidanceDomain is named by its id; found ${describeValue(id)}`);
        } else if (!domains.has(id)) {
          add("domains", `names GuidanceDomain "${id}", but there is no ${domainPath(id)}; expected one of ${known}`);
        }
      }
      for (const [key, heading] of Object.entries(LINK_SECTIONS)) {
        const section = findSection(entry.doc, heading);
        if (section) checkLinkSection(entry, key, section, entries, add);
      }
    }
    return findings;
  },
};
