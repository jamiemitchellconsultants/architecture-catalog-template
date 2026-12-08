// Approved entries are not deleted (B9). The initial release has no retirement: guidance is
// withdrawn by changing its strength (B24), and the entry stays for reference, with its history.

import { finding } from "../findings.mjs";

const RULE = "deletion";

/** B9: a pull request cannot delete an entry that is on the base. */
export const deletionRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} One error for each deleted entry that the base
   *   holds; none without a base.
   */
  check({ base, changes }) {
    if (!base) return [];
    const approved = new Map(base.entries.map((entry) => [entry.path, entry]));
    return changes
      .filter((change) => change.status === "D" && approved.has(change.path))
      .map((change) =>
        finding(
          RULE,
          change.path,
          "file",
          `the approved entry "${approved.get(change.path).id}" cannot be deleted: retiring entries is not supported in the initial release. Withdraw its guidance by changing its strength, for example to Discouraged, and keep the entry for reference`,
        ),
      );
  },
};
