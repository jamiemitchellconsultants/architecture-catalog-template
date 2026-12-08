// Identity rule: an entry's or domain's frontmatter id and kind agree with its file's place, and
// ids are well formed (ADR 0002, U42).

import { describeValue, finding } from "../findings.mjs";
import { readableDomains, readableEntries } from "../model.mjs";
import { ID_PATTERN, KIND_FOLDERS } from "../paths.mjs";

const RULE = "identity";
const ID_SHAPE = "the file name must be a lowercase id of letters, digits and hyphens, starting with a letter";

/** id and kind in frontmatter agree with the file's place; ids are well formed. */
export const identityRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head }) {
    const findings = [];
    for (const entry of readableEntries(head)) {
      const { frontmatter } = entry.doc;
      if (!ID_PATTERN.test(entry.id)) findings.push(finding(RULE, entry.path, "id", `${ID_SHAPE}; found "${entry.id}"`));
      if (frontmatter.id !== entry.id) {
        findings.push(finding(RULE, entry.path, "id", `expected id: ${entry.id}, to match the file name; found ${describeValue(frontmatter.id)}`));
      }
      if (frontmatter.kind !== entry.kind) {
        findings.push(
          finding(
            RULE,
            entry.path,
            "kind",
            `expected kind: ${entry.kind} for a file in catalog/${KIND_FOLDERS[entry.kind]}/; found ${describeValue(frontmatter.kind)}`,
          ),
        );
      }
    }
    for (const domain of readableDomains(head)) {
      if (!ID_PATTERN.test(domain.id)) findings.push(finding(RULE, domain.path, "id", `${ID_SHAPE}; found "${domain.id}"`));
      if (domain.doc.frontmatter.id !== domain.id) {
        findings.push(
          finding(RULE, domain.path, "id", `expected id: ${domain.id}, to match the file name; found ${describeValue(domain.doc.frontmatter.id)}`),
        );
      }
    }
    return findings;
  },
};
