// Leftover template guidance (B25): a copy of a template submitted with any guidance still in
// place fails, with one finding for each section or field to complete or remove.

import { finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";

const RULE = "guidance-text";
const GUIDANCE_LINE = /^\s*> Guidance:/;

/**
 * @param {unknown} value  A frontmatter value.
 * @returns {boolean} Whether it, or any text inside it, is a template placeholder: text that
 *   starts with "<" and ends with ">".
 */
function holdsPlaceholder(value) {
  if (typeof value === "string") return /^<[\s\S]*>$/.test(value.trim());
  if (Array.isArray(value)) return value.some(holdsPlaceholder);
  if (value !== null && typeof value === "object") return Object.values(value).some(holdsPlaceholder);
  return false;
}

/**
 * @param {string} text
 * @returns {boolean} Whether any line of the text is a guidance line.
 */
function holdsGuidance(text) {
  return text.split("\n").some((line) => GUIDANCE_LINE.test(line));
}

/** B25: no template guidance or placeholder is left in an entry. */
export const guidanceTextRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    for (const entry of readableEntries(head)) {
      const add = (item, message) => findings.push(finding(RULE, entry.path, item, message));
      for (const [key, value] of Object.entries(entry.doc.frontmatter)) {
        if (holdsPlaceholder(value)) {
          add(key, "this field still holds the template's placeholder; replace it with this entry's value, or remove the field if it is optional");
        }
      }
      if (holdsGuidance(entry.doc.body.split(/^## /m)[0])) {
        add("body", "the text before the first section still holds the template's guidance text; remove it");
      }
      for (const section of entry.doc.sections) {
        if (holdsGuidance(section.text)) {
          add(
            section.heading,
            "this section still holds the template's guidance text; replace the guidance line with the section's content, or remove the section if it is optional and does not apply",
          );
        }
      }
    }
    return findings;
  },
};
