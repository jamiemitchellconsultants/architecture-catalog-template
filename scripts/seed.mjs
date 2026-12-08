// npm run seed: writes the SampleCatalog into catalog/ (B29), and refuses once a copy is initialised (B28).

import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { run as runBuild } from "./catalog/commands/build.mjs";
import { isInitialised, sampleFiles, sampleIds } from "./template-state.mjs";

/** The message seed refuses with in an initialised copy (B28). */
export const SEED_REFUSAL = "seed refuses: this copy has been initialised (scripts/template.test.mjs is gone), so sample content would reach the catalog's next release. See the sample in the template's own releases, or make a fresh copy from the template.";

/** @returns {Record<string, string>} Every file under folder as "catalog/<path>" → text. */
function catalogTree(folder) {
  const files = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[`catalog/${relative(folder, path).split(sep).join("/")}`] = readFileSync(path, "utf8");
    }
  };
  walk(folder);
  return files;
}

/** @returns {string[]} catalog paths of entry and domain files whose ids are not the SampleCatalog's. */
function ownFiles(root) {
  const { entries, domains } = sampleIds();
  const found = [];
  for (const [folder, ids] of [["patterns", entries], ["technologies", entries], ["domains", domains]]) {
    const dir = join(root, "catalog", folder);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      if (name.endsWith(".md") && name !== "README.md" && !ids.has(name.slice(0, -3))) found.push(`catalog/${folder}/${name}`);
    }
  }
  return found;
}

/**
 * Writes the SampleCatalog into catalog/ and rebuilds the generated text (B29). Files whose ids
 * are not sample ids are left as they are. Checks before writing (Q1); no network (Q2).
 * @param {{root?: string}} [options]  root defaults to the current folder.
 * @returns {Promise<{written: string[], kept: string[]}>} written: catalog paths whose text
 *   changed; kept: entry and domain files that are not the SampleCatalog's.
 * @throws {Error} SEED_REFUSAL when the checkout is initialised.
 */
export async function seedCatalog(options = {}) {
  const root = resolve(options.root ?? process.cwd());
  if (isInitialised(root)) throw new Error(SEED_REFUSAL);
  const scratch = mkdtempSync(join(tmpdir(), "seed-"));
  try {
    if (existsSync(join(root, "catalog"))) cpSync(join(root, "catalog"), join(scratch, "catalog"), { recursive: true });
    for (const [path, text] of Object.entries(sampleFiles())) {
      mkdirSync(dirname(join(scratch, path)), { recursive: true });
      writeFileSync(join(scratch, path), text);
    }
    const quiet = () => {};
    await runBuild([], { cwd: scratch, stdout: quiet, stderr: quiet, env: {} });
    const written = [];
    for (const [path, text] of Object.entries(catalogTree(join(scratch, "catalog")))) {
      const absolute = join(root, path);
      if (existsSync(absolute) && readFileSync(absolute, "utf8") === text) continue;
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, text);
      written.push(path);
    }
    return { written, kept: ownFiles(root) };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { written, kept } = await seedCatalog();
    console.log(`Seeded the SampleCatalog: ${written.length} file(s) written; ${kept.length} of your own entry and domain file(s) kept.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
