// The reviewer notice (B51, B57): one comment on the pull request gives the reviewer what they
// need to judge it. When the pull request adds or changes a positive entry, it tells them to reject
// the entry if they judge it too thin to act on; validation never measures length, so the judgement
// is the reviewer's (U46). When it adds or changes an entry drawn from a GroupRepository, it states
// who will be able to read the entry and whether the description records the maintainer's
// confirmation that the repository's owner team allows it; a missing confirmation is shown, not
// blocked (U53). The comment carries a marker, so each run updates the same comment instead of
// adding another. When the catalog's ExtractRecord files show evidence awaiting review, it carries
// one line with the counts, which never blocks the merge (B6, B10).

import { classifyPath } from "./paths.mjs";
import { isPositive, POSITIVE_STRENGTHS, strengthList } from "./model.mjs";

const POSITIVE = strengthList(POSITIVE_STRENGTHS);
import { PUBLICATION_STATEMENT, recordsConfirmation } from "./pr-description.mjs";
import { isRepositoryCitation } from "./rules/citations.mjs";
import { evidenceSettings, evidenceSummary } from "./evidence.mjs";

/** The hidden line that marks the reviewer notice comment. */
export const NOTICE_MARKER = "<!-- catalog-reviewer-notice -->";

/** What the comment says once no notice applies, for example after the entry became negative. */
export const NO_NOTICE = `${NOTICE_MARKER}\nNo reviewer notice applies: this pull request no longer adds or changes a ${POSITIVE} entry, or an entry drawn from a group repository, and no evidence awaits review.\n`;

/**
 * @param {number} count
 * @param {string} one    The phrase for one.
 * @param {string} many   The phrase for any other number.
 * @returns {string} Such as "1 fact awaiting review" or "3 facts awaiting review".
 */
function counted(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The reviewer notice's evidence line (B6, B10).
 * @param {import("./types.mjs").Catalog} head
 * @param {Date} now
 * @returns {string|null} One line of Markdown with the counts, or null when every count is zero.
 */
export function evidenceLine(head, now) {
  const { awaiting, superseded, old, unrecorded } = evidenceSummary(head, now);
  const { oldAfterDays } = evidenceSettings(head.settings);
  const facts = awaiting.reduce((sum, item) => sum + item.facts.length, 0);
  if (facts + superseded.length + old.length + unrecorded.length === 0) return null;
  const parts = [
    counted(facts, "fact awaiting review", "facts awaiting review"),
    counted(superseded.length, "citation of a superseded fact", "citations of superseded facts"),
    // With evidence.oldAfterDays 0 no extract is ever old, so the count is left out (B22).
    ...(oldAfterDays === 0 ? [] : [counted(old.length, `group repository whose extract last changed more than ${oldAfterDays} days ago`, `group repositories whose extract last changed more than ${oldAfterDays} days ago`)]),
    counted(unrecorded.length, "cited group repository with no extract record", "cited group repositories with no extract record"),
  ];
  return `**Evidence awaiting review.** ${parts.join(", ")}. The catalog-check warnings name each one, and recording a group with import-record lets the catalog nudge about it. None of this blocks the merge.`;
}

/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string} "<title> (<id>)".
 */
function named(entry) {
  return `${entry.doc.frontmatter.title ?? entry.id} (${entry.id})`;
}

/**
 * @param {import("./types.mjs").EntryFile} entry
 * @returns {string[]} The GroupRepositories the entry cites, each once, in file order.
 */
function citedRepositories(entry) {
  const sources = Array.isArray(entry.doc.frontmatter.sources) ? entry.doc.frontmatter.sources : [];
  return [...new Set(sources.filter(isRepositoryCitation).map((source) => String(source.repository)))];
}

/**
 * Builds the reviewer notice for a pull request.
 * @param {{head: import("./types.mjs").Catalog, changes: import("./types.mjs").Change[], body?: string|null, now?: Date}} input
 *   head is the catalog at the pull request's head; changes are its changes from the base; body is
 *   the pull request's description, or null when it is not known; now is injected so the age of
 *   an extract is repeatable.
 * @returns {string|null} The comment's Markdown, starting with NOTICE_MARKER: the instructions for
 *   each Required, Preferred or Permitted entry added or changed, then the publication statement for each
 *   entry added or changed that cites a GroupRepository, with whether the description records the
 *   owner team's confirmation, then the evidence line when any evidence awaits review (B6). Null
 *   when none applies.
 */
export function buildNotice({ head, changes, body = null, now = new Date() }) {
  const byPath = new Map(head.entries.map((entry) => [entry.path, entry]));
  const changed = changes
    .filter((change) => change.status !== "D" && classifyPath(change.path).type === "entry")
    .map((change) => byPath.get(change.path))
    .filter((entry) => entry !== undefined);
  const blocks = [];
  const positive = changed.filter((entry) => isPositive(entry.doc.frontmatter.strength));
  if (positive.length > 0) {
    blocks.push([
      `**Reviewer instructions for positive entries.** This pull request adds or changes a ${POSITIVE} entry:`,
      "",
      ...positive.map((entry) => `- ${named(entry)}, strength: ${entry.doc.frontmatter.strength}`),
      "",
      "Reject it if you judge its description or agent considerations too short for a developer, or an agentic tool working on their behalf, to act on, or if it does not say enough to judge whether and where its guidance applies. Validation does not measure length; this is your judgement.",
    ]);
  }
  const drawn = changed.filter((entry) => citedRepositories(entry).length > 0);
  if (drawn.length > 0) {
    blocks.push([
      "**Publication of group repository material.** This pull request adds or changes entries drawn from a group repository, whose owner team controls who can read it:",
      "",
      ...drawn.map((entry) => `- ${named(entry)}, from ${citedRepositories(entry).join(", ")}`),
      "",
      `${PUBLICATION_STATEMENT} ${
        recordsConfirmation(body)
          ? 'The description records the maintainer\'s confirmation that each repository\'s owner team allows this, on its "Owner team confirmation" line.'
          : "The description does not record the maintainer's confirmation that each repository's owner team allows this. Decide whether to approve without it."
      }`,
    ]);
  }
  const evidence = evidenceLine(head, now);
  if (evidence !== null) blocks.push([evidence]);
  if (blocks.length === 0) return null;
  return [NOTICE_MARKER, ...blocks.flatMap((block, i) => (i === 0 ? block : ["", ...block])), ""].join("\n");
}

/**
 * Finds the reviewer notice comment on a pull request, reading every page of its comments.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} pr  The pull request's number.
 * @returns {{id: number, body: string}|null} The first comment whose body holds NOTICE_MARKER.
 * @throws {import("./github.mjs").GitHubError} When the comments cannot be read.
 */
export function findNoticeComment(github, pr) {
  for (let page = 1; ; page += 1) {
    const comments = github.json(`repos/{owner}/{repo}/issues/${pr}/comments?per_page=100&page=${page}`) ?? [];
    const found = comments.find((comment) => String(comment.body ?? "").includes(NOTICE_MARKER));
    if (found) return { id: found.id, body: found.body };
    if (comments.length < 100) return null;
  }
}

/**
 * Posts the notice, updates the existing one, or does nothing, so the pull request has at most one.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {number} pr
 * @param {string|null} notice  From buildNotice.
 * @returns {"posted"|"updated"|"unchanged"|"none"} What was done: "none" when no notice applies and
 *   the pull request has none.
 * @throws {import("./github.mjs").GitHubError} When a call fails.
 */
export function publishNotice(github, pr, notice) {
  const existing = findNoticeComment(github, pr);
  if (notice === null && existing === null) return "none";
  const body = notice ?? NO_NOTICE;
  if (existing === null) {
    github.json(`repos/{owner}/{repo}/issues/${pr}/comments`, { method: "POST", body: { body } });
    return "posted";
  }
  if (existing.body === body) return "unchanged";
  github.json(`repos/{owner}/{repo}/issues/comments/${existing.id}`, { method: "PATCH", body: { body } });
  return "updated";
}
