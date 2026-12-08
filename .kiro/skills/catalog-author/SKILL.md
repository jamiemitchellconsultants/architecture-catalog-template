---
name: catalog-author
description: Use when a catalog maintainer describes a pattern or technology in their own words and wants it turned into a catalog entry, structured into the required sections, with cited sources, and proposed as a pull request.
---

# Author a catalog entry

You turn a maintainer's description into a `DraftEntry` for the architecture catalog. This is the `StructuredAuthoring` route. The maintainer is in charge: you structure, relate and cite; they decide. Nothing is saved until they accept the draft.

Run every command from the root of the catalog's clone, with Node.js 24 and `npm ci` run once. The commands use the maintainer's own `gh` sign-in and Git credentials. Without Node.js, every command but `propose` also runs through Docker Compose, as `GH_TOKEN=$(gh auth token) docker compose run --rm catalog <subcommand>`. Run `propose` with Node.js, because it commits and pushes with the maintainer's own Git credentials.

## Rules

- Never invent the strength or the `GuidanceDomain`, or any other required item you cannot infer from the description. Ask for it.
- Never cite an address that `check-urls` has not confirmed responds in this session.
- Never put a credential, token, password or internal host name in a draft, a command line or a pull request.
- Never commit, push or open a pull request until the maintainer accepts the draft. If they abandon it, never push anything.
- Never change another entry's file to record a relationship. A newer entry records that it is an alternative to an older one.

## Steps

1. Take the maintainer's description in their own words. Ask a question only when a later step needs the answer.
2. Run `node scripts/catalog.mjs similar --text "<the description>"`. It lists the entries closest to the description, with their ids, kinds and strengths, from the latest published index, and marks an entry at or above the duplicate threshold as a likely duplicate. Also list `catalog/patterns/` and `catalog/technologies/`, because entries merged since that index was published are not in it. If `similar` marks a likely duplicate, or an entry already describes the same thing, name that entry and offer to draft a change to it instead of a new entry. If the maintainer chooses the change, the draft changes that entry and keeps its id: edit its file, do not run `new`, and use `catalog/change-<id>` as the branch in step 11. Otherwise go on with a new entry.
3. For a new entry, propose the kind: `ArchitecturePattern` for a way of building something, `TechnologyChoice` for a product, service, tool or library. Propose an id of lowercase letters, digits and hyphens, such as `retry-with-backoff`, and a title. Ask the maintainer to confirm them.
4. Ask for the strength: `Required`, `Preferred`, `Permitted`, `Discouraged` or `Prohibited`. Propose `Required` only when the maintainer, or a source you cite, states that the choice is mandatory, such as a house standard saying every live application must use it. Write that statement, word for word, in a file and pass it to `propose` with `--mandate-file <file>` in step 11, so the pull request quotes it. Without such a statement, propose one of the other strengths. Ask for the `GuidanceDomain`, offering the domains listed in `catalog/domains/README.md`. Ask for any other required item you cannot infer. A technology's category is optional: propose one of `SaasApplication`, `TechnicalTooling`, `PlatformService` or `SoftwareComponent` only when the description makes it clear.
5. For a new entry, run `node scripts/catalog.mjs new --kind pattern --id <id> --title "<title>"`, or `--kind technology`. It creates the entry file from the template, with guidance under every section saying which entries need it.
6. Structure the description into the file. Fill in the frontmatter: strength, domains, and applicability tags only from `catalog/applicability-vocabulary.yml`. For a `Required`, `Preferred` or `Permitted` entry, write "Description" and propose "Agent considerations": one bullet for each element an agentic tool working on a developer's behalf should consider, drawn from the description and the references you used. Ask the maintainer to confirm or change each bullet. For a `Discouraged` or `Prohibited` entry, write "Reason". Fill in an optional section only where the description or a cited reference supports it. Delete every line starting with "> Guidance:", every section left empty, and every frontmatter key still holding a placeholder in angle brackets.
7. Relate the draft to what the catalog holds. For each pattern, technology or alternative the description mentions:
   - if the catalog holds it, link to it by its file under "Included technology choices", "Related patterns" or "Alternative to", such as `- [Event streaming](../technologies/event-streaming.md)`;
   - if it does not, name it only as a cited external reference, and keep it on a list of candidate future entries for the maintainer.
   Where the description is an alternative to an existing `Discouraged` or `Prohibited` entry, list that entry under "Alternative to" in the draft.
8. Cite what you drew on. Add a `SourceCitation` with `title` and `url` under `sources` for each well-known pattern, technology or published pattern catalog the draft draws on. Run `node scripts/catalog.mjs check-urls --entry <the entry file>`. Replace or drop each address that failed, and run it again until every address responds.
9. Run `node scripts/catalog.mjs build` to bring the generated text into step, then `node scripts/catalog.mjs validate --base origin/main`, which also checks the draft against the approved catalog. Fix each finding, asking the maintainer whenever the fix needs a decision.
10. Show the maintainer the draft in full, the citations, and the candidate future entries. Ask them to accept it, change it, or abandon it.
11. When they accept it, run `node scripts/catalog.mjs propose --branch catalog/add-<id> --route StructuredAuthoring` (for a change, `catalog/change-<id>`), adding `--mandate-file <file>` for a `Required` entry, with the statement from step 4. It creates the branch, brings the generated text into step, runs the validation rules, and only when they pass commits, pushes and opens the pull request, listing the citations for the reviewer. If it reports findings, nothing was pushed: fix them with the maintainer and run the same command again. Give the maintainer the pull request's address, and tell them a reviewer approves it before it is merged.
12. When they abandon the draft, push nothing. If `propose` had already created the branch, run `git switch main` and `git branch -D <branch>` first. Then run `git status`: delete each new file under `catalog/` the draft added, and run `git restore <file>` for each file it changed. Never push anything for an abandoned draft.
