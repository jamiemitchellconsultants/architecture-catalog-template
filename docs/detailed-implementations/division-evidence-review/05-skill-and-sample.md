# 05 — The skill and the sample (Tasks 15–16)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers B19 and B21, and respects Q1 and Q4. It depends on increments 01 to 04. When it is done, catalog-import records extracts and reviews as part of every import, the `SampleCatalog` shows the nudge on the template's own pull requests, and init-catalog removes the sample's record.

### Task 15: catalog-import records extracts and fact reviews

The catalog-import skill runs `import-record --fetched` as soon as import-fetch reports a code extract (B1), says that a maintainer may write or correct a record by hand and validation warns about anything it cannot use (B23), offers `import-record --review` for facts the maintainer decides support no entry, several at once or every fact awaiting review, with a reason only if they give one, and never on their behalf (B7), mentions `--no-record` (B2), and can propose a refreshed record alone when nothing is drafted (B1, B2). An abandoned import restores the record with the rest. When it asks for a strength, it shows no count of repositories, no fact awaiting review and no extract age (B19), as #44's repository-export-import#B15 already requires. The three copies of the skill must stay identical: `scripts/catalog/skills.test.mjs` checks that they agree, so make each edit in all three files.

**Files:**

- Test: `scripts/catalog/skills-evidence.test.mjs`
- Modify: `.agents/skills/catalog-import/SKILL.md`
- Modify: `.claude/skills/catalog-import/SKILL.md`
- Modify: `.kiro/skills/catalog-import/SKILL.md`

**Interfaces:**

Consumes: From Tasks 13 and 14 and increment 01: the `import-record` command lines and propose's record refresh, by the exact names and wording below.

Produces no code: the skill's text is the interface, and the tests pin each sentence.

- [ ] **Step 1: Write the failing test** **File:** `scripts/catalog/skills-evidence.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The catalog-import skill, as every agent folder holds it; skills.test.mjs checks the copies agree. */
const TEXT = readFileSync(`${ROOT}.claude/skills/catalog-import/SKILL.md`, "utf8");

test("B1, B23: after fetching a code extract the skill writes the group's ExtractRecord with import-record, and a maintainer may edit it by hand", () => {
  assert.match(TEXT, /If it reports a code extract, run `node scripts\/catalog\.mjs import-record --fetched <the fetched folder>`\./);
  assert.match(TEXT, /the maintainer may also write or correct one by hand, and validation warns about anything in it the toolkit cannot use\./);
  assert.doesNotMatch(TEXT, /Never edit a file in `catalog\/evidence\/`/);
});

test("B7: facts the maintainer rejects are recorded as FactReviews, several or all awaiting at once, a reason optional, never on their behalf", () => {
  assert.match(TEXT, /run `node scripts\/catalog\.mjs import-record --repository <repository as import-fetch printed it> --review <the fact ids, separated by commas>`, or `--review awaiting` for every fact that awaits review, adding `--reason "<their words>"` when they give a reason\./);
  assert.match(TEXT, /Record a review only when the maintainer asks for it; never record one on their behalf\./);
});

test("B19: no count of repositories and no nudge state is shown when asking for a strength", () => {
  assert.match(TEXT, /Never tell the maintainer how many source repositories cite something, which facts await review or how old an extract is when you ask for a strength/);
  assert.doesNotMatch(TEXT, /citedBySourceRepositories/);
});

test("B1, B2: a refreshed record with no draft can still be proposed alone, propose can leave it as it is, and an abandoned import restores it", () => {
  assert.match(TEXT, /add `--no-record` if the maintainer wants that record left as it is\./);
  assert.match(TEXT, /offer to propose the record alone: run `node scripts\/catalog\.mjs propose --branch catalog\/record-<short name> --route RepositoryImport/);
  assert.match(TEXT, /the group's `ExtractRecord` included\./);
});
```

- [ ] **Step 2: Run the test and see it fail**

   Run `node --test scripts/catalog/skills-evidence.test.mjs`. Expected: the skill does not mention import-record yet (`# fail 4`).

- [ ] **Step 3: Change `SKILL.md`** **Edit** `.agents/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown
   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   ```

   With:

   ```markdown
   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Each file in `catalog/evidence/` is the `ExtractRecord` of one group repository. import-record writes it and keeps every review in it; the maintainer may also write or correct one by hand, and validation warns about anything in it the toolkit cannot use. Never tell the maintainer how many source repositories cite something, which facts await review or how old an extract is when you ask for a strength: that is the catalog's nudge to review evidence, never a reason for a strength.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   ```


   Edit 2. Replace:

   ```markdown
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import
   ```

   With:

   ```markdown
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
      - If it reports a code extract, run `node scripts/catalog.mjs import-record --fetched <the fetched folder>`. It writes the group's `ExtractRecord` in `catalog/evidence/`, keeping every `FactReview`, so the catalog can show which facts await review without reading the group.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import
   ```


   Edit 3. Replace:

   ```markdown
   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   ```

   With:

   ```markdown
   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
      - When the maintainer decides that one or more facts support no entry, run `node scripts/catalog.mjs import-record --repository <repository as import-fetch printed it> --review <the fact ids, separated by commas>`, or `--review awaiting` for every fact that awaits review, adding `--reason "<their words>"` when they give a reason. It records a `FactReview` of each fact, naming them by their Git user name unless they want `--reviewer <name>`, so the catalog stops asking for a review of those facts. Record a review only when the maintainer asks for it; never record one on their behalf. You may suggest wording for a reason, and use it only if they accept it.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   ```


   Edit 4. Replace:

   ```markdown

   ### Propose

   13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```

   With:

   ```markdown

   ### Propose

   13. If the maintainer drafted nothing but the group's `ExtractRecord` changed, offer to propose the record alone: run `node scripts/catalog.mjs propose --branch catalog/record-<short name> --route RepositoryImport --title "Record the extract of <repository>" --fetched <the fetched folder>`, and skip to "Finish" once it is proposed or declined.
   14. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   15. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   16. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   17. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it, and refreshes the group's `ExtractRecord` on the branch; add `--no-record` if the maintainer wants that record left as it is. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   18. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed, the group's `ExtractRecord` included. Never push anything for an abandoned draft.
   ```

- [ ] **Step 4: Change `SKILL.md`** **Edit** `.claude/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown
   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   ```

   With:

   ```markdown
   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Each file in `catalog/evidence/` is the `ExtractRecord` of one group repository. import-record writes it and keeps every review in it; the maintainer may also write or correct one by hand, and validation warns about anything in it the toolkit cannot use. Never tell the maintainer how many source repositories cite something, which facts await review or how old an extract is when you ask for a strength: that is the catalog's nudge to review evidence, never a reason for a strength.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   ```


   Edit 2. Replace:

   ```markdown
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import
   ```

   With:

   ```markdown
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
      - If it reports a code extract, run `node scripts/catalog.mjs import-record --fetched <the fetched folder>`. It writes the group's `ExtractRecord` in `catalog/evidence/`, keeping every `FactReview`, so the catalog can show which facts await review without reading the group.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import
   ```


   Edit 3. Replace:

   ```markdown
   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   ```

   With:

   ```markdown
   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
      - When the maintainer decides that one or more facts support no entry, run `node scripts/catalog.mjs import-record --repository <repository as import-fetch printed it> --review <the fact ids, separated by commas>`, or `--review awaiting` for every fact that awaits review, adding `--reason "<their words>"` when they give a reason. It records a `FactReview` of each fact, naming them by their Git user name unless they want `--reviewer <name>`, so the catalog stops asking for a review of those facts. Record a review only when the maintainer asks for it; never record one on their behalf. You may suggest wording for a reason, and use it only if they accept it.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   ```


   Edit 4. Replace:

   ```markdown

   ### Propose

   13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```

   With:

   ```markdown

   ### Propose

   13. If the maintainer drafted nothing but the group's `ExtractRecord` changed, offer to propose the record alone: run `node scripts/catalog.mjs propose --branch catalog/record-<short name> --route RepositoryImport --title "Record the extract of <repository>" --fetched <the fetched folder>`, and skip to "Finish" once it is proposed or declined.
   14. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   15. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   16. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   17. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it, and refreshes the group's `ExtractRecord` on the branch; add `--no-record` if the maintainer wants that record left as it is. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   18. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed, the group's `ExtractRecord` included. Never push anything for an abandoned draft.
   ```

- [ ] **Step 5: Change `SKILL.md`** **Edit** `.kiro/skills/catalog-import/SKILL.md`.

   Edit 1. Replace:

   ```markdown
   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   ```

   With:

   ```markdown
   - Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
   - Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
   - What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
   - Each file in `catalog/evidence/` is the `ExtractRecord` of one group repository. import-record writes it and keeps every review in it; the maintainer may also write or correct one by hand, and validation warns about anything in it the toolkit cannot use. Never tell the maintainer how many source repositories cite something, which facts await review or how old an extract is when you ask for a strength: that is the catalog's nudge to review evidence, never a reason for a strength.
   - Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
   - Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
   - Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
   ```


   Edit 2. Replace:

   ```markdown
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import
   ```

   With:

   ```markdown
      - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
      - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
      - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
      - If it reports a code extract, run `node scripts/catalog.mjs import-record --fetched <the fetched folder>`. It writes the group's `ExtractRecord` in `catalog/evidence/`, keeping every `FactReview`, so the catalog can show which facts await review without reading the group.
   3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

   ### First import
   ```


   Edit 3. Replace:

   ```markdown
   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   ```

   With:

   ```markdown
   4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
      - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
      - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
      - When the maintainer decides that one or more facts support no entry, run `node scripts/catalog.mjs import-record --repository <repository as import-fetch printed it> --review <the fact ids, separated by commas>`, or `--review awaiting` for every fact that awaits review, adding `--reason "<their words>"` when they give a reason. It records a `FactReview` of each fact, naming them by their Git user name unless they want `--reviewer <name>`, so the catalog stops asking for a review of those facts. Record a review only when the maintainer asks for it; never record one on their behalf. You may suggest wording for a reason, and use it only if they accept it.
   5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
   6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
   7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
   ```


   Edit 4. Replace:

   ```markdown

   ### Propose

   13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
   ```

   With:

   ```markdown

   ### Propose

   13. If the maintainer drafted nothing but the group's `ExtractRecord` changed, offer to propose the record alone: run `node scripts/catalog.mjs propose --branch catalog/record-<short name> --route RepositoryImport --title "Record the extract of <repository>" --fetched <the fetched folder>`, and skip to "Finish" once it is proposed or declined.
   14. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
   15. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
   16. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
   17. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it, and refreshes the group's `ExtractRecord` on the branch; add `--no-record` if the maintainer wants that record left as it is. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

   ### Finish

   18. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed, the group's `ExtractRecord` included. Never push anything for an abandoned draft.
   ```

- [ ] **Step 6: Run the tests and see them pass**

   Run `node --test scripts/catalog/skills-evidence.test.mjs scripts/catalog/skills.test.mjs scripts/catalog/skills-extract.test.mjs`, expecting `# pass 34`, `# fail 0`.

- [ ] **Step 7: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 8: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(catalog-import): record extracts and fact reviews"
   git push
   ```

### Task 16: Add an extract record to the SampleCatalog

The `SampleCatalog` fixture gains `evidence/sample-org-booking-knowledge.yml`, the `ExtractRecord` of the invented group its managed PostgreSQL entry cites, with one fact awaiting review (F1), the cited fact (F2) and one `FactReview` (F3), so the template's own pull requests show the nudge (B21). `npm run seed` copies it into `catalog/evidence/`. init-catalog removes the whole `catalog/evidence/` folder with the rest of the sample; the count of removed files it prints is unchanged, because it counts entries and domains (Q4).

**Files:**

- Test: `scripts/sample-evidence.test.mjs`
- Modify: `scripts/init-catalog.test.mjs`
- Create: `catalog/evidence/sample-org-booking-knowledge.yml` (written by `npm run seed`, not by hand)
- Create: `test/fixtures/sample-catalog/evidence/sample-org-booking-knowledge.yml`
- Modify: `scripts/init-catalog.mjs`
- Modify: `test/fixtures/sample-catalog/README.md`

**Interfaces:**

Consumes: From increments 01 to 03 and Task 10: the record layout `renderRecord` writes, `usableRecords`, `awaitingReview`, the two rules and `EVIDENCE_FOLDER`.

Produces (keep every doc comment in the implementation):

`scripts/init-catalog.mjs`:

```js
/**
 * Initialises a copy: writes its name, contact route and stewards, and removes the SampleCatalog,
 * its ExtractRecord files in catalog/evidence/ included (B21), and the template's history.
 * @param {string[]} argv
 * @param {{root?: string}} [options]
 * @returns {Promise<{name: string, contactRoute: string, stewards: string[], removed: string[], kept: string[]}>}
 *   removed lists the sample's entry and domain files.
 * @throws {Error} Every argument problem and USAGE (B16); ALREADY_INITIALISED (B15); or each kept
 *   file that would not validate (B24). Nothing is written when it throws (Q1).
 */
export async function initCatalog(argv, options = {}) { … }
```

- [ ] **Step 1: Write the failing test** **File:** `scripts/sample-evidence.test.mjs`

```js
// The SampleCatalog's ExtractRecord (B21). Runs in every copy: it tests the fixture, not the copy's
// own catalog/.

import { test } from "node:test";
import assert from "node:assert/strict";
import { awaitingReview, usableRecords } from "./catalog/evidence.mjs";
import { evidenceReviewRule } from "./catalog/rules/evidence-review.mjs";
import { extractRecordsRule } from "./catalog/rules/extract-records.mjs";
import { catalogFrom } from "./catalog/test-support.mjs";
import { sampleFiles } from "./template-state.mjs";

const RECORD = "catalog/evidence/sample-org-booking-knowledge.yml";

test("B21: the SampleCatalog holds one ExtractRecord, for the invented group its entry cites", () => {
  const files = sampleFiles();
  assert.deepEqual(Object.keys(files).filter((path) => path.startsWith("catalog/evidence/")), [RECORD]);
  const [record] = usableRecords(catalogFrom(files));
  assert.equal(record.data.repository, "sample-org/booking-knowledge");
  assert.match(record.data.source.repository, /\/sample-org\//);
});

test("B21: the record has at least one fact awaiting review and one FactReview, and its shape is valid", () => {
  const catalog = catalogFrom(sampleFiles());
  const [record] = usableRecords(catalog);
  assert.ok(awaitingReview(record, catalog.entries).length >= 1);
  assert.equal(record.data.reviews.length, 1);
  assert.deepEqual(extractRecordsRule.check({ head: catalog }), []);
});

test("B21: so the template's own pull requests show the nudge, as a warning and never an error", () => {
  const findings = evidenceReviewRule.check({ head: catalogFrom(sampleFiles()), now: new Date("2026-12-20T00:00:00Z") });
  assert.ok(findings.length >= 1);
  assert.ok(findings.every((finding) => finding.severity === "warning"));
  assert.ok(findings.some((finding) => finding.file === RECORD));
});
```

- [ ] **Step 2: Update the existing tests**

   Add the B21 test before the B23 test.

   **Edit** `scripts/init-catalog.test.mjs`.

   Edit 1. Replace:

   ```js
     assert.ok(existsSync(join(root, "catalog/templates/pattern.md")));
   });

   test("B23: keeps a team's own entries and domains, removes edited sample entries, and lists both", async () => {
     const root = scratchCopy();
     writeFiles(root, {
   ```

   With:

   ```js
     assert.ok(existsSync(join(root, "catalog/templates/pattern.md")));
   });

   test("B21: removes every ExtractRecord in catalog/evidence/ with the rest of the sample", async () => {
     const root = scratchCopy();
     assert.ok(existsSync(join(root, "catalog/evidence/sample-org-booking-knowledge.yml")), "the seeded copy holds the sample's record");
     await initCatalog(ARGS, { root });
     assert.deepEqual(existsSync(join(root, "catalog/evidence")) ? readdirSync(join(root, "catalog/evidence")) : [], []);
   });

   test("B23: keeps a team's own entries and domains, removes edited sample entries, and lists both", async () => {
     const root = scratchCopy();
     writeFiles(root, {
   ```

- [ ] **Step 3: Run the test and see it fail**

   Run `node --test scripts/sample-evidence.test.mjs`. Expected: the fixture holds no record yet (`# fail 3`).

- [ ] **Step 4: Write `sample-org-booking-knowledge.yml`** **File:** `test/fixtures/sample-catalog/evidence/sample-org-booking-knowledge.yml`

```yaml
# ExtractRecord (ADR 0015): what this GroupRepository's extract held when it was last fetched. Written by node scripts/catalog.mjs import-record, which keeps every review on a refresh; it may also be edited by hand.
schemaVersion: 1
repository: "sample-org/booking-knowledge"
revision: "5e1a9c3d7b2f4e6a8c0d1b3f5a7e9c2d4b6f8a01"
source:
  repository: "https://github.com/sample-org/booking-service"
  commit: "9b7d5f3a1c8e6b4d2f0a9c7e5b3d1f8a6c4e2b09"
exportedOn: "2026-12-01"
facts:
  - {id: "F1", topic: "storage"}
  - {id: "F2", topic: "storage"}
  - {id: "F3", topic: "backup"}
reviews:
  - {fact: "F3", reason: "Backups are run by the invented sample platform team, so no application team chooses them.", reviewer: "sample-maintainer", date: "2026-12-15"}
```

- [ ] **Step 5: Change `init-catalog.mjs`** **Edit** `scripts/init-catalog.mjs`.

   Edit 1. Replace:

   ```js
   import { parseDocument } from "yaml";
   import { run as runBuild } from "./catalog/commands/build.mjs";
   import { loadCatalog } from "./catalog/model.mjs";
   import { workingTreeSource } from "./catalog/sources.mjs";
   import { validateCatalog } from "./catalog/validate.mjs";
   import { isInitialised, sampleIds, TEMPLATE_MARKER } from "./template-state.mjs";
   ```

   With:

   ```js
   import { parseDocument } from "yaml";
   import { run as runBuild } from "./catalog/commands/build.mjs";
   import { loadCatalog } from "./catalog/model.mjs";
   import { CATALOG_DIR, EVIDENCE_FOLDER } from "./catalog/paths.mjs";
   import { workingTreeSource } from "./catalog/sources.mjs";
   import { validateCatalog } from "./catalog/validate.mjs";
   import { isInitialised, sampleIds, TEMPLATE_MARKER } from "./template-state.mjs";
   ```


   Edit 2. Replace:

   ```js

   /**
    * The catalog files as they will be after initialisation: sample entries and domains removed,
    * catalog.yml carrying the new name and contact route, and no reference queries.
    * @returns {{files: Record<string, string>, removed: string[], kept: string[]}}
    */
   function plannedCatalog(root, { name, contactRoute }) {
   ```

   With:

   ```js

   /**
    * The catalog files as they will be after initialisation: sample entries and domains removed,
    * catalog.yml carrying the new name and contact route, and no reference queries. The ExtractRecord
    * files in catalog/evidence/ are left out of the files, and initCatalog removes the folder (B21).
    * @returns {{files: Record<string, string>, removed: string[], kept: string[]}}
    */
   function plannedCatalog(root, { name, contactRoute }) {
   ```


   Edit 3. Replace:

   ```js
     const removed = [];
     const kept = [];
     for (const path of source.list()) {
       const match = path.match(/^catalog\/(patterns|technologies|domains)\/([^/]+)\.md$/);
       if (match && match[2] !== "README") {
         const sample = match[1] === "domains" ? domains.has(match[2]) : entries.has(match[2]);
   ```

   With:

   ```js
     const removed = [];
     const kept = [];
     for (const path of source.list()) {
       if (path.startsWith(`${CATALOG_DIR}/${EVIDENCE_FOLDER}/`)) continue;
       const match = path.match(/^catalog\/(patterns|technologies|domains)\/([^/]+)\.md$/);
       if (match && match[2] !== "README") {
         const sample = match[1] === "domains" ? domains.has(match[2]) : entries.has(match[2]);
   ```


   Edit 4. Replace:

   ```js
   }

   /**
    * @param {string[]} argv
    * @param {{root?: string}} [options]
    * @returns {Promise<{name: string, contactRoute: string, stewards: string[], removed: string[], kept: string[]}>}
    * @throws {Error} Every argument problem and USAGE (B16); ALREADY_INITIALISED (B15); or each kept
    *   file that would not validate (B24). Nothing is written when it throws (Q1).
    */
   ```

   With:

   ```js
   }

   /**
    * Initialises a copy: writes its name, contact route and stewards, and removes the SampleCatalog,
    * its ExtractRecord files in catalog/evidence/ included (B21), and the template's history.
    * @param {string[]} argv
    * @param {{root?: string}} [options]
    * @returns {Promise<{name: string, contactRoute: string, stewards: string[], removed: string[], kept: string[]}>}
    *   removed lists the sample's entry and domain files.
    * @throws {Error} Every argument problem and USAGE (B16); ALREADY_INITIALISED (B15); or each kept
    *   file that would not validate (B24). Nothing is written when it throws (Q1).
    */
   ```


   Edit 5. Replace:

   ```js
       writeFileSync(join(root, path), text);
     };
     for (const path of plan.removed) rmSync(join(root, path));
     for (const path of ["catalog/catalog.yml", "catalog/reference-queries.yml"]) write(path, plan.files[path]);
     for (const [path, text] of rewritten) write(path, text);
     for (const name of fragments) rmSync(join(entries, name));
   ```

   With:

   ```js
       writeFileSync(join(root, path), text);
     };
     for (const path of plan.removed) rmSync(join(root, path));
     rmSync(join(root, CATALOG_DIR, EVIDENCE_FOLDER), { recursive: true, force: true });
     for (const path of ["catalog/catalog.yml", "catalog/reference-queries.yml"]) write(path, plan.files[path]);
     for (const [path, text] of rewritten) write(path, text);
     for (const name of fragments) rmSync(join(entries, name));
   ```

- [ ] **Step 6: Change `README.md`** **Edit** `test/fixtures/sample-catalog/README.md`.

   Edit 1. Replace:

   ```markdown
   entry, domain and authority in it is invented, and it is not guidance about any real organisation.
   Its sources are public documentation, cited as anyone may cite them.

   `npm run seed` writes it into `catalog/`. In the template, `catalog/` must hold exactly what seeding
   produces (`scripts/template.test.mjs`). To change the sample, change these files and run
   `npm run seed`. A copy that has run `npm run init-catalog` keeps this folder, but `seed` refuses
   ```

   With:

   ```markdown
   entry, domain and authority in it is invented, and it is not guidance about any real organisation.
   Its sources are public documentation, cited as anyone may cite them.

   `evidence/` holds the `ExtractRecord` of the invented group repository that one entry cites, with one
   fact awaiting review and one `FactReview`, so the template's own pull requests show the review nudge.

   `npm run seed` writes it into `catalog/`. In the template, `catalog/` must hold exactly what seeding
   produces (`scripts/template.test.mjs`). To change the sample, change these files and run
   `npm run seed`. A copy that has run `npm run init-catalog` keeps this folder, but `seed` refuses
   ```

- [ ] **Step 7: Seed the record into the catalog**

   Run `npm run seed`. Expected: it prints `Seeded the SampleCatalog: 1 file(s) written`, and `git status --short` shows `catalog/evidence/sample-org-booking-knowledge.yml` added, byte-identical to the fixture. Let the command write this copy rather than writing it yourself.

- [ ] **Step 8: Run the tests and see them pass**

   Run `node --test scripts/sample-evidence.test.mjs`, expecting `# pass 3`, `# fail 0`; then `node --test --test-name-pattern="B21|B26" scripts/init-catalog.test.mjs`, expecting `# pass 2`, `# fail 0`.

- [ ] **Step 9: Run the whole suite and the ontology check**

   Run `npm test`, then run `node scripts/check-ontology-terms.mjs`. Expected: `npm test` reports `# fail 0` apart from the environment-dependent tests the overview names, and the ontology check prints `ontology term check: OK`.

- [ ] **Step 10: Commit and push**

   ```bash
   git add -A
   git commit -m "feat(sample): add an extract record to the SampleCatalog"
   git push
   ```

## Increment handoff

When Task 16 is pushed, run `npm run acceptance`. Compare any failure with the same command on a clean `origin/main` checkout, as the overview says: a test that fails there too is the environment's, and any other failure is this increment's to fix. Check that CI is green on the pushed commit. Then post the handoff on feature #60:

```bash
cat > .git/handoff.md <<'END'
Increment 05 (the skill and the sample) is built: B19, B21. Next: increment 06, evidence through a division (Tasks 17-18).
END
node scripts/feature.mjs handoff --feature 60 --body-file .git/handoff.md
```

Then stop. The next session starts at [06](06-division.md).
