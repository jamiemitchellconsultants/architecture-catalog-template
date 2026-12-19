// The rule runner (C3): every validation rule, written once, run the same way in CI, on a laptop
// and inside the skills (ADR 0003).

import { sortFindings } from "./findings.mjs";
import { RULES } from "./rules/index.mjs";

/**
 * Runs every rule over the catalog.
 * @param {{head: import("./types.mjs").Catalog, base?: import("./types.mjs").Catalog|null, changes?: import("./types.mjs").Change[], now?: Date, initialising?: boolean}} input
 *   head is the catalog validated; base, when given, is the pull request's base; changes are the
 *   changed paths between them; now is injected so date rules are repeatable; initialising is true
 *   when the change initialises a copy of the template.
 * @param {{id: string, check: (context: import("./types.mjs").RuleContext) => import("./types.mjs").Finding[]}[]} [rules]
 *   Defaults to RULES.
 * @returns {{errors: import("./types.mjs").Finding[], warnings: import("./types.mjs").Finding[]}}
 *   head.problems are included as errors. Both lists are sorted by file, item and message.
 */
export function validateCatalog({ head, base = null, changes = [], now = new Date(), initialising = false }, rules = RULES) {
  /** @type {import("./types.mjs").RuleContext} */
  const context = { head, base, changes, now, initialising };
  const all = sortFindings([...head.problems, ...rules.flatMap((rule) => rule.check(context))]);
  return {
    errors: all.filter((item) => item.severity === "error"),
    warnings: all.filter((item) => item.severity === "warning"),
  };
}
