// The snapshot builder (C16, ADR 0007): a pure transform of a SemanticIndex into a
// CatalogSnapshot that meets the CatalogContract. It reads only the index, never the catalog's
// files, so the snapshot holds nothing the index lacks (Q4) and both name the same revision and
// links (B5). Fields are written in one fixed order with no time, so the same index always gives
// the same bytes (Q1).

import { CONTRACT_VERSION, MAX_BYTES, MAX_ENTRIES } from "./contract.mjs";
import { byKey } from "./order.mjs";

/** The contract's kind for each catalog entry kind (U9). */
export const KINDS = Object.freeze({ ArchitecturePattern: "pattern", TechnologyChoice: "technology" });

/** A snapshot over one of the CatalogContract's limits (Q3). */
export class SnapshotLimitError extends Error {
  /** @param {string} message  Names the limit and the actual size. */
  constructor(message) {
    super(message);
    this.name = "SnapshotLimitError";
  }
}

/**
 * What every entry's mapping may read besides its own record.
 * @typedef {object} SnapshotContext
 * @property {Map<string, object>} domains  Domain record by id.
 * @property {string} contact               The catalog's own contact route; "" when it has none.
 */

/**
 * B13: the concerns an entry inherits from its domains.
 * @param {object} record  An entry record.
 * @param {SnapshotContext} context
 * @returns {string[]} Every concern of each of the entry's domains, in domain order, each once.
 */
function inheritedConcerns(record, context) {
  const concerns = [];
  for (const { id } of record.domains ?? []) {
    for (const concern of context.domains.get(id)?.concerns ?? []) if (!concerns.includes(concern)) concerns.push(concern);
  }
  return concerns;
}

/**
 * B18: the owning domain, the first the entry lists.
 * @param {object} record  An entry record.
 * @param {SnapshotContext} context
 * @returns {{name: string, authority?: string, contact?: string}|null} name; authority when one is
 *   assigned; contact as the domain's contact route, or the catalog's when the domain has no
 *   authority, left out when that is empty too. Null when the entry has no domain.
 */
function owningDomain(record, context) {
  const first = (record.domains ?? [])[0];
  if (!first) return null;
  const contact = first.contactRoute || context.contact;
  return {
    name: first.name,
    ...(first.authority ? { authority: first.authority } : {}),
    ...(contact ? { contact } : {}),
  };
}

/**
 * Maps one entry record onto the contract's entry (B16 to B20). Optional fields with nothing to
 * hold are left out, never written empty (B19); status, sunset and the index's relationship
 * fields are never written (B20).
 * @param {object} record  An entry record of a SemanticIndex.
 * @param {SnapshotContext} context
 * @returns {object} The contract entry, with its fields in the fixed order.
 */
export function snapshotEntry(record, context) {
  const concerns = inheritedConcerns(record, context);
  const alternatives = (record.alternatives ?? []).map((alternative) => alternative.id);
  const domain = owningDomain(record, context);
  const considerations = record.agentConsiderations ?? [];
  const sources = record.sources ?? [];
  return {
    id: record.id,
    title: record.title,
    summary: record.summary,
    kind: KINDS[record.kind],
    strength: String(record.strength).toLowerCase(),
    link: record.link,
    applicability: (record.applicability ?? []).map(({ dimension, value }) => `${dimension}:${value}`),
    ...(concerns.length > 0 ? { concerns } : {}),
    ...(alternatives.length > 0 ? { alternatives } : {}),
    ...(domain ? { domain } : {}),
    ...(considerations.length > 0 ? { agentConsiderations: [...considerations] } : {}),
    ...(sources.length > 0 ? { sources: sources.map((source) => ({ ...source })) } : {}),
  };
}

/**
 * Maps the index's vocabulary onto the contract's: each dimension to its list of values (B4).
 * @param {object} index
 * @returns {Record<string, string[]>} In the index's dimension order.
 */
function vocabularyOf(index) {
  const vocabulary = index.catalog?.vocabulary ?? {};
  return Object.fromEntries(Object.entries(vocabulary).map(([dimension, { values }]) => [dimension, [...(values ?? [])]]));
}

/**
 * Transforms a SemanticIndex into a CatalogSnapshot (ADR 0007). Pure: reads only the index.
 * @param {object} index  A SemanticIndexFile of format 1.1.0 or later.
 * @returns {object} The snapshot, fields in the fixed order.
 */
export function buildSnapshot(index) {
  const contact = index.catalog?.contactRoute ?? "";
  /** @type {SnapshotContext} */
  const context = {
    domains: new Map(index.records.filter((record) => record.type === "domain").map((record) => [record.id, record])),
    contact,
  };
  const entries = index.records
    .filter((record) => record.type === "entry")
    .sort(byKey((record) => record.id))
    .map((record) => snapshotEntry(record, context));
  return {
    contractVersion: CONTRACT_VERSION,
    name: index.catalog.name,
    revision: index.catalogRevision,
    ...(contact ? { contact } : {}),
    vocabulary: vocabularyOf(index),
    entries,
  };
}

/**
 * Builds the snapshot and its file text, refusing one over the contract's limits (Q3).
 * @param {object} index
 * @returns {{snapshot: object, text: string}} text is JSON with two-space indentation and a
 *   final newline.
 * @throws {SnapshotLimitError} When it would hold more than MAX_ENTRIES entries or be more than
 *   MAX_BYTES bytes.
 */
export function renderSnapshot(index) {
  const snapshot = buildSnapshot(index);
  if (snapshot.entries.length > MAX_ENTRIES) {
    throw new SnapshotLimitError(`the snapshot would hold ${snapshot.entries.length} entries, over the CatalogContract's limit of ${MAX_ENTRIES}`);
  }
  const text = `${JSON.stringify(snapshot, null, 2)}\n`;
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes > MAX_BYTES) {
    throw new SnapshotLimitError(`the snapshot would be ${bytes} bytes, over the CatalogContract's limit of ${MAX_BYTES} bytes (5 MB)`);
  }
  return { snapshot, text };
}
