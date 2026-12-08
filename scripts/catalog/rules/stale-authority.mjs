// A stale authority is flagged (B44). A GuidanceDomain whose authority was last confirmed more
// than 180 days before the check runs gets a warning, which reports and does not fail, so the
// catalog's maintainers confirm the authority again. A domain with no authority, or with no
// confirmation date, gets none.

import { finding } from "../findings.mjs";
import { domainAuthority, readableDomains } from "../model.mjs";

const RULE = "stale-authority";

/** How many days an authority's confirmation lasts before it is flagged. */
export const STALE_AFTER_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Counts whole days from a date to a moment, in UTC.
 * @param {string} date  YYYY-MM-DD.
 * @param {Date} now
 * @returns {number|null} The days from the start of that date to the start of now's date, or null
 *   when the date is not a real one (the domains rule reports it).
 */
export function daysSince(date, now) {
  if (typeof date !== "string" || !DATE.test(date)) return null;
  const then = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(then) || new Date(then).toISOString().slice(0, 10) !== date) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((today - then) / DAY_MS);
}

/** B44: warns when an assigned authority was last confirmed more than 180 days ago. */
export const staleAuthorityRule = {
  id: RULE,
  /**
   * @param {import("../types.mjs").RuleContext} context
   * @returns {import("../types.mjs").Finding[]} Warnings only.
   */
  check({ head, now }) {
    const findings = [];
    for (const domain of readableDomains(head)) {
      const { authority } = domainAuthority(domain);
      const { lastConfirmed } = domain.doc.frontmatter;
      if (!authority || lastConfirmed === undefined || lastConfirmed === null) continue;
      const days = daysSince(lastConfirmed, now);
      if (days === null || days <= STALE_AFTER_DAYS) continue;
      findings.push(
        finding(
          RULE,
          domain.path,
          "lastConfirmed",
          `the authority of GuidanceDomain "${domain.id}", ${authority}, was last confirmed on ${lastConfirmed}, more than ${STALE_AFTER_DAYS} days ago; confirm it with them and update lastConfirmed, or remove the authority if it no longer answers for the domain`,
          "warning",
        ),
      );
    }
    return findings;
  },
};
