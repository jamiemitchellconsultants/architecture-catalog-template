// import-record: writes the ExtractRecord of a fetched GroupRepository into the catalog's working
// tree (B1, ADR 0015), so the catalog's own checks can nudge maintainers about evidence awaiting
// review without any access to the group. With --review it records a maintainer's FactReview of a
// fact they decided supports no entry (B7). It reads only the fetched clone and never uses the
// network (Q1).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse as parseYaml } from "yaml";
import { EXIT, parseOptions, UsageError } from "../cli.mjs";
import { EXTRACT_DIR, readExtract } from "../extract.mjs";
import { FACT_ID, recordFromExtract, recordKey, renderRecord, factNumber } from "../evidence.mjs";
import { git } from "../git.mjs";
import { readManifest } from "../import-fetch.mjs";
import { recordPath } from "../paths.mjs";
import { isRealDate } from "../rules/extract-records.mjs";

/** One line for the help text. */
export const summary = "Record what a fetched group repository's extract holds, or a maintainer's review of one fact, in catalog/evidence/.";

/**
 * The date of the last commit at the revision that changed the extract.
 * @param {string} dir       The fetched clone.
 * @param {string} revision  The commit it is pinned to.
 * @returns {string} YYYY-MM-DD, the committer date.
 */
export function extractChangedOn(dir, revision) {
  return git(["log", "-1", "--format=%cs", revision, "--", EXTRACT_DIR], { cwd: dir }).trim();
}

/**
 * The division a group's own configuration names. confluence-ontology-import#112 has not fixed that
 * section's format yet, so until a later task reads it, there is none (B9).
 * @param {string} _dir  The fetched clone.
 * @returns {{repository: string, commit: string}|null}
 */
export function groupDivision(_dir) {
  return null;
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
 * Writes the record of a fetch into the catalog's working tree, keeping the reviews of facts still
 * in force (B1, B8).
 * @param {{dir: string, cwd: string}} input  dir is the fetched clone; cwd the catalog's clone.
 * @returns {{path: string, record: Record<string, any>}} path is repository-relative.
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
  const record = recordFromExtract({
    repository: manifest.repository,
    revision: manifest.revision,
    extract,
    exportedOn: extractChangedOn(dir, manifest.revision),
    division: groupDivision(dir),
    previous: readRecord(file),
  });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderRecord(record));
  return { path, record };
}

/**
 * Adds one FactReview to a group's record (B7).
 * @param {{cwd: string, repository: string, fact: string, reason: string, reviewer: string, date: string}} input
 * @returns {string} The record's repository-relative path.
 * @throws {Error} When the group has no record, or the record does not hold the fact in force.
 */
export function addReview({ cwd, repository, fact, reason, reviewer, date }) {
  const path = recordPath(recordKey(repository));
  const record = readRecord(join(cwd, path));
  if (record === null) throw new Error(`The catalog holds no record of ${repository}. Run import-record --fetched <folder> first.`);
  const held = (Array.isArray(record.facts) ? record.facts : []).find((item) => item?.id === fact);
  if (held === undefined) throw new Error(`The record of ${repository} holds no ${fact}, so it cannot be reviewed.`);
  if (held.superseded !== undefined) throw new Error(`${fact} is superseded in the record of ${repository}; a superseded fact needs no review.`);
  const reviews = (Array.isArray(record.reviews) ? record.reviews : []).filter((review) => review?.fact !== fact);
  reviews.push({ fact, reason, reviewer, date });
  reviews.sort((a, b) => factNumber(a.fact) - factNumber(b.fact));
  writeFileSync(join(cwd, path), renderRecord({ ...record, reviews }));
  return path;
}

/**
 * Records a fetch, or a review of one fact.
 * @param {string[]} argv  Either --fetched <folder>; or --repository <group> --review <fact id>
 *   --reason <text> --reviewer <login>, with --date <YYYY-MM-DD> defaulting to today in UTC.
 * @param {import("../types.mjs").Io} io
 * @returns {Promise<number>} EXIT.OK with the record's path on stdout; EXIT.FAILED with why on
 *   stderr and nothing written.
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
    if (values.fetched === undefined) throw new UsageError("--fetched <folder> is required, or --repository with --review, --reason and --reviewer");
    try {
      const { path, record } = writeRecordFromFetch({ dir: values.fetched, cwd: io.cwd });
      const inForce = record.facts.filter((fact) => fact.superseded === undefined).length;
      io.stdout(`${path}: ${record.facts.length} facts, ${inForce} in force, ${record.reviews.length} reviews kept, extract last changed ${record.exportedOn}\n`);
      return EXIT.OK;
    } catch (error) {
      io.stderr(`${error.message}\n`);
      return EXIT.FAILED;
    }
  }
  if (values.repository === undefined || values.reason === undefined || values.reviewer === undefined) {
    throw new UsageError("--review needs --repository <group>, --reason <text> and --reviewer <login>");
  }
  if (!FACT_ID.test(values.review)) throw new UsageError(`--review takes a fact id such as F12; found "${values.review}"`);
  if (values.reason.trim() === "") throw new UsageError("--reason must say why the fact supports no entry");
  if (values.reviewer.trim() === "") throw new UsageError("--reviewer must name who reviewed it");
  const date = values.date ?? new Date().toISOString().slice(0, 10);
  if (!isRealDate(date)) throw new UsageError(`--date takes a date as YYYY-MM-DD; found "${date}"`);
  try {
    const path = addReview({ cwd: io.cwd, repository: values.repository, fact: values.review, reason: values.reason.trim(), reviewer: values.reviewer.trim(), date });
    io.stdout(`${path}: ${values.review} reviewed by ${values.reviewer.trim()} on ${date}\n`);
    return EXIT.OK;
  } catch (error) {
    io.stderr(`${error.message}\n`);
    return EXIT.FAILED;
  }
}
