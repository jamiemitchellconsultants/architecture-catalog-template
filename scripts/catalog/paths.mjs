// Where catalog content lives (ADR 0002): the folder gives an entry's kind and the file name its id.

/** The folder that holds all catalog content. */
export const CATALOG_DIR = "catalog";

/** Folder of each kind of entry, keyed by kind. */
export const KIND_FOLDERS = Object.freeze({
  ArchitecturePattern: "patterns",
  TechnologyChoice: "technologies",
});

/** An id: lowercase letters, digits and hyphens, starting with a letter. */
export const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

/** The catalog's fixed files. */
export const FILES = Object.freeze({
  settings: "catalog/catalog.yml",
  vocabulary: "catalog/applicability-vocabulary.yml",
  search: "catalog/search.yml",
  referenceQueries: "catalog/reference-queries.yml",
  directory: "catalog/domains/README.md",
});

/**
 * Says what a path under catalog/ is.
 * @param {string} path  Repository-relative path with forward slashes.
 * @returns {{type: "entry", kind: string, id: string}|{type: "domain", id: string}|{type: "known"}|{type: "template"}|{type: "unknown"}}
 *   "known" is a fixed file or catalog/README.md; "unknown" is anything the catalog does not read.
 */
export function classifyPath(path) {
  if (Object.values(FILES).includes(path) || path === `${CATALOG_DIR}/README.md`) return { type: "known" };
  const parts = path.split("/");
  if (parts[0] !== CATALOG_DIR || parts.length !== 3) return { type: "unknown" };
  if (parts[1] === "templates") return { type: "template" };
  if (!parts[2].endsWith(".md")) return { type: "unknown" };
  const id = parts[2].slice(0, -".md".length);
  if (parts[1] === "domains") return { type: "domain", id };
  for (const [kind, folder] of Object.entries(KIND_FOLDERS)) {
    if (parts[1] === folder) return { type: "entry", kind, id };
  }
  return { type: "unknown" };
}

/**
 * @param {string} kind  "ArchitecturePattern" or "TechnologyChoice".
 * @param {string} id
 * @returns {string} The entry's path, catalog/<folder>/<id>.md.
 */
export function entryPath(kind, id) {
  return `${CATALOG_DIR}/${KIND_FOLDERS[kind]}/${id}.md`;
}

/**
 * @param {string} id
 * @returns {string} The domain's path, catalog/domains/<id>.md.
 */
export function domainPath(id) {
  return `${CATALOG_DIR}/domains/${id}.md`;
}
