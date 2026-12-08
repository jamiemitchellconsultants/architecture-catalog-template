---
feature: 54
slug: catalog-contract-snapshot
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Catalog contract snapshot user guide

From now on the catalog publishes its guidance in a second, provider-neutral form: a **catalog snapshot** that meets Pencils Down's catalog contract 1.0.0. Agentic tools that read that contract, such as Pencils Down's architect phase, can then apply the catalog's guidance while a design is being settled, with no code written for this catalog. The catalog also gains a **Required** strength for house mandates.

This guide has a part for each group of users named in the [vision](01-vision.md). Everything in the [shared architecture catalog user guide](../shared-architecture-catalog/05-user-guide.md) still applies. Behaviour ids are given in brackets, such as (B3), and refer to [02-behaviours.md](02-behaviours.md).

## Words used in this guide

- **Snapshot**: the file `catalog-snapshot.json`, attached to every catalog release beside `semantic-index.json`. It lists every approved entry in the contract's shape. It has no search vectors.
- **Contract check**: the contract's own check, published by Pencils Down. The catalog runs it on every pull request and before every release.
- **Concerns**: the contract's list of needs an entry answers, such as `identity`, `access` or `integration`. A guidance domain lists them, and its entries inherit them.
- **Required**: the strongest guidance. It marks a house mandate: something every application it applies to must use.

## Part 1: for application developers

### Getting the catalog's guidance in Pencils Down (B3)

If your repository was set up with Pencils Down 1.1.0 or later, add `.pencils-down/catalog.json`:

```json
{
  "source": { "githubRelease": { "repo": "jamiemitchellconsultants/architecture-catalog", "asset": "catalog-snapshot.json" } },
  "token": { "command": ["gh", "auth", "token"] }
}
```

- The token must be able to read the catalog's repository. `gh auth token` gives your own GitHub sign-in. Never put a token itself in the file.
- At the start of its architect phase, Pencils Down tells you in one line the catalog's name, its revision, the release tag and how many entries apply to your repo. It then uses them when it proposes the architecture, and records which guidance was followed or departed from.
- It reads the release GitHub marks as latest. Add `"release": "index-<short commit>"` inside `githubRelease` to pin one release instead.
- Nothing in Pencils Down names this catalog. Any catalog that publishes a contract snapshot can be configured the same way.

### What the strengths mean

| Strength | In the snapshot | What it means |
| --- | --- | --- |
| Required | `required` | A house mandate: use it wherever it applies. The entry's "Who to ask" names whom to ask about it. |
| Preferred | `preferred` | The catalog's preferred choice. |
| Permitted | `permitted` | Allowed, with no preference. |
| Discouraged | `discouraged` | Avoid it. |
| Prohibited | `prohibited` | Do not use it. Its alternatives, if recorded, say what to use instead. |

Pencils Down records, for each entry it matched, whether your design followed it or departed from it, and why.

Search shows Required entries as `strength: Required`, lists them first among equally good matches, and narrows to them with `--strength Required` (B24):

```bash
node scripts/catalog.mjs search --strength Required "sign people in"
```

## Part 2: for tool authors

### Reading the snapshot (B1, B2, B5, B10, B15 to B20)

- **Where it is.** Every `index-<short commit>` release of `jamiemitchellconsultants/architecture-catalog` carries `catalog-snapshot.json`. The release GitHub marks as latest always carries one. Read it through the GitHub releases API with a token that can read the repository.
- **The header.** `contractVersion` is `1.0.0`. `name` and `contact` are the catalog's own. `revision` is the full commit it was built from, the same `CatalogRevision` as the `semantic-index.json` beside it. `vocabulary` holds every applicability dimension with its values, in the catalog's order. Nothing else is in the header: no build time and no fields of the catalog's own.
- **The entries.** One per approved entry, sorted by id, and none for a guidance domain. Each has `id`, `title`, `summary`, `kind` (`pattern` or `technology`), `strength`, `link` (the entry's file at that revision), `applicability` (`dimension:value` strings; empty means it applies everywhere) and `domain` (its first domain's `name`, `contact`, and `authority` when one is assigned). `concerns`, `alternatives`, `agentConsiderations` and `sources` appear only when they have a value. `status` and `sunset` never appear, so every entry is active.
- **Versions.** The snapshot meets contract 1.0.0 and passes the contract check at the commit the release description names. The format document attached to each release, `semantic-index-format.md`, says the same under "The catalog snapshot".
- **Repeatability.** The same revision always gives byte-identical snapshot files (Q1). The file is at most 1,000 entries and 5 MB (Q3).

### Reading the index (B23, Q5)

`semantic-index.json` is now format 1.1.0. It adds the catalog's `vocabulary`, each domain record's `concerns` and the strength `Required`. Readers of 1.0.0 keep working. A reader must treat a strength it does not know as guidance of unknown strength, not refuse the index.

## Part 3: for the compliance team

### Publishing a mandate as Required (B21, B22, B25)

- Use `Required` only for a stated mandate, such as a house standard saying every live application must sign people in with one identity provider.
- A Required entry is a positive entry. Like Preferred and Permitted, it needs a "Description" and "Agent considerations", and validation fails without them. Agent considerations matter most here, because an agent will act on a mandate without asking.
- Scope it with applicability tags if it applies only to some applications. With no tags it applies everywhere (U22).
- The authoring and import skills propose Required only when you, or a source they cite, state that the choice is mandatory. They quote that statement in the pull request, under "Mandate", for the reviewer.
- The reviewer notice treats a Required entry like any other positive entry: the approver rejects it if it is too thin to act on.

### Making guidance easier to match (B12, B13, B14, B4)

- Each guidance domain can list the `concerns` its entries answer. `identity-and-access` lists `identity` and `access`, and `integration` lists `integration`. When you add a domain, decide its concerns in the same pull request.
- An entry answers every concern of every domain it belongs to. Entries need no new field.
- A domain with no concerns is valid. Its entries then draw a warning from the contract check, and tools match them by summary alone.
- New applicability dimensions, such as `hosting` or `stack`, are added to `catalog/applicability-vocabulary.yml` by pull request, and reach the next snapshot with no other change.

## Part 4: for catalog maintainers

### What changes for you (B7, B8, B9, B11)

Nothing in how you write entries. Every existing entry reaches the snapshot as it is.

On every pull request, `catalog-validation` now also builds the snapshot at your branch's head commit and runs the contract check. Its output starts with the line `contract check: pencils-down@<commit> (catalog-contract-v1)`.

- **Warnings**, such as `concerns: is missing (SHOULD)`, are shown by entry and field but never fail the check.
- **Errors** fail the check and name the entry and field. Valid catalog content should never cause one; if it does, raise an issue.

To see the same result before you push:

```bash
node scripts/catalog.mjs validate --only rules --base origin/main
```

It checks committed content only, so commit first. It needs access to `github.com`. To build and check the snapshot on its own:

```bash
node scripts/catalog.mjs snapshot --revision HEAD --out dist/catalog-snapshot.json
```

```bash
node scripts/catalog.mjs contract-check dist/catalog-snapshot.json
```

### After you merge (B1, B6)

The merge publishes a release carrying both the index and the snapshot. If the contract check fails at publication, nothing is released for that commit and the previous release stays latest. The run's log lists each error by entry id and field.
