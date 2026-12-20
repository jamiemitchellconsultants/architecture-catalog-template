// Subcommand name → loader of its module. Each module exports `summary` (one line for the help
// text) and `run(argv, io)`, which resolves to an exit code. Later tasks show this file again in
// full with one more line, keeping the names in alphabetical order. Loaders import lazily, so a
// subcommand's dependencies load only when it runs.

/** @type {Record<string, () => Promise<{summary: string, run: (argv: string[], io: import("../types.mjs").Io) => Promise<number>}>>} */
export const SUBCOMMANDS = {
  build: () => import("./build.mjs"),
  "check-urls": () => import("./check-urls.mjs"),
  "contract-check": () => import("./contract-check.mjs"),
  "import-cite": () => import("./import-cite.mjs"),
  "import-compare": () => import("./import-compare.mjs"),
  "import-fetch": () => import("./import-fetch.mjs"),
  "import-record": () => import("./import-record.mjs"),
  index: () => import("./index.mjs"),
  "model-fetch": () => import("./model-fetch.mjs"),
  new: () => import("./new.mjs"),
  notice: () => import("./notice.mjs"),
  propose: () => import("./propose.mjs"),
  publish: () => import("./publish.mjs"),
  quality: () => import("./quality.mjs"),
  "required-checks": () => import("./required-checks.mjs"),
  search: () => import("./search.mjs"),
  similar: () => import("./similar.mjs"),
  snapshot: () => import("./snapshot.mjs"),
  validate: () => import("./validate.mjs"),
};
