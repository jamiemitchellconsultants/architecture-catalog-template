// The review nudge (B3, B4, B5, ADR 0015). From the catalog's ExtractRecord files, it warns about
// facts in force that no entry cites and no maintainer has reviewed, about entries citing facts
// their record shows superseded, and about extracts that last changed more than the catalog's
// evidence.oldAfterDays ago (90 by default, 0 for never; B22).
// Every finding is a warning, which reports and never fails a check (B12, B13): the nudge never
// blocks. It reports at most one finding per group for each of the first and last, and one per
// entry and fact for the second, whatever the number of facts (Q3). A group whose record names the
// division its extract came through is named with that division and its commit (B9).

import { finding } from "../findings.mjs";
import { evidenceSettings, evidenceSummary, groupName } from "../evidence.mjs";

const RULE = "evidence-review";

/**
 * @param {string[]} ids  Fact ids awaiting review.
 * @param {number} limit  From evidenceSettings: how many to list, or 0 for all (B22).
 * @returns {string} The first limit of them, and how many more there are.
 */
function listed(ids, limit) {
  if (limit === 0 || ids.length <= limit) return ids.join(", ");
  return `${ids.slice(0, limit).join(", ")} and ${ids.length - limit} more`;
}

/**
 * Builds every nudge finding for a catalog.
 * @param {import("../types.mjs").Catalog} catalog
 * @param {Date} now
 * @returns {import("../types.mjs").Finding[]} Warnings only.
 */
export function nudgeFindings(catalog, now) {
  const { awaiting, superseded, old } = evidenceSummary(catalog, now);
  const { oldAfterDays, listedFactIds } = evidenceSettings(catalog.settings);
  const out = [];
  for (const { record, facts } of awaiting) {
    const count = facts.length === 1 ? "1 fact" : `${facts.length} facts`;
    const more = listedFactIds !== 0 && facts.length > listedFactIds ? ". evidence.listedFactIds in catalog/catalog.yml sets how many ids are listed, and 0 lists them all" : "";
    out.push(finding(RULE, record.path, "facts", `${count} of ${groupName(record)} in force ${facts.length === 1 ? "is" : "are"} cited by no entry and ${facts.length === 1 ? "has" : "have"} no FactReview: ${listed(facts, listedFactIds)}. Review them with catalog-import against the group: cite each fact an entry rests on, or record a FactReview with import-record --review for each one that supports none${more}`, "warning"));
  }
  for (const { entry, fact, record, cause, replacedBy } of superseded) {
    const replaced = replacedBy.length > 0 ? `replaced by ${replacedBy.join(", ")}` : "with nothing replacing it";
    out.push(finding(RULE, entry.path, "sources", `cites ${fact} of ${groupName(record)}, which its ExtractRecord shows superseded (${cause}), ${replaced}. Run import-compare against the group to see the change and choose what to cite`, "warning"));
  }
  for (const { record, days } of old) {
    out.push(finding(RULE, record.path, "exportedOn", `the extract of ${groupName(record)} last changed on ${record.data.exportedOn}, ${days} days ago, more than ${oldAfterDays}. Its owner team can re-run the export, and a maintainer can then fetch the group and run import-record again; evidence.oldAfterDays in catalog/catalog.yml sets this age, and 0 turns this warning off`, "warning"));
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
