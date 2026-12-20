import { test } from "node:test";
import assert from "node:assert/strict";
import { recordPath } from "../paths.mjs";
import { catalogFrom, minimalCatalogFiles } from "../test-support.mjs";
import { validateCatalog } from "../validate.mjs";
import { extractRecordsRule, isRealDate } from "./extract-records.mjs";

const KEY = "example-org-fare-engine-knowledge";
const GOOD = {
  schemaVersion: 1,
  repository: "example-org/fare-engine-knowledge",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  source: { repository: "https://github.com/example-org/fare-engine", commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1" },
  exportedOn: "2026-12-01",
  facts: [
    { id: "F1", topic: "storage" },
    { id: "F2", topic: "storage", superseded: { cause: "corrected", replacedBy: ["F3"] } },
    { id: "F3", topic: "storage" },
  ],
  reviews: [{ fact: "F1", reason: "Describes a test double, not production use.", reviewer: "a-maintainer", date: "2026-12-20" }],
};

/**
 * Runs the rule over one record.
 * @param {object} data  The record's content.
 * @param {string} [key]  Its file name without .yml.
 * @returns {{item: string, message: string}[]}
 */
function check(data, key = KEY) {
  const head = catalogFrom({ ...minimalCatalogFiles(), [recordPath(key)]: JSON.stringify(data) });
  return extractRecordsRule.check({ head, base: null, changes: [], now: new Date(), initialising: false }).map(({ item, message }) => ({ item, message }));
}

/**
 * @param {object} changes  Fields to replace in GOOD; a value of undefined removes the field.
 * @returns {object} A copy of GOOD with the changes.
 */
function withChanges(changes) {
  const data = structuredClone(GOOD);
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete data[key];
    else data[key] = value;
  }
  return data;
}

test("B11: a well-formed record raises nothing, with or without a division", () => {
  assert.deepEqual(check(GOOD), []);
  assert.deepEqual(check(withChanges({ division: { repository: "example-org/division", commit: "a".repeat(40) } })), []);
  assert.deepEqual(validateCatalog({ head: catalogFrom({ ...minimalCatalogFiles(), [recordPath(KEY)]: JSON.stringify(GOOD) }) }).errors, []);
});

test("B11: an unknown field, a missing field or another schema version is reported, naming the field", () => {
  assert.deepEqual(check(withChanges({ strength: "Preferred" })).map((f) => f.item), ["strength"]);
  assert.deepEqual(check(withChanges({ exportedOn: undefined })).map((f) => f.item), ["exportedOn"]);
  assert.deepEqual(check(withChanges({ schemaVersion: 2 })), [
    { item: "schemaVersion", message: "this toolkit reads ExtractRecord version 1; found 2, so the record is left out of every count, as if its group were unrecorded" },
  ]);
});

test("B11: a file name that is not the repository's key is reported, and the record is used as it is", () => {
  assert.deepEqual(check(GOOD, "fare-engine"), [
    { item: "repository", message: `the record of example-org/fare-engine-knowledge would be found more easily as ${KEY}.yml; it is used as it is` },
  ]);
});

test("B11: commits must be full, and dates real", () => {
  assert.deepEqual(check(withChanges({ revision: "3f2a9c1" })).map((f) => f.item), ["revision"]);
  assert.deepEqual(check(withChanges({ source: { repository: "x", commit: "abc" } })).map((f) => f.item), ["source.commit"]);
  assert.deepEqual(check(withChanges({ exportedOn: "2026-02-30" })).map((f) => f.item), ["exportedOn"]);
  assert.equal(isRealDate("2026-12-01"), true);
  assert.equal(isRealDate("2026-13-01"), false);
});

test("B11: a fact id that is not F and a number, a repeated id, an unknown topic or cause is reported", () => {
  const facts = [
    { id: "12", topic: "storage" },
    { id: "F3", topic: "storage" },
    { id: "F3", topic: "plumbing" },
    { id: "F4", topic: "system", superseded: { cause: "renamed", replacedBy: [] } },
  ];
  assert.deepEqual(check(withChanges({ facts, reviews: [] })).map((f) => f.item), ["facts[0].id", "facts[2].id", "facts[2].topic", "facts[3].superseded.cause"]);
});

test("B11: a FactReview names a fact the record holds; a reason and reviewer are optional, but must be text when given", () => {
  const reviews = [
    { fact: "F1", reason: " ", reviewer: "a-maintainer", date: "2026-12-20" },
    { fact: "F2", reason: "Superseded already.", reviewer: "a-maintainer", date: "2026-12-20" },
    { fact: "F3", reviewer: "", date: "20 Dec" },
    { fact: "F9", date: "2026-12-20" },
    { fact: "F3", date: "2026-12-20" },
  ];
  assert.deepEqual(check(withChanges({ reviews })).map((f) => f.item), ["reviews[0].reason", "reviews[2].reviewer", "reviews[2].date", "reviews[3].fact"]);
});
