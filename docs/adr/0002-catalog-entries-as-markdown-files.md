---
status: accepted
date: 2026-12-05
feature: 1
---

# 0002 — Catalog entries as Markdown files laid out by kind and id

Feature: docs/features/shared-architecture-catalog/

## Context

Entries must read as ordinary documents in the GitHub web view with their metadata visible as text (B1, Q7), be validated (B4 to B10, B45, B48, B49), link to each other (B21), and show their domain's authority and contact route (B39, B46). The analyst left open how an entry's id and kind are set (U42). The guidance domains must be readable as one directory that shows gaps in authority and how many entries each such domain holds (B43, B47).

## Decision

- Each `CatalogEntry` is `catalog/patterns/<id>.md` or `catalog/technologies/<id>.md`. The folder gives the kind and the file name the id. The YAML frontmatter repeats both, so they show at the top of the file, and validation checks that they agree with the file's place.
- Metadata (id, kind, title, strength, domains, owner, applicability tags, category, source citations) is YAML frontmatter, which GitHub renders as a table. Prose and the agent considerations are Markdown sections defined by a template per kind.
- Links to other entries (included choices, related patterns, alternatives) are Markdown links in named sections, so they are clickable. Reverse links are not stored. They are derived when the index is built.
- Each `GuidanceDomain` is `catalog/domains/<id>.md` with its fields in frontmatter. The `ApplicabilityVocabulary` is `catalog/applicability-vocabulary.yml`, and the catalog's own contact route is in `catalog/catalog.yml`.
- Text derived from other files is generated between marked lines by the build subcommand: the "Who to ask" block in each entry, and the guidance domain directory `catalog/domains/README.md`. A required check, separate from validation, fails when it is out of step and names the command that fixes it.

## Consequences

- Entries need no renderer or plugin, and a reviewer reads the same file a developer will.
- An authority is written once, in its domain's file, yet shows on every entry. Changing it regenerates many entry files in the same pull request.
- The generated-text check is separate from validation, so a pull request that meets every rule passes validation (B7), and still cannot merge until its generated text is up to date. The local validate reports both. propose and the skills run the build subcommand first, so a maintainer meets the failure only after editing generated text by hand.
- Direct authoring is done from a clone, through new and propose. Editing in GitHub's browser editor is not supported in the initial release: the repository's required AI-Fingerprint check, and possibly the build command, need a clone.
- A file cannot be renamed once merged, since its name is its id (B8).

## Alternatives considered

- **One YAML or JSON file per entry with a separate Markdown body.** Easier to parse, but splits each entry in two and reads worse in the web view.
- **Id and kind only in frontmatter, free file layout.** Allows the two to disagree with the file, and makes entries harder to find in the tree.
- **Copy the authority into each entry by hand.** Drifts as soon as an authority changes.
- **Show domain details only through a link.** Fewer generated files, but B39 asks for the authority on the entry itself.
- **Have the publication workflow commit generated text to the default branch.** The default branch is protected, and a bot push would bypass the review every change must go through.
