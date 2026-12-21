import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { GROUP_CONFIG, readGroupDivision } from "./commands/import-record.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { recordPath } from "./paths.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";

const DIVISION = "example-org/travel-division-ontology";
const DIVISION_COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

/**
 * Fetches a group holding the v1 extract and the given group configuration, and records it.
 * @param {object|string|null} config  The configuration's content, or null for no file.
 * @returns {Promise<{code: number, stdout: string, stderr: string, text: string, dir: string, revision: string, group: string}>}
 */
async function recordWith(config) {
  const files = extractFiles("v1");
  if (config !== null) files[GROUP_CONFIG] = typeof config === "string" ? config : JSON.stringify(config, null, 2);
  const group = gitRepoWith(files);
  const catalog = gitRepoWith(minimalCatalogFiles());
  const dir = fetchRepository({ repository: group.root, cwd: catalog.root, tmpRoot: tempDir("catalog-tmp-") }).dir;
  const c = captureIo({ cwd: catalog.root });
  const code = await main(["import-record", "--fetched", dir], c.io);
  const text = readFileSync(join(catalog.root, recordPath(recordKey(group.root))), "utf8");
  return { code, stdout: c.stdout(), stderr: c.stderr(), text, dir, revision: group.first, group: group.root };
}

/**
 * @param {object} [changes]  Fields to replace in the divisionEvidence section.
 * @returns {object} A group configuration whose divisionEvidence section pins the division export
 *   (confluence-ontology-import ADR 0018).
 */
function pinned(changes = {}) {
  return { divisionEvidence: { repository: DIVISION, sourceId: "fare-engine", commit: DIVISION_COMMIT, committedAt: "2026-12-10T08:00:00Z", ...changes } };
}

test("B9: a group that names no division records none and gets no warning", async () => {
  for (const config of [null, { divisions: [DIVISION] }, { division: { repository: DIVISION, commit: DIVISION_COMMIT } }]) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.equal(result.stderr, "", JSON.stringify(config));
  }
});

test("B9: a configuration that cannot be read, or a divisionEvidence section that cannot be used, records no division and warns why", async () => {
  const cases = [
    ["{ not json", /confluence-import\.json at [0-9a-f]{7} is not valid JSON/],
    ["[1, 2]", /confluence-import\.json at [0-9a-f]{7} is not a JSON object/],
    [{ divisionEvidence: "fare-engine" }, /divisionEvidence section in confluence-import\.json at [0-9a-f]{7} is not an object/],
    [pinned({ commit: "main" }), /divisionEvidence section in confluence-import\.json at [0-9a-f]{7} has no full commit hash \(found "main"\)/],
    [pinned({ repository: " " }), /divisionEvidence section in confluence-import\.json at [0-9a-f]{7} names no repository/],
    [pinned({ repository: undefined, commit: undefined }), /names no repository and has no full commit hash \(found null\)/],
  ];
  for (const [config, why] of cases) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.match(result.stdout, /reviews kept/, "the record is still written and reported");
    const lines = result.stderr.trimEnd().split("\n");
    assert.equal(lines.length, 1, result.stderr);
    assert.ok(lines[0].startsWith(`warning: ${result.group}: `), result.stderr);
    assert.match(lines[0], why);
    assert.match(lines[0], /so the record names no division\. Correct the group's configuration and run import-record again to record it\.$/);
  }
});

test("B9: readGroupDivision gives the division and no warning for a usable pin", async () => {
  const result = await recordWith(pinned());
  assert.equal(result.stderr, "");
  assert.deepEqual(readGroupDivision(result.dir, result.revision), { division: { repository: DIVISION, commit: DIVISION_COMMIT }, warning: null });
});
