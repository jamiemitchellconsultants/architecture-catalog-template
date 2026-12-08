// The reference search (C9): entries and domains are ranked together by cosine similarity to the
// query, results below the vector set's relevance threshold are left out (B17), a domain is
// returned as a domain (B42), and when no entry passes, the closest domains are named so the
// developer knows whom to ask (B41). Results whose scores differ by less than the vector set's tie
// margin are treated as equally relevant, and the stronger guidance is listed first (B23). A
// search can be narrowed to entries of given strengths and
// applicability tags (B18). Results are written as plain text that states strength in words and
// names the CatalogRevision searched (B15, Q7).

import { canRun } from "./embedders/index.mjs";
import { decodeVector, dot } from "./embedders/vectors.mjs";
import { STRENGTHS } from "./model.mjs";
import { compareOrdinal } from "./order.mjs";

/** How many results a search shows unless told otherwise. */
export const DEFAULT_LIMIT = 5;

/** How many domains are named when no entry passes the relevance threshold (B41). */
export const CLOSEST_DOMAINS = 3;

/** @type {WeakMap<object, Map<string, Float32Array>>} Decoded vectors, by vector set. */
const decoded = new WeakMap();

/**
 * What a search is narrowed to (B18).
 * @typedef {object} Filters
 * @property {string[]} strengths  GuidanceStrength values; an entry must have one of them. Empty
 *   means any strength.
 * @property {{dimension: string, value: string}[]} tags  ApplicabilityTags; an entry must have
 *   every one of them. Empty means any tags.
 */

/** No filters: every entry and domain can be found. */
export const NO_FILTERS = Object.freeze({ strengths: Object.freeze([]), tags: Object.freeze([]) });

/**
 * Reads an applicability tag as the search command takes it.
 * @param {string} text  "dimension:value", such as "workload-type:batch"; spaces around either
 *   part are ignored.
 * @returns {{dimension: string, value: string}}
 * @throws {Error} When the text is not a dimension and a value separated by a colon.
 */
export function parseTag(text) {
  const at = text.indexOf(":");
  const dimension = at < 0 ? "" : text.slice(0, at).trim();
  const value = at < 0 ? "" : text.slice(at + 1).trim();
  if (dimension === "" || value === "") throw new Error(`a tag is written dimension:value, such as workload-type:batch; found "${text}"`);
  return { dimension, value };
}

/**
 * @param {Filters} filters
 * @returns {boolean} Whether any strength or tag is given.
 */
export function hasFilters(filters) {
  return filters.strengths.length > 0 || filters.tags.length > 0;
}

/**
 * Says whether a record passes the filters (B18). With no filters every record passes; with any,
 * only entries do, so domains are left out.
 * @param {object} record  An entry or domain record.
 * @param {Filters} filters
 * @returns {boolean}
 */
export function matchesFilters(record, filters) {
  if (!hasFilters(filters)) return true;
  if (record.type !== "entry") return false;
  if (filters.strengths.length > 0 && !filters.strengths.includes(record.strength)) return false;
  const tags = record.applicability ?? [];
  return filters.tags.every(({ dimension, value }) => tags.some((tag) => tag.dimension === dimension && tag.value === value));
}

/**
 * One ranked record.
 * @typedef {object} ScoredRecord
 * @property {object} record  An entry or domain record from the index.
 * @property {number} score   Its cosine similarity to the query.
 */

/**
 * What a search found.
 * @typedef {object} Ranking
 * @property {ScoredRecord[]} results         Records at or above the relevance threshold, best
 *   first, with the stronger guidance first among those within the tie margin, at most the limit.
 * @property {ScoredRecord[]} closestDomains  When no entry passes the threshold, the domains
 *   closest to the query, best first, at most three; otherwise [].
 * @property {object} vectorSet               The vector set searched.
 */

/**
 * @param {object} index  A SemanticIndexFile.
 * @param {string} id     A vector set's id.
 * @returns {object} The vector set.
 * @throws {Error} When the index has no vector set with that id.
 */
export function vectorSetFor(index, id) {
  const set = (index.vectorSets ?? []).find((candidate) => candidate.id === id);
  if (!set) throw new Error(`the index has no vector set "${id}"; it has: ${vectorSetIds(index)}`);
  return set;
}

/**
 * Chooses the vector set to search.
 * @param {object} index      A SemanticIndexFile.
 * @param {string} [wanted]   A vector set's id; by default, the first one this toolkit can run.
 * @returns {object} The vector set.
 * @throws {Error} When the wanted set is missing, or the index has none this toolkit can run.
 */
export function chooseVectorSet(index, wanted) {
  if (wanted !== undefined) return vectorSetFor(index, wanted);
  const set = (index.vectorSets ?? []).find((candidate) => canRun(candidate.id));
  if (!set) {
    throw new Error(
      `the index has no vector set this toolkit can search (it has: ${vectorSetIds(index)}). An index with none was published before search by meaning; otherwise pull the catalog repository for a newer toolkit`,
    );
  }
  return set;
}

/**
 * @param {object} index
 * @returns {string} The ids of the index's vector sets, or "none".
 */
function vectorSetIds(index) {
  const ids = (index.vectorSets ?? []).map((set) => set.id);
  return ids.length > 0 ? ids.join(", ") : "none";
}

/**
 * @param {object} vectorSet
 * @returns {Map<string, Float32Array>} Record key → vector, decoded once per vector set.
 */
function vectorsOf(vectorSet) {
  if (!decoded.has(vectorSet)) decoded.set(vectorSet, new Map(vectorSet.vectors.map(({ key, vector }) => [key, decodeVector(vector)])));
  return decoded.get(vectorSet);
}

/**
 * @param {object} record  An entry or domain record.
 * @returns {number} Its place when scores tie: Required 0, Preferred 1, Permitted 2,
 *   Discouraged 3, Prohibited 4, and a domain after every entry (B24).
 */
function strengthRank(record) {
  const at = record.type === "entry" ? STRENGTHS.indexOf(record.strength) : -1;
  return at < 0 ? STRENGTHS.length : at;
}

/**
 * Lists the stronger guidance first among results that are equally relevant (B23). Walking the
 * results best first, each run starts at a result and holds every following result whose score
 * is less than the tie margin below the run's first score. Within a run, results are ordered by
 * strength, strongest first, and then by score.
 * @param {ScoredRecord[]} scored  Sorted by score, best first.
 * @param {number} tieMargin  A cosine similarity; 0 or less leaves the order as it is.
 * @returns {ScoredRecord[]} A new array.
 */
export function applyTieMargin(scored, tieMargin) {
  if (!(tieMargin > 0)) return [...scored];
  const ordered = [];
  let start = 0;
  while (start < scored.length) {
    let end = start + 1;
    while (end < scored.length && scored[start].score - scored[end].score < tieMargin) end += 1;
    const run = scored
      .slice(start, end)
      .sort((a, b) => strengthRank(a.record) - strengthRank(b.record) || b.score - a.score || compareOrdinal(a.record.key, b.record.key));
    ordered.push(...run);
    start = end;
  }
  return ordered;
}

/**
 * Ranks the index's records against a query vector.
 * @param {object} index            A SemanticIndexFile.
 * @param {string} vectorSetId      The vector set the query vector belongs to.
 * @param {ArrayLike<number>} queryVector  The normalised query vector, made by that set's embedder.
 * @param {{limit?: number, filters?: Filters}} [options]  limit defaults to DEFAULT_LIMIT;
 *   filters to NO_FILTERS. Filters narrow the results; the closest domains are still named when no
 *   entry passes, so the developer knows whom to ask.
 * @returns {Ranking}
 * @throws {Error} When the vector set is missing or its dimensions differ from the query's.
 */
export function rank(index, vectorSetId, queryVector, { limit = DEFAULT_LIMIT, filters = NO_FILTERS } = {}) {
  const vectorSet = vectorSetFor(index, vectorSetId);
  if (queryVector.length !== vectorSet.dimensions) {
    throw new Error(`the query has ${queryVector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = vectorsOf(vectorSet);
  const scored = index.records
    .filter((record) => vectors.has(record.key))
    .map((record) => ({ record, score: dot(queryVector, vectors.get(record.key)) }))
    .sort((a, b) => b.score - a.score || compareOrdinal(a.record.key, b.record.key));
  const passing = applyTieMargin(
    scored.filter(({ record, score }) => score >= vectorSet.thresholds.relevance && matchesFilters(record, filters)),
    vectorSet.thresholds.tieMargin,
  );
  const anyEntry = passing.some(({ record }) => record.type === "entry");
  return {
    results: passing.slice(0, limit),
    closestDomains: anyEntry ? [] : scored.filter(({ record }) => record.type === "domain").slice(0, CLOSEST_DOMAINS),
    vectorSet,
  };
}

/**
 * Embeds a query and ranks the index against it.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, query: string, limit?: number, filters?: Filters}} input
 *   The embedder must be the one that made the vector set with its id.
 * @returns {Promise<Ranking>}
 * @throws {Error} When the index has no vector set for the embedder.
 */
export async function searchWith({ index, embedder, query, limit = DEFAULT_LIMIT, filters = NO_FILTERS }) {
  const vector = await embedder.embedQuery(query);
  return rank(index, embedder.id, vector, { limit, filters });
}

/** What the search says when no entry passes the relevance threshold (B17). */
export const NO_MATCH =
  "No catalog entry matched closely enough. Try describing what you need differently, for example the problem you want to solve.";

/** What the search says when no entry passing the filters is close enough (B18). */
export const NO_FILTERED_MATCH =
  "No catalog entry that passes the filters matched closely enough. Try fewer filters, or describe what you need differently.";

/**
 * @param {Filters} filters
 * @returns {string} The filters in words, such as "strength Preferred or Permitted, tag
 *   workload-type: batch".
 */
export function describeFilters(filters) {
  const parts = [];
  if (filters.strengths.length > 0) parts.push(`strength ${filters.strengths.join(" or ")}`);
  for (const { dimension, value } of filters.tags) parts.push(`tag ${dimension}: ${value}`);
  return parts.join(", ");
}

/**
 * Says who answers for a domain.
 * @param {{authority: string|null, contactRoute: string|null}} domain
 * @param {string} catalogRoute  The catalog's own contact route, for a domain with no authority (B46).
 * @returns {string} "<authority>, through <route>", "<authority>", or "no authority assigned yet;
 *   ask the catalog: <catalog route>".
 */
export function authorityText(domain, catalogRoute) {
  if (!domain.authority) return `no authority assigned yet; ask the catalog: ${catalogRoute}`;
  return domain.contactRoute ? `${domain.authority}, through ${domain.contactRoute}` : domain.authority;
}

/**
 * @param {object} record  An entry or domain record.
 * @param {number} position  Its place in the results, from 1.
 * @param {string} catalogRoute
 * @returns {string[]} The result's lines: a numbered first line, then lines indented to match.
 */
function resultLines(record, position, catalogRoute) {
  const pad = " ".repeat(`${position}. `.length);
  if (record.type === "domain") {
    const authority = authorityText(record, catalogRoute);
    return [
      `${position}. Domain: ${record.name}`,
      ...(record.description ? [`${pad}${record.description}`] : []),
      `${pad}${record.authority ? "Authority" : "Who to ask"}: ${authority}`,
      `${pad}${record.link}`,
    ];
  }
  const lines = [`${position}. ${record.title} — ${record.kind}, strength: ${record.strength}`, `${pad}id: ${record.id}`];
  if (record.summary) lines.push(`${pad}${record.summary}`);
  for (const domain of record.domains) lines.push(`${pad}Who to ask: ${domain.name} — ${authorityText(domain, catalogRoute)}`);
  if (record.alternatives?.length > 0) {
    lines.push(`${pad}Recorded alternatives: ${record.alternatives.map((alt) => `${alt.id} (${alt.strength})`).join(", ")}`);
  }
  lines.push(`${pad}${record.link}`);
  return lines;
}

/**
 * Writes a search's results as plain text (B15, B17, B18, B41, B42, Q7).
 * @param {{index: object, source: {tag?: string, indexFile?: string}, query: string, ranking: Ranking, filters?: Filters}} input
 *   source names the release the index came from, or the local index file.
 * @returns {string} Whole lines: the revision searched and the query, and on the next line the
 *   filters when there are any, then the results; when no entry passed, the no-match message and
 *   the closest domains with whom to ask.
 */
export function formatResults({ index, source, query, ranking, filters = NO_FILTERS }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const catalogRoute = index.catalog?.contactRoute ?? "";
  const heading = `Catalog revision ${revision} (${from}), searched for: "${query}"`;
  const blocks = [hasFilters(filters) ? `${heading}\nOnly entries with ${describeFilters(filters)}` : heading];
  ranking.results.forEach(({ record }, i) => blocks.push(resultLines(record, i + 1, catalogRoute).join("\n")));
  if (!ranking.results.some(({ record }) => record.type === "entry")) {
    const domains = ranking.closestDomains.map(({ record }) => `  - ${record.name}: ${authorityText(record, catalogRoute)}`);
    blocks.push([hasFilters(filters) ? NO_FILTERED_MATCH : NO_MATCH, ...(domains.length > 0 ? ["Closest guidance domains to ask:", ...domains] : [])].join("\n"));
  }
  return `${blocks.join("\n\n")}\n`;
}
