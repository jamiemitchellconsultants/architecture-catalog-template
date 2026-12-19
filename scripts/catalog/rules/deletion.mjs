// Approved entries are not deleted (B9). The initial release has no retirement: guidance is
// withdrawn by changing its strength (B24), and the entry stays for reference, with its history.
// The one exception is the change that initialises a copy of the template: the SampleCatalog's
// entries on its base were never approved by the copy's team, and init-catalog removes them.

import { sampleIds } from "../../template-state.mjs";
import { finding } from "../findings.mjs";

const RULE = "deletion";

/** B9: a pull request cannot delete an entry that is on the base, unless it initialises the copy and the entry is the SampleCatalog's. */
export const deletionRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} One error for each deleted entry that the base
   *   holds, leaving out the SampleCatalog's entries when the change initialises the copy; none
   *   without a base.
   */
  check({ base, changes, initialising = false }) {
    if (!base) return [];
    const sample = initialising ? sampleIds().entries : new Set();
    const approved = new Map(base.entries.filter((entry) => !sample.has(entry.id)).map((entry) => [entry.path, entry]));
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
