import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, main } from "../cli.mjs";
import { readGeneratedBlock, serializeDocument } from "../markdown.mjs";
import { captureIo, domainMarkdown, entryMarkdown, minimalCatalogFiles, POSITIVE_SECTIONS, tempDir, writeFiles } from "../test-support.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
/** The frozen acceptance baseline (ADR 0012): the catalog as the template inherited it. */
const BASELINE = join(ROOT, "scripts/acceptance/fixtures/approved-catalog");
const CIRCUIT_BREAKER = "catalog/patterns/circuit-breaker.md";
const LEGACY_ESB = "catalog/technologies/legacy-esb.md";
const DIRECTORY = "catalog/domains/README.md";

/**
 * Runs the catalog command in a folder.
 * @param {string} root
 * @param {string[]} argv
 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
 */
async function catalog(root, argv) {
  const c = captureIo({ cwd: root });
  const code = await main(argv, c.io);
  return { code, stdout: c.stdout(), stderr: c.stderr() };
}

/**
 * @param {Record<string, string|null>} [changes]  Files to add to, change in or delete from the minimal catalog.
 * @returns {string} A working tree holding the catalog.
 */
function tree(changes = {}) {
  const root = tempDir();
  writeFiles(root, { ...minimalCatalogFiles(), ...changes });
  return root;
}

/**
 * @param {string} root
 * @param {string} path
 * @returns {string}
 */
function read(root, path) {
  return readFileSync(join(root, path), "utf8");
}

test("build writes the Who to ask block into each entry and the domain directory, and lists each file it wrote", async () => {
  const root = tree();
  const first = await catalog(root, ["build"]);
  assert.equal(first.code, EXIT.OK);
  assert.equal(
    first.stdout,
    `Updated ${DIRECTORY}\nUpdated ${CIRCUIT_BREAKER}\nUpdated ${LEGACY_ESB}\nGenerated text: 3 files updated\n`,
  );
  assert.equal(
    readGeneratedBlock(read(root, CIRCUIT_BREAKER), "who-to-ask"),
    "**Who to ask**\n\n- Integration: no authority is assigned yet. Ask the catalog first: Raise an issue in the catalog repository",
  );
  assert.match(read(root, DIRECTORY), /^# Guidance domains$/m);
  const again = await catalog(root, ["build"]);
  assert.equal(again.stdout, "Generated text: already in step; nothing to write\n");
});

test("build --check passes when the generated text is in step, and writes nothing", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  const before = read(root, CIRCUIT_BREAKER);
  const check = await catalog(root, ["build", "--check"]);
  assert.equal(check.code, EXIT.OK);
  assert.equal(check.stdout, "Generated text: in step with the catalog\n");
  assert.equal(read(root, CIRCUIT_BREAKER), before);
});

test("B39: when a domain gains an authority, --check fails naming each entry in it, the directory and the build command", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    "catalog/domains/integration.md": domainMarkdown({
      id: "integration",
      name: "Integration",
      description: "How applications exchange data and events.",
      authority: "Integration design authority",
      contactRoute: "#integration-design-authority on Slack",
    }),
  });
  const before = read(root, CIRCUIT_BREAKER);
  const check = await catalog(root, ["build", "--check"]);
  assert.equal(check.code, EXIT.FAILED);
  assert.equal(
    check.stdout,
    `Generated text: 3 files out of step with the catalog\n  ${DIRECTORY}\n  ${CIRCUIT_BREAKER}\n  ${LEGACY_ESB}\nrun: node scripts/catalog.mjs build\n`,
  );
  assert.equal(read(root, CIRCUIT_BREAKER), before, "--check writes nothing");
  await catalog(root, ["build"]);
  assert.equal(
    readGeneratedBlock(read(root, CIRCUIT_BREAKER), "who-to-ask"),
    "**Who to ask**\n\n- Integration: Integration design authority, through #integration-design-authority on Slack",
  );
});

test("a block edited by hand and a missing directory are out of step", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    [CIRCUIT_BREAKER]: read(root, CIRCUIT_BREAKER).replace("no authority is assigned yet", "ask the platform team"),
    [DIRECTORY]: null,
  });
  const check = await catalog(root, ["build", "--check"]);
  assert.equal(check.code, EXIT.FAILED);
  assert.match(check.stdout, /^ {2}catalog\/domains\/README\.md \(missing\)$/m);
  assert.match(check.stdout, /^ {2}catalog\/patterns\/circuit-breaker\.md$/m);
  assert.doesNotMatch(check.stdout, /legacy-esb/);
});

test("B38: after a later entry records that it is an alternative, build never changes the earlier entry's file", async () => {
  const root = tree();
  await catalog(root, ["build"]);
  writeFiles(root, {
    "catalog/technologies/event-streaming.md": entryMarkdown(
      { id: "event-streaming", kind: "TechnologyChoice", title: "Event streaming", strength: "Preferred", domains: ["integration"] },
      { ...POSITIVE_SECTIONS, "Alternative to": "- [Legacy ESB](legacy-esb.md)" },
    ),
  });
  const build = await catalog(root, ["build"]);
  // The directory changes too, because it counts the integration domain's entries (B47).
  assert.equal(build.stdout, "Updated catalog/domains/README.md\nUpdated catalog/technologies/event-streaming.md\nGenerated text: 2 files updated\n");
});

test("templates are left as they are, and an entry with no block gets one after its frontmatter", async () => {
  const template = "---\nid: \"<Required for every entry>\"\n---\n\n<!-- catalog:generated:who-to-ask:start -->\n<!-- catalog:generated:who-to-ask:end -->\n";
  const root = tree({
    "catalog/templates/pattern.md": template,
    [LEGACY_ESB]: serializeDocument(
      { id: "legacy-esb", kind: "TechnologyChoice", title: "Legacy ESB", strength: "Prohibited", domains: ["integration"] },
      "\n## Reason\n\nOut of support.\n",
    ),
  });
  await catalog(root, ["build"]);
  assert.equal(read(root, "catalog/templates/pattern.md"), template);
  const text = read(root, LEGACY_ESB);
  assert.match(text, /\n---\n\n<!-- catalog:generated:who-to-ask:start -->\n\n\*\*Who to ask\*\*\n/);
  assert.ok(text.endsWith("<!-- catalog:generated:who-to-ask:end -->\n\n## Reason\n\nOut of support.\n"));
});

test("an entry whose block markers are broken stops the build, naming the file", async () => {
  const root = tree({
    [CIRCUIT_BREAKER]: entryMarkdown(
      { id: "circuit-breaker", kind: "ArchitecturePattern", title: "Circuit breaker", strength: "Preferred", domains: ["integration"] },
      POSITIVE_SECTIONS,
    ).replace("<!-- catalog:generated:who-to-ask:end -->\n", ""),
  });
  const build = await catalog(root, ["build"]);
  assert.equal(build.code, EXIT.ERROR);
  assert.match(build.stderr, /catalog\/patterns\/circuit-breaker\.md: the who-to-ask block needs one start marker line/);
  assert.equal(existsSync(join(root, DIRECTORY)), false, "nothing is written");
});

test("B43: the repository's own generated text is in step", async () => {
  const check = await catalog(ROOT, ["build", "--check"]);
  assert.equal(check.code, EXIT.OK, check.stdout);
});

test("B43, B46: in the frozen acceptance baseline, an entry whose domain has no authority points to the catalog's contact route", () => {
  assert.match(
    readGeneratedBlock(read(BASELINE, "patterns/circuit-breaker.md"), "who-to-ask"),
    /^- Integration: no authority is assigned yet\. Ask the catalog first: Raise an issue in the architecture-catalog repository$/m,
  );
  assert.match(read(BASELINE, "domains/README.md"), /^\| \[Identity and access\]\(identity-and-access\.md\) \|/m);
});
