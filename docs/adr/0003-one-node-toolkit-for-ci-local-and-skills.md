---
status: accepted
date: 2026-12-05
feature: 1
---

# 0003 — One Node.js toolkit for CI, laptops and skills

Feature: docs/features/shared-architecture-catalog/

## Context

The validation check and the local command must report the same results (B27). Both skills must validate before anything is pushed (B31), and every route must share one check (B26). The repository's existing tooling is Node.js scripts (`scripts/*.mjs`) with `node:test`, driving GitHub only through `gh api` because GraphQL is blocked in cloud agent sessions. Developers use Windows and Mac laptops, with Docker.

## Decision

All catalog logic is one Node.js 24 LTS library under `scripts/catalog/`, reached through one command, `node scripts/catalog.mjs <subcommand>` (also `npm run catalog -- <subcommand>`). The pull request check, the publication workflow, a developer at a terminal, a Docker Compose service and both skills call the same subcommands. GitHub is reached only through `gh api` REST calls. Dependencies are kept to a YAML parser, a JSON Schema validator and the embedding runtime, and a root `package.json` with a lockfile pins them.

## Consequences

- A rule exists once. Run locally, validate reports every required catalog job's result under its own heading: the validation rules, the generated-text check, and the secret scan when gitleaks is installed. So the local result is what the pull request will show (B27).
- The same propose subcommand ends every route, including direct authoring from a clone, so the AI-Fingerprint footer and the build step are never left to hand.
- Validation needs neither the model nor the network, so it stays fast (Q1).
- The repository gains its first `package.json` and `npm ci` step, which the existing workflows do not need.
- The Compose service and a local Node.js install must both be kept working. They share the same code, so only the container definition is extra.

## Alternatives considered

- **Python toolkit.** Strong for embeddings, but a second language beside the existing Node.js scripts, and a second test framework.
- **.NET toolkit.** Familiar to many teams, but heavier for a command-line tool, and still a second language here.
- **Separate implementations in the workflow and the skills.** Quickest to start, but local and CI results would drift (B27).
- **Docker only.** Matches the standard local setup, but is slower to start and needs a mounted cache, so it is offered beside Node.js rather than instead of it.
