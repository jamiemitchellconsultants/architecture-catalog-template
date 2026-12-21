---
date: 2026-12-21
slug: build-60-increment-05-the-skill-and-the-sample
title: "Build #60 increment 05: the skill and the sample"
summary: "Teach the catalog-import skill the import-record flow, with the relaxed review options, and keep it from recording a review unless the maintainer asks, because a review records the maintainer's judgement."
kind: product
status: accepted
sequence: 2026-12-21T03:51:36.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/78; merge commit aa7f88c9a5daea9b25575615329022aaf1562b8c"
---

## Context

Increments 01 to 04 gave the catalog `ExtractRecord` files, the review nudge, the source repository rollup, and the relaxations Jamie asked for. Maintainers work through the catalog-import skill, which did not yet mention any of it. The template's sample catalog had no record, so nobody trying the template out could see the nudge.

## Decision

Teach the catalog-import skill the import-record flow, with the relaxed review options, and keep it from recording a review unless the maintainer asks, because a review records the maintainer's judgement. Give the `SampleCatalog` one extract record, written through `npm run seed` rather than by hand. It shows a fact awaiting review, a cited fact and a review. init-catalog removes it with the rest of the sample.

## Consequences

Agents using the skill now keep extract records up to date when they propose entries, and offer reviews without making them. The template's own pull requests show the evidence nudge, and the reviewer notice counts the sample's fact awaiting review. A copy initialised from the template starts with no evidence folder, as before. Changing the sample record now means changing the fixture and reseeding.
