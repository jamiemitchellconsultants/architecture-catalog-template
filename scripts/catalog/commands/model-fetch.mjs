// model-fetch: downloads the pinned search model and checks every file's SHA-256 (C6, C14). The
// publish-index workflow runs it to fill its model cache and to add the model files to the
// release. Maintainers run it with --pin once, to pin a model revision.

import { writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { EXIT, parseOptions } from "../cli.mjs";
import { ChecksumError, exportModelFiles, fetchModelFiles, PIN_FILE, pinModel, readPin } from "../embedders/model-files.mjs";

/** One line for the help text. */
export const summary = "Download the pinned search model and check its files, or pin its current revision.";

/**
 * Downloads and checks the model files, optionally pinning first and exporting after.
 * @param {string[]} argv  Options: --dir <folder> (default .cache/model), the model folder;
 *   --pin, which records the model's current revision and hashes in the pin file;
 *   --export <folder>, which copies the files there as model__ release assets.
 * @param {import("../types.mjs").Io} io
 * @param {{fetch?: typeof fetch, pinFile?: string}} [deps]  Replaced in tests; the defaults are
 *   the global fetch and PIN_FILE.
 * @returns {Promise<number>} EXIT.OK when every file is in place and matches its pin;
 *   EXIT.FAILED when a download does not match.
 */
export async function run(argv, io, { fetch: fetchFn = globalThis.fetch, pinFile = PIN_FILE } = {}) {
  const { values } = parseOptions(argv, {
    dir: { type: "string", default: ".cache/model" },
    pin: { type: "boolean", default: false },
    export: { type: "string" },
  });
  const dir = resolve(io.cwd, values.dir);
  let pin = readPin(pinFile);
  try {
    if (values.pin) {
      pin = await pinModel({ pin, dir, fetch: fetchFn });
      writeFileSync(pinFile, `${JSON.stringify(pin, null, 2)}\n`);
      io.stdout(`Pinned ${pin.model} at ${pin.revision} in ${relative(io.cwd, pinFile)}. Commit that file.\n`);
    }
    const { downloaded } = await fetchModelFiles({ pin, dir, fetch: fetchFn });
    const count = Object.keys(pin.files).length;
    io.stdout(`Model ${pin.model} at ${pin.revision.slice(0, 7)}: ${count} files match their pins in ${values.dir} (${downloaded.length} downloaded).\n`);
    if (values.export !== undefined) {
      const names = exportModelFiles({ pin, dir, outDir: resolve(io.cwd, values.export) });
      io.stdout(`Exported ${names.length} model files to ${values.export}: ${names.join(", ")}\n`);
    }
    return EXIT.OK;
  } catch (error) {
    if (!(error instanceof ChecksumError)) throw error;
    io.stderr(`${error.message}\n`);
    return EXIT.FAILED;
  }
}
