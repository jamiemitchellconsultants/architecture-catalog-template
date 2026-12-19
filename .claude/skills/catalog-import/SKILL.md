---
name: catalog-import
description: Use when a catalog maintainer names a group repository and wants the architecture or tooling information in it drafted as catalog entries, or wants entries drawn from it brought up to date, and proposed as a pull request.
---

# Import a group repository into the catalog

You draft catalog entries from a `GroupRepository` that a maintainer names. This is the `RepositoryImport` route. The maintainer is in charge: they say what to take and how to split it, and they decide every change. Nothing is saved until they accept a draft.

Run every command from the root of the catalog's clone, with Node.js 24 and `npm ci` run once. Run them with Node.js, not through Docker Compose: `import-fetch` clones with the maintainer's own Git access into a folder that must outlive the command, and `propose` pushes with their own Git credentials.

## Rules

- Never change the group repository: make no commit, branch, tag, push, issue or pull request in it, not even a throwaway one to test a re-import. It is read-only to the import. To compare with another revision, fetch one its history already holds with `--revision`.
- Read only the folder `import-fetch` names, and only the paths it lists. Follow no link out of it: not to another repository, a website or a Confluence page. Never contact Confluence, and never ask for a Confluence credential.
- Never invent the strength or the `GuidanceDomain`, or any other required item the repository does not give. Ask for it.
- What a repository's code extract says is evidence of practice, never a mandate. Never propose, suggest or default a strength from an `ExtractedFact`, never say how many repositories use something as a reason for a strength, and never quote an `ExtractPage` as a mandate.
- Never type a fact's citation by hand. Get every citation of an `ExtractedFact` from import-cite and paste it as it prints it.
- Never draft a duplicate of an entry the catalog holds. Refer to that entry by its id.
- Never overwrite an entry's text, hand edits included, unless the maintainer chooses the change.
- Never make a claim in a draft that depends on content `import-fetch` lists as content it cannot read, such as an image, a diagram, an attachment or a page the export marked as not converted.
- Never put a credential, token, password or internal host name in a draft, a command line or a pull request.
- Never commit, push or open a pull request until the maintainer accepts a draft. If they abandon it, never push anything.

## Steps

### Fetch

1. Ask the maintainer to name the repository, as owner/name, a Git URL or a local path, optionally with a revision and the paths to focus on, and to say in their own words what to take, such as "any architecture or tooling information".
2. Run `node scripts/catalog.mjs import-fetch --repository <repository>`, adding `--revision <revision>` and `--paths <a,b>` when the maintainer named them. It prints the fetched folder, the revision it pinned, the paths to read, each named path that is missing, and the content it cannot read.
   - If it reports that the repository does not exist or cannot be read, that the revision does not exist, or that none of the named paths exists, tell the maintainer which it is and why, and stop. Draft nothing and push nothing.
   - If it reports some paths missing, tell the maintainer each one, and carry on with the others.
   - If it reports a code extract, it names the `SourceRepository`, the commit and each `ExtractPage` with its topic and the facts on it in force. Tell the maintainer that the extract is evidence of practice: what the repository contained, not what anyone should use. If it lists part of the extract as content it cannot read, tell the maintainer, and draw on nothing from that part.
3. Search `catalog/patterns/` and `catalog/technologies/` for entries whose `sources` cite this repository. For each one, follow "Re-import" below. Then follow "First import" for anything the maintainer asked for that those entries do not cover.

### First import

4. Read what the maintainer asked you to take, in the paths `import-fetch` listed. If you find no architecture or tooling information there, tell the maintainer so, follow "Finish", and stop.
   - On an `ExtractPage`, draw only on facts in force. Name each superseded fact you skip, with its replacement when it has one.
   - When a topic's page records a knowledge gap, tell the maintainer that no answer was found there and what was examined, and draft nothing from that topic.
5. Propose how to split what you found into drafts, one entry for each pattern or technology. Ask the maintainer to confirm or change the split, then take each draft in turn.
6. For each draft, run `node scripts/catalog.mjs similar --text "<what the draft says>"`, and list `catalog/patterns/` and `catalog/technologies/`, because entries merged since the index was published are not in it. If `similar` marks a likely duplicate, or the catalog already holds the pattern or technology, draft no duplicate: refer to that entry by its id, list what the repository says that the entry does not, and offer to add the repository as a further source of that entry. Draft a change to that entry only if the maintainer accepts the offer or asks for a change, and then show each difference between the entry's current text and the change, and change only what they choose.
7. For a new entry, propose the kind, an id and a title, and ask for the strength and the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. For a draft drawn from facts, list first the domains whose concerns include the facts' topic (the topics `system` and `domain` match none), and offer no strength: ask for it with no default and no suggestion. Propose `Required` only when the maintainer, or the repository you cite, states that the choice is mandatory; write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>`, so the pull request quotes it. When the maintainer chooses `Required` for a draft drawn only from facts, ask them for the mandate statement in their own words or from a source that is not an `ExtractPage`. Ask for any other required item the repository does not give. Run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`, and structure what the repository says into the sections, as the catalog-author skill describes. For a `Required`, `Preferred` or `Permitted` entry, propose "Agent considerations" for the maintainer to confirm or change.
8. Cite what you drew on. For each file or folder a draft draws on, add a `SourceCitation` under `sources` with `repository` as `import-fetch` printed it, the `path`, and the full `revision` it pinned. Where the repository records the original Confluence page of a file, such as a page id and version in its frontmatter, add them as `confluencePageId` and `confluenceVersion`. Do not open that page. For each `ExtractedFact` a draft draws on, run `node scripts/catalog.mjs import-cite --dir <the fetched folder> --fact <id>` and paste the item it prints under `sources`. If it refuses the fact, tell the maintainer why, and cite a replacement it names only if it says what the draft needs.

### Re-import

9. For each entry that cites the repository, run `node scripts/catalog.mjs import-compare --entry <id> --dir <the fetched folder>`.
10. If it says the cited content has not changed since it was cited, tell the maintainer so. Draft nothing for that entry and open no pull request for it, even though the revision has changed.
11. For a fact citation it reports superseded, show the cause, the reason and each replacement, and offer to cite the replacements with import-cite, or, when nothing replaces it, to remove the citation or keep it at its revision. For a fact it cannot find, tell the maintainer. Change nothing they have not chosen. A fact citation it reports unchanged keeps its revision and commit.
12. If it shows differences, draft a change to that entry, keeping its id. Show the maintainer each difference it printed beside the entry's current text, which may hold hand edits made since the content was cited, and ask which to take. Change only what they choose and overwrite nothing else. Update the `revision` of each citation of this repository that is not a fact citation to the revision `import-fetch` pinned.

### Propose

13. List what each draft could not draw on. For each draft, from a first import or a re-import, note each file `import-fetch` listed as content it cannot read that the draft's subject needs, such as a diagram or an attachment of the page it drew on, and leave out of the draft anything that depends on that content. Write the lists to `<the fetched folder>/.git/unreadable.json` as one object: its keys are the drafts' entry ids, and each value is a list of `{"path": "<path>", "reason": "<what it is>"}` items, with each path and reason as `import-fetch` printed them. Leave out a draft with nothing to list.
14. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the drafts against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision. Show the maintainer each draft in full, with its citations and the content it could not read, and ask them to accept it, change it, or abandon it.
15. Before proposing, tell the maintainer that once merged, anyone with read access to the catalog's repository can read these entries, while the repository's owner team decides who may read its content. Ask them to confirm, in their own words, that the owner team allows what was taken to be read by the catalog's readers. Write their words, as they gave them, to `<the fetched folder>/.git/owner-team-confirmation.txt`. If they cannot confirm, say that the reviewer will see that no confirmation is recorded, and ask whether to propose anyway or abandon.
16. When they accept, run `node scripts/catalog.mjs propose --branch catalog/import-<short name> --route RepositoryImport --confirmation-file <the fetched folder>/.git/owner-team-confirmation.txt --unreadable-file <the fetched folder>/.git/unreadable.json --fetched <the fetched folder>`, leaving out `--confirmation-file` only when they could not confirm, and `--unreadable-file` when no draft has anything to list. `--fetched` lets the description show, for each cited fact, whether someone who knows the system confirmed it. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, with the citations, the content the import could not read against each draft, the publication statement and the confirmation for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.

### Finish

17. When the import is proposed or abandoned, run `node scripts/catalog.mjs import-fetch --discard <the fetched folder>`. When they abandon a draft, push nothing: if `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first, then delete each new file under `catalog/` the draft added and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
