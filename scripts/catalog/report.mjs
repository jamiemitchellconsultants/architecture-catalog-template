// Plain-text output for checks (Q7), with GitHub Actions annotations when running in CI.

/**
 * @param {number} count
 * @param {string} noun  Singular.
 * @returns {string} For example "1 error" or "2 errors".
 */
function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Escapes an annotation message as GitHub Actions requires.
 * @param {string} text
 * @returns {string}
 */
function escapeData(text) {
  return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

/**
 * Escapes an annotation property (file, title) as GitHub Actions requires.
 * @param {string} text
 * @returns {string}
 */
function escapeProperty(text) {
  return escapeData(text).replace(/:/g, "%3A").replace(/,/g, "%2C");
}

/**
 * Formats one check's findings as plain text, and as GitHub annotations too when asked.
 * @param {string} heading  The check's name, for example "Validation rules".
 * @param {{errors: import("./types.mjs").Finding[], warnings: import("./types.mjs").Finding[]}} result
 * @param {"text"|"github"} [format]  "github" adds one ::error or ::warning line per finding.
 * @returns {string} Whole lines ending in "\n": a summary line, then one line per finding.
 */
export function formatFindings(heading, { errors, warnings }, format = "text") {
  const all = [...errors, ...warnings];
  const lines = [`${heading}: ${plural(errors.length, "error")}, ${plural(warnings.length, "warning")}`];
  for (const item of all) lines.push(`${item.severity.padEnd(7)} ${item.file}  ${item.item}: ${item.message}`);
  if (format === "github") {
    for (const item of all) {
      lines.push(`::${item.severity} file=${escapeProperty(item.file)},title=${escapeProperty(item.item)}::${escapeData(item.message)}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
