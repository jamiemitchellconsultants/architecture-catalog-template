// The comparison behind a re-import (B55, B56). For each path an entry cites from a GroupRepository,
// it compares the path's content at the cited revision with its content at the revision just
// fetched. Only content counts: a new revision id with the same content is not a change (U50). The
// catalog-import skill drafts a change to the entry only when something changed, and shows the
// maintainer each difference beside the entry's current text, hand edits included (U18).
// A citation of an ExtractedFact is compared by its fact id instead (ADR 0014): every re-export
// moves the commit on every page, so a page diff would report nearly every citation as changed.
// The fact is unchanged when its statement and the paths and lines it rests on are the same,
// whatever the commits (B18); otherwise it is superseded (B19, B20) or missing (B21).

import { isRepositoryCitation } from "./rules/citations.mjs";
import { git, resolveCommit } from "./git.mjs";
import { repositoryKey } from "./import-fetch.mjs";
import { findFact, parseExtractPage, readExtract } from "./extract.mjs";

/**
 * One cited path, compared.
 * @typedef {object} CitedPathComparison
 * @property {string} path            The path the entry cites.
 * @property {string} citedRevision   The revision the entry cites it at.
 * @property {"unchanged"|"changed"|"missing-now"|"missing-at-cited-revision"|"cited-revision-missing"|"fact-superseded"|"fact-changed"|"fact-missing"} status
 *   missing-now: the path no longer exists; missing-at-cited-revision: it did not exist at the cited
 *   revision; cited-revision-missing: the repository no longer holds that revision. For a fact
 *   citation: fact-superseded, the fact is superseded now; fact-changed, it is in force but its
 *   statement or locations differ from what was cited; fact-missing, no page holds it now.
 * @property {string} diff  `git diff <cited> <current> -- <path>` when changed or missing-now; "" otherwise.
 * @property {string} [fact]  The cited fact id, for a fact citation only.
 * @property {{cause: string, reason: string}} [superseded]  Why, for fact-superseded.
 * @property {{id: string, statement: string, locations: {path: string, lines: [number, number]}[]}[]} [replacements]
 *   Each replacement the fetched pages hold, for fact-superseded; [] when nothing replaces it.
 * @property {{statement: string|null, locations: {path: string, lines: [number, number]}[]}} [before]
 *   What was cited, for fact-changed; statement is null when the cited page cannot be read.
 * @property {{statement: string, locations: {path: string, lines: [number, number]}[]}} [after]
 *   What the fetched pages hold, for fact-changed.
 */

/**
 * One entry, compared with a fetched repository.
 * @typedef {object} EntryComparison
 * @property {string} entry        The entry's id.
 * @property {string} path         The entry's file.
 * @property {string} repository   The repository as the manifest names it.
 * @property {string} revision     The revision fetched.
 * @property {boolean} changed     Whether any cited path is not unchanged.
 * @property {CitedPathComparison[]} citations  In the order the entry cites them.
 */

/**
 * @param {string} dir       The fetched clone.
 * @param {string} revision
 * @param {string} path
 * @returns {string|null} The id of the blob or tree at that path, or null when there is none.
 */
function objectAt(dir, revision, path) {
  try {
    return git(["rev-parse", "--verify", "--quiet", `${revision}:${path}`], { cwd: dir }).trim();
  } catch {
    return null;
  }
}

/**
 * Compares one cited path.
 * @param {string} dir
 * @param {string} current  The fetched revision.
 * @param {{path: string, revision: string}} citation
 * @returns {CitedPathComparison}
 */
function comparePath(dir, current, { path, revision }) {
  const result = { path, citedRevision: revision, status: "unchanged", diff: "" };
  let cited;
  try {
    cited = resolveCommit(revision, dir);
  } catch {
    return { ...result, status: "cited-revision-missing" };
  }
  const before = objectAt(dir, cited, path);
  if (before === null) return { ...result, status: "missing-at-cited-revision" };
  const after = objectAt(dir, current, path);
  if (after === before) return result;
  const diff = git(["diff", "--no-color", "--no-ext-diff", cited, current, "--", path], { cwd: dir });
  return { ...result, status: after === null ? "missing-now" : "changed", diff };
}

/**
 * @param {import("./extract.mjs").ExtractedFactRecord} fact
 * @returns {{path: string, lines: [number, number]}[]} The paths and lines the fact rests on.
 */
function locationsOf(fact) {
  return fact.citations.map(({ path, lines }) => ({ path, lines: [lines[0], lines[1]] }));
}

/**
 * Reads a fact's statement from its page at the cited revision.
 * @param {string} dir
 * @param {string} revision  A resolved commit.
 * @param {string} path      The page.
 * @param {string} id        The fact.
 * @returns {string|null} The statement, or null when the page or the fact cannot be read there.
 */
function statementAt(dir, revision, path, id) {
  try {
    const page = parseExtractPage(git(["show", `${revision}:${path}`], { cwd: dir }));
    return page.facts.find((fact) => fact.id === id)?.statement ?? null;
  } catch {
    return null;
  }
}

/**
 * Compares one fact citation with the fetched extract (B18 to B21).
 * @param {string} dir
 * @param {import("./extract.mjs").Extract} extract  The extract at the fetched revision.
 * @param {{path: string, revision: string, fact: string, sourceLocations: {path: string, lines: [number, number]}[]}} citation
 * @returns {CitedPathComparison}
 */
function compareFact(dir, extract, citation) {
  const result = { path: citation.path, citedRevision: citation.revision, status: "unchanged", diff: "", fact: citation.fact };
  let cited;
  try {
    cited = resolveCommit(citation.revision, dir);
  } catch {
    return { ...result, status: "cited-revision-missing" };
  }
  const found = findFact(extract, citation.fact);
  if (found === null) return { ...result, status: "fact-missing" };
  const { fact } = found;
  if (fact.superseded !== null) {
    const replacements = fact.superseded.replacements.flatMap((id) => {
      const replacement = findFact(extract, id);
      return replacement ? [{ id, statement: replacement.fact.statement, locations: locationsOf(replacement.fact) }] : [];
    });
    return { ...result, status: "fact-superseded", superseded: { cause: fact.superseded.cause, reason: fact.superseded.reason }, replacements };
  }
  const citedLocations = (Array.isArray(citation.sourceLocations) ? citation.sourceLocations : []).map(({ path, lines }) => ({ path, lines }));
  const statement = statementAt(dir, cited, citation.path, citation.fact);
  const after = { statement: fact.statement, locations: locationsOf(fact) };
  if (statement === fact.statement && JSON.stringify(citedLocations) === JSON.stringify(after.locations)) return result;
  return { ...result, status: "fact-changed", before: { statement, locations: citedLocations }, after };
}

/**
 * Compares every path an entry cites from the fetched repository.
 * @param {{entry: import("./types.mjs").EntryFile, manifest: import("./import-fetch.mjs").ImportManifest, cwd: string}} input
 *   entry from the catalog's working tree; manifest from readManifest; cwd the catalog's clone,
 *   which a relative local repository path is resolved from.
 * @returns {EntryComparison}
 * @throws {Error} When the entry cites nothing from the fetched repository.
 */
export function compareEntry({ entry, manifest, cwd }) {
  const key = repositoryKey(manifest.repository, cwd);
  const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
  const cited = sources.filter((source) => isRepositoryCitation(source) && repositoryKey(String(source.repository), cwd) === key);
  if (cited.length === 0) {
    throw new Error(`${entry.id} cites nothing from ${manifest.repository}, so there is nothing to compare`);
  }
  const extract = cited.some((source) => Object.hasOwn(source, "fact")) ? readExtract(manifest.dir) : null;
  const citations = cited.map((source) => (Object.hasOwn(source, "fact")
    ? compareFact(manifest.dir, extract, { ...source, path: String(source.path), revision: String(source.revision), fact: String(source.fact) })
    : comparePath(manifest.dir, manifest.revision, { path: String(source.path), revision: String(source.revision) })));
  return {
    entry: entry.id,
    path: entry.path,
    repository: manifest.repository,
    revision: manifest.revision,
    changed: citations.some((citation) => citation.status !== "unchanged"),
    citations,
  };
}

/** What each status says after the path and its cited revision. */
const STATUS_TEXT = Object.freeze({
  unchanged: () => "unchanged",
  changed: () => "changed",
  "missing-now": (result) => `no longer exists at ${result.revision}`,
  "missing-at-cited-revision": () => "did not exist at the cited revision, so it cannot be compared",
  "cited-revision-missing": (result) => `the cited revision is not in ${result.repository}, so it cannot be compared`,
  "fact-superseded": (result, citation) => `superseded (${citation.superseded.cause}: ${citation.superseded.reason})`,
  "fact-changed": () => "in force, but its statement or the lines it rests on differ from what was cited",
  "fact-missing": (result, citation) => `no page holds it at ${result.revision}, though a fact id is never removed, so it cannot be checked; it was expected on ${citation.path}`,
});

/**
 * @param {{path: string, lines: [number, number]}[]} locations
 * @returns {string} Each path with its lines, joined by "; ".
 */
function locationText(locations) {
  return locations.map(({ path, lines }) => `${path} lines ${lines[0]}-${lines[1]}`).join("; ");
}

/**
 * The lines that follow a fact citation that is not unchanged.
 * @param {CitedPathComparison} citation
 * @returns {string[]}
 */
function factDetail(citation) {
  if (citation.status === "fact-superseded") {
    if (citation.replacements.length === 0) return [`  Nothing replaces ${citation.fact}. Offer to remove this citation, or to keep it at its cited revision; change nothing until the maintainer chooses.`];
    return [
      ...citation.replacements.map(({ id, statement, locations }) => `  Replaced by ${id}: ${statement} (${locationText(locations)})`),
      `  Offer to cite ${citation.replacements.map(({ id }) => id).join(" and ")} in its place, with import-cite; change nothing until the maintainer chooses.`,
    ];
  }
  if (citation.status === "fact-changed") {
    return [
      `  Cited: ${citation.before.statement ?? "(the cited page cannot be read)"} (${locationText(citation.before.locations)})`,
      `  Now: ${citation.after.statement} (${locationText(citation.after.locations)})`,
    ];
  }
  return [];
}

/** What import-compare says when every cited path is unchanged (B56). */
export const NOTHING_CHANGED = "The cited content has not changed since it was cited. No pull request is needed.";

/**
 * @param {EntryComparison} result
 * @returns {string} Each cited path with its status, the differences, and what to do next.
 */
export function formatComparison(result) {
  const lines = [`Comparing ${result.entry} (${result.path}) with ${result.repository} at ${result.revision}:`];
  for (const citation of result.citations) {
    const subject = citation.fact === undefined ? citation.path : `${citation.fact} on ${citation.path}`;
    lines.push(`- ${subject}, cited at ${citation.citedRevision}: ${STATUS_TEXT[citation.status](result, citation)}`, ...factDetail(citation));
  }
  lines.push("");
  if (!result.changed) {
    lines.push(NOTHING_CHANGED);
    return `${lines.join("\n")}\n`;
  }
  for (const citation of result.citations.filter((item) => item.diff !== "")) {
    lines.push(`Differences in ${citation.path} from ${citation.citedRevision} to ${result.revision}:`, "", citation.diff.trimEnd(), "");
  }
  if (result.citations.some((citation) => citation.fact === undefined && citation.status !== "unchanged")) {
    lines.push(
      `Compare each difference with the entry's current text in ${result.path}, which may hold hand edits made since it was cited, and change nothing the maintainer has not chosen.`,
      `Draft a change to ${result.entry}; update each citation's revision to ${result.revision}.`,
    );
  } else {
    lines.push(`Show the maintainer each fact above beside the entry's current text in ${result.path}, and change nothing they have not chosen. A fact citation that is unchanged keeps its revision and commit.`);
  }
  return `${lines.join("\n")}\n`;
}
