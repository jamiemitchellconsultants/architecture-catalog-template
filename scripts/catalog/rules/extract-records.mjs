// The shape of an ExtractRecord (B11, ADR 0015). A record is catalog content written by
// import-record, so a broken hand edit fails validation like any other broken catalog file. These
// are the only errors a record can raise: what the evidence it records means is reported by the
// evidence-review rule, as warnings only.

import { finding, describeValue } from "../findings.mjs";
import { SUPERSEDING_CAUSES, TOPICS } from "../extract.mjs";
import { FACT_ID, FULL_COMMIT, PINNED_FIELDS, RECORD_FACT_FIELDS, RECORD_FIELDS, RECORD_VERSION, recordKey, REVIEW_FIELDS, SUPERSEDED_FIELDS } from "../evidence.mjs";

const RULE = "extract-records";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOPIC_IDS = TOPICS.map((topic) => topic.id);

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
 * @returns {import("../types.mjs").Finding[]} Errors, each naming the field.
 */
function checkRecord(record) {
  const { path, data } = record;
  const out = [];
  const fail = (item, message) => out.push(finding(RULE, path, item, message));
  for (const field of Object.keys(data)) {
    if (!RECORD_FIELDS.includes(field)) fail(field, `an ExtractRecord has no field "${field}"; it holds only ${RECORD_FIELDS.join(", ")}`);
  }
  for (const field of RECORD_FIELDS.filter((name) => name !== "division")) {
    if (!Object.hasOwn(data, field)) fail(field, "required, and missing");
  }
  if (Object.hasOwn(data, "schemaVersion") && data.schemaVersion !== RECORD_VERSION) {
    fail("schemaVersion", `this toolkit reads ExtractRecord version ${RECORD_VERSION}; found ${describeValue(data.schemaVersion)}`);
  }
  if (Object.hasOwn(data, "repository")) {
    if (!isText(data.repository)) fail("repository", `expected the GroupRepository as citations name it; found ${describeValue(data.repository)}`);
    else if (record.key !== recordKey(data.repository)) fail("repository", `the record of ${data.repository} must be named ${recordKey(data.repository)}.yml`);
  }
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
  const inForce = new Set();
  const seen = new Set();
  if (Object.hasOwn(data, "facts")) {
    if (!Array.isArray(data.facts)) fail("facts", `expected a list; found ${describeValue(data.facts)}`);
    else data.facts.forEach((fact, i) => {
      const item = `facts[${i}]`;
      if (!isMapping(fact)) return fail(item, `expected id and topic; found ${describeValue(fact)}`);
      for (const key of Object.keys(fact)) if (!RECORD_FACT_FIELDS.includes(key)) fail(`${item}.${key}`, `a fact holds only ${RECORD_FACT_FIELDS.join(", ")}`);
      if (!(typeof fact.id === "string" && FACT_ID.test(fact.id))) fail(`${item}.id`, `expected a fact id such as F12; found ${describeValue(fact.id)}`);
      else if (seen.has(fact.id)) fail(`${item}.id`, `${fact.id} is listed more than once`);
      else seen.add(fact.id);
      if (!TOPIC_IDS.includes(fact.topic)) fail(`${item}.topic`, `expected one of ${TOPIC_IDS.join(", ")}; found ${describeValue(fact.topic)}`);
      if (!Object.hasOwn(fact, "superseded")) {
        if (typeof fact.id === "string") inForce.add(fact.id);
        return;
      }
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
      const reviewed = new Set();
      data.reviews.forEach((review, i) => {
        const item = `reviews[${i}]`;
        if (!isMapping(review)) return fail(item, `expected fact, reason, reviewer and date; found ${describeValue(review)}`);
        for (const key of Object.keys(review)) if (!REVIEW_FIELDS.includes(key)) fail(`${item}.${key}`, `a FactReview holds only ${REVIEW_FIELDS.join(", ")}`);
        if (!(typeof review.fact === "string" && inForce.has(review.fact))) fail(`${item}.fact`, `a FactReview names a fact the record holds in force; found ${describeValue(review.fact)}`);
        else if (reviewed.has(review.fact)) fail(`${item}.fact`, `${review.fact} is reviewed more than once`);
        else reviewed.add(review.fact);
        if (!isText(review.reason)) fail(`${item}.reason`, "a FactReview needs the maintainer's reason");
        if (!isText(review.reviewer)) fail(`${item}.reviewer`, "a FactReview needs who reviewed it");
        if (!isRealDate(review.date)) fail(`${item}.date`, `expected a real date as YYYY-MM-DD; found ${describeValue(review.date)}`);
      });
    }
  }
  return out;
}

/** B11: an ExtractRecord has the closed shape of ADR 0015. */
export const extractRecordsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Errors only; a record that did not parse is
   *   already reported by the catalog loader.
   */
  check({ head }) {
    return (head.extractRecords ?? []).filter((record) => record.data !== null).flatMap(checkRecord);
  },
};
