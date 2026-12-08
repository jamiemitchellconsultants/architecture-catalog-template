import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCatalog } from "../validate.mjs";
import { catalogFrom, domainMarkdown, minimalCatalogFiles } from "../test-support.mjs";

const PAYMENTS = "catalog/domains/payments.md";
const INTEGRATION = "catalog/domains/integration.md";

function domainErrors(frontmatter) {
  const head = catalogFrom({ ...minimalCatalogFiles(), [PAYMENTS]: domainMarkdown({ id: "payments", ...frontmatter }) });
  return validateCatalog({ head }).errors.filter((f) => f.rule === "domains");
}

test("B45: a domain with no authority yet passes", () => {
  assert.deepEqual(domainErrors({ name: "Payments", description: "Taking and refunding payments." }), []);
});

test("B45: a domain with an authority, a contact route and a confirmation date passes", () => {
  const errors = domainErrors({
    name: "Payments",
    description: "Taking and refunding payments.",
    authority: "Payments design authority",
    contactRoute: "#payments-design-authority on Slack",
    lastConfirmed: "2026-11-30",
  });
  assert.deepEqual(errors, []);
});

test("B45: an authority with no contact route fails and names the file, the domain and what is wrong", () => {
  const errors = domainErrors({ name: "Payments", description: "Taking and refunding payments.", authority: "Payments design authority" });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, PAYMENTS);
  assert.equal(errors[0].item, "contactRoute");
  assert.match(errors[0].message, /names an authority, "Payments design authority", so it needs a contactRoute/);
});

test("B45: a domain needs a name and a description", () => {
  const errors = domainErrors({ description: "   " });
  assert.deepEqual(errors.map((f) => f.item), ["description", "name"]);
});

test("lastConfirmed must be a real date written YYYY-MM-DD", () => {
  const base = { name: "Payments", description: "Taking and refunding payments." };
  assert.deepEqual(domainErrors({ ...base, lastConfirmed: "2026-02-30" }).map((f) => f.item), ["lastConfirmed"]);
  assert.deepEqual(domainErrors({ ...base, lastConfirmed: "30/11/2026" }).map((f) => f.item), ["lastConfirmed"]);
});

test("B45: removing a domain that an entry still names fails and names the domain and each entry", () => {
  const base = catalogFrom(minimalCatalogFiles());
  const head = catalogFrom({ ...minimalCatalogFiles(), [INTEGRATION]: null });
  const errors = validateCatalog({ head, base }).errors.filter((f) => f.rule === "domains");
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, INTEGRATION);
  assert.match(errors[0].message, /"integration" was removed[\s\S]*catalog\/patterns\/circuit-breaker\.md, catalog\/technologies\/legacy-esb\.md/);
});

test("removing a domain that no entry names passes", () => {
  const files = { ...minimalCatalogFiles(), [PAYMENTS]: domainMarkdown({ id: "payments", name: "Payments", description: "Payments." }) };
  const base = catalogFrom(files);
  const head = catalogFrom({ ...files, [PAYMENTS]: null });
  assert.deepEqual(validateCatalog({ head, base }).errors, []);
});
