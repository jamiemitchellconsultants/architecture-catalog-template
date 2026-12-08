import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { byKey, compareOrdinal } from "./order.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));

test("Q1: ordinal order compares UTF-16 code units, whatever the machine's locale", () => {
  assert.deepEqual(["b", "B", "a", "é", "f", "A"].sort(compareOrdinal), ["A", "B", "a", "b", "f", "é"]);
  assert.equal(compareOrdinal("same", "same"), 0);
});

test("B15: ids made of lower-case letters, digits and hyphens sort as expected", () => {
  assert.deepEqual(["circuit-breaker", "aws-batch", "ab", "a1", "a-b", "a"].sort(compareOrdinal), ["a", "a-b", "a1", "ab", "aws-batch", "circuit-breaker"]);
});

test("byKey orders items by one key", () => {
  assert.deepEqual([{ id: "b" }, { id: "B" }, { id: "a" }].sort(byKey((item) => item.id)), [{ id: "B" }, { id: "a" }, { id: "b" }]);
});

test("C18: no toolkit module sorts by locale", () => {
  const modules = readdirSync(HERE, { recursive: true })
    .map(String)
    .filter((path) => path.endsWith(".mjs") && !path.endsWith(".test.mjs"));
  const offenders = modules.filter((path) => readFileSync(join(HERE, path), "utf8").includes("localeCompare"));
  assert.deepEqual(offenders, []);
});
