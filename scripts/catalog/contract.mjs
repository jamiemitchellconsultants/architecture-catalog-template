// The CatalogContract's constants, in one place (C16, C17). A move to a new major version of the
// contract (U21) changes this file and the snapshot builder, and nothing else.

/** The CatalogContract version every CatalogSnapshot meets. */
export const CONTRACT_VERSION = "1.0.0";

/** The public repository that publishes the CatalogContract and its check, as owner/name. */
export const CONTRACT_REPOSITORY = "jamiemitchellconsultants/pencils-down";

/** The contract's major tag; the check runs at the commit it points at (ADR 0009). */
export const CONTRACT_TAG = "catalog-contract-v1";

/** The check's executable, as the contract's package.json names it. */
export const CHECK_BIN = "pencils-down-catalog-check";

/** Every CatalogConcern value, in the contract's order. */
export const CATALOG_CONCERNS = Object.freeze([
  "identity",
  "storage",
  "messaging",
  "scheduling",
  "integration",
  "mobile",
  "access",
  "scaling",
  "availability",
  "backup",
  "security",
  "other",
]);

/** The most entries a CatalogSnapshot may hold. */
export const MAX_ENTRIES = 1000;

/** The largest a CatalogSnapshot file may be, in bytes: 5 MB as the contract's reader counts it. */
export const MAX_BYTES = 5 * 1024 * 1024;
