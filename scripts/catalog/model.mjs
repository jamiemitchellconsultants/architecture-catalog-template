// The catalog model (C2): reads catalog content into one in-memory catalog, and derives what no
// single file holds: which patterns include each technology choice, and which entries are
// alternatives to each entry (B21, B38). Every other component reads the catalog through it.

import { basename } from "node:path";
import { parse as parseYaml } from "yaml";
import { finding } from "./findings.mjs";
import { findSection, parseDocument, parseLink } from "./markdown.mjs";
import { classifyPath, FILES } from "./paths.mjs";
import { parseRecordText } from "./record-text.mjs";
import { compareOrdinal } from "./order.mjs";

/** Every GuidanceStrength value, strongest first. Required marks a house mandate. */
export const STRENGTHS = Object.freeze(["Required", "Preferred", "Permitted", "Discouraged", "Prohibited"]);

/** The positive strengths: an entry with one needs a description and agent considerations (U7). */
export const POSITIVE_STRENGTHS = Object.freeze(["Required", "Preferred", "Permitted"]);

/** The negative strengths: an entry with one needs a reason. */
export const NEGATIVE_STRENGTHS = Object.freeze(["Discouraged", "Prohibited"]);

/**
 * Lists strengths in words.
 * @param {readonly string[]} strengths
 * @returns {string} For example "Required, Preferred or Permitted"; the one value alone; "" for none.
 */
export function strengthList(strengths) {
  if (strengths.length <= 1) return strengths.join("");
  return `${strengths.slice(0, -1).join(", ")} or ${strengths[strengths.length - 1]}`;
}

/** Every TechnologyCategory value. */
export const CATEGORIES = Object.freeze(["SaasApplication", "TechnicalTooling", "PlatformService", "SoftwareComponent"]);

/** The link sections an entry may hold, keyed by the name used in EntryFile.links. */
export const LINK_SECTIONS = Object.freeze({
  includedChoices: "Included technology choices",
  relatedPatterns: "Related patterns",
  alternativeTo: "Alternative to",
});

/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is one of POSITIVE_STRENGTHS.
 */
export function isPositive(strength) {
  return POSITIVE_STRENGTHS.includes(/** @type {string} */ (strength));
}

/**
 * @param {unknown} strength
 * @returns {boolean} Whether the strength is one of NEGATIVE_STRENGTHS.
 */
export function isNegative(strength) {
  return NEGATIVE_STRENGTHS.includes(/** @type {string} */ (strength));
}

/**
 * Reads the ids named in an entry's link sections. The id is the link target's file name without
 * ".md". Items that do not start with a link are skipped here and reported by the references rule.
 * @param {import("./types.mjs").ParsedDocument} doc
 * @returns {{includedChoices: string[], relatedPatterns: string[], alternativeTo: string[]}}
 */
export function readLinks(doc) {
  const links = { includedChoices: [], relatedPatterns: [], alternativeTo: [] };
  for (const [key, heading] of Object.entries(LINK_SECTIONS)) {
    for (const item of findSection(doc, heading)?.items ?? []) {
      const link = parseLink(item);
      if (link) links[key].push(basename(link.target).replace(/\.md$/, ""));
    }
  }
  return links;
}

/**
 * Reads one YAML file of the catalog.
 * @param {import("./sources.mjs").ContentSource} source
 * @param {string[]} files  Every listed path.
 * @param {string} path     The file to read.
 * @param {import("./types.mjs").Finding[]} problems  Receives a finding when the file is not valid.
 * @param {(text: string) => any} [parse]  The parser; parseRecordText for an ExtractRecord, which
 *   gives what the YAML parser gives, faster.
 * @returns {Record<string, any>|null} The parsed mapping, or null when absent or not valid.
 */
function readYamlFile(source, files, path, problems, parse = parseYaml) {
  if (!files.includes(path)) return null;
  try {
    const value = parse(source.read(path));
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      problems.push(finding("catalog-files", path, "file", "expected a set of key: value lines"));
      return null;
    }
    return value;
  } catch (error) {
    problems.push(finding("catalog-files", path, "file", `not valid YAML: ${String(error.message).split("\n")[0]}`));
    return null;
  }
}

/**
 * Loads the catalog from a content source.
 * @param {import("./sources.mjs").ContentSource} source  A working tree or a Git revision.
 * @returns {import("./types.mjs").Catalog} The catalog; unreadable or misplaced files are in `problems`.
 */
export function loadCatalog(source) {
  const files = source.list();
  /** @type {import("./types.mjs").EntryFile[]} */
  const entries = [];
  /** @type {import("./types.mjs").DomainFile[]} */
  const domains = [];
  /** @type {import("./types.mjs").RecordFile[]} */
  const extractRecords = [];
  /** @type {import("./types.mjs").Finding[]} */
  const problems = [];
  for (const path of files) {
    const place = classifyPath(path);
    if (place.type === "entry" || place.type === "domain") {
      const doc = parseDocument(source.read(path));
      if (doc.error) problems.push(finding("catalog-files", path, "document", doc.error));
      if (place.type === "entry") entries.push({ path, id: place.id, kind: place.kind, doc, links: readLinks(doc) });
      else domains.push({ path, id: place.id, doc });
    } else if (place.type === "record") {
      // A record that cannot be read is a warning from the record shape rule, never a file error (B11).
      /** @type {import("./types.mjs").Finding[]} */
      const unreadable = [];
      const data = readYamlFile(source, files, path, unreadable, parseRecordText);
      extractRecords.push(unreadable.length === 0 ? { path, key: place.key, data } : { path, key: place.key, data, problem: unreadable[0].message });
    } else if (place.type === "unknown") {
      problems.push(
        finding(
          "catalog-files",
          path,
          "location",
          "the catalog does not read this file: entries go in catalog/patterns/ or catalog/technologies/, domains in catalog/domains/, as <id>.md, and extract records in catalog/evidence/, as <key>.yml",
        ),
      );
    }
  }
  const vocabulary = readYamlFile(source, files, FILES.vocabulary, problems);
  const settings = readYamlFile(source, files, FILES.settings, problems) ?? {};
  const search = readYamlFile(source, files, FILES.search, problems);
  return { entries, domains, extractRecords, vocabulary, settings, search, files, problems };
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").EntryFile[]} Entries whose file parsed without error.
 */
export function readableEntries(catalog) {
  return catalog.entries.filter((entry) => entry.doc.error === null);
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").DomainFile[]} Domains whose file parsed without error.
 */
export function readableDomains(catalog) {
  return catalog.domains.filter((domain) => domain.doc.error === null);
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, import("./types.mjs").EntryFile>} The first entry for each id, in path order.
 */
export function entryMap(catalog) {
  const map = new Map();
  for (const entry of catalog.entries) if (!map.has(entry.id)) map.set(entry.id, entry);
  return map;
}

/**
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, import("./types.mjs").DomainFile>} The first domain for each id.
 */
export function domainMap(catalog) {
  const map = new Map();
  for (const domain of catalog.domains) if (!map.has(domain.id)) map.set(domain.id, domain);
  return map;
}

/**
 * Reads a domain's authority and contact route. The contact route is reported only alongside an
 * authority, so a domain with no authority shows the gap rather than a route to nobody (B46).
 * @param {import("./types.mjs").DomainFile|undefined} domain  Undefined when no such domain exists.
 * @returns {{authority: string|null, contactRoute: string|null}} Both null when no authority is
 *   assigned yet.
 */
export function domainAuthority(domain) {
  const frontmatter = domain?.doc.frontmatter ?? {};
  const authority = typeof frontmatter.authority === "string" && frontmatter.authority.trim() ? frontmatter.authority.trim() : null;
  const route = authority && typeof frontmatter.contactRoute === "string" ? frontmatter.contactRoute.trim() : "";
  return { authority, contactRoute: route || null };
}

/**
 * Reads the CatalogConcern values a guidance domain lists. Validation of the values is the domains
 * rule's job (B12); this reader only takes what the file gives.
 * @param {import("./types.mjs").DomainFile|undefined} domain  Undefined when no such domain exists.
 * @returns {string[]} The text items of the domain's concerns list, in file order; [] when the
 *   domain lists none or does not exist.
 */
export function domainConcerns(domain) {
  const concerns = domain?.doc.frontmatter.concerns;
  return Array.isArray(concerns) ? concerns.filter((item) => typeof item === "string") : [];
}

/**
 * Derives the reverse relationships no entry file holds (B21, B38). An entry records only its own
 * outbound links, so a later entry that records it is an alternative to an earlier one never
 * changes the earlier entry's file.
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {Map<string, {includedBy: string[], alternatives: string[]}>} One item for each readable
 *   entry's id: includedBy holds the patterns that include it, alternatives the entries that record
 *   they are an alternative to it. Both are sorted and hold each id once. Links to ids that are not
 *   entries, and an entry's links to itself, are left out; the references rule reports them.
 */
export function deriveRelationships(catalog) {
  const entries = readableEntries(catalog);
  /** @type {Map<string, {includedBy: Set<string>, alternatives: Set<string>}>} */
  const found = new Map();
  for (const entry of entries) if (!found.has(entry.id)) found.set(entry.id, { includedBy: new Set(), alternatives: new Set() });
  for (const entry of entries) {
    if (entry.kind === "ArchitecturePattern") {
      for (const id of entry.links.includedChoices) if (id !== entry.id) found.get(id)?.includedBy.add(entry.id);
    }
    for (const id of entry.links.alternativeTo) if (id !== entry.id) found.get(id)?.alternatives.add(entry.id);
  }
  const sorted = (ids) => [...ids].sort(compareOrdinal);
  return new Map([...found].map(([id, { includedBy, alternatives }]) => [id, { includedBy: sorted(includedBy), alternatives: sorted(alternatives) }]));
}
