// Acceptance, local layer: the quality attribute checks that can be measured on a laptop (Q1, Q3,
// Q5, Q6, Q7). Q4 is timed by scripts/catalog/search.timing.model.test.mjs, which the acceptance
// run includes. Q2 is measured on the deployed catalog (deployed.acceptance.mjs), and Q9 is the
// maintainers' judgement, recorded in 05-acceptance.md.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkIndex } from "../catalog/index-builder.mjs";
import { loadCatalog } from "../catalog/model.mjs";
import { findOnPath } from "../catalog/secret-scan.mjs";
import { workingTreeSource } from "../catalog/sources.mjs";
import { sampleFiles } from "./fixtures.mjs";
import { acceptanceClone, buildLocalIndex, catalog, CHECK, commitAll, MODEL_DIR, NEEDS_MODEL, q3Misses, REPO_ROOT, searchLocal } from "./support.mjs";

/** Q1's limit: the validation check reports within 5 minutes. */
const Q1_LIMIT_MS = 5 * 60 * 1000;

/** Patterns of credentials that must appear nowhere (Q5). */
const CREDENTIAL_PATTERNS = [/gh[pousr]_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];

/**
 * @param {number} n
 * @returns {Record<string, string>} n valid positive technology choices, entry-0001 onwards.
 */
function manyEntries(n) {
  const files = {};
  for (let i = 1; i <= n; i += 1) {
    const id = `entry-${String(i).padStart(4, "0")}`;
    files[`catalog/technologies/${id}.md`] = [
      "---",
      `id: ${id}`,
      "kind: TechnologyChoice",
      `title: Technology ${i}`,
      `strength: ${i % 2 === 0 ? "Preferred" : "Permitted"}`,
      "domains:",
      "  - integration",
      "---",
      "",
      "<!-- catalog:generated:who-to-ask:start -->",
      "<!-- catalog:generated:who-to-ask:end -->",
      "",
      "## Description",
      "",
      `Technology ${i} is a generated entry that exists to measure how long validation takes for a large catalog.`,
      "",
      "## Agent considerations",
      "",
      `- Consider technology ${i} only for timing.`,
      "",
    ].join("\n");
  }
  return files;
}

test("Q1: the validation check reports within 5 minutes for a catalog of 1,000 entries", async () => {
  const clone = acceptanceClone();
  clone.write(manyEntries(999));
  assert.equal(loadCatalog(workingTreeSource(clone.root)).entries.length, 1000, "the approved entry and 999 more");
  const started = performance.now();
  const { code, out } = await catalog(clone.root, CHECK);
  const elapsed = performance.now() - started;
  assert.equal(code, 0, out.slice(0, 2000));
  assert.ok(elapsed < Q1_LIMIT_MS, `validation took ${Math.round(elapsed / 1000)} s`);
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/catalog-check.yml"), "utf8");
  // catalog-scope (#82) puts needs and if between the job's name and its runner.
  assert.match(workflow, /catalog-validation:\n {4}name: catalog-validation\n(?: {4}(?:needs|if): .*\n)* {4}runs-on: ubuntu-latest\n {4}timeout-minutes: 5\n/, "the job itself stops at 5 minutes");
});

test("Q3: the quality report states the measure, and once the target is in force, at least 80% of at least 30 queries are found", { skip: NEEDS_MODEL }, async () => {
  const clone = acceptanceClone();
  await buildLocalIndex(clone.root, { real: true });
  const { code, err } = await catalog(clone.root, ["quality", "--index", "dist/semantic-index.json", "--model-dir", MODEL_DIR, "--out", "dist/quality-report.md"]);
  assert.equal(code, 0, err);
  const report = readFileSync(join(clone.root, "dist/quality-report.md"), "utf8");
  assert.deepEqual(q3Misses(report), [], report);
});

test("Q5: the catalog's workflows use no stored secret, and no credential appears in the catalog, the samples or a built index", async () => {
  for (const name of ["catalog-check.yml", "publish-index.yml"]) {
    const workflow = readFileSync(join(REPO_ROOT, ".github/workflows", name), "utf8");
    assert.doesNotMatch(workflow, /secrets\./, `${name} uses only the token GitHub gives each run`);
  }
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  const { file } = await buildLocalIndex(clone.root);
  const tracked = clone.run("ls-files", "catalog").split("\n").map((path) => readFileSync(join(clone.root, path), "utf8"));
  for (const text of [...tracked, readFileSync(join(clone.root, file), "utf8")]) {
    for (const pattern of CREDENTIAL_PATTERNS) assert.doesNotMatch(text, pattern);
  }
  assert.doesNotMatch(readFileSync(join(REPO_ROOT, "catalog/catalog.yml"), "utf8"), /confluence/i, "the catalog holds no Confluence setting or credential");
});

test("Q5: with gitleaks installed, the local secret scan finds nothing in the catalog with the samples", { skip: findOnPath("gitleaks", process.env) ? false : "gitleaks is not installed" }, async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  const { code, out } = await catalog(clone.root, ["validate", "--only", "secret-scan", "--base", "origin/main"], { env: { PATH: process.env.PATH } });
  assert.equal(code, 0, out);
  assert.match(out, /^Secret scan: no secrets found/m);
});

test("Q6: every record of a built index resolves to a file at its revision, and an index with one that does not is refused", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  await catalog(clone.root, ["build"]);
  commitAll(clone);
  const { index } = await buildLocalIndex(clone.root);
  for (const record of index.records) {
    execFileSync("git", ["cat-file", "-e", `${index.catalogRevision}:${record.path}`], { cwd: clone.root });
  }
  const problems = checkIndex(index, { pathExists: (path) => path !== "catalog/patterns/circuit-breaker.md" });
  assert.deepEqual(problems, [`record entry:circuit-breaker: catalog/patterns/circuit-breaker.md does not exist at ${index.catalogRevision}`]);
});

test("Q7: entries are plain Markdown with their metadata as text, and search output is plain text stating strength in words", async () => {
  const clone = acceptanceClone();
  clone.write(sampleFiles());
  await catalog(clone.root, ["build"]);
  for (const path of clone.run("ls-files", "--others", "--cached", "catalog/patterns", "catalog/technologies").split("\n")) {
    const text = clone.read(path);
    assert.match(text, /^---\nid: [a-z0-9-]+\nkind: (ArchitecturePattern|TechnologyChoice)\ntitle: .+\nstrength: (Required|Preferred|Permitted|Discouraged|Prohibited)\n/, `${path} starts with its metadata as text`);
    assert.doesNotMatch(text.replace(/<!-- catalog:generated:[a-z-]+:(start|end) -->/g, ""), /<(?!!--)[a-z]+[\s>]/i, `${path} needs no HTML`);
  }
  commitAll(clone);
  await buildLocalIndex(clone.root);
  const { out } = await searchLocal(clone.root, ["--limit", "20", "partners files batch breaker status"]);
  assert.doesNotMatch(out, /\u001b\[/, "no colour codes");
  const results = out.match(/^\d+\. .+$/gm).filter((line) => !line.includes("Domain:"));
  assert.ok(results.length >= 3);
  for (const line of results) assert.match(line, / — (ArchitecturePattern|TechnologyChoice), strength: (Required|Preferred|Permitted|Discouraged|Prohibited)$/);
});
