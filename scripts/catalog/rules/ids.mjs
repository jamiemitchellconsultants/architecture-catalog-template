// Ids unique and stable (B8): an id is unique across both kinds and never changes once merged.

import { finding } from "../findings.mjs";
import { classifyPath } from "../paths.mjs";

const RULE = "ids";

/** B8: unique ids across both kinds, and no renamed approved entry. */
export const idsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head, base, changes }) {
    const findings = [];
    /** @type {Map<string, import("../types.mjs").EntryFile[]>} */
    const byId = new Map();
    for (const entry of head.entries) byId.set(entry.id, [...(byId.get(entry.id) ?? []), entry]);
    for (const [id, entries] of byId) {
      for (const later of entries.slice(1)) {
        findings.push(
          finding(RULE, later.path, "id", `id "${id}" is already used by ${entries[0].path}; an id must be unique across patterns and technologies`),
        );
      }
    }
    if (!base) return findings;
    const approved = new Set(base.entries.map((entry) => entry.path));
    for (const change of changes) {
      if (change.status !== "R" || !approved.has(change.oldPath)) continue;
      const before = classifyPath(change.oldPath);
      const after = classifyPath(change.path);
      const newId = after.type === "entry" ? after.id : change.path;
      if (after.type === "entry" && after.id === before.id) continue;
      findings.push(
        finding(
          RULE,
          change.path,
          "id",
          `the id of an approved entry cannot change: "${before.id}" became "${newId}" (renamed from ${change.oldPath}); keep the original file name and id`,
        ),
      );
    }
    return findings;
  },
};
