// The evidence logic (ADR 0015, 0016): the one place that knows what an ExtractRecord holds and
// what follows from it, so the review nudge, the reviewer notice, the index and the evidence block
// never disagree. An ExtractRecord is the catalog's own record of one GroupRepository's extract as
// a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
// that the caller passes the time in.

/** The record schemaVersion this toolkit writes and reads. */
export const RECORD_VERSION = 1;

/** The top-level fields of a record, in the order they are written; division is optional. */
export const RECORD_FIELDS = Object.freeze(["schemaVersion", "repository", "revision", "source", "exportedOn", "division", "facts", "reviews"]);

/** The fields of a record's source and division, in the order they are written. */
export const PINNED_FIELDS = Object.freeze(["repository", "commit"]);

/** The fields of one fact in a record; superseded is present only for a superseded fact. */
export const RECORD_FACT_FIELDS = Object.freeze(["id", "topic", "superseded"]);

/** The fields of a fact's superseded record. */
export const SUPERSEDED_FIELDS = Object.freeze(["cause", "replacedBy"]);

/** The fields of one FactReview, in the order they are written. */
export const REVIEW_FIELDS = Object.freeze(["fact", "reason", "reviewer", "date"]);

/** A fact id: F followed by a number that does not start with 0. */
export const FACT_ID = /^F[1-9]\d*$/;

/** A full commit: 40 or 64 lowercase hexadecimal characters. */
export const FULL_COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * The key a GroupRepository's record is filed under: the repository in lowercase, with every run of
 * characters other than letters, digits, dots and hyphens replaced by one hyphen, and no hyphen at
 * either end.
 * @param {string} repository  The GroupRepository as citations name it.
 * @returns {string} Such as "example-org-payments-group" for "example-org/payments-group".
 * @throws {Error} When nothing is left of the repository.
 */
export function recordKey(repository) {
  const key = String(repository).toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "");
  if (key === "" || /^\.+$/.test(key)) throw new Error(`"${repository}" gives no usable record name`);
  return key;
}

/**
 * @param {string} id  A fact id such as F12.
 * @returns {number} Its number, 12.
 */
export function factNumber(id) {
  return Number(String(id).slice(1));
}

/** The comment that opens every record file. */
export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record; run it again rather than editing this file.";

/**
 * Builds a group's record from a fetch of its extract (B1). Reviews of the record it replaces are
 * kept for facts still in force and dropped for the rest (B8).
 * @param {object} input
 * @param {string} input.repository  The GroupRepository as citations name it.
 * @param {string} input.revision    The full commit fetched.
 * @param {import("./extract.mjs").Extract} input.extract  The extract read at that revision, with
 *   no problems.
 * @param {string} input.exportedOn  YYYY-MM-DD: the date of the last commit at the revision that
 *   changed the extract.
 * @param {{repository: string, commit: string}|null} [input.division]  The division the group's own
 *   configuration names, or null.
 * @param {Record<string, any>|null} [input.previous]  The record this one replaces, or null.
 * @returns {Record<string, any>} The record, with facts and reviews sorted by fact number.
 */
export function recordFromExtract({ repository, revision, extract, exportedOn, division = null, previous = null }) {
  const facts = extract.pages
    .flatMap((page) => page.facts.map((fact) => ({ id: fact.id, topic: page.topic, superseded: fact.superseded })))
    .sort((a, b) => factNumber(a.id) - factNumber(b.id))
    .map(({ id, topic, superseded }) => (superseded === null ? { id, topic } : { id, topic, superseded: { cause: superseded.cause, replacedBy: [...superseded.replacements] } }));
  const inForce = new Set(facts.filter((fact) => fact.superseded === undefined).map((fact) => fact.id));
  const reviews = (Array.isArray(previous?.reviews) ? previous.reviews : [])
    .filter((review) => inForce.has(review?.fact))
    .map(({ fact, reason, reviewer, date }) => ({ fact, reason, reviewer, date }))
    .sort((a, b) => factNumber(a.fact) - factNumber(b.fact));
  return {
    schemaVersion: RECORD_VERSION,
    repository,
    revision,
    source: { repository: extract.source.repository, commit: extract.source.commit },
    exportedOn,
    ...(division === null ? {} : { division: { repository: division.repository, commit: division.commit } }),
    facts,
    reviews,
  };
}

/**
 * Writes a record as its file's text: fixed field order, one fact or review per line, every string
 * JSON-quoted, so the same record always gives the same bytes (Q2).
 * @param {Record<string, any>} record  As recordFromExtract builds it.
 * @returns {string} The file's text, ending in a newline.
 */
export function renderRecord(record) {
  const q = (value) => JSON.stringify(value);
  const pinned = (name, value) => [`${name}:`, `  repository: ${q(value.repository)}`, `  commit: ${q(value.commit)}`];
  const fact = ({ id, topic, superseded }) => {
    const sup = superseded === undefined ? "" : `, superseded: {cause: ${q(superseded.cause)}, replacedBy: [${superseded.replacedBy.map(q).join(", ")}]}`;
    return `  - {id: ${q(id)}, topic: ${q(topic)}${sup}}`;
  };
  const review = ({ fact: id, reason, reviewer, date }) => `  - {fact: ${q(id)}, reason: ${q(reason)}, reviewer: ${q(reviewer)}, date: ${q(date)}}`;
  return [
    RECORD_HEADER,
    `schemaVersion: ${record.schemaVersion}`,
    `repository: ${q(record.repository)}`,
    `revision: ${q(record.revision)}`,
    ...pinned("source", record.source),
    `exportedOn: ${q(record.exportedOn)}`,
    ...(record.division === undefined ? [] : pinned("division", record.division)),
    ...(record.facts.length === 0 ? ["facts: []"] : ["facts:", ...record.facts.map(fact)]),
    ...(record.reviews.length === 0 ? ["reviews: []"] : ["reviews:", ...record.reviews.map(review)]),
    "",
  ].join("\n");
}
