import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main } from "./cli.mjs";
import { fetchRepository } from "./import-fetch.mjs";
import { citationLine, CONFIRMATION_TEXT, EVIDENCE_HEADING, EVIDENCE_LEAD, evidenceOf, renderDescription } from "./pr-description.mjs";
import { captureIo, entryMarkdown, extractFiles, gitRepoWith, gitRepoWithOrigin, minimalCatalogFiles, tempDir, writeFiles } from "./test-support.mjs";

const V1 = "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1";
const SOURCE_REPOSITORY = "https://github.com/example-org/fare-engine";

/**
 * A fact citation of the v1 extract fixture.
 * @param {string} repository  The group repository.
 * @param {string} revision
 * @param {string} fact
 * @param {string} path
 * @param {{path: string, lines: [number, number]}[]} sourceLocations
 * @returns {object}
 */
function factCitation(repository, revision, fact, path, sourceLocations) {
  return { repository, path, revision, fact, sourceRepository: SOURCE_REPOSITORY, sourceCommit: V1, sourceLocations };
}

test("B17: a fact citation's line names the fact, its SourceRepository and short commit", () => {
  const citation = factCitation("example-org/fare-engine-knowledge", "3f2a9c1", "F3", "content/_repository/storage-01.md", [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }]);
  assert.equal(citationLine(citation), `- example-org/fare-engine-knowledge, content/_repository/storage-01.md at 3f2a9c1 (fact F3 of ${SOURCE_REPOSITORY} at 07e5c3a)`);
});

test("B17: the description says, for each draft with fact citations, that they are evidence of practice and did not set its strength, with each fact's confirmation", () => {
  const entries = [{ id: "fare-cache", title: "Fare cache", path: "catalog/technologies/fare-cache.md", change: "added" }];
  const files = [{ id: "fare-cache", doc: { frontmatter: { sources: [
    factCitation("o/k", "3f2a9c1", "F3", "content/_repository/storage-01.md", [{ path: "a.cs", lines: [1, 2] }]),
    factCitation("o/k", "3f2a9c1", "F1", "content/_repository/storage-01.md", [{ path: "b.tf", lines: [1, 2] }]),
    { title: "Caching", url: "https://example.org/caching" },
  ] } } }];
  const evidence = evidenceOf(entries, files, (citation) => (citation.fact === "F3" ? true : citation.fact === "F1" ? false : null));
  assert.deepEqual(evidence, [{ id: "fare-cache", title: "Fare cache", facts: [
    { fact: "F3", sourceRepository: SOURCE_REPOSITORY, confirmed: true },
    { fact: "F1", sourceRepository: SOURCE_REPOSITORY, confirmed: false },
  ] }]);
  const text = renderDescription({ route: "RepositoryImport", entries, citations: [], fingerprint: null, evidence });
  assert.ok(text.includes([
    EVIDENCE_HEADING,
    "",
    EVIDENCE_LEAD,
    "",
    "- Fare cache (fare-cache):",
    `  - F3 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.true}`,
    `  - F1 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.false}`,
  ].join("\n")));
  assert.doesNotMatch(renderDescription({ route: "RepositoryImport", entries, citations: [], fingerprint: null }), /Evidence of practice/);
});

test("B17: propose --fetched shows whether each cited fact was confirmed on the fetched page", async () => {
  const group = gitRepoWith(extractFiles("v1"));
  const repo = gitRepoWithOrigin(minimalCatalogFiles());
  await main(["build"], captureIo({ cwd: repo.root }).io);
  repo.commit({}, "generated text");
  repo.run("push", "-q", "origin", "main");
  const { dir } = fetchRepository({ repository: group.root, cwd: repo.root, tmpRoot: tempDir("catalog-tmp-") });
  writeFiles(repo.root, {
    "catalog/technologies/fare-cache.md": entryMarkdown(
      {
        id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"],
        sources: [
          factCitation(group.root, group.first, "F3", "content/_repository/storage-01.md", [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }]),
          factCitation(group.root, group.first, "F5", "content/_repository/messaging-01.md", [{ path: "docs/adr/0003-publish-fare-changes.md", lines: [1, 30] }]),
        ],
      },
      { Description: "Caches fare rules in process memory.", "Agent considerations": "- Keep the cache in process." },
    ),
  });
  const c = captureIo({ cwd: repo.root });
  const code = await main(["propose", "--branch", "catalog/import-fare-engine", "--route", "RepositoryImport", "--fetched", dir, "--dry-run"], c.io);
  assert.equal(code, EXIT.OK, c.stdout() + c.stderr());
  assert.match(c.stdout(), new RegExp(`- F3 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.true}\n {2}- F5 of ${SOURCE_REPOSITORY}: ${CONFIRMATION_TEXT.false}\n`));
});
