// The shape of an ExtractRecord (B11, B23, ADR 0015). import-record writes records and a maintainer
// may write or correct one by hand, so every problem is a warning, never an error: the item at
// fault is skipped, and a record that cannot be counted at all is left out of every count, as if its
// group were unrecorded. What the evidence a record holds means is reported by the evidence-review
// rule, also as warnings.

import { finding, describeValue } from "../findings.mjs";
import { SUPERSEDING_CAUSES, TOPICS } from "../extract.mjs";
import { FILES } from "../paths.mjs";
import { evidenceSettings, FACT_ID, FULL_COMMIT, isReadableRecord, PINNED_FIELDS, RECORD_FACT_FIELDS, RECORD_FIELDS, RECORD_VERSION, recordKey, REVIEW_FIELDS, SUPERSEDED_FIELDS } from "../evidence.mjs";

const RULE = "extract-records";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOPIC_IDS = TOPICS.map((topic) => topic.id);

/** Ends the message of a problem that leaves a whole record out of every count. */
const LEFT_OUT = "so the record is left out of every count, as if its group were unrecorded";

/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a YYYY-MM-DD string naming a real calendar date.
 */
export function isRealDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a mapping: an object that is not an array.
 */
function isMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a string with something other than spaces in it.
 */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Checks one record's shape.
 * @param {import("../types.mjs").RecordFile} record  A record whose data parsed as a mapping.
 * @returns {import("../types.mjs").Finding[]} Warnings, each naming the field.
 */
function checkRecord(record) {
  const { path, data } = record;
  const out = [];
  const fail = (item, message) => out.push(finding(RULE, path, item, message, "warning"));
  for (const field of Object.keys(data)) {
    if (!RECORD_FIELDS.includes(field)) fail(field, `an ExtractRecord has no field "${field}", so the toolkit ignores it; it reads ${RECORD_FIELDS.join(", ")}`);
  }
  for (const field of RECORD_FIELDS.filter((name) => !["division", "schemaVersion", "repository"].includes(name))) {
    if (!Object.hasOwn(data, field)) fail(field, "missing");
  }
  if (data.schemaVersion !== RECORD_VERSION) {
    fail("schemaVersion", `this toolkit reads ExtractRecord version ${RECORD_VERSION}; found ${describeValue(data.schemaVersion)}, ${LEFT_OUT}`);
  }
  if (!isText(data.repository)) fail("repository", `expected the GroupRepository as citations name it; found ${describeValue(data.repository)}, ${LEFT_OUT}`);
  else if (record.key !== recordKey(data.repository)) fail("repository", `the record of ${data.repository} would be found more easily as ${recordKey(data.repository)}.yml; it is used as it is`);
  if (Object.hasOwn(data, "revision") && !(typeof data.revision === "string" && FULL_COMMIT.test(data.revision))) {
    fail("revision", `expected a full commit of 40 or 64 lowercase hexadecimal characters; found ${describeValue(data.revision)}`);
  }
  for (const field of ["source", "division"]) {
    if (!Object.hasOwn(data, field)) continue;
    const pinned = data[field];
    if (!isMapping(pinned)) {
      fail(field, `expected repository and commit; found ${describeValue(pinned)}`);
      continue;
    }
    for (const key of Object.keys(pinned)) if (!PINNED_FIELDS.includes(key)) fail(`${field}.${key}`, `${field} holds only repository and commit`);
    if (!isText(pinned.repository)) fail(`${field}.repository`, `expected a repository; found ${describeValue(pinned.repository)}`);
    if (!(typeof pinned.commit === "string" && FULL_COMMIT.test(pinned.commit))) fail(`${field}.commit`, `expected a full commit; found ${describeValue(pinned.commit)}`);
  }
  if (Object.hasOwn(data, "exportedOn") && !isRealDate(data.exportedOn)) {
    fail("exportedOn", `expected a real date as YYYY-MM-DD; found ${describeValue(data.exportedOn)}`);
  }
  const held = new Set();
  const seen = new Set();
  if (Object.hasOwn(data, "facts")) {
    if (!Array.isArray(data.facts)) fail("facts", `expected a list; found ${describeValue(data.facts)}`);
    else data.facts.forEach((fact, i) => {
      const item = `facts[${i}]`;
      if (!isMapping(fact)) return fail(item, `expected id and topic; found ${describeValue(fact)}`);
      for (const key of Object.keys(fact)) if (!RECORD_FACT_FIELDS.includes(key)) fail(`${item}.${key}`, `a fact holds only ${RECORD_FACT_FIELDS.join(", ")}`);
      if (!(typeof fact.id === "string" && FACT_ID.test(fact.id))) fail(`${item}.id`, `expected a fact id such as F12; found ${describeValue(fact.id)}, so this fact is skipped`);
      else if (seen.has(fact.id)) fail(`${item}.id`, `${fact.id} is listed more than once`);
      else seen.add(fact.id);
      if (typeof fact.id === "string") held.add(fact.id);
      if (!TOPIC_IDS.includes(fact.topic)) fail(`${item}.topic`, `expected one of ${TOPIC_IDS.join(", ")}; found ${describeValue(fact.topic)}`);
      if (!Object.hasOwn(fact, "superseded")) return;
      const sup = fact.superseded;
      if (!isMapping(sup)) return fail(`${item}.superseded`, `expected cause and replacedBy; found ${describeValue(sup)}`);
      for (const key of Object.keys(sup)) if (!SUPERSEDED_FIELDS.includes(key)) fail(`${item}.superseded.${key}`, "superseded holds only cause and replacedBy");
      if (!SUPERSEDING_CAUSES.includes(sup.cause)) fail(`${item}.superseded.cause`, `expected one of ${SUPERSEDING_CAUSES.join(", ")}; found ${describeValue(sup.cause)}`);
      if (!Array.isArray(sup.replacedBy) || sup.replacedBy.some((id) => !(typeof id === "string" && FACT_ID.test(id)))) {
        fail(`${item}.superseded.replacedBy`, `expected a list of fact ids, empty when nothing replaces it; found ${describeValue(sup.replacedBy)}`);
      }
    });
  }
  if (Object.hasOwn(data, "reviews")) {
    if (!Array.isArray(data.reviews)) fail("reviews", `expected a list; found ${describeValue(data.reviews)}`);
    else {
      data.reviews.forEach((review, i) => {
        const item = `reviews[${i}]`;
        if (!isMapping(review)) return fail(item, `expected fact, reviewer, date and an optional reason; found ${describeValue(review)}, so this review is skipped`);
        for (const key of Object.keys(review)) if (!REVIEW_FIELDS.includes(key)) fail(`${item}.${key}`, `a FactReview has no field "${key}", so the toolkit ignores it; it reads ${REVIEW_FIELDS.join(", ")}`);
        if (!(typeof review.fact === "string" && held.has(review.fact))) fail(`${item}.fact`, `a FactReview names a fact the record holds; found ${describeValue(review.fact)}, so this review is skipped`);
        if (Object.hasOwn(review, "reason") && !isText(review.reason)) fail(`${item}.reason`, `expected text, or no reason at all; found ${describeValue(review.reason)}`);
        if (Object.hasOwn(review, "reviewer") && !isText(review.reviewer)) fail(`${item}.reviewer`, `expected who reviewed it, or no reviewer at all; found ${describeValue(review.reviewer)}`);
        if (Object.hasOwn(review, "date") && !isRealDate(review.date)) fail(`${item}.date`, `expected a real date as YYYY-MM-DD; found ${describeValue(review.date)}`);
      });
    }
  }
  return out;
}

/**
 * @param {import("../types.mjs").RecordFile[]} records  Every record of the catalog.
 * @returns {import("../types.mjs").Finding[]} A warning on each readable record that names the
 *   same repository as another, compared without regard to case.
 */
function sharedRepositories(records) {
  const readable = records.filter(isReadableRecord);
  return readable.flatMap((record) => {
    const others = readable.filter((other) => other !== record && other.data.repository.toLowerCase() === record.data.repository.toLowerCase());
    if (others.length === 0) return [];
    return [finding(RULE, record.path, "repository", `${others.map((other) => other.path).join(", ")} also records ${record.data.repository}, ${LEFT_OUT}; keep one record per group repository`, "warning")];
  });
}

/** B11, B22, B23: an ExtractRecord has the shape of ADR 0015, the evidence settings are usable, and every problem is a warning. */
export const extractRecordsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only, never an error.
   */
  check({ head }) {
    const records = head.extractRecords ?? [];
    const unreadable = records
      .filter((record) => record.data === null)
      .map((record) => finding(RULE, record.path, "file", `${record.problem ?? "not readable"}, ${LEFT_OUT}`, "warning"));
    const settings = evidenceSettings(head.settings).problems.map(({ item, message }) => finding(RULE, FILES.settings, item, message, "warning"));
    return [...unreadable, ...records.filter((record) => record.data !== null).flatMap(checkRecord), ...sharedRepositories(records), ...settings];
  },
};
