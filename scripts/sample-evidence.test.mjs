// The SampleCatalog's ExtractRecord (B21). Runs in every copy: it tests the fixture, not the copy's
// own catalog/.

import { test } from "node:test";
import assert from "node:assert/strict";
import { awaitingReview, usableRecords } from "./catalog/evidence.mjs";
import { evidenceReviewRule } from "./catalog/rules/evidence-review.mjs";
import { extractRecordsRule } from "./catalog/rules/extract-records.mjs";
import { catalogFrom } from "./catalog/test-support.mjs";
import { sampleFiles } from "./template-state.mjs";

const RECORD = "catalog/evidence/sample-org-booking-knowledge.yml";

test("B21: the SampleCatalog holds one ExtractRecord, for the invented group its entry cites", () => {
  const files = sampleFiles();
  assert.deepEqual(Object.keys(files).filter((path) => path.startsWith("catalog/evidence/")), [RECORD]);
  const [record] = usableRecords(catalogFrom(files));
  assert.equal(record.data.repository, "sample-org/booking-knowledge");
  assert.match(record.data.source.repository, /\/sample-org\//);
});

test("B21: the record has at least one fact awaiting review and one FactReview, and its shape is valid", () => {
  const catalog = catalogFrom(sampleFiles());
  const [record] = usableRecords(catalog);
  assert.ok(awaitingReview(record, catalog.entries).length >= 1);
  assert.equal(record.data.reviews.length, 1);
  assert.deepEqual(extractRecordsRule.check({ head: catalog }), []);
});

test("B21: so the template's own pull requests show the nudge, as a warning and never an error", () => {
  const findings = evidenceReviewRule.check({ head: catalogFrom(sampleFiles()), now: new Date("2026-12-20T00:00:00Z") });
  assert.ok(findings.length >= 1);
  assert.ok(findings.every((finding) => finding.severity === "warning"));
  assert.ok(findings.some((finding) => finding.file === RECORD));
});
