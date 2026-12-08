// The search quality measure (Q3): how many reference queries find their expected record among
// the first five results of the index just built. Publication attaches the report to every
// release; it never fails publication on the score, so maintainers tune by pull request.

import { parse } from "yaml";
import { searchWith } from "./search.mjs";

/** A query counts as found when its record is among this many results. */
export const TOP = 5;

/** Q3's target share of queries found. */
export const TARGET = 0.8;

/** Q3's smallest reference set. */
export const MINIMUM_QUERIES = 30;

/** The number of entries from which Q3's target is in force. Below it, an index holds so few
 * records that every query lands in the first five, so the report only states the measure. */
export const TARGET_FROM_ENTRIES = 30;

/**
 * @param {{records: {type: string}[]}} index
 * @returns {number} How many entries, not domains, the index holds.
 */
export function entryCount(index) {
  return index.records.filter((record) => record.type === "entry").length;
}

/**
 * One reference query.
 * @typedef {object} ReferenceQuery
 * @property {string} query   The query, in a developer's words.
 * @property {string} expect  The record that should be found: entry:<id> or domain:<id>.
 */

/**
 * One query's outcome.
 * @typedef {object} QueryOutcome
 * @property {string} query
 * @property {string} expect
 * @property {number|null} rank  Its place among the first five results from 1, or null.
 * @property {boolean} inIndex   Whether the index holds the expected record at all.
 */

/**
 * Reads the reference query set.
 * @param {string} text  The text of catalog/reference-queries.yml.
 * @returns {ReferenceQuery[]} The queries; empty for `queries: []` (U7).
 * @throws {Error} When the file has no queries list, or a query has no text or a malformed expect.
 */
export function readQueries(text) {
  const queries = parse(text)?.queries;
  if (!Array.isArray(queries)) throw new Error("the reference query set has no queries list");
  return queries.map((item, at) => {
    if (typeof item?.query !== "string" || item.query.trim() === "") throw new Error(`reference query ${at + 1} has no query text`);
    if (!/^(entry|domain):[a-z][a-z0-9-]*$/.test(String(item.expect))) {
      throw new Error(`reference query ${at + 1} must expect entry:<id> or domain:<id>, not "${item.expect}"`);
    }
    return { query: item.query, expect: item.expect };
  });
}

/**
 * Runs every reference query against an index.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, queries: ReferenceQuery[]}} input
 * @returns {Promise<{outcomes: QueryOutcome[], found: number}>} One outcome per query, in order,
 *   and how many were found in the first five.
 */
export async function measureQuality({ index, embedder, queries }) {
  const keys = new Set(index.records.map((record) => record.key));
  const outcomes = [];
  for (const { query, expect } of queries) {
    const { results } = await searchWith({ index, embedder, query, limit: TOP });
    const at = results.findIndex(({ record }) => record.key === expect);
    outcomes.push({ query, expect, rank: at === -1 ? null : at + 1, inIndex: keys.has(expect) });
  }
  return { outcomes, found: outcomes.filter((outcome) => outcome.rank !== null).length };
}

/**
 * Writes the quality report.
 * @param {{index: object, vectorSet: object, outcomes: QueryOutcome[], found: number}} input
 * @returns {string} Markdown: the revision and vector set, the share found, the notes on Q3's
 *   size and target, whether the target is in force yet, and one table row per query.
 */
export function renderQualityReport({ index, vectorSet, outcomes, found }) {
  const total = outcomes.length;
  const entries = entryCount(index);
  const inForce = entries >= TARGET_FROM_ENTRIES
    ? `- The target is in force: the catalog holds ${entries} entries, at least ${TARGET_FROM_ENTRIES}.`
    : `- The target is not yet in force: it applies once the catalog holds at least ${TARGET_FROM_ENTRIES} entries, and it holds ${entries}.`;
  if (total === 0) {
    return [
      "# Search quality report",
      "",
      `Catalog revision ${index.catalogRevision}, vector set ${vectorSet.id}, relevance threshold ${vectorSet.thresholds.relevance}.`,
      "",
      "Reference queries: 0. There are no reference queries to measure; add some to catalog/reference-queries.yml.",
      "",
      inForce,
      "",
    ].join("\n");
  }
  const percent = Math.round((found / total) * 100);
  const cell = (text) => String(text).replaceAll("|", "\\|");
  const rank = (outcome) => (outcome.rank !== null ? String(outcome.rank) : outcome.inIndex ? `not in top ${TOP}` : "not in the index");
  return [
    "# Search quality report",
    "",
    `Catalog revision ${index.catalogRevision}, vector set ${vectorSet.id}, relevance threshold ${vectorSet.thresholds.relevance}.`,
    "",
    `Reference queries: ${total}. Found in the first ${TOP} results: ${found} (${percent}%).`,
    "",
    `- Q3 needs at least ${MINIMUM_QUERIES} queries; this set has ${total}.`,
    `- The ${Math.round(TARGET * 100)}% target is ${found / total >= TARGET ? "met" : "not met"}.`,
    inForce,
    "",
    "| Query | Expected | Rank |",
    "| --- | --- | --- |",
    ...outcomes.map((outcome) => `| ${cell(outcome.query)} | ${outcome.expect} | ${rank(outcome)} |`),
    "",
  ].join("\n");
}
