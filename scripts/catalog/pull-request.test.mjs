import { test } from "node:test";
import assert from "node:assert/strict";
import { changesBetween } from "./changes.mjs";
import { EXIT, main } from "./cli.mjs";
import { isPositive, loadCatalog, STRENGTHS } from "./model.mjs";
import { entryPath } from "./paths.mjs";
import { gitSource, workingTreeSource } from "./sources.mjs";
import {
  captureIo,
  catalogFrom,
  domainMarkdown,
  entryMarkdown,
  gitRepoWith,
  minimalCatalogFiles,
  POSITIVE_SECTIONS,
  writeFiles,
} from "./test-support.mjs";
import { validateCatalog } from "./validate.mjs";

const VOCABULARY = "catalog/applicability-vocabulary.yml";
/**
 * @param {number} days
 * @returns {string} The date that many days before today, as YYYY-MM-DD, so a fixture's
 *   confirmation date never grows stale (B44).
 */
function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const BOTH_DIMENSIONS =
  "dimensions:\n  workload-type:\n    values:\n      - online\n      - batch\n  data-classification:\n    values:\n      - restricted\n";

test("B37: a Discouraged or Prohibited entry that no entry is an alternative to passes", () => {
  const head = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/technologies/plain-ftp.md": entryMarkdown(
      { id: "plain-ftp", kind: "TechnologyChoice", title: "Plain FTP", strength: "Discouraged", domains: ["integration"] },
      { Reason: "Sends credentials and data in clear text. Kept for compliance reference." },
    ),
  });
  assert.deepEqual(validateCatalog({ head, base: catalogFrom(minimalCatalogFiles()) }).errors, []);
});

test("B7: a pull request that adds a domain, a vocabulary value and linked entries passes validate --only rules --base", async () => {
  const repo = gitRepoWith(minimalCatalogFiles());
  repo.commit({
    [VOCABULARY]: BOTH_DIMENSIONS,
    "catalog/domains/payments.md": domainMarkdown({
      id: "payments",
      name: "Payments",
      description: "Taking and refunding payments.",
      authority: "Payments design authority",
      contactRoute: "#payments-design-authority on Slack",
      lastConfirmed: daysAgo(30),
    }),
    "catalog/technologies/event-streaming.md": entryMarkdown(
      {
        id: "event-streaming",
        kind: "TechnologyChoice",
        title: "Event streaming",
        strength: "Preferred",
        category: "PlatformService",
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: "online" }],
        sources: [
          { title: "Event-driven architecture style, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven" },
          {
            repository: "example-org/integration-knowledge",
            path: "pages/event-streaming.md",
            revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
            confluencePageId: "123456",
            confluenceVersion: 7,
          },
        ],
      },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
    "catalog/technologies/status-page.md": entryMarkdown(
      {
        id: "status-page",
        kind: "TechnologyChoice",
        title: "Hosted status page",
        strength: "Permitted",
        category: "SaasApplication",
        domains: ["payments"],
        applicability: [{ dimension: "data-classification", value: "restricted" }],
      },
      POSITIVE_SECTIONS,
    ),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration", "payments"] },
      {
        ...POSITIVE_SECTIONS,
        "Included technology choices": "- [Event streaming](../technologies/event-streaming.md)",
        "Related patterns": "- [Circuit breaker](circuit-breaker.md)",
      },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  assert.equal(await main(["validate", "--only", "rules", "--without-contract-check", "--base", repo.first], c.io), EXIT.OK);
  assert.equal(c.stdout(), "Validation rules: 0 errors, 0 warnings\n");
});

test("one run reports every rule a pull request breaks", () => {
  const tagged = (id, kind, value) =>
    entryMarkdown(
      { id, kind, title: id, strength: "Permitted", domains: ["integration"], applicability: [{ dimension: "workload-type", value }] },
      POSITIVE_SECTIONS,
    );
  const repo = gitRepoWith({ ...minimalCatalogFiles(), "catalog/technologies/batch-runner.md": tagged("batch-runner", "TechnologyChoice", "batch") });
  writeFiles(repo.root, {
    [VOCABULARY]: "dimensions:\n  workload-type:\n    values:\n      - online\n",
    "catalog/patterns/batch-runner.md": tagged("batch-runner", "ArchitecturePattern", "online"),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      {
        id: "bulkhead",
        kind: "ArchitecturePattern",
        title: "Bulkhead",
        strength: "Permitted",
        domains: ["integration"],
        sources: [{ repository: "example-org/integration-knowledge", path: "pages/bulkhead.md", revision: "main" }],
      },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Retry](retry-with-backoff.md)", "Trade-offs": "> Guidance: Optional." },
    ),
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
      authority: "Integration design authority",
      lastConfirmed: "2020-01-31",
    }),
    "catalog/technologies/legacy-esb.md": null,
  });
  const result = validateCatalog({
    head: loadCatalog(workingTreeSource(repo.root)),
    base: loadCatalog(gitSource(repo.first, repo.root)),
    changes: changesBetween(repo.first, null, repo.root),
  });
  const rules = new Set([...result.errors, ...result.warnings].map((f) => f.rule));
  for (const rule of ["vocabulary", "ids", "references", "domains", "guidance-text", "citations", "deletion", "stale-authority"]) {
    assert.ok(rules.has(rule), `${rule} reports`);
  }
});

/**
 * @param {number} count
 * @returns {Record<string, string>} The minimal catalog plus count generated entries of both kinds
 *   and every strength, linked to one another and tagged.
 */
function generatedCatalog(count) {
  const files = minimalCatalogFiles();
  const idOf = (n) => `entry-${String(n).padStart(4, "0")}`;
  for (let n = 0; n < count; n += 1) {
    const kind = n % 2 === 0 ? "ArchitecturePattern" : "TechnologyChoice";
    const strength = STRENGTHS[n % STRENGTHS.length];
    const sections = isPositive(strength) ? { ...POSITIVE_SECTIONS } : { Reason: "Kept for reference." };
    if (kind === "ArchitecturePattern" && n + 1 < count) {
      sections["Included technology choices"] = `- [Entry ${n + 1}](../technologies/${idOf(n + 1)}.md)`;
    }
    if (kind === "ArchitecturePattern" && n >= 2) sections["Related patterns"] = `- [Entry ${n - 2}](${idOf(n - 2)}.md)`;
    if (kind === "TechnologyChoice" && n >= 3) sections["Alternative to"] = `- [Entry ${n - 2}](${idOf(n - 2)}.md)`;
    const id = idOf(n);
    files[entryPath(kind, id)] = entryMarkdown(
      {
        id,
        kind,
        title: `Entry ${n}`,
        strength,
        domains: ["integration"],
        applicability: [{ dimension: "workload-type", value: n % 3 === 0 ? "batch" : "online" }],
      },
      sections,
    );
  }
  return files;
}

test("Q1: validate --only rules --base checks a pull request against a catalog of 1,000 entries within 60 seconds", async () => {
  // 998 generated entries and the minimal catalog's two: 1,000, the most a snapshot may hold (Q3).
  const repo = gitRepoWith(generatedCatalog(998));
  writeFiles(repo.root, {
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Permitted", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Related patterns": "- [Entry 0](entry-0000.md)" },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  const started = performance.now();
  assert.equal(await main(["validate", "--only", "rules", "--base", "main"], c.io), EXIT.OK, c.stdout());
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 60000, `took ${Math.round(elapsed)} ms`);
});
