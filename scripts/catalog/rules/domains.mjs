// Guidance domains (B45, B12): each GuidanceDomain is well formed, lists only CatalogConcern
// values among its concerns, may have no authority yet, and
// cannot be removed while an entry still names it. An entry naming a domain that does not exist
// is the references rule's finding (B10).

import { CATALOG_CONCERNS } from "../contract.mjs";
import { describeValue, finding } from "../findings.mjs";
import { readableDomains, readableEntries } from "../model.mjs";

const RULE = "domains";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {unknown} value
 * @returns {boolean} Whether the value is non-blank text.
 */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether a field was given at all.
 */
function isGiven(value) {
  return value !== undefined && value !== null && value !== "";
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether the value is a real calendar date written YYYY-MM-DD.
 */
function isDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * B12: checks a domain's concerns list against the CatalogConcern values.
 * @param {unknown} concerns  The domain's concerns field.
 * @param {(item: string, message: string) => void} add  Records one finding.
 * @returns {void}
 */
function checkConcerns(concerns, add) {
  if (!isGiven(concerns)) return;
  const allowed = CATALOG_CONCERNS.join(", ");
  if (!Array.isArray(concerns)) {
    add("concerns", `expected a list of CatalogConcern values, one of ${allowed}; found ${describeValue(concerns)}`);
    return;
  }
  const seen = new Set();
  for (const concern of concerns) {
    if (!CATALOG_CONCERNS.includes(concern)) add("concerns", `expected each concern to be one of ${allowed}; found ${describeValue(concern)}`);
    else if (seen.has(concern)) add("concerns", `lists ${describeValue(concern)} more than once`);
    seen.add(concern);
  }
}

/** B45: domains are well formed, and one in use cannot be removed. */
export const domainsRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]}
   */
  check({ head, base }) {
    const findings = [];
    for (const domain of readableDomains(head)) {
      const { name, description, authority, contactRoute, lastConfirmed, concerns } = domain.doc.frontmatter;
      const add = (item, message) => findings.push(finding(RULE, domain.path, item, message));
      if (!isText(name)) add("name", `every GuidanceDomain needs a name: a short display name in the name field; found ${describeValue(name)}`);
      if (!isText(description)) {
        add("description", `every GuidanceDomain needs a description: a sentence saying which questions it covers; found ${describeValue(description)}`);
      }
      if (isGiven(authority) && !isText(authority)) add("authority", `expected the authority's name as text; found ${describeValue(authority)}`);
      if (isGiven(contactRoute) && !isText(contactRoute)) add("contactRoute", `expected how to reach the authority, as text; found ${describeValue(contactRoute)}`);
      if (isText(authority) && !isGiven(contactRoute)) {
        add(
          "contactRoute",
          `GuidanceDomain "${domain.id}" names an authority, "${authority}", so it needs a contactRoute saying how to reach them; or remove the authority until one is confirmed`,
        );
      }
      checkConcerns(concerns, add);
      if (isGiven(lastConfirmed) && !isDate(lastConfirmed)) {
        add("lastConfirmed", `expected the date the authority was last confirmed, written YYYY-MM-DD; found ${describeValue(lastConfirmed)}`);
      }
    }
    if (!base) return findings;
    const current = new Set(head.domains.map((domain) => domain.id));
    for (const removed of base.domains.filter((domain) => !current.has(domain.id))) {
      const users = readableEntries(head)
        .filter((entry) => Array.isArray(entry.doc.frontmatter.domains) && entry.doc.frontmatter.domains.includes(removed.id))
        .map((entry) => entry.path);
      if (users.length > 0) {
        findings.push(
          finding(
            RULE,
            removed.path,
            "id",
            `GuidanceDomain "${removed.id}" was removed but is still named by ${users.join(", ")}; keep the domain, or move those entries to another domain in the same pull request`,
          ),
        );
      }
    }
    return findings;
  },
};
