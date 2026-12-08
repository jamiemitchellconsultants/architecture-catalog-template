// Loads the SemanticIndex JSON Schema (C8) and validates indexes against it.

import { readFileSync } from "node:fs";
import Ajv2020Module from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";

const Ajv2020 = Ajv2020Module.default ?? Ajv2020Module;
const addFormats = addFormatsModule.default ?? addFormatsModule;

/** URL of schemas/semantic-index.v1.schema.json. */
export const SCHEMA_URL = new URL("../../schemas/semantic-index.v1.schema.json", import.meta.url);

/**
 * @returns {object} The parsed JSON Schema.
 * @throws {Error} When the schema file is missing or not JSON.
 */
export function loadIndexSchema() {
  return JSON.parse(readFileSync(SCHEMA_URL, "utf8"));
}

/**
 * Compiles the schema once.
 * @returns {(index: unknown) => string[]} A function returning one message per schema violation,
 *   each naming the JSON path, or [] when the index matches.
 */
export function indexValidator() {
  // strictRequired is off because sourceCitation's anyOf names properties defined one level up.
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
  addFormats(ajv);
  const validate = ajv.compile(loadIndexSchema());
  return (index) => {
    if (validate(index)) return [];
    return validate.errors.map((error) => {
      const where = error.instancePath || "/";
      const extra = error.params?.missingProperty ? ` (${error.params.missingProperty})` : "";
      return `${where} ${error.message}${extra}`;
    });
  };
}
