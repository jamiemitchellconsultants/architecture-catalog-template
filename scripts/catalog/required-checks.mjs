// Makes the catalog's pull request jobs required checks on the default branch (B26). Run once by
// the repository owner, who has admin rights, after the increment that adds a required job merges.

/** The catalog-check jobs that must pass before a pull request can merge. */
export const REQUIRED_CHECKS = ["catalog-validation", "catalog-secret-scan", "catalog-generated-text"];

/**
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} branch
 * @returns {string[]|null} Every check name the branch requires, or null when it requires none.
 */
export function requiredChecksOn(github, branch) {
  try {
    const checks = github.json(`repos/{owner}/{repo}/branches/${branch}/protection/required_status_checks`);
    return [...new Set([...(checks.contexts ?? []), ...(checks.checks ?? []).map((check) => check.context)])];
  } catch (error) {
    if (error.httpStatus === 404) return null;
    throw error;
  }
}

/**
 * Adds every missing REQUIRED_CHECKS name to the branch's required checks, keeping the others.
 * @param {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @param {string} branch
 * @returns {{added: string[], present: string[]}} The names added and those already required.
 * @throws {Error} When the branch has no required status checks to add to; turning them on is a
 *   branch protection setting for the repository owner.
 */
export function applyRequiredChecks(github, branch) {
  const current = requiredChecksOn(github, branch);
  if (current === null) {
    throw new Error(`${branch} has no required status checks; turn them on in its branch protection settings first`);
  }
  const present = REQUIRED_CHECKS.filter((name) => current.includes(name));
  const added = REQUIRED_CHECKS.filter((name) => !current.includes(name));
  if (added.length > 0) {
    github.json(`repos/{owner}/{repo}/branches/${branch}/protection/required_status_checks/contexts`, {
      method: "POST",
      body: { contexts: added },
    });
  }
  return { added, present };
}
