// The evidence logic (ADR 0015, 0016): the one place that knows what an ExtractRecord holds and
// what follows from it, so the review nudge, the reviewer notice, the index and the evidence block
// never disagree. An ExtractRecord is the catalog's own record of one GroupRepository's extract as
// a maintainer last fetched it. Everything here is pure: no file, network or clock access, except
// that the caller passes the time in.

import { describeValue } from "./findings.mjs";
import { daysSince } from "./rules/stale-authority.mjs";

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
export const RECORD_HEADER = "# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record, which keeps every review on a refresh; it may also be edited by hand.";

/**
 * @param {string} id  A fact id, or anything a hand-written review gives as one.
 * @returns {number} Its number for sorting; Infinity when it is not a fact id, so such reviews sort
 *   last, in the order they were written.
 */
function reviewOrder(id) {
  return typeof id === "string" && FACT_ID.test(id) ? factNumber(id) : Infinity;
}

/**
 * @param {Record<string, any>} review  A review as a record holds it.
 * @returns {Record<string, any>} Its fact and whichever of reason, reviewer and date it has, in
 *   the order they are written.
 */
function reviewFields(review) {
  return Object.fromEntries(REVIEW_FIELDS.filter((field) => review[field] !== undefined && review[field] !== null).map((field) => [field, review[field]]));
}

/**
 * Sorts reviews by fact number, keeping the written order among equals.
 * @param {Record<string, any>[]} reviews
 * @returns {Record<string, any>[]} A new sorted list.
 */
export function sortReviews(reviews) {
  return [...reviews].sort((a, b) => reviewOrder(a.fact) - reviewOrder(b.fact));
}

/**
 * Builds a group's record from a fetch of its extract (B1). Every review of the record it replaces
 * is kept, whatever has happened to its fact (B8); only an entry that is not a mapping with a fact
 * cannot be written back and is left out.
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
  const reviews = sortReviews(
    (Array.isArray(previous?.reviews) ? previous.reviews : [])
      .filter((review) => review !== null && typeof review === "object" && !Array.isArray(review) && typeof review.fact === "string")
      .map(reviewFields),
  );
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
  const review = (item) => `  - {${REVIEW_FIELDS.filter((field) => item[field] !== undefined).map((field) => `${field}: ${q(item[field])}`).join(", ")}}`;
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

/**
 * Names a record's group as nudge messages show it: with the division its extract came through,
 * when the record names one (B9).
 * @param {import("./types.mjs").RecordFile} record  A readable record.
 * @returns {string} "owner/name", or "owner/name (via <division> at <short commit>)".
 */
export function groupName(record) {
  const { repository, division } = record.data;
  if (division === null || typeof division !== "object" || typeof division.repository !== "string") return repository;
  return `${repository} (via ${division.repository} at ${String(division.commit).slice(0, 7)})`;
}

/** The default of evidence.oldAfterDays: how many days after the extract last changed a record counts as old (B5, B22). */
export const OLD_AFTER_DAYS = 90;

/** The default of evidence.listedFactIds: how many fact ids an awaiting-review warning lists before it says how many more there are (B3, B22). */
export const AWAITING_LISTED = 10;

/** The settings the evidence section of catalog/catalog.yml holds (B22). */
export const EVIDENCE_SETTINGS = Object.freeze(["oldAfterDays", "listedFactIds"]);

/**
 * Reads the evidence section of catalog/catalog.yml (B22). Each setting is a whole number of 0 or
 * more; a value that is not falls back to its default with a problem the record shape rule reports
 * as a warning, so a setting can never fail a check.
 * @param {Record<string, any>|null|undefined} settings  catalog/catalog.yml, as the catalog loaded it.
 * @returns {{oldAfterDays: number, listedFactIds: number, problems: {item: string, message: string}[]}}
 *   oldAfterDays 0 turns the old-extract warning off; listedFactIds 0 lists every id.
 */
export function evidenceSettings(settings) {
  const section = settings?.evidence;
  const result = { oldAfterDays: OLD_AFTER_DAYS, listedFactIds: AWAITING_LISTED, problems: [] };
  if (section === undefined || section === null) return result;
  if (typeof section !== "object" || Array.isArray(section)) {
    result.problems.push({ item: "evidence", message: `expected ${EVIDENCE_SETTINGS.join(" and ")}; found ${describeValue(section)}, so the defaults are used` });
    return result;
  }
  const read = (name, unit, fallback) => {
    if (!Object.hasOwn(section, name)) return fallback;
    const value = section[name];
    if (Number.isInteger(value) && value >= 0) return value;
    result.problems.push({ item: `evidence.${name}`, message: `expected a whole number of ${unit}, 0 or more; found ${describeValue(value)}, so the default of ${fallback} is used` });
    return fallback;
  };
  result.oldAfterDays = read("oldAfterDays", "days", OLD_AFTER_DAYS);
  result.listedFactIds = read("listedFactIds", "ids", AWAITING_LISTED);
  for (const name of Object.keys(section)) {
    if (!EVIDENCE_SETTINGS.includes(name)) result.problems.push({ item: `evidence.${name}`, message: `evidence holds only ${EVIDENCE_SETTINGS.join(" and ")}, so this setting is ignored` });
  }
  return result;
}

/**
 * @param {import("./types.mjs").RecordFile} record
 * @returns {boolean} Whether the record can be counted at all: it parsed as a mapping, has this
 *   toolkit's schemaVersion and names a repository.
 */
export function isReadableRecord(record) {
  const data = record.data;
  return data !== null && data.schemaVersion === RECORD_VERSION && typeof data.repository === "string" && data.repository.trim() !== "";
}

/**
 * A repository name as every comparison here sees it: in lowercase, as GitHub compares repository
 * names (B14).
 * @param {unknown} repository  A repository as a record or citation writes it.
 * @returns {string} The name in lowercase.
 */
export function sameName(repository) {
  return String(repository).toLowerCase();
}

/**
 * The records every count reads (B11, ADR 0015). A record that cannot be counted, or that names the
 * same repository as another record (compared without regard to case), is left out, as if its group
 * were unrecorded; the record shape rule warns about each one. Nothing about a record ever fails a
 * check.
 * @param {import("./types.mjs").Catalog} catalog
 * @returns {import("./types.mjs").RecordFile[]} The usable records, in path order.
 */
export function usableRecords(catalog) {
  const readable = (catalog.extractRecords ?? []).filter(isReadableRecord);
  const named = new Map();
  for (const record of readable) {
    const name = sameName(record.data.repository);
    named.set(name, (named.get(name) ?? 0) + 1);
  }
  return readable.filter((record) => named.get(sameName(record.data.repository)) === 1);
}

/**
 * @param {import("./types.mjs").RecordFile} record
 * @returns {{id: string, topic?: string, superseded?: {cause?: string, replacedBy?: string[]}}[]}
 *   Its facts whose id is F and a number, in file order; any other fact is skipped (B11).
 */
function recordFacts(record) {
  return (Array.isArray(record.data.facts) ? record.data.facts : []).filter((fact) => fact !== null && typeof fact === "object" && typeof fact.id === "string" && FACT_ID.test(fact.id));
}

/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {object[]} The entry's citations that name an ExtractedFact, in file order.
 */
export function factCitations(entry) {
  const sources = Array.isArray(entry.doc?.frontmatter?.sources) ? entry.doc.frontmatter.sources : [];
  return sources.filter((source) => source !== null && typeof source === "object" && Object.hasOwn(source, "fact"));
}

/**
 * Says what the catalog's records know of one fact citation.
 * @param {object} citation  A citation that names a fact.
 * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
 * @returns {{state: "in-force"|"superseded"|"unrecorded", record?: import("./types.mjs").RecordFile, cause?: string, replacedBy?: string[]}}
 *   unrecorded when no record names the citation's repository, or its record does not hold the fact.
 */
export function citationState(citation, records) {
  const record = records.find((item) => sameName(item.data.repository) === sameName(citation.repository));
  const fact = record === undefined ? undefined : recordFacts(record).find((item) => item.id === citation.fact);
  if (fact === undefined) return { state: "unrecorded" };
  if (fact.superseded === undefined) return { state: "in-force", record };
  const replacedBy = Array.isArray(fact.superseded?.replacedBy) ? fact.superseded.replacedBy.map(String) : [];
  return { state: "superseded", record, cause: String(fact.superseded?.cause), replacedBy };
}

/**
 * The facts of a record that await review: in force, cited by no entry, and covered by no FactReview (B3, B7, B8).
 * @param {import("./types.mjs").RecordFile} record
 * @param {import("./types.mjs").EntryFile[]} entries  Every entry of the catalog.
 * @returns {string[]} Fact ids, sorted by number.
 */
export function awaitingReview(record, entries) {
  const repository = sameName(record.data.repository);
  const cited = new Set(entries.flatMap(factCitations).filter((citation) => sameName(citation.repository) === repository).map((citation) => String(citation.fact)));
  const reviewed = new Set((Array.isArray(record.data.reviews) ? record.data.reviews : []).map((review) => review?.fact));
  return recordFacts(record)
    .filter((fact) => fact.superseded === undefined && !cited.has(fact.id) && !reviewed.has(fact.id))
    .map((fact) => fact.id)
    .sort((a, b) => factNumber(a) - factNumber(b));
}

/**
 * @param {import("./types.mjs").RecordFile} record
 * @param {Date} now
 * @param {number} [oldAfterDays]  From evidenceSettings; 0 means no extract is ever old (B22).
 * @returns {number|null} How many days ago the extract last changed, when that is more than
 *   oldAfterDays; null otherwise, or when the date is not a real one (B5).
 */
export function oldAge(record, now, oldAfterDays = OLD_AFTER_DAYS) {
  if (oldAfterDays === 0) return null;
  const days = daysSince(record.data.exportedOn, now);
  return days !== null && days > oldAfterDays ? days : null;
}

/**
 * Everything the nudge knows about a catalog, from one pass over its records and entries (B3–B6, B10).
 * @param {import("./types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {{
 *   awaiting: {record: import("./types.mjs").RecordFile, facts: string[]}[],
 *   superseded: {entry: import("./types.mjs").EntryFile, fact: string, record: import("./types.mjs").RecordFile, cause: string, replacedBy: string[]}[],
 *   old: {record: import("./types.mjs").RecordFile, days: number}[],
 *   unrecorded: string[],
 * }} awaiting and old in record path order; superseded in entry path order, each fact of an entry
 *   once; unrecorded is the cited group repositories that have no record, in lowercase and sorted.
 */
export function evidenceSummary(catalog, now) {
  const records = usableRecords(catalog);
  const entries = catalog.entries ?? [];
  const { oldAfterDays } = evidenceSettings(catalog.settings);
  const awaiting = records.map((record) => ({ record, facts: awaitingReview(record, entries) })).filter((item) => item.facts.length > 0);
  const old = records.map((record) => ({ record, days: oldAge(record, now, oldAfterDays) })).filter((item) => item.days !== null);
  const superseded = [];
  const unrecorded = new Set();
  for (const entry of entries) {
    const seen = new Set();
    for (const citation of factCitations(entry)) {
      const known = citationState(citation, records);
      if (known.state === "superseded" && !seen.has(String(citation.fact))) {
        seen.add(String(citation.fact));
        superseded.push({ entry, fact: String(citation.fact), record: known.record, cause: known.cause, replacedBy: known.replacedBy });
      }
      if (!records.some((record) => sameName(record.data.repository) === sameName(citation.repository))) unrecorded.add(sameName(citation.repository));
    }
  }
  return { awaiting, superseded, old, unrecorded: [...unrecorded].sort() };
}

/**
 * The cited-by rollup of one entry (B14, B15, B16, ADR 0016): how many distinct SourceRepository
 * values, compared without regard to case, its fact citations name, leaving out every citation of a fact
 * that its group's record shows superseded. A citation of a group with no record counts, as it was in
 * force when cited.
 * @param {import("./types.mjs").EntryFile} entry
 * @param {import("./types.mjs").RecordFile[]} records  From usableRecords.
 * @returns {number|null} The count, which may be 0; null when the entry cites no fact.
 */
export function rollup(entry, records) {
  const citations = factCitations(entry);
  if (citations.length === 0) return null;
  const counted = citations.filter((citation) => citationState(citation, records).state !== "superseded");
  return new Set(counted.map((citation) => sameName(citation.sourceRepository))).size;
}
