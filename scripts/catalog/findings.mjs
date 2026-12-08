// Findings: the one shape every validation rule and file reader reports problems in.
import { compareOrdinal } from "./order.mjs";

/**
 * Makes a finding.
 * @param {string} rule     Id of the rule raising it.
 * @param {string} file     Repository-relative path of the file concerned.
 * @param {string} item     The field, section or value concerned.
 * @param {string} message  What is wrong and what is expected.
 * @param {"error"|"warning"} [severity]  Defaults to "error".
 * @returns {import("./types.mjs").Finding}
 */
export function finding(rule, file, item, message, severity = "error") {
  return { severity, rule, file, item, message };
}

/**
 * Sorts findings so output is stable: by file, then item, then message.
 * @param {import("./types.mjs").Finding[]} findings
 * @returns {import("./types.mjs").Finding[]} A new sorted array.
 */
export function sortFindings(findings) {
  return [...findings].sort(
    (a, b) => compareOrdinal(a.file, b.file) || compareOrdinal(a.item, b.item) || compareOrdinal(a.message, b.message),
  );
}

/**
 * Describes a found value for a message.
 * @param {unknown} value
 * @returns {string} "nothing" when undefined or null, otherwise the value as JSON.
 */
export function describeValue(value) {
  return value === undefined || value === null ? "nothing" : JSON.stringify(value);
}
