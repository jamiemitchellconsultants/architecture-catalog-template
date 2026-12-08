import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { applyTieMargin } from "./search.mjs";
import { captureIo } from "./test-support.mjs";

const entry = (key, strength) => ({ type: "entry", key, strength });

test("B24, U8: between equally relevant results, Required is listed before Preferred", () => {
  const scored = [
    { record: entry("entry:preferred", "Preferred"), score: 0.81 },
    { record: entry("entry:required", "Required"), score: 0.8 },
  ];
  assert.deepEqual(applyTieMargin(scored, 0.02).map((s) => s.record.key), ["entry:required", "entry:preferred"]);
});

test("B24: outside the tie margin, relevance still decides", () => {
  const scored = [
    { record: entry("entry:preferred", "Preferred"), score: 0.9 },
    { record: entry("entry:required", "Required"), score: 0.8 },
  ];
  assert.deepEqual(applyTieMargin(scored, 0.02).map((s) => s.record.key), ["entry:preferred", "entry:required"]);
});

test("B24: --strength Required is accepted as a filter", async () => {
  const c = captureIo();
  const code = await main(["search", "--strength", "Required", "--index", "no-such-index.json", "sign in"], c.io);
  assert.doesNotMatch(c.stderr(), /--strength must be one of/);
  assert.equal(code, EXIT.ERROR, "it fails only because the index file does not exist");
});
