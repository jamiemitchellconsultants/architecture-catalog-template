# Architecture Catalog Template

A GitHub template for a shared catalog of architecture patterns and technology choices for
application teams. A catalog gives teams a place to explain where a pattern fits, what trade-offs
it carries, and which technologies are preferred, supported, or required by an existing policy.

This repository holds the catalog toolkit: AI-assisted authoring, validation, a static semantic
index and contract snapshot published after every merge, and developer-guided intake from
Confluence using [Knowledge Harvester](https://github.com/jamiemitchellconsultants/knowledge-harvester). Proposed entries go through pull-request review, with
references to the source material where applicable. Its own `catalog/` holds a synthetic sample
catalog for an invented organisation, so its releases are a working public example.

All toolkit work (features, fixes, ADRs and releases) happens here. It was created on 2026-12-08
from architecture-catalog, whose toolkit is frozen at that point and which now changes content
only.

This repository uses Pencils Down. See [AGENTS.md](AGENTS.md) for the feature lifecycle and
[the ontology](docs/ontology.md) for catalog terminology.

## Start a catalog from this template

1. Select **Use this template** on GitHub and create your repository. It starts with the sample
   catalog, an invented organisation's guidance, so its first releases publish the sample: try
   searching it, authoring an entry and reading a release before you commit to your own content.
   Each release says how many of its entries are sample content.
2. When you are ready, clear the sample, in the copy you tried things in or in a fresh copy:

   ```
   npm ci
   npm run init-catalog -- --name "Your catalog" --contact-route "How to reach the catalog's stewards" --steward your-login
   ```

   Repeat `--steward` for each steward (a login or an org/team). It keeps any entries you added
   while trying the sample, refuses if one of them depends on the sample, and changes nothing
   when it refuses. Commit the result on a branch and open a pull request.
3. Then protect `main` (`node scripts/catalog.mjs required-checks --apply`, or the branch
   settings), so every change is reviewed.
4. Point a pencils-down repository's `.pencils-down/catalog.json` at your catalog's releases
   (Pencils Down 1.1.0 or later):

   ```json
   { "source": { "githubRelease": { "repo": "<owner>/<your catalog>", "asset": "catalog-snapshot.json" } } }
   ```

   A private catalog also needs `"token": { "command": ["gh", "auth", "token"] }`, a command
   whose output can read the catalog's repository. Never put a token itself in the file.

## See it with sample data

The template's own [releases](https://github.com/jamiemitchellconsultants/architecture-catalog-template/releases)
always hold the sample catalog. To load it into a checkout that has not been initialised, run
`npm run seed`; it writes `test/fixtures/sample-catalog/` into `catalog/`. Once a copy is
initialised, `seed` refuses, so sample content never reaches a live catalog's releases.
