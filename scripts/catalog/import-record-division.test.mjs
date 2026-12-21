import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT, main } from "./cli.mjs";
import { GROUP_CONFIG, groupDivision } from "./commands/import-record.mjs";
import { recordKey } from "./evidence.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { loadCatalog } from "./model.mjs";
import { recordPath } from "./paths.mjs";
import { workingTreeSource } from "./sources.mjs";
import { captureIo, extractFiles, gitRepoWith, minimalCatalogFiles, tempDir } from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const DIVISION = "example-org/travel-division-ontology";
const DIVISION_COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

/**
 * Fetches a group holding the v1 extract and the given group configuration, and records it.
 * @param {object|string|null} config  The configuration's content, or null for no file.
 * @returns {Promise<{code: number, stdout: string, text: string, catalogRoot: string, dir: string, revision: string}>}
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
  return { code, stdout: c.stdout(), text, catalogRoot: catalog.root, dir, revision: group.first };
}

/**
 * @param {object} [changes]  Fields to replace in the divisionEvidence section.
 * @returns {object} A group configuration whose divisionEvidence section pins the division export
 *   (confluence-ontology-import ADR 0018), beside the divisions its glossary joins.
 */
function pinned(changes = {}) {
  return {
    divisions: ["example-org/travel-division-ontology"],
    divisionEvidence: { repository: DIVISION, sourceId: "fare-engine", commit: DIVISION_COMMIT, committedAt: "2026-12-10T08:00:00Z", ...changes },
  };
}

test("B9: a group whose configuration pins its division evidence records the division's repository and commit", async () => {
  const result = await recordWith(pinned());
  assert.equal(result.code, EXIT.OK);
  assert.match(result.text, new RegExp(`\\ndivision:\\n  repository: "${DIVISION}"\\n  commit: "${DIVISION_COMMIT}"\\nfacts:`));
  assert.match(result.stdout, new RegExp(`, through ${DIVISION} at a1b2c3d\\n$`));
  const head = loadCatalog(workingTreeSource(result.catalogRoot));
  assert.deepEqual(validateCatalog({ head, base: null, changes: [] }).errors, []);
});

test("B9: a group with no divisionEvidence section, or one with no full commit, records none; the divisions it joins are not evidence", async () => {
  const configs = [null, { divisions: [DIVISION] }, pinned({ commit: "main" }), pinned({ repository: " " }), { division: { repository: DIVISION, commit: DIVISION_COMMIT } }, "{ not json"];
  for (const config of configs) {
    const result = await recordWith(config);
    assert.equal(result.code, EXIT.OK, JSON.stringify(config));
    assert.doesNotMatch(result.text, /\ndivision:/, JSON.stringify(config));
    assert.doesNotMatch(result.stdout, /through/);
  }
});

test("B9: groupDivision reads the configuration at the pinned revision, not the working tree", async () => {
  const result = await recordWith(pinned());
  assert.deepEqual(groupDivision(result.dir, result.revision), { repository: DIVISION, commit: DIVISION_COMMIT });
});
