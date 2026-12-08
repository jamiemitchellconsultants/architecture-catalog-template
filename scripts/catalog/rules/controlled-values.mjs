// Controlled values (B4): strength, category and applicability tags take only the values the
// ontology and the ApplicabilityVocabulary allow. Every failure lists the allowed values.

import { describeValue, finding } from "../findings.mjs";
import { CATEGORIES, readableEntries, STRENGTHS } from "../model.mjs";
import { FILES } from "../paths.mjs";

const RULE = "controlled-values";

/**
 * Checks the vocabulary file's shape.
 * @param {import("../types.mjs").Catalog} head
 * @returns {{findings: import("../types.mjs").Finding[], dimensions: Map<string, string[]>|null}}
 *   The vocabulary's dimensions when the file is usable, otherwise null.
 */
function readVocabulary(head) {
  if (head.vocabulary === null) return { findings: [], dimensions: null };
  const findings = [];
  const dimensions = new Map();
  const raw = head.vocabulary.dimensions;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    findings.push(finding(RULE, FILES.vocabulary, "dimensions", "expected a dimensions mapping of dimension name → {description, values}"));
    return { findings, dimensions: null };
  }
  for (const [name, definition] of Object.entries(raw)) {
    const values = definition?.values;
    if (!Array.isArray(values) || values.length === 0 || values.some((value) => typeof value !== "string")) {
      findings.push(finding(RULE, FILES.vocabulary, name, `dimension "${name}" needs a values list of one or more text values`));
      continue;
    }
    dimensions.set(name, values);
  }
  return { findings, dimensions };
}

/** B4: strength, category and applicability tags take only allowed values. */
export const controlledValuesRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const { findings, dimensions } = readVocabulary(head);
    let reportedMissingVocabulary = false;
    for (const entry of readableEntries(head)) {
      const { frontmatter } = entry.doc;
      const add = (item, message) => findings.push(finding(RULE, entry.path, item, message));
      const { strength, category, applicability } = frontmatter;
      if (strength !== undefined && strength !== null && strength !== "" && !STRENGTHS.includes(strength)) {
        add("strength", `expected one of ${STRENGTHS.join(", ")}; found ${describeValue(strength)}`);
      }
      if (category !== undefined && category !== null && !CATEGORIES.includes(category)) {
        add("category", `expected one of ${CATEGORIES.join(", ")}; found ${describeValue(category)}`);
      }
      if (applicability === undefined || applicability === null) continue;
      if (!Array.isArray(applicability) || applicability.some((tag) => typeof tag !== "object" || tag === null)) {
        add("applicability", "expected a list of dimension and value pairs, each written as dimension: <name> and value: <value>");
        continue;
      }
      if (applicability.length === 0) continue;
      if (head.vocabulary === null) {
        if (!reportedMissingVocabulary) {
          findings.push(finding(RULE, FILES.vocabulary, "file", "the ApplicabilityVocabulary file is missing, so applicability tags cannot be checked"));
          reportedMissingVocabulary = true;
        }
        continue;
      }
      if (dimensions === null) continue;
      for (const tag of applicability) {
        const allowed = dimensions.get(tag.dimension);
        if (!allowed) {
          add("applicability", `dimension ${describeValue(tag.dimension)} is not in the ApplicabilityVocabulary; expected one of ${[...dimensions.keys()].join(", ")}`);
        } else if (!allowed.includes(tag.value)) {
          add("applicability", `value ${describeValue(tag.value)} is not allowed for dimension "${tag.dimension}"; expected one of ${allowed.join(", ")}`);
        }
      }
    }
    return findings;
  },
};
