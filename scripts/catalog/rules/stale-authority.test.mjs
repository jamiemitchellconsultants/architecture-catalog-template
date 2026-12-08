import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "../cli.mjs";
import { daysSince } from "./stale-authority.mjs";
import { validateCatalog } from "../validate.mjs";
import { captureIo, catalogFrom, domainMarkdown, minimalCatalogFiles, tempDir, writeFiles } from "../test-support.mjs";

const PAYMENTS = "catalog/domains/payments.md";
const NOW = new Date("2026-12-05T10:00:00Z");

/**
 * @param {Record<string, unknown>} changes  Frontmatter for the payments domain, over a domain with
 *   an authority and a contact route.
 * @returns {import("../types.mjs").Catalog}
 */
function withPayments(changes) {
  const frontmatter = {
    id: "payments",
    name: "Payments",
    description: "Taking and refunding payments.",
    authority: "Payments design authority",
    contactRoute: "#payments-design-authority on Slack",
    ...changes,
  };
  for (const [key, value] of Object.entries(frontmatter)) if (value === undefined) delete frontmatter[key];
  return catalogFrom({ ...minimalCatalogFiles(), [PAYMENTS]: domainMarkdown(frontmatter) });
}

test("B44: an authority last confirmed more than 180 days ago passes with a warning naming the domain and the date", () => {
  const { errors, warnings } = validateCatalog({ head: withPayments({ lastConfirmed: "2026-05-01" }), now: NOW });
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
  assert.deepEqual({ ...warnings[0], message: undefined }, { severity: "warning", rule: "stale-authority", file: PAYMENTS, item: "lastConfirmed", message: undefined });
  assert.match(warnings[0].message, /^the authority of GuidanceDomain "payments", Payments design authority, was last confirmed on 2026-05-01, more than 180 days ago; /);
});

test("B44: 180 days is not yet stale, 181 days is", () => {
  assert.equal(daysSince("2026-06-08", NOW), 180);
  assert.deepEqual(validateCatalog({ head: withPayments({ lastConfirmed: "2026-06-08" }), now: NOW }).warnings, []);
  assert.equal(daysSince("2026-06-07", NOW), 181);
  assert.equal(validateCatalog({ head: withPayments({ lastConfirmed: "2026-06-07" }), now: NOW }).warnings.length, 1);
});

test("B44: a domain with no last-confirmed date, or no authority, gets no warning", () => {
  assert.deepEqual(validateCatalog({ head: withPayments({}), now: NOW }).warnings, []);
  const noAuthority = withPayments({ authority: undefined, contactRoute: undefined, lastConfirmed: "2020-01-01" });
  assert.deepEqual(validateCatalog({ head: noAuthority, now: NOW }).warnings, []);
});

test("a date that is not a real one is left to the domains rule", () => {
  assert.equal(daysSince("2026-02-30", NOW), null);
  const { errors, warnings } = validateCatalog({ head: withPayments({ lastConfirmed: "2026-02-30" }), now: NOW });
  assert.deepEqual(warnings, []);
  assert.deepEqual(errors.map((f) => f.rule), ["domains"]);
});

test("B44: validate prints the warning and still passes", async () => {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    [PAYMENTS]: domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
      lastConfirmed: "2020-01-31",
    }),
  });
  const c = captureIo({ cwd: root });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Validation rules: 0 errors, 1 warning\nwarning catalog\/domains\/payments\.md {2}lastConfirmed: the authority of GuidanceDomain "payments"/);
});
