// The local acceptance suite reads a frozen baseline, not the live catalog/ (B33, ADR 0012).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APPROVED_CATALOG_DIR, approvedCatalogFiles } from "./support.mjs";

test("B33: the approved catalog of the acceptance suite is the frozen baseline", () => {
  const files = approvedCatalogFiles();
  assert.equal(files["catalog/catalog.yml"], readFileSync(join(APPROVED_CATALOG_DIR, "catalog.yml"), "utf8"));
  assert.equal(files["catalog/patterns/circuit-breaker.md"], readFileSync(join(APPROVED_CATALOG_DIR, "patterns/circuit-breaker.md"), "utf8"));
  assert.match(files["catalog/catalog.yml"], /^name: Architecture catalog$/m);
});
