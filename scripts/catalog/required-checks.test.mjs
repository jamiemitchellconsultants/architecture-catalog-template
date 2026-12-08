import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { EXIT, main } from "./cli.mjs";
import { makeGitHub } from "./github.mjs";
import { applyRequiredChecks, REQUIRED_CHECKS } from "./required-checks.mjs";
import { captureIo, fakeRunner } from "./test-support.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const CHECKS = "repos/{owner}/{repo}/branches/main/protection/required_status_checks";

test("every required check is a job in catalog-check", () => {
  const { jobs } = parse(readFileSync(`${ROOT}.github/workflows/catalog-check.yml`, "utf8"));
  for (const name of REQUIRED_CHECKS) assert.ok(jobs[name], `catalog-check has a ${name} job`);
});

test("B26: missing catalog checks are added and existing checks are kept", () => {
  const { runner, calls } = fakeRunner({
    [`GET ${CHECKS}`]: { contexts: ["ai-fingerprint", "catalog-validation"], checks: [] },
    [`POST ${CHECKS}/contexts`]: (args, options) => {
      assert.deepEqual(JSON.parse(options.input), { contexts: ["catalog-secret-scan", "catalog-generated-text"] });
      return ["ai-fingerprint", "catalog-validation", "catalog-secret-scan", "catalog-generated-text"];
    },
  });
  const result = applyRequiredChecks(makeGitHub(runner), "main");
  assert.deepEqual(result, { added: ["catalog-secret-scan", "catalog-generated-text"], present: ["catalog-validation"] });
  assert.equal(calls.filter((c) => c.args[2] === "POST").length, 1);
});

test("applying twice adds nothing the second time", () => {
  const { runner, calls } = fakeRunner({
    [`GET ${CHECKS}`]: { contexts: [...REQUIRED_CHECKS], checks: [] },
  });
  assert.deepEqual(applyRequiredChecks(makeGitHub(runner), "main").added, []);
  assert.ok(!calls.some((c) => c.args[2] === "POST"));
});

test("a branch with no required status checks is reported, not changed", () => {
  const { runner } = fakeRunner({});
  assert.throws(() => applyRequiredChecks(makeGitHub(runner), "main"), /no required status checks/);
});

test("--show lists what is missing and exits 2, such as the generated-text check after increment 3", async () => {
  const { runner } = fakeRunner({ [`GET ${CHECKS}`]: { contexts: ["catalog-validation", "catalog-secret-scan"], checks: [] } });
  const c = captureIo({ runner });
  assert.equal(await main(["required-checks"], c.io), EXIT.FAILED);
  assert.match(c.stdout(), /^Missing on main: catalog-generated-text$/m);
});

test("--apply reports what it added", async () => {
  const { runner } = fakeRunner({
    [`GET ${CHECKS}`]: { contexts: [], checks: [{ context: "feature-gate", app_id: 15368 }] },
    [`POST ${CHECKS}/contexts`]: [],
  });
  const c = captureIo({ runner });
  assert.equal(await main(["required-checks", "--apply"], c.io), EXIT.OK);
  assert.match(c.stdout(), /^Added to main: catalog-validation, catalog-secret-scan, catalog-generated-text$/m);
});
