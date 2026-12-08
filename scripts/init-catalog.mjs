// npm run init-catalog: turns a copy of the template into an empty catalog owned by its stewards, once (ADR 0011). It plans every change in memory and writes only when every check passes (Q1).

import { resolve } from "node:path";
import { parseDocument } from "yaml";
import { loadCatalog } from "./catalog/model.mjs";
import { workingTreeSource } from "./catalog/sources.mjs";
import { validateCatalog } from "./catalog/validate.mjs";
import { isInitialised, sampleIds } from "./template-state.mjs";

/** The template's planning history, which a copy does not inherit (B12). */
export const templateHistory = ["docs/superpowers", "docs/detailed-implementations"];
/** Tests that check the template itself and its published sample, removed from a copy (B12). */
export const templateOnlyTests = [
  "scripts/template.test.mjs",
  "scripts/init-catalog.test.mjs",
  "scripts/acceptance/deployed.acceptance.mjs",
  "scripts/acceptance/contract-snapshot.deployed.acceptance.mjs",
];
/** The usage line every argument refusal ends with (B16). */
export const USAGE = "usage: npm run init-catalog -- --name <text> --contact-route <text> --steward <login> [--steward <login>]...";
/** The refusal when the copy is already initialised (B15). */
export const ALREADY_INITIALISED = "init-catalog refuses: this copy is already initialised (scripts/template.test.mjs is gone).";

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\/[A-Za-z0-9._-]+)?$/;

/** @returns {{name: string, contactRoute: string, stewards: string[]}} @throws {Error} every problem, then USAGE */
function parseArguments(argv) {
  const problems = [];
  let name = "";
  let contactRoute = "";
  const stewards = [];
  for (let at = 0; at < argv.length; at += 2) {
    const option = argv[at];
    const value = argv[at + 1];
    if (!["--name", "--contact-route", "--steward"].includes(option)) {
      problems.push(`unknown option ${option}`);
      continue;
    }
    if (value === undefined || value.startsWith("--")) {
      problems.push(`${option} needs a value`);
      at -= 1;
      continue;
    }
    if (option === "--name") name = value.trim();
    else if (option === "--contact-route") contactRoute = value.trim();
    else {
      const login = value.trim().replace(/^@/, "");
      if (LOGIN.test(login)) stewards.push(login);
      else problems.push(`"${value}" is not a GitHub login or org/team`);
    }
  }
  if (!name) problems.push("--name is required");
  if (!contactRoute) problems.push("--contact-route is required");
  if (stewards.length === 0 && !problems.some((p) => p.includes("is not a GitHub login"))) problems.push("at least one --steward is required");
  if (problems.length > 0) throw new Error(`init-catalog refuses:\n- ${problems.join("\n- ")}\n${USAGE}`);
  return { name, contactRoute, stewards };
}

/**
 * The catalog files as they will be after initialisation: sample entries and domains removed,
 * catalog.yml carrying the new name and contact route, and no reference queries.
 * @returns {{files: Record<string, string>, removed: string[], kept: string[]}}
 */
function plannedCatalog(root, { name, contactRoute }) {
  const { entries, domains } = sampleIds();
  const source = workingTreeSource(root);
  const files = {};
  const removed = [];
  const kept = [];
  for (const path of source.list()) {
    const match = path.match(/^catalog\/(patterns|technologies|domains)\/([^/]+)\.md$/);
    if (match && match[2] !== "README") {
      const sample = match[1] === "domains" ? domains.has(match[2]) : entries.has(match[2]);
      (sample ? removed : kept).push(path);
      if (sample) continue;
    }
    files[path] = source.read(path);
  }
  const settings = parseDocument(files["catalog/catalog.yml"] ?? "");
  settings.set("name", name);
  settings.set("contactRoute", contactRoute);
  files["catalog/catalog.yml"] = String(settings);
  const comments = (files["catalog/reference-queries.yml"] ?? "").split("\n").filter((line) => line.startsWith("#"));
  files["catalog/reference-queries.yml"] = `${[...comments, "queries: []"].join("\n")}\n`;
  return { files, removed, kept };
}

/** @returns {string[]} One line per validation error, each naming its file. */
function planProblems(files) {
  const catalog = loadCatalog({ description: "the planned catalog", list: () => Object.keys(files).sort(), read: (path) => files[path] });
  return validateCatalog({ head: catalog }).errors.map((finding) => `${finding.file}: ${finding.message}`);
}

/**
 * @param {string[]} argv
 * @param {{root?: string}} [options]
 * @returns {Promise<{name: string, contactRoute: string, stewards: string[], removed: string[], kept: string[]}>}
 * @throws {Error} Every argument problem and USAGE (B16); ALREADY_INITIALISED (B15); or each kept
 *   file that would not validate (B24). Nothing is written when it throws (Q1).
 */
export async function initCatalog(argv, options = {}) {
  const root = resolve(options.root ?? process.cwd());
  const settings = parseArguments(argv);
  if (isInitialised(root)) throw new Error(ALREADY_INITIALISED);
  const plan = plannedCatalog(root, settings);
  const problems = planProblems(plan.files);
  if (problems.length > 0) {
    throw new Error(`init-catalog refuses: your own entries would not validate once the SampleCatalog is removed. Move them out of the sample's domains or add the domains they name, then run it again.\n- ${problems.join("\n- ")}`);
  }
  return { ...settings, removed: plan.removed, kept: plan.kept };
}
