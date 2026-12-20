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
