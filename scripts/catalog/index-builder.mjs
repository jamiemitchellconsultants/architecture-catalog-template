// The index builder (C7): builds the SemanticIndex for one CatalogRevision and checks it before
// it can be published (B12, B19, B50, Q6, ADR 0004). Each entry's record carries its links both
// ways and each of its domains with the authority and contact route (B21, B24, B38, B39, B46).
// Each embedder adds one vector set, carrying its search thresholds from catalog/search.yml (C6).
// Every SourceCitation reaches its entry's record in full (B59). An entry that cites facts also
// carries its cited-by rollup, citedBySourceRepositories, from format 1.3.0 (ADR 0016).

import { encodeVector } from "./embedders/vectors.mjs";
import { readableRecords, rollup } from "./evidence.mjs";
import { findSection, sectionText } from "./markdown.mjs";
import { deriveRelationships, domainAuthority, domainConcerns, domainMap, readableDomains, readableEntries } from "./model.mjs";
import { FILES } from "./paths.mjs";
import { EXTERNAL_FIELDS, isRepositoryCitation, REPOSITORY_FIELDS } from "./rules/citations.mjs";
import { indexValidator } from "./schema.mjs";
import { byKey } from "./order.mjs";

/** The format version this builder writes. */
export const FORMAT_VERSION = "1.3.0";

/**
 * Copies the ApplicabilityVocabulary into the index's catalog block (B4, ADR 0007).
 * @param {{dimensions?: Record<string, {description?: string, values?: unknown[]}>}|null} vocabulary
 *   The parsed catalog/applicability-vocabulary.yml, or null.
 * @returns {Record<string, {description?: string, values: string[]}>} Every dimension in file
 *   order, with its values in file order and its description when the file gives one; {} when
 *   there are none.
 */
export function vocabularyRecord(vocabulary) {
  const dimensions = vocabulary?.dimensions;
  if (dimensions === null || typeof dimensions !== "object" || Array.isArray(dimensions)) return {};
  return Object.fromEntries(
    Object.entries(dimensions).map(([name, dimension]) => [
      name,
      {
        ...(typeof dimension?.description === "string" ? { description: dimension.description } : {}),
        values: Array.isArray(dimension?.values) ? dimension.values.map(String) : [],
      },
    ]),
  );
}

const SUMMARY_LIMIT = 200;

/**
 * Makes a one-line summary.
 * @param {string} text  Section text, possibly several lines.
 * @returns {string} The first sentence with whitespace collapsed, cut to at most 200 characters
 *   (ending in "…" when cut).
 */
export function summarise(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  const sentence = flat.match(/^(.+?[.!?])(?:\s|$)/);
  const first = sentence ? sentence[1] : flat;
  return first.length > SUMMARY_LIMIT ? `${first.slice(0, SUMMARY_LIMIT - 1).trimEnd()}…` : first;
}

/**
 * @param {string} repository  owner/name.
 * @param {string} revision    Full commit.
 * @param {string} path        Repository-relative path.
 * @returns {string} A link to the file at that revision on GitHub.
 */
export function fileLink(repository, revision, path) {
  return `https://github.com/${repository}/blob/${revision}/${path}`;
}

/**
 * Copies an entry's sources into its record, every field in full (B59).
 * @param {unknown} sources  The entry's sources, as its frontmatter gives them.
 * @returns {object[]} One item for each citation: a repository citation with repository, path,
 *   revision, title, confluencePageId, confluenceVersion and, for a citation of an ExtractedFact,
 *   fact, sourceRepository, sourceCommit and sourceLocations (B13), or an external reference with title
 *   and url, each field the entry gives, its value unchanged, in that order. Items that are not
 *   objects, and fields that belong to neither shape, are left out; the citations rule fails both.
 */
export function sourceRecords(sources) {
  if (!Array.isArray(sources)) return [];
  return sources
    .filter((source) => source !== null && typeof source === "object" && !Array.isArray(source))
    .map((source) => {
      const fields = isRepositoryCitation(source) ? REPOSITORY_FIELDS : EXTERNAL_FIELDS;
      return Object.fromEntries(fields.filter((field) => source[field] !== undefined && source[field] !== null).map((field) => [field, source[field]]));
    });
}

/**
 * The text an entry is embedded from: its title, summary, description or reason, agent
 * considerations and when to use it, one per line, leaving out what the entry does not have.
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string}
 */
export function entryPassage(entry) {
  const { doc } = entry;
  const parts = [
    doc.frontmatter.title,
    summarise(sectionText(doc, "Description") || sectionText(doc, "Reason")),
    sectionText(doc, "Description"),
    sectionText(doc, "Reason"),
    ...(findSection(doc, "Agent considerations")?.items ?? []),
    sectionText(doc, "When to use"),
  ];
  return parts.filter((part) => typeof part === "string" && part.trim() !== "").join("\n");
}

/**
 * The text a domain is embedded from: its name, its description, and "Who decides <name>", so a
 * question about who has authority finds the domain (B42).
 * @param {import("./types.mjs").DomainFile} domain
 * @returns {string}
 */
export function domainPassage(domain) {
  const name = domain.doc.frontmatter.name ?? domain.id;
  return [name, domain.doc.frontmatter.description ?? "", `Who decides ${name}`].filter((part) => part.trim() !== "").join("\n");
}

/**
 * Reads an embedder's thresholds from catalog/search.yml.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {string} id  The embedder's id.
 * @returns {{relevance: number, tieMargin: number, duplicate: number}}
 * @throws {Error} When catalog/search.yml has no thresholds for the embedder.
 */
export function thresholdsFor(catalog, id) {
  const settings = catalog.search?.embedders?.[id];
  if (!settings) throw new Error(`${FILES.search} has no thresholds for ${id}`);
  return { relevance: settings.relevanceThreshold, tieMargin: settings.tieMargin, duplicate: settings.duplicateThreshold };
}

/**
 * Builds the index for one CatalogRevision.
 * @param {{catalog: import("./types.mjs").Catalog, revision: string, repository: string, generatedAt?: string, embedders?: import("./embedders/index.mjs").Embedder[]}} input
 *   catalog must be loaded from that revision; each embedder adds one vector set.
 * @returns {Promise<object>} A SemanticIndexFile as 00-overview.md describes.
 * @throws {Error} When catalog/search.yml has no thresholds for one of the embedders.
 */
export async function buildIndex({ catalog, revision, repository, generatedAt = new Date().toISOString(), embedders = [] }) {
  const thresholds = embedders.map((embedder) => thresholdsFor(catalog, embedder.id));
  const domains = domainMap(catalog);
  const relationships = deriveRelationships(catalog);
  const entries = [...readableEntries(catalog)].sort(byKey((entry) => entry.id));
  const strengths = new Map(entries.map((entry) => [entry.id, entry.doc.frontmatter.strength]));
  const extractRecords = readableRecords(catalog);
  const entryRecords = entries.map((entry) => {
    const { frontmatter } = entry.doc;
    const isPattern = entry.kind === "ArchitecturePattern";
    const derived = relationships.get(entry.id) ?? { includedBy: [], alternatives: [] };
    const citedBy = rollup(entry, extractRecords);
    return {
      type: "entry",
      key: `entry:${entry.id}`,
      id: entry.id,
      kind: entry.kind,
      title: frontmatter.title,
      strength: frontmatter.strength,
      summary: summarise(sectionText(entry.doc, "Description") || sectionText(entry.doc, "Reason")),
      path: entry.path,
      link: fileLink(repository, revision, entry.path),
      domains: (frontmatter.domains ?? []).map((id) => {
        const domain = domains.get(id);
        return { id, name: domain?.doc.frontmatter.name ?? id, ...domainAuthority(domain) };
      }),
      owner: typeof frontmatter.owner === "string" ? frontmatter.owner : null,
      applicability: frontmatter.applicability ?? [],
      category: frontmatter.category ?? null,
      agentConsiderations: findSection(entry.doc, "Agent considerations")?.items ?? [],
      includedChoices: isPattern ? entry.links.includedChoices : [],
      relatedPatterns: isPattern ? entry.links.relatedPatterns : [],
      alternativeTo: entry.links.alternativeTo,
      includedBy: derived.includedBy,
      alternatives: derived.alternatives.map((id) => ({ id, strength: strengths.get(id) })),
      sources: sourceRecords(frontmatter.sources),
      ...(citedBy === null ? {} : { citedBySourceRepositories: citedBy }),
    };
  });
  const domainFiles = [...readableDomains(catalog)].sort(byKey((domain) => domain.id));
  const domainRecords = domainFiles.map((domain) => {
    const { frontmatter } = domain.doc;
    return {
      type: "domain",
      key: `domain:${domain.id}`,
      id: domain.id,
      name: frontmatter.name ?? domain.id,
      description: frontmatter.description ?? "",
      ...domainAuthority(domain),
      concerns: domainConcerns(domain),
      lastConfirmed: frontmatter.lastConfirmed ? String(frontmatter.lastConfirmed) : null,
      entryCount: entries.filter((entry) => (entry.doc.frontmatter.domains ?? []).includes(domain.id)).length,
      path: domain.path,
      link: fileLink(repository, revision, domain.path),
    };
  });
  const records = [...entryRecords, ...domainRecords];
  const passages = [...entries.map(entryPassage), ...domainFiles.map(domainPassage)];
  const vectorSets = [];
  for (const [at, embedder] of embedders.entries()) {
    const vectors = await embedder.embedPassages(passages);
    vectorSets.push({
      id: embedder.id,
      model: embedder.model,
      modelRevision: embedder.modelRevision,
      modelSha256: embedder.modelSha256,
      dimensions: embedder.dimensions,
      metric: "cosine",
      queryPrefix: embedder.queryPrefix,
      thresholds: thresholds[at],
      vectors: records.map((record, i) => ({ key: record.key, vector: encodeVector(vectors[i]) })),
    });
  }
  return {
    formatVersion: FORMAT_VERSION,
    catalogRevision: revision,
    repository,
    generatedAt,
    catalog: {
      name: catalog.settings.name ?? "Architecture catalog",
      contactRoute: catalog.settings.contactRoute ?? "",
      vocabulary: vocabularyRecord(catalog.vocabulary),
    },
    records,
    vectorSets,
  };
}

/**
 * Checks an index before it can be published: it matches its schema (B19), and every record's
 * file exists at the index's revision (Q6).
 * @param {object} index
 * @param {{pathExists: (path: string) => boolean}} options  pathExists says whether a file exists
 *   at the index's revision.
 * @returns {string[]} One message per problem; [] when the index can be published.
 */
export function checkIndex(index, { pathExists }) {
  const problems = indexValidator()(index).map((message) => `schema: ${message}`);
  for (const record of index.records ?? []) {
    if (!pathExists(record.path)) problems.push(`record ${record.key}: ${record.path} does not exist at ${index.catalogRevision}`);
  }
  return problems;
}
