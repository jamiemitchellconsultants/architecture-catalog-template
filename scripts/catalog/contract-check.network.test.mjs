// The only toolkit test that reaches the network. It runs the real CatalogContract check, fetched
// by npx from the public pencils-down repository at the commit its major tag names, on a snapshot
// of this repository's own catalog. It runs only with CATALOG_CONTRACT_NETWORK=1, which the
// catalog-toolkit-tests job sets, so every pull request records the real time on the runner's
// cache (Q2).

import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "./cli.mjs";
import { defaultContractProcess } from "./contract-check.mjs";
import { captureIo, tempDir } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ENABLED = process.env.CATALOG_CONTRACT_NETWORK === "1";

test(
  "B3, Q2: the real contract check passes this repository's snapshot, at a named commit, within 90 seconds",
  { skip: ENABLED ? false : "set CATALOG_CONTRACT_NETWORK=1 to run the real contract check", timeout: 180000 },
  async (t) => {
    const out = join(tempDir(), "catalog-snapshot.json");
    const c = captureIo({ cwd: ROOT, env: { GITHUB_REPOSITORY: "jamiemitchellconsultants/architecture-catalog-template" }, contract: defaultContractProcess() });
    const started = performance.now();
    assert.equal(await main(["snapshot", "--revision", "HEAD", "--out", out], c.io), EXIT.OK, c.stderr());
    assert.equal(await main(["contract-check", out], c.io), EXIT.OK, c.stdout());
    const elapsed = performance.now() - started;
    t.diagnostic(`snapshot and real contract check: ${Math.round(elapsed)} ms`);
    assert.match(c.stdout(), /^contract check: pencils-down@[0-9a-f]{40} \(catalog-contract-v1\)$/m);
    assert.ok(elapsed < 90000, `took ${Math.round(elapsed)} ms, over Q2's 90 seconds`);
  },
);
