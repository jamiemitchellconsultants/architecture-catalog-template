// Required content (B48, B49): every entry needs a title, a strength and a GuidanceDomain; a
// negative entry also needs a short reason; a positive entry also needs a description and at
// least one agent consideration. Length is never measured: that is the reviewer's judgement (B51).

import { finding } from "../findings.mjs";
import { findSection, sectionText } from "../markdown.mjs";
import { isNegative, isPositive, NEGATIVE_STRENGTHS, POSITIVE_STRENGTHS, readableEntries, STRENGTHS, strengthList } from "../model.mjs";

const POSITIVE = strengthList(POSITIVE_STRENGTHS);
const NEGATIVE = strengthList(NEGATIVE_STRENGTHS);

const RULE = "required-content";

/** B48 and B49: what every entry needs, and what negative and positive entries also need. */
export const requiredContentRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    for (const entry of readableEntries(head)) {
      const { frontmatter } = entry.doc;
      const add = (item, message) => findings.push(finding(RULE, entry.path, item, message));
      if (typeof frontmatter.title !== "string" || frontmatter.title.trim() === "") {
        add("title", "every entry needs a title: a short name in the title field");
      }
      if (frontmatter.strength === undefined || frontmatter.strength === null || frontmatter.strength === "") {
        add("strength", `every entry needs a strength: one of ${STRENGTHS.join(", ")}`);
      }
      if (!Array.isArray(frontmatter.domains) || frontmatter.domains.length === 0) {
        add("domains", "every entry needs at least one GuidanceDomain id in a domains list");
      }
      if (isNegative(frontmatter.strength) && sectionText(entry.doc, "Reason") === "") {
        add("Reason", `a ${NEGATIVE} entry needs a Reason section with a short reason`);
      }
      if (isPositive(frontmatter.strength)) {
        if (sectionText(entry.doc, "Description") === "") {
          add("Description", `a ${POSITIVE} entry needs a Description section for the developer`);
        }
        const considerations = findSection(entry.doc, "Agent considerations");
        if (!considerations || considerations.items.length === 0) {
          add(
            "Agent considerations",
            `a ${POSITIVE} entry needs an Agent considerations section listing at least one element, as a bullet, that an agentic tool working on a developer's behalf can consume`,
          );
        }
      }
    }
    return findings;
  },
};
