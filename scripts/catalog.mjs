#!/usr/bin/env node
// The catalog toolkit's one command (ADR 0003). Run "node scripts/catalog.mjs help" for the list
// of subcommands.

import { main } from "./catalog/cli.mjs";

process.exitCode = await main(process.argv.slice(2));
