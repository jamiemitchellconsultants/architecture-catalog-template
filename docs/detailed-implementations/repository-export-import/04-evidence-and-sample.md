# 04 — Evidence block and sample (Tasks 10–11)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B14 and B23, and respects Q4. It depends on increments 01 to 03. When it is
done, an entry that cites facts shows an "Evidence of practice" block in its generated text, and
the `SampleCatalog` shows one such entry, which init-catalog removes with the rest of the sample.
This is the last increment: the build is complete when it is pushed.

### Task 10: Show an evidence of practice block

`build` places an "Evidence of practice" block right after the "Who to ask" block of every entry that cites facts. It lists each fact with its `SourceRepository`, paths, lines, short commit and fact id, under the statement that this is what a repository contained, not a recommendation (B14). An entry with no fact citation gets no block, so its generated text is unchanged (B22), and a block whose last fact is removed is removed with the blank line after it.

**Files:**

- Test: `scripts/catalog/evidence-block.test.mjs`
- Modify: `scripts/catalog/generate.mjs`

**Interfaces:**

Consumes: the fact fields on a citation as Task 4 validates them. It extends `scripts/catalog/generate.mjs` beside the existing generated blocks.

Produces (keep every doc comment in the implementation):

`scripts/catalog/generate.mjs`:

```js
/** The name of the generated block listing an entry's evidence of practice (B14). */
export const EVIDENCE = "evidence-of-practice";

/** The sentence that closes every evidence block. */
export const EVIDENCE_STATEMENT = "This is what a repository contained or declared when it was read. It is evidence of practice, not a recommendation, and it does not set this entry's strength.";

/**
 * Renders the content of an entry's "Evidence of practice" block: one line for each source that
 * cites an ExtractedFact, in the entry's order (B14).
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
 *   the entry cites no fact.
 */
export function renderEvidence(entry) { … }

/**
 * Writes an entry's evidence block: replaced where it exists, added right after the "Who to ask"
 * block where it does not, and removed when there is nothing to show.
 * @param {string} text     The entry's whole text, with its "Who to ask" block in place.
 * @param {string} content  From renderEvidence.
 * @returns {string} The entry's new text.
 * @throws {Error} When a block's markers are broken.
 */
export function placeEvidence(text, content) { … }

/**
 * Works out the text of every generated file: each readable entry with its "Who to ask" block
 * rewritten and its evidence block placed, and the guidance domain directory.
 * @param {import("./types.mjs").Catalog} catalog
 * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
 * @returns {Map<string, string>} Path → the text the file should have, sorted by path.
 * @throws {Error} Naming the file, when an entry's block markers are broken.
 */
export function generatedFiles(catalog, source) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/evidence-block.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { EVIDENCE, EVIDENCE_STATEMENT, generatedFiles, placeEvidence, renderEvidence } from "./generate.mjs";
import { readGeneratedBlock } from "./markdown.mjs";
import { entryMap, loadCatalog } from "./model.mjs";
import { workingTreeSource } from "./sources.mjs";
import { entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "./test-support.mjs";

const PATH = "catalog/technologies/fare-cache.md";
const FACT = {
  repository: "example-org/fare-engine-knowledge",
  path: "content/_repository/storage-01.md",
  revision: "3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f",
  fact: "F3",
  sourceRepository: "https://github.com/example-org/fare-engine",
  sourceCommit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1",
  sourceLocations: [{ path: "src/FareRules/Cache.cs", lines: [3, 40] }, { path: "src/FareRules/CacheOptions.cs", lines: [1, 12] }],
};
const EXTERNAL = { title: "Caching guidance", url: "https://example.org/caching" };

/**
 * A catalog on disk holding the fare cache entry with the given sources.
 * @param {object[]} sources
 * @returns {{root: string, source: ReturnType<typeof workingTreeSource>, catalog: import("./types.mjs").Catalog}}
 */
function catalogWith(sources) {
  const root = tempDir();
  writeFiles(root, {
    ...minimalCatalogFiles(),
    [PATH]: entryMarkdown({ id: "fare-cache", kind: "TechnologyChoice", title: "Fare cache", strength: "Permitted", domains: ["integration"], sources }, POSITIVE_SECTIONS),
  });
  const source = workingTreeSource(root);
  return { root, source, catalog: loadCatalog(source) };
}

test("B14: an entry that cites facts shows each one, with the SourceRepository, paths, lines, short commit and fact id, and the statement that it is practice", () => {
  const { catalog } = catalogWith([EXTERNAL, FACT]);
  assert.equal(renderEvidence(entryMap(catalog).get("fare-cache")), [
    "**Evidence of practice**",
    "",
    "- https://github.com/example-org/fare-engine: src/FareRules/Cache.cs lines 3-40; src/FareRules/CacheOptions.cs lines 1-12 at 07e5c3a (fact F3)",
    "",
    EVIDENCE_STATEMENT,
  ].join("\n"));
});

test("B14: build places the block right after the Who to ask block, and a second build changes nothing", () => {
  const { root, source, catalog } = catalogWith([FACT]);
  const text = generatedFiles(catalog, source).get(PATH);
  const lines = text.split("\n");
  const whoEnd = lines.indexOf("<!-- catalog:generated:who-to-ask:end -->");
  assert.equal(lines[whoEnd + 1], "");
  assert.equal(lines[whoEnd + 2], `<!-- catalog:generated:${EVIDENCE}:start -->`);
  assert.match(readGeneratedBlock(text, EVIDENCE), /^\*\*Evidence of practice\*\*/);
  writeFiles(root, { [PATH]: text });
  const again = workingTreeSource(root);
  assert.equal(generatedFiles(loadCatalog(again), again).get(PATH), text);
});

test("B22: an entry with no fact citation gets no evidence block, so its generated text is as before", () => {
  const { source, catalog } = catalogWith([EXTERNAL]);
  const text = generatedFiles(catalog, source).get(PATH);
  assert.equal(readGeneratedBlock(text, EVIDENCE), null);
  assert.equal(placeEvidence("unchanged\n", ""), "unchanged\n");
});

test("B14: when the last fact citation is removed, build removes the block and the blank line after it", () => {
  const { root, source, catalog } = catalogWith([FACT]);
  const withBlock = generatedFiles(catalog, source).get(PATH);
  const withoutFacts = withBlock.replace(/sources:\n(?:  .*\n|    .*\n|      .*\n)+/, "");
  writeFiles(root, { [PATH]: withoutFacts });
  const after = workingTreeSource(root);
  const text = generatedFiles(loadCatalog(after), after).get(PATH);
  assert.equal(readGeneratedBlock(text, EVIDENCE), null);
  const { catalog: plain, source: plainSource } = catalogWith([]);
  assert.equal(text, generatedFiles(plain, plainSource).get(PATH).replace(/sources: \[\]\n/, ""));
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/evidence-block.test.mjs`. Expected: the file fails to load, because `renderEvidence` is not exported yet (`# fail 1`).

- [ ] **Step 3: Generate the evidence block** **Edit** `scripts/catalog/generate.mjs`.

   Edit 1. Replace:

   ```js
   // with the authority and contact route, or that none is assigned and the catalog's own contact
   // route (B39, B46). The guidance domain directory lists every domain in one file (B43), and the
   // domains with no authority yet with how many entries each holds, so the gaps are visible (B47).

   import { replaceGeneratedBlock } from "./markdown.mjs";
   import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey, compareOrdinal } from "./order.mjs";

   /** The name of the generated block in each entry, between its marker lines. */
   export const WHO_TO_ASK = "who-to-ask";

   /** The first line of the guidance domain directory. */
   export const DIRECTORY_HEADER = "<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->";
   ```

   With:

   ```js
   // with the authority and contact route, or that none is assigned and the catalog's own contact
   // route (B39, B46). The guidance domain directory lists every domain in one file (B43), and the
   // domains with no authority yet with how many entries each holds, so the gaps are visible (B47).
   // An entry that cites ExtractedFact items also gets an "Evidence of practice" block after its "Who
   // to ask" block, listing what a SourceRepository contained, never as a recommendation (B14). An
   // entry with no such citation gets no block, so its text is unchanged (B22).

   import { generatedMarkers, readGeneratedBlock, replaceGeneratedBlock } from "./markdown.mjs";
   import { domainAuthority, domainMap, readableDomains, readableEntries } from "./model.mjs";
   import { FILES } from "./paths.mjs";
   import { byKey, compareOrdinal } from "./order.mjs";

   /** The name of the generated block in each entry, between its marker lines. */
   export const WHO_TO_ASK = "who-to-ask";

   /** The name of the generated block listing an entry's evidence of practice (B14). */
   export const EVIDENCE = "evidence-of-practice";

   /** The sentence that closes every evidence block. */
   export const EVIDENCE_STATEMENT = "This is what a repository contained or declared when it was read. It is evidence of practice, not a recommendation, and it does not set this entry's strength.";

   /** The first line of the guidance domain directory. */
   export const DIRECTORY_HEADER = "<!-- Generated by node scripts/catalog.mjs build. Do not edit by hand. -->";
   ```


   Edit 2. Replace:

   ```js
     });
     if (lines.length === 0) lines.push(`- This entry names no guidance domain yet. Ask the catalog first: ${catalogContactRoute(catalog)}`);
     return ["**Who to ask**", "", ...lines].join("\n");
   }

   /**
   ```

   With:

   ```js
     });
     if (lines.length === 0) lines.push(`- This entry names no guidance domain yet. Ask the catalog first: ${catalogContactRoute(catalog)}`);
     return ["**Who to ask**", "", ...lines].join("\n");
   }

   /**
    * Renders the content of an entry's "Evidence of practice" block: one line for each source that
    * cites an ExtractedFact, in the entry's order (B14).
    * @param {import("./types.mjs").EntryFile} entry
    * @returns {string} Markdown, starting "**Evidence of practice**", with no trailing newline; "" when
    *   the entry cites no fact.
    */
   export function renderEvidence(entry) {
     const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
     const facts = sources.filter((source) => source !== null && typeof source === "object" && Object.hasOwn(source, "fact"));
     if (facts.length === 0) return "";
     const lines = facts.map((source) => {
       const locations = Array.isArray(source.sourceLocations) ? source.sourceLocations : [];
       const where = locations.map((location) => `${oneLine(location?.path)} lines ${Array.isArray(location?.lines) ? location.lines.join("-") : "?"}`).join("; ");
       const commit = oneLine(source.sourceCommit).slice(0, 7);
       return `- ${oneLine(source.sourceRepository)}: ${where} at ${commit} (fact ${oneLine(source.fact)})`;
     });
     return ["**Evidence of practice**", "", ...lines, "", EVIDENCE_STATEMENT].join("\n");
   }

   /**
    * Writes an entry's evidence block: replaced where it exists, added right after the "Who to ask"
    * block where it does not, and removed when there is nothing to show.
    * @param {string} text     The entry's whole text, with its "Who to ask" block in place.
    * @param {string} content  From renderEvidence.
    * @returns {string} The entry's new text.
    * @throws {Error} When a block's markers are broken.
    */
   export function placeEvidence(text, content) {
     const existing = readGeneratedBlock(text, EVIDENCE);
     if (content === "" && existing === null) return text;
     if (content !== "" && existing !== null) return replaceGeneratedBlock(text, EVIDENCE, content);
     const lines = text.split("\n");
     if (content === "") {
       const { start, end } = generatedMarkers(EVIDENCE);
       const from = lines.findIndex((line) => line.trim() === start);
       const to = lines.findIndex((line) => line.trim() === end);
       const after = lines[to + 1] === "" ? to + 1 : to;
       return [...lines.slice(0, from), ...lines.slice(after + 1)].join("\n");
     }
     const { end } = generatedMarkers(WHO_TO_ASK);
     const at = lines.findIndex((line) => line.trim() === end);
     const { start: open, end: close } = generatedMarkers(EVIDENCE);
     return [...lines.slice(0, at + 1), "", open, "", ...content.split("\n"), "", close, ...lines.slice(at + 1)].join("\n");
   }

   /**
   ```


   Edit 3. Replace:

   ```js

   /**
    * Works out the text of every generated file: each readable entry with its "Who to ask" block
    * rewritten, and the guidance domain directory.
    * @param {import("./types.mjs").Catalog} catalog
    * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
    * @returns {Map<string, string>} Path → the text the file should have, sorted by path.
   ```

   With:

   ```js

   /**
    * Works out the text of every generated file: each readable entry with its "Who to ask" block
    * rewritten and its evidence block placed, and the guidance domain directory.
    * @param {import("./types.mjs").Catalog} catalog
    * @param {import("./sources.mjs").ContentSource} source  The source the catalog was loaded from.
    * @returns {Map<string, string>} Path → the text the file should have, sorted by path.
   ```


   Edit 4. Replace:

   ```js
     const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
     for (const entry of readableEntries(catalog)) {
       try {
         files.set(entry.path, replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog)));
       } catch (error) {
         throw new Error(`${entry.path}: ${error.message}`);
       }
   ```

   With:

   ```js
     const files = new Map([[FILES.directory, renderDomainDirectory(catalog)]]);
     for (const entry of readableEntries(catalog)) {
       try {
         const withWho = replaceGeneratedBlock(source.read(entry.path), WHO_TO_ASK, renderWhoToAsk(entry, catalog));
         files.set(entry.path, placeEvidence(withWho, renderEvidence(entry)));
       } catch (error) {
         throw new Error(`${entry.path}: ${error.message}`);
       }
   ```


- [ ] **Step 4: Run the test and see it pass**

   Run `node --test scripts/catalog/evidence-block.test.mjs`. Expected: `# pass 4`, `# fail 0`.

- [ ] **Step 5: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 6: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog): show an evidence of practice block"
   git push
   ```

### Task 11: Cite an extract fact in the SampleCatalog

Give the sample managed PostgreSQL entry one fact citation from an invented `GroupRepository` (`sample-org/booking-knowledge`) and `SourceRepository` (`https://github.com/sample-org/booking-service`), then regenerate the seeded catalog with `npm run seed` (B23). init-catalog already removes the whole sample, so it removes this too.

**Files:**

- Modify: `catalog/technologies/managed-postgresql.md` (generated by `npm run seed`; do not write it by hand)
- Test: `scripts/sample-extract.test.mjs`
- Modify: `test/fixtures/sample-catalog/technologies/managed-postgresql.md`

**Interfaces:**

Consumes from Tasks 4 and 10: the citation passes validation, and build renders its evidence block.

- [ ] **Step 1: Write the failing test** **File:** `scripts/sample-extract.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDocument } from "./catalog/markdown.mjs";
import { sampleFiles } from "./template-state.mjs";

test("B23: the SampleCatalog shows one entry citing a fact from an invented group repository and SourceRepository", () => {
  const cited = Object.entries(sampleFiles()).flatMap(([path, text]) => {
    const sources = parseDocument(text).frontmatter?.sources;
    return Array.isArray(sources) ? sources.filter((source) => source?.fact !== undefined).map((source) => ({ path, source })) : [];
  });
  assert.equal(cited.length, 1);
  const [{ path, source }] = cited;
  assert.equal(path, "catalog/technologies/managed-postgresql.md");
  assert.match(source.repository, /^sample-org\//);
  assert.match(source.sourceRepository, /\/sample-org\//);
  assert.match(source.path, /^content\/_repository\//);
});
```


- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/sample-extract.test.mjs`. Expected: `# pass 0`, `# fail 1`.

- [ ] **Step 3: Add the fact citation to the sample fixture** **Edit** `test/fixtures/sample-catalog/technologies/managed-postgresql.md`.

   Edit 1. Replace:

   ```markdown
   sources:
     - title: PostgreSQL documentation
       url: https://www.postgresql.org/docs/
   ---

   <!-- catalog:generated:who-to-ask:start -->
   ```

   With:

   ```markdown
   sources:
     - title: PostgreSQL documentation
       url: https://www.postgresql.org/docs/
     - repository: sample-org/booking-knowledge
       path: content/_repository/storage-01.md
       revision: 5e1a9c3d7b2f4e6a8c0d1b3f5a7e9c2d4b6f8a01
       fact: F2
       sourceRepository: https://github.com/sample-org/booking-service
       sourceCommit: 9b7d5f3a1c8e6b4d2f0a9c7e5b3d1f8a6c4e2b09
       sourceLocations:
         - path: infra/database.tf
           lines: [4, 27]
   ---

   <!-- catalog:generated:who-to-ask:start -->
   ```


- [ ] **Step 4: Regenerate the seeded catalog

   Run `npm run seed`. Expected: it exits 0, and `git status --short` shows `catalog/technologies/managed-postgresql.md` changed, now holding the fact citation and its evidence block. Do not edit that file by hand.**

- [ ] **Step 5: Run the test and see it pass**

   Run `node --test scripts/sample-extract.test.mjs`. Expected: `# pass 1`, `# fail 0`.

- [ ] **Step 6: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` (some tests skip), and the ontology check prints `ontology term check: OK`.

- [ ] **Step 7: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(sample): cite an extract fact in the SampleCatalog"
   git push
   ```

## Build handoff

When Task 11 is pushed, run `npm run acceptance` and treat its result as increment 01 describes.
Then tick each build criterion in the [Dev] Build section of feature #44 with
`node scripts/feature.mjs tick --feature 44 --phase dev-build --text "<the criterion's text>"`, and post the
handoff to the user phase:

```bash
cat > .git/handoff.md <<'END'
Build complete: increments 01-04, B1-B23, on feature/repository-export-import/build. Next: feature-user writes the runbook, user guide and acceptance and opens the build pull request.
END
node scripts/feature.mjs handoff --feature 44 --body-file .git/handoff.md
```

Then stop.
