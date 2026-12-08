// Vocabulary changes (B5, B6). Every tag is checked against the vocabulary at head by the
// controlled-values rule, so a value added in the same pull request as the entry using it passes
// (B5). This rule catches a value removed while an entry at head still uses it (B6).

import { finding } from "../findings.mjs";
import { readableEntries } from "../model.mjs";
import { FILES } from "../paths.mjs";

const RULE = "vocabulary";

/**
 * @param {{dimensions?: unknown}|null} vocabulary
 * @returns {Set<string>} Every allowed pair, written "dimension: value".
 */
function pairsOf(vocabulary) {
  const pairs = new Set();
  const dimensions = vocabulary?.dimensions;
  if (dimensions === null || typeof dimensions !== "object" || Array.isArray(dimensions)) return pairs;
  for (const [name, definition] of Object.entries(dimensions)) {
    for (const value of Array.isArray(definition?.values) ? definition.values : []) pairs.add(`${name}: ${value}`);
  }
  return pairs;
}

/** B6: a vocabulary value removed while still in use fails, naming each entry using it. */
export const vocabularyRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head, base }) {
    if (!base) return [];
    const before = pairsOf(base.vocabulary);
    const after = pairsOf(head.vocabulary);
    const findings = [];
    for (const pair of [...before].filter((item) => !after.has(item)).sort()) {
      const users = readableEntries(head)
        .filter((entry) => {
          const tags = entry.doc.frontmatter.applicability;
          return Array.isArray(tags) && tags.some((tag) => tag && `${tag.dimension}: ${tag.value}` === pair);
        })
        .map((entry) => entry.path);
      if (users.length > 0) {
        findings.push(
          finding(
            RULE,
            FILES.vocabulary,
            pair,
            `this value was removed from the ApplicabilityVocabulary but is still used by ${users.join(", ")}; keep the value, or change those entries in the same pull request`,
          ),
        );
      }
    }
    return findings;
  },
};
