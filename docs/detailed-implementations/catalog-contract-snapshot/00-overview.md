# 00 — Catalog contract snapshot: detailed implementation overview

[Superpowers plan](../../superpowers/plans/catalog-contract-snapshot/plan.md) · [Ontology](../../ontology.md) ·
[Behaviours](../../features/catalog-contract-snapshot/02-behaviours.md) ·
[Architecture](../../features/catalog-contract-snapshot/03-architecture.md)

This is the detailed expansion of the superpowers plan for feature
[#54](https://github.com/jamiemitchellconsultants/architecture-catalog/issues/54). It is written for a
small local model (opencode + superpowers + qwen3.6 27b q6) to execute task by task, without
re-deriving any design decision. Read this file in full before starting any increment. Then read
the increment file you are executing in full. Do not read ahead.

## How to execute

- Work on the branch `feature/catalog-contract-snapshot/dev-build`. Create it from `main` the first
  time: `git switch -c feature/catalog-contract-snapshot/dev-build origin/main`. After an
  increment's pull request has merged, start the next increment from a fresh `origin/main`.
- Execute **one increment per session**. Run its tasks in order, one at a time. Each task is
  test-first: write the failing test, run it and see it fail, write the code, run it and see it pass.
- Every task ends with its own commit and push, using the literal commands in its last step.
- Before each commit, run `npm test` and `node scripts/check-ontology-terms.mjs` (each task's
  second-last step shows them). Both must pass. `npm test` never touches the network: the one test
  that does (Task 13) is skipped unless `CATALOG_CONTRACT_NETWORK=1`.
- Before opening an increment's pull request, run `npm run acceptance` as well. It must pass; the
  tests that need the search model are skipped without it. Several tasks change acceptance tests
  that quote text this feature changes.
- When an increment's last task is pushed and CI is green, post the handoff the increment file
  names, then **stop** (pencils down). The next session starts at the next increment.
- If a step cannot be done as written, stop and raise it. Do not invent a different design.
- Where a task says **Edit**, replace exactly the text shown under "Replace" with the text under
  "With". The text to replace occurs once in the file. Where a task says **File:**, write the whole
  file with exactly that content, replacing it if it exists.

## Increments

| File | Increment | Behaviour ids | Quality attributes to respect | Tasks |
| --- | --- | --- | --- | --- |
| [01](01-walking-skeleton.md) | Walking skeleton: the snapshot on every release | B1, B2, B4, B5, B6, B11, B15, B16 | Q1, Q2, Q3, Q4, Q5, Q6 | 1–10 |
| [02](02-pull-request-check.md) | The contract check on every pull request | B3, B7, B8 | Q1, Q2 | 11–13 |
| [03](03-domain-concerns.md) | Concerns from guidance domains | B12, B13, B14 | Q1, Q4 | 14–16 |
| [04](04-rest-of-each-entry.md) | The rest of each entry | B18, B19, B20 | Q1, Q4 | 17–18 |
| [05](05-required-strength.md) | The Required strength | B17, B21, B22, B23, B24 | Q5 | 19–22 |
| [06](06-local-parity-docs-skills.md) | Local parity, the format document and the skills (P2) | B9, B10, B25 | Q2 | 23–26 |

Every behaviour id appears in exactly one row. The superpowers plan explains the order, and why
the `snapshot` and `contract-check` subcommands land in increment 1 although B9 is in increment 6.

No increment needs the repository owner to do anything by hand. The required check names do not
change, so `required-checks --apply` is not run again.

## Shared contract

Every increment builds on these names and shapes. Later increments add to them and never rename
them. Code is JavaScript (ES modules, Node.js 24) with JSDoc, the format AGENTS.md sets for this
language.

### Files added by this feature

```
scripts/catalog/order.mjs              C18: compareOrdinal, byKey
scripts/catalog/contract.mjs           contract constants
scripts/catalog/snapshot.mjs           C16: buildSnapshot, renderSnapshot, SnapshotLimitError
scripts/catalog/contract-check.mjs     C17: resolveCheckCommit, parseCheckOutput, runContractCheck,
                                       defaultContractProcess
scripts/catalog/commands/snapshot.mjs        subcommand "snapshot"
scripts/catalog/commands/contract-check.mjs  subcommand "contract-check"
scripts/catalog/order.test.mjs
scripts/catalog/contract.test.mjs
scripts/catalog/snapshot.test.mjs
scripts/catalog/contract-check.test.mjs
scripts/catalog/contract-check.network.test.mjs   opt in: CATALOG_CONTRACT_NETWORK=1
scripts/catalog/commands/snapshot.test.mjs
scripts/catalog/commands/contract-check.test.mjs
scripts/catalog/snapshot-publication.test.mjs
```

### Contract constants (`scripts/catalog/contract.mjs`, Task 2)

```js
/** The CatalogContract version every CatalogSnapshot meets. */
export const CONTRACT_VERSION = "1.0.0";
/** The public repository that publishes the CatalogContract and its check, as owner/name. */
export const CONTRACT_REPOSITORY = "jamiemitchellconsultants/pencils-down";
/** The contract's major tag; the check runs at the commit it points at (ADR 0009). */
export const CONTRACT_TAG = "catalog-contract-v1";
/** The check's executable, as the contract's package.json names it. */
export const CHECK_BIN = "pencils-down-catalog-check";
/** Every CatalogConcern value, in the contract's order. */
export const CATALOG_CONCERNS = Object.freeze(["identity", "storage", "messaging", "scheduling", "integration", "mobile", "access", "scaling", "availability", "backup", "security", "other"]);
/** The most entries a CatalogSnapshot may hold. */
export const MAX_ENTRIES = 1000;
/** The largest a CatalogSnapshot file may be, in bytes: 5 MB as the contract's reader counts it. */
export const MAX_BYTES = 5 * 1024 * 1024;
```

### The `SemanticIndex` at format 1.1.0 (Task 3)

Everything in format 1.0.0 is unchanged. Two optional fields are added, and always written:

```json
{
  "formatVersion": "1.1.0",
  "catalog": {
    "name": "Architecture catalog",
    "contactRoute": "Raise an issue in the architecture-catalog repository",
    "vocabulary": {
      "workload-type": { "description": "The kind of workload the guidance applies to.", "values": ["online", "batch"] }
    }
  },
  "records": [
    { "type": "domain", "id": "identity-and-access", "concerns": ["identity", "access"], "...": "1.0.0 fields" }
  ]
}
```

- `catalog.vocabulary` holds every dimension of `catalog/applicability-vocabulary.yml`, in file
  order, each with `values` in file order and `description` when the file gives one. `{}` when the
  file has no dimensions or is missing.
- Each domain record's `concerns` is the domain's `concerns` list, `[]` when it has none.
- The strength list in the schema is `Required`, `Preferred`, `Permitted`, `Discouraged`,
  `Prohibited`.

### The `CatalogSnapshot` (Tasks 4, 15, 17, 18)

Fields are written in exactly this order. A field marked "omitted when" is left out, never written
empty or null.

```json
{
  "contractVersion": "1.0.0",
  "name": "<index catalog.name>",
  "revision": "<index catalogRevision, 40 hex>",
  "contact": "<index catalog.contactRoute; omitted when empty>",
  "vocabulary": { "<dimension>": ["<value>", "..."] },
  "entries": [
    {
      "id": "<record id>",
      "title": "<record title>",
      "summary": "<record summary>",
      "kind": "pattern | technology",
      "strength": "required | preferred | permitted | discouraged | prohibited",
      "link": "<record link>",
      "applicability": ["<dimension>:<value>", "..."],
      "concerns": ["<CatalogConcern>", "..."],
      "alternatives": ["<entry id>", "..."],
      "domain": { "name": "<first domain's name>", "authority": "<omitted when none>", "contact": "<its contact route, else the catalog's; omitted when both are empty>" },
      "agentConsiderations": ["<text>", "..."],
      "sources": [{ "...": "the record's citation, unchanged" }]
    }
  ]
}
```

- `entries` holds one item per entry record, sorted by id with `compareOrdinal`; never a domain.
- `concerns` (Task 15), `alternatives`, `agentConsiderations` and `sources` (Task 18) are omitted
  when empty. `domain` (Task 17) is omitted only when the entry has no domain.
- Never written: `status`, `sunset`, `generatedAt`, vectors, `includedChoices`, `relatedPatterns`,
  `alternativeTo`, `includedBy`, `path`, `owner`, `category`.
- The file is `JSON.stringify(snapshot, null, 2) + "\n"`, UTF-8.

### The contract check process seam (Task 6)

The io every subcommand receives gains `contract`. `defaultIo()` sets it to
`defaultContractProcess()`; `captureIo()` sets it to `fakeContract()` unless a test passes its own.

```js
/**
 * How the toolkit reaches the CatalogContract's check: the two outside processes C17 runs.
 * @typedef {object} ContractProcess
 * @property {(url: string, refs: string[]) => string} lsRemote  Runs `git ls-remote <url> <refs…>`
 *   from outside any clone and returns its standard output.
 * @property {(args: string[], options: {timeoutMs: number}) => {status: number|null, stdout: string, stderr: string, timedOut: boolean}} npx
 *   Runs npx with the arguments and returns how it ended.
 */
```

### Subcommands and options added or changed

| Command | Added by | What it does |
| --- | --- | --- |
| `snapshot --index <file> \| --revision <ref> [--repository owner/name] [--out <file>]` | Task 5 | Writes `dist/catalog-snapshot.json` by default. Prints `Wrote <out>: <n> entries at revision <sha>, sha256 <64 hex>.` |
| `contract-check <file> [--format text\|github]` | Task 7 | First line `contract check: pencils-down@<commit> (catalog-contract-v1)`. Exit 0 pass, 2 fail. Appends `commit=<sha>` to `$GITHUB_OUTPUT` when set. |
| `publish create --revision <sha> --dir <folder> --contract-commit <sha>` | Task 8 | As today, plus the revision agreement, the latest-release refusal, deletion on failure and the check commit in the description. |
| `publish discard --revision <sha>` | Task 9 | Deletes the revision's release and tag unless it is the latest. |
| `publish promote --revision <sha>` | Task 9 | As today, plus refusing a release without both files. |
| `validate … [--revision <ref>] [--repository owner/name] [--without-contract-check]` | Task 11 | The rules check also runs the contract check, after the rules pass. |
| `propose … [--mandate-file <file>]` | Task 25 | The pull request description quotes the statement of a mandate under "## Mandate". |

### Release assets

A release `index-<first 7 characters>` carries, as today, `semantic-index.json`,
`semantic-index-format.md`, `semantic-index.v1.schema.json`, `quality-report.md` and the
`model__*` files, and now `catalog-snapshot.json`. Its description is:

```
Catalog revision: <sha>

The SemanticIndex and CatalogSnapshot of the architecture catalog at this revision, built by the publish-index workflow.

Contract check: pencils-down@<check commit> (catalog-contract-v1)
```
