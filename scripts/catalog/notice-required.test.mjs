import { test } from "node:test";
import assert from "node:assert/strict";
import { buildNotice, NO_NOTICE } from "./notice.mjs";
import { catalogFrom, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const PATH = "catalog/technologies/entra-id.md";

test("B22: the reviewer notice covers a Required entry, as a positive entry", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "entra-id", kind: "TechnologyChoice", title: "Entra ID", strength: "Required", domains: ["integration"] }, POSITIVE_SECTIONS),
  });
  const notice = buildNotice({ head, changes: [{ status: "A", path: PATH, oldPath: null }] });
  assert.match(notice, /This pull request adds or changes a Required, Preferred or Permitted entry:\n\n- Entra ID \(entra-id\), strength: Required\n/);
});

test("B22: the no-notice text names Required too", () => {
  assert.match(NO_NOTICE, /no longer adds or changes a Required, Preferred or Permitted entry/);
});
