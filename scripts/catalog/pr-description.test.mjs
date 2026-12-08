import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { computeFingerprint } from "./git.mjs";
import { citationsOf, renderDescription } from "./pr-description.mjs";
import { catalogFrom, entryMarkdown, gitRepoWithOrigin, minimalCatalogFiles, POSITIVE_SECTIONS } from "./test-support.mjs";

const AZURE = { title: "Circuit Breaker pattern, Azure Architecture Center", url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker" };
const REPOSITORY = {
  repository: "example-org/payments-knowledge",
  path: "pages/resilience.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  confluencePageId: "123456",
  confluenceVersion: 7,
};

test("B29: the description names the route and each entry, lists every citation for the reviewer and ends with the fingerprint", () => {
  const text = renderDescription({
    route: "StructuredAuthoring",
    entries: [
      { id: "circuit-breaker", title: "Circuit breaker", path: "catalog/patterns/circuit-breaker.md", change: "added" },
      { id: "legacy-esb", title: "Legacy ESB", path: "catalog/technologies/legacy-esb.md", change: "changed" },
    ],
    citations: [AZURE, REPOSITORY, { repository: "example-org/payments-knowledge", path: "pages/timeouts.md", revision: "3f2a9c1" }],
    fingerprint: "0123456789ab",
  });
  assert.equal(
    text,
    [
      "## Change",
      "",
      "Contribution route: StructuredAuthoring",
      "",
      "- Added Circuit breaker (circuit-breaker): catalog/patterns/circuit-breaker.md",
      "- Changed Legacy ESB (legacy-esb): catalog/technologies/legacy-esb.md",
      "",
      "## Sources",
      "",
      "- [Circuit Breaker pattern, Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)",
      "- example-org/payments-knowledge, pages/resilience.md at 3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f (Confluence page 123456, version 7)",
      "- example-org/payments-knowledge, pages/timeouts.md at 3f2a9c1",
      "",
      "## Publication of group repository material",
      "",
      "Once merged, anyone with read access to the catalog's repository can read these entries.",
      "",
      "Owner team confirmation: not recorded",
      "",
      "---",
      "",
      "AI-Fingerprint: sha256:0123456789ab",
      "",
    ].join("\n"),
  );
});

test("a description with no entry and no source says so, and a dry run leaves the footer out", () => {
  const text = renderDescription({ route: "DirectAuthoring", entries: [], citations: [], fingerprint: null });
  assert.equal(
    text,
    "## Change\n\nContribution route: DirectAuthoring\n\n- No entry is added or changed; see the files changed.\n\n## Sources\n\nNo source is cited.\n",
  );
});

test("the route must be a ContributionRoute value and the fingerprint 12 hexadecimal characters", () => {
  assert.throws(() => renderDescription({ route: "ConfluenceImport", entries: [], citations: [], fingerprint: null }), /DirectAuthoring, StructuredAuthoring, RepositoryImport/);
  assert.throws(() => renderDescription({ route: "DirectAuthoring", entries: [], citations: [], fingerprint: "XYZ" }), /12 lowercase hexadecimal/);
});

test("each citation is listed once, however many entries cite it", () => {
  const catalog = catalogFrom({
    ...minimalCatalogFiles(),
    "catalog/patterns/circuit-breaker.md": entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"], sources: [AZURE, REPOSITORY] },
      POSITIVE_SECTIONS,
    ),
    "catalog/patterns/bulkhead.md": entryMarkdown(
      { id: "bulkhead", kind: "ArchitecturePattern", title: "Bulkhead", strength: "Preferred", domains: ["integration"], sources: [REPOSITORY, "not a citation"] },
      POSITIVE_SECTIONS,
    ),
  });
  // Entries are in path order, so the bulkhead's citations come first.
  assert.deepEqual(citationsOf(catalog.entries), [REPOSITORY, AZURE]);
});

test("the AI-Fingerprint is the one AGENTS.md describes, whatever the person's Git settings", () => {
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  repo.run("switch", "-q", "-c", "catalog/bulkhead");
  repo.commit({ "catalog/patterns/bulkhead.md": "---\nid: bulkhead\n---\n" }, "add bulkhead");
  repo.commit({ "catalog/catalog.yml": "name: Catalog\ncontactRoute: Ask us\n" }, "rename the catalog");
  const mergeBase = repo.run("merge-base", "origin/main", "HEAD");
  const diff = execFileSync("git", ["diff", mergeBase, "HEAD"], { cwd: repo.root });
  const expected = createHash("sha256").update(diff).digest("hex").slice(0, 12);
  assert.equal(computeFingerprint(repo.root), expected);
  repo.run("config", "diff.noprefix", "true");
  repo.run("config", "color.ui", "always");
  assert.equal(computeFingerprint(repo.root), expected);
});
