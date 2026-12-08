import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { MANDATE_HEADING, renderDescription } from "./pr-description.mjs";
import { captureIo, tempDir } from "./test-support.mjs";

const ENTRY = { id: "entra-id", title: "Entra ID", path: "catalog/technologies/entra-id.md", change: "added" };
const SOURCE = { title: "Identity standard", url: "https://example.org/identity-standard" };
const STATEMENT = "Every live application must sign people in with Entra ID (Identity standard, section 2).";

test("B25: a description quotes the stated mandate under its own heading", () => {
  const text = renderDescription({ route: "StructuredAuthoring", entries: [ENTRY], citations: [SOURCE], fingerprint: null, mandate: STATEMENT });
  assert.ok(
    text.includes(
      [
        MANDATE_HEADING,
        "",
        "This pull request sets the strength `Required`, which the catalog uses only for a stated mandate. The mandate, as stated:",
        "",
        `> ${STATEMENT}`,
      ].join("\n"),
    ),
  );
  assert.ok(text.indexOf("## Sources") < text.indexOf(MANDATE_HEADING));
});

test("without a mandate there is no mandate section", () => {
  const text = renderDescription({ route: "StructuredAuthoring", entries: [ENTRY], citations: [SOURCE], fingerprint: null });
  assert.doesNotMatch(text, /## Mandate/);
});

test("propose refuses an empty mandate file", async () => {
  const dir = tempDir();
  writeFileSync(join(dir, "mandate.txt"), "  \n");
  const c = captureIo({ cwd: dir });
  assert.equal(await main(["propose", "--branch", "catalog/add-entra-id", "--mandate-file", "mandate.txt"], c.io), EXIT.ERROR);
  assert.match(c.stderr(), /the mandate file mandate\.txt is empty; write the statement of the mandate in it/);
});
