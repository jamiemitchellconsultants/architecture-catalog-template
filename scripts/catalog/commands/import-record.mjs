// import-record: writes the ExtractRecord of a fetched GroupRepository into the catalog's working
// tree (B1, ADR 0015), so the catalog's own checks can nudge maintainers about evidence awaiting
// review without any access to the group. With --review it records a maintainer's FactReview of
// one or more facts they decided support no entry, or of every fact awaiting review (B7). A refresh
// keeps every review (B8). It reads only the fetched clone and never uses the network (Q1).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse as parseYaml } from "yaml";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { EXTRACT_DIR, readExtract } from "../extract.mjs";
import { awaitingReview, FACT_ID, FULL_COMMIT, recordFromExtract, recordKey, renderRecord, sortReviews } from "../evidence.mjs";
import { git } from "../git.mjs";
import { readManifest } from "../import-fetch.mjs";
import { loadCatalog } from "../model.mjs";
import { recordPath } from "../paths.mjs";
import { isRealDate } from "../rules/extract-records.mjs";
import { workingTreeSource } from "../sources.mjs";

/** One line for the help text. */
export const summary = "Record what a fetched group repository's extract holds, or a maintainer's review of facts, in catalog/evidence/.";

/**
 * The date of the last commit at the revision that changed the extract.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {string} YYYY-MM-DD, the committer date.
 */
export function extractChangedOn(dir, revision) {
  return git(["log", "-1", "--format=%cs", revision, "--", EXTRACT_DIR], { cwd: dir }).trim();
}

/** The group configuration file a GroupRepository keeps at its root, as confluence-ontology-import writes it. */
export const GROUP_CONFIG = "confluence-import.json";

/**
 * Reads the division a group's own configuration names its extract as coming through (B9): the
 * repository and full commit of the division export it was written from, from the
 * `divisionEvidence` section confluence-ontology-import's ADR 0018 fixes (`repository`, `sourceId`,
 * `commit`, `committedAt`), and why none could be read. The `divisions` key lists the divisions the
 * group's glossary joins and is not read here.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {{division: {repository: string, commit: string}|null, warning: string|null}} The
 *   division, or null when there is none. warning is null when the group names none (it has no
 *   configuration file, or one with no divisionEvidence section), and otherwise says why a
 *   configuration that cannot be read, or a section that cannot be used, gave no division.
 */
export function readGroupDivision(dir, revision) {
  const at = `${GROUP_CONFIG} at ${revision.slice(0, 7)}`;
  const none = (why) => ({ division: null, warning: `${why}, so the record names no division. Correct the group's configuration and run import-record again to record it.` });
  let text;
  try {
    text = git(["show", `${revision}:${GROUP_CONFIG}`], { cwd: dir });
  } catch {
    return { division: null, warning: null };
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    return none(`${at} is not valid JSON (${error.message})`);
  }
  if (config === null || typeof config !== "object" || Array.isArray(config)) return none(`${at} is not a JSON object`);
  if (!Object.hasOwn(config, "divisionEvidence")) return { division: null, warning: null };
  const pin = config.divisionEvidence;
  if (pin === null || typeof pin !== "object" || Array.isArray(pin)) return none(`its divisionEvidence section in ${at} is not an object`);
  const problems = [];
  if (typeof pin.repository !== "string" || pin.repository.trim() === "") problems.push("names no repository");
  if (!FULL_COMMIT.test(String(pin.commit))) problems.push(`has no full commit hash (found ${JSON.stringify(pin.commit ?? null)})`);
  if (problems.length > 0) return none(`its divisionEvidence section in ${at} ${problems.join(" and ")}`);
  return { division: { repository: pin.repository, commit: pin.commit }, warning: null };
}

/**
 * The division a group's own configuration names its extract as coming through (B9), as
 * readGroupDivision reads it, without the reason when there is none.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {{repository: string, commit: string}|null} The division, or null when the group's
 *   configuration is missing, unreadable, or pins no division evidence with a repository and a full
 *   commit.
 */
export function groupDivision(dir, revision) {
  return readGroupDivision(dir, revision).division;
}

/**
 * @param {string} path
 * @returns {Record<string, any>|null} The record at path, parsed, or null when there is none or it
 *   cannot be parsed.
 */
function readRecord(path) {
  if (!existsSync(path)) return null;
  try {
    const data = parseYaml(readFileSync(path, "utf8"));
    return data !== null && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Writes the record of a fetch into the catalog's working tree, keeping every review of the record
 * it replaces (B1, B8).
 * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
 * @returns {{path: string, record: Record<string, any>, warning: string|null}} path is
 *   repository-relative; warning says why the group's configuration gave no division, as
 *   readGroupDivision reads it (B9).
 * @throws {Error} When the fetch holds no extract, or any part of it was refused (Q2).
 */
export function writeRecordFromFetch({ dir, cwd }) {
  const manifest = readManifest(dir);
  const extract = readExtract(dir);
  if (!extract.present || extract.source === null) throw new Error(`${manifest.repository} at ${manifest.revision} holds no code extract this toolkit can read, so there is nothing to record.`);
  if (extract.problems.length > 0) {
    const listed = extract.problems.map((problem) => `${problem.path}: ${problem.reason}`).join("; ");
    throw new Error(`Part of the extract of ${manifest.repository} could not be read, so nothing was recorded: ${listed}`);
  }
  const path = recordPath(recordKey(manifest.repository));
  const file = join(cwd, path);
  const { division, warning } = readGroupDivision(dir, manifest.revision);
  const record = recordFromExtract({
    repository: manifest.repository,
    revision: manifest.revision,
    extract,
    exportedOn: extractChangedOn(dir, manifest.revision),
    division,
    previous: readRecord(file),
  });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderRecord(record));
  return { path, record, warning };
}

/**
 * The reviewer a review names when the maintainer gives none: their Git user name (B7).
 * @param {string} cwd  The catalog's clone.
 * @returns {string|null} The name, or null when Git has none configured.
 */
export function gitUserName(cwd) {
  try {
    const name = git(["config", "user.name"], { cwd }).trim();
    return name === "" ? null : name;
  } catch {
    return null;
  }
}

/**
 * The facts of a group's record that await review, as the catalog's checks count them (B3, B7).
 * @param {string} cwd  The catalog's clone.
 * @param {string} path  The record's repository-relative path.
 * @returns {string[]} Fact ids, sorted by number.
 */
function awaitingIn(cwd, path) {
  const catalog = loadCatalog(workingTreeSource(cwd));
  const record = (catalog.extractRecords ?? []).find((item) => item.path === path && item.data !== null);
  return record === undefined ? [] : awaitingReview(record, catalog.entries ?? []);
}

/**
 * Adds a FactReview of each named fact to a group's record, replacing any earlier review of the
 * same fact (B7). A superseded fact can be reviewed; its review is kept as history.
 * @param {{cwd: string, repository: string, facts: string[]|"awaiting", reason?: string, reviewer: string, date: string}} input
 *   facts is a list of fact ids, or "awaiting" for every fact now awaiting review; reason is optional.
 * @returns {{path: string, facts: string[], superseded: string[]}} The record's repository-relative
 *   path, the facts reviewed (none when nothing awaits review), and which of them are superseded.
 * @throws {Error} When the group has no record, or the record does not hold a named fact; nothing
 *   is written then.
 */
export function addReviews({ cwd, repository, facts, reason, reviewer, date }) {
  const path = recordPath(recordKey(repository));
  const record = readRecord(join(cwd, path));
  if (record === null) throw new Error(`The catalog holds no record of ${repository}. Run import-record --fetched <folder> first.`);
  const held = new Map((Array.isArray(record.facts) ? record.facts : []).filter((item) => typeof item?.id === "string").map((item) => [item.id, item]));
  const chosen = facts === "awaiting" ? awaitingIn(cwd, path) : facts;
  const missing = chosen.filter((fact) => !held.has(fact));
  if (missing.length > 0) throw new Error(`The record of ${repository} holds no ${missing.join(", ")}, so nothing was recorded.`);
  if (chosen.length === 0) return { path, facts: [], superseded: [] };
  const named = new Set(chosen);
  const kept = (Array.isArray(record.reviews) ? record.reviews : []).filter((review) => !named.has(review?.fact));
  const added = chosen.map((fact) => (reason === undefined ? { fact, reviewer, date } : { fact, reason, reviewer, date }));
  writeFileSync(join(cwd, path), renderRecord({ ...record, reviews: sortReviews([...kept, ...added]) }));
  return { path, facts: chosen, superseded: chosen.filter((fact) => held.get(fact).superseded !== undefined) };
}

/**
 * @param {string} value  The --review value.
 * @returns {string[]|"awaiting"} The fact ids it names, or "awaiting".
 * @throws {UsageError} When it is neither awaiting nor fact ids separated by commas.
 */
function reviewTargets(value) {
  if (value.trim() === "awaiting") return "awaiting";
  const ids = value.split(",").map((id) => id.trim());
  if (ids.some((id) => !FACT_ID.test(id))) throw new UsageError(`--review takes fact ids such as F12, separated by commas, or awaiting; found "${value}"`);
  return [...new Set(ids)];
}

/**
 * Records a fetch, or a review of facts.
 * @param {string[]} argv  Either --fetched <folder>; or --repository <group> --review <fact ids or
 *   awaiting>, with an optional --reason <text>, --reviewer <name> defaulting to the Git user name,
 *   and --date <YYYY-MM-DD> defaulting to today in UTC.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the record's path on stdout, and a warning on stderr when
 *   the group's configuration gave no division it could use (B9); EXIT.FAILED with why on stderr
 *   and nothing written.
 * @throws {UsageError} When the options do not make one of the two forms, or a value is malformed.
 */
export async function run(argv, io) {
  const { values } = parseOptions(argv, {
    fetched: { type: "string" },
    repository: { type: "string" },
    review: { type: "string" },
    reason: { type: "string" },
    reviewer: { type: "string" },
    date: { type: "string" },
  });
  const reviewing = values.review !== undefined;
  if (!reviewing) {
    if (values.fetched === undefined) throw new UsageError("--fetched <folder> is required, or --repository with --review");
    try {
      const { path, record, warning } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
      const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
      const through = record.division === undefined ? "" : `, through ${record.division.repository} at ${record.division.commit.slice(0, 7)}`;
      io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}${through}\n`);
      if (warning !== null) io.stderr(`warning: ${record.repository}: ${warning}\n`);
      return EXIT.OK;
    } catch (error) {
      io.stderr(`${error.message}\n`);
      return EXIT.FAILED;
    }
  }
  if (values.repository === undefined) throw new UsageError("--review needs --repository <group>");
  const facts = reviewTargets(values.review);
  const reason = values.reason === undefined || values.reason.trim() === "" ? undefined : values.reason.trim();
  const reviewer = values.reviewer === undefined || values.reviewer.trim() === "" ? gitUserName(io.cwd) : values.reviewer.trim();
  if (reviewer === null) throw new UsageError("--reviewer <name> is needed, because Git has no user.name to name you by");
  const date = values.date ?? new Date().toISOString().slice(0, 10);
  if (!isRealDate(date)) throw new UsageError(`--date takes a date as YYYY-MM-DD; found "${date}"`);
  try {
    const done = addReviews({ cwd: io.cwd, repository: values.repository, facts, reason, reviewer, date });
    if (done.facts.length === 0) {
      io.stdout(`${done.path}: no fact of ${values.repository} awaits review, so nothing was recorded\n`);
      return EXIT.OK;
    }
    const note = done.superseded.length === 0 ? "" : ` (${done.superseded.join(", ")} ${done.superseded.length === 1 ? "is" : "are"} already superseded, so ${done.superseded.length === 1 ? "its review is" : "their reviews are"} kept as history)`;
    io.stdout(`${done.path}: ${done.facts.join(", ")} reviewed by ${reviewer} on ${date}${note}\n`);
    return EXIT.OK;
  } catch (error) {
    io.stderr(`${error.message}\n`);
    return EXIT.FAILED;
  }
}
