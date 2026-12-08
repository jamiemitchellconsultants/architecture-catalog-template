// snapshot: builds the CatalogSnapshot (C16) from a built SemanticIndex file, as the publication
// does, or from a catalog revision, as a pull request and a laptop do, with no search model
// (ADR 0007). The same revision gives the same bytes either way (Q1, B9).

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { linkRepository, resolveCommit } from "../git.mjs";
import { buildIndex } from "../index-builder.mjs";
import { loadCatalog } from "../model.mjs";
import { formatFindings } from "../report.mjs";
import { renderSnapshot, SnapshotLimitError } from "../snapshot.mjs";
import { gitSource } from "../sources.mjs";
import { validateCatalog } from "../validate.mjs";

/** One line for the help text. */
export const summary = "Build the CatalogSnapshot from a built index or a catalog revision.";

/** Never read by the snapshot; fixed so that nothing in a snapshot run depends on the clock. */
const NO_TIME = "1970-01-01T00:00:00.000Z";

/**
 * Builds the index records at a revision with no embedder, after checking the catalog validates.
 * @param {{cwd: string, revision: string, repository: string}} input  revision is any ref.
 * @returns {Promise<{ok: true, commit: string, index: object}|{ok: false, message: string}>}
 *   message is whole lines saying why nothing was built.
 * @throws {import("../git.mjs").GitError} When the ref names no commit.
 */
export async function indexAtRevision({ cwd, revision, repository }) {
  const commit = resolveCommit(revision, cwd);
  const catalog = loadCatalog(gitSource(commit, cwd));
  const validation = validateCatalog({ head: catalog });
  if (validation.errors.length > 0) {
    return { ok: false, message: `${formatFindings("Validation rules", validation)}The catalog at ${commit} does not validate, so no snapshot was built.\n` };
  }
  return { ok: true, commit, index: await buildIndex({ catalog, revision: commit, repository, generatedAt: NO_TIME }) };
}

/**
 * Builds and writes the snapshot.
 * @param {string[]} argv  --index <file> or --revision <ref>; --repository owner/name (with
 *   --revision; defaults as linkRepository says); --out <file> (default dist/catalog-snapshot.json).
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK when written; EXIT.FAILED when the catalog does not validate
 *   or the snapshot is over a contract limit.
 * @throws {UsageError} When neither or both sources are given, or the revision names no commit.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    index: { type: "string" },
    revision: { type: "string" },
    repository: { type: "string" },
    out: { type: "string", default: "dist/catalog-snapshot.json" },
  });
  if (values.index === undefined && values.revision === undefined) throw new UsageError("give --index <file> or --revision <ref>");
  if (values.index !== undefined && values.revision !== undefined) throw new UsageError("give --index <file> or --revision <ref>, not both");
  let index;
  if (values.index !== undefined) {
    index = JSON.parse(readFileSync(resolve(io.cwd, values.index), "utf8"));
  } else {
    const { repository } = linkRepository({ given: values.repository, env: io.env, cwd: io.cwd });
    let built;
    try {
      built = await indexAtRevision({ cwd: io.cwd, revision: values.revision, repository });
    } catch {
      throw new UsageError(`--revision ${values.revision} is not a commit in this repository`);
    }
    if (!built.ok) {
      io.stderr(built.message);
      return EXIT.FAILED;
    }
    index = built.index;
  }
  let rendered;
  try {
    rendered = renderSnapshot(index);
  } catch (error) {
    if (!(error instanceof SnapshotLimitError)) throw error;
    io.stderr(`No snapshot was written: ${error.message}.\n`);
    return EXIT.FAILED;
  }
  const out = resolve(io.cwd, values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, rendered.text);
  const count = rendered.snapshot.entries.length;
  const sha = createHash("sha256").update(rendered.text).digest("hex");
  io.stdout(`Wrote ${values.out}: ${count} ${count === 1 ? "entry" : "entries"} at revision ${rendered.snapshot.revision}, sha256 ${sha}.\n`);
  return EXIT.OK;
}
