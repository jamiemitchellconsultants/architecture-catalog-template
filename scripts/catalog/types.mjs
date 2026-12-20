// Shared JSDoc type definitions for the catalog toolkit. This module exports nothing at run time;
// other modules refer to these types as import("./types.mjs").<Name>.

/**
 * One problem found while reading or validating the catalog. Every finding names the file, the
 * item and what is expected.
 * @typedef {object} Finding
 * @property {"error"|"warning"} severity  Errors fail the check; warnings are reported and pass.
 * @property {string} rule     Id of the rule that raised it, for example "required-content".
 * @property {string} file     Repository-relative path of the file concerned.
 * @property {string} item     The field, section or value concerned, for example "strength".
 * @property {string} message  What is wrong and what is expected.
 */

/**
 * One level-2 section of a Markdown document.
 * @typedef {object} Section
 * @property {string} heading  Heading text without the leading "## ".
 * @property {string} text     Section content, trimmed, without the heading line.
 * @property {string[]} items  Top-level bullet items, trimmed, without the "- " or "* " marker.
 */

/**
 * One parsed Markdown document.
 * @typedef {object} ParsedDocument
 * @property {Record<string, any>} frontmatter  Parsed YAML frontmatter; {} when there is none.
 * @property {string} body        Everything after the closing frontmatter line.
 * @property {Section[]} sections Level-2 sections in file order.
 * @property {string|null} error  Why the document could not be parsed, or null.
 */

/**
 * One catalog entry file.
 * @typedef {object} EntryFile
 * @property {string} path  Repository-relative path.
 * @property {string} id    Derived from the file name.
 * @property {"ArchitecturePattern"|"TechnologyChoice"} kind  Derived from the folder.
 * @property {ParsedDocument} doc
 * @property {{includedChoices: string[], relatedPatterns: string[], alternativeTo: string[]}} links
 */

/**
 * One guidance domain file.
 * @typedef {object} DomainFile
 * @property {string} path
 * @property {string} id
 * @property {ParsedDocument} doc
 */

/**
 * One ExtractRecord file under catalog/evidence/ (ADR 0015).
 * @typedef {object} RecordFile
 * @property {string} path  Repository-relative path, catalog/evidence/<key>.yml.
 * @property {string} key   The file name without .yml.
 * @property {Record<string, any>|null} data  The parsed mapping, or null when it is not valid YAML
 *   or not a mapping.
 * @property {string} [problem]  Why data is null; the record shape rule reports it as a warning
 *   (B11), never as a file error.
 */

/**
 * The whole catalog at one point: a working tree or a Git revision.
 * @typedef {object} Catalog
 * @property {EntryFile[]} entries   Every entry, sorted by path.
 * @property {DomainFile[]} domains  Every domain, sorted by path.
 * @property {RecordFile[]} extractRecords  Every ExtractRecord file, sorted by path (ADR 0015).
 * @property {{dimensions: Record<string, {description?: string, values: string[]}>}|null} vocabulary
 * @property {{name?: string, contactRoute?: string, import?: {unreadableMarkers?: string[]}, evidence?: {oldAfterDays?: number, listedFactIds?: number}}} settings
 *   catalog/catalog.yml; import.unreadableMarkers (B58) and the evidence section (B22) are optional.
 * @property {Record<string, any>|null} search
 * @property {string[]} files        Every path under catalog/, sorted.
 * @property {Finding[]} problems    Files that could not be read or are out of place.
 */

/**
 * One changed path between base and head.
 * @typedef {object} Change
 * @property {"A"|"M"|"D"|"R"} status
 * @property {string} path            The path at head (for D, the deleted path).
 * @property {string|null} oldPath    For R, the path at base; otherwise null.
 */

/**
 * Everything a validation rule needs.
 * @typedef {object} RuleContext
 * @property {Catalog} head
 * @property {Catalog|null} base
 * @property {Change[]} changes
 * @property {Date} now
 * @property {boolean} [initialising]  True when the change initialises a copy of the template: the
 *   base still holds the template marker and the head does not.
 */

/**
 * The io every subcommand receives.
 * @typedef {object} Io
 * @property {(text: string) => void} stdout
 * @property {(text: string) => void} stderr
 * @property {string} cwd
 * @property {Record<string, string|undefined>} env
 * @property {ReturnType<typeof import("./github.mjs").makeGitHub>} github
 * @property {ContractProcess} contract  How the CatalogContract's check is reached (C17).
 */

/**
 * How the toolkit reaches the CatalogContract's check: the two outside processes C17 runs.
 * @typedef {object} ContractProcess
 * @property {(url: string, refs: string[]) => string} lsRemote  Runs `git ls-remote <url> <refs…>`
 *   from outside any clone and returns its standard output. Throws an Error naming git's message
 *   when git fails.
 * @property {(args: string[], options: {timeoutMs: number}) => {status: number|null, stdout: string, stderr: string, timedOut: boolean}} npx
 *   Runs npx with the arguments and returns how it ended.
 */

export {};
