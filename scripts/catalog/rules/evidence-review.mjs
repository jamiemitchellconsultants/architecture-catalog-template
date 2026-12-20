// The review nudge (B3, B4, B5, ADR 0015). From the catalog's ExtractRecord files, it warns about
// facts in force that no entry cites and no maintainer has reviewed, about entries citing facts
// their record shows superseded, and about extracts that last changed more than OLD_AFTER_DAYS ago.
// Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
// blocks. It reports at most one finding per group for each of the first and last, and one per
// entry and fact for the second, whatever the number of facts (Q3).

import { finding } from "../findings.mjs";
import { AWAITING_LISTED, evidenceSummary, OLD_AFTER_DAYS } from "../evidence.mjs";

const RULE = "evidence-review";

/**
 * @param {string[]} ids  Fact ids awaiting review.
 * @returns {string} The first AWAITING_LISTED of them, and how many more there are.
 */
function listed(ids) {
  const shown = ids.slice(0, AWAITING_LISTED).join(", ");
  return ids.length > AWAITING_LISTED ? `${shown} and ${ids.length - AWAITING_LISTED} more` : shown;
}

/**
 * Builds every nudge finding for a catalog.
 * @param {import("../types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {import("../types.mjs").Finding[]} Warnings only.
 */
export function nudgeFindings(catalog, now) {
  const { awaiting, superseded, old } = evidenceSummary(catalog, now);
  const out = [];
  for (const { record, facts } of awaiting) {
    const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
    out.push(finding(RULE, record.path, "facts", `${count} of ${record.data.repository} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none`, "warning"));
  }
  for (const { entry, fact, record, cause, replacedBy } of superseded) {
    const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
    out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${record.data.repository}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
  }
  for (const { record, days } of old) {
    out.push(finding(RULE, record.path, "exportedOn", `the extract of ${record.data.repository} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${OLD_AFTER_DAYS}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again`, "warning"));
  }
  return out;
}

/** B3, B4, B5: nudges maintainers to review evidence of practice, and never blocks. */
export const evidenceReviewRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only.
   */
  check({ head, now }) {
    return nudgeFindings(head, now);
  },
};
