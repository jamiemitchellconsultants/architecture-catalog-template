// Every validation rule, in the order they run (C3). A rule is {id, check(context) → findings}.
// Later tasks import their rule here and append it to RULES.

import { citationsRule } from "./citations.mjs";
import { controlledValuesRule } from "./controlled-values.mjs";
import { deletionRule } from "./deletion.mjs";
import { domainsRule } from "./domains.mjs";
import { evidenceReviewRule } from "./evidence-review.mjs";
import { extractRecordsRule } from "./extract-records.mjs";
import { guidanceTextRule } from "./guidance-text.mjs";
import { identityRule } from "./identity.mjs";
import { idsRule } from "./ids.mjs";
import { referencesRule } from "./references.mjs";
import { requiredContentRule } from "./required-content.mjs";
import { staleAuthorityRule } from "./stale-authority.mjs";
import { vocabularyRule } from "./vocabulary.mjs";

/** Every rule, in the order they run. */
export const RULES = [
  identityRule,
  requiredContentRule,
  controlledValuesRule,
  vocabularyRule,
  idsRule,
  referencesRule,
  domainsRule,
  guidanceTextRule,
  citationsRule,
  extractRecordsRule,
  deletionRule,
  staleAuthorityRule,
  evidenceReviewRule,
];
