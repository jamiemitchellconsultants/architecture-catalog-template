---
date: 2026-12-21
slug: build-60-increment-04-enable-not-restrict
title: "Build #60 increment 04: enable, not restrict"
summary: "Make every `ExtractRecord` problem a warning. Leave an unusable record out of every count instead of failing the check. Allow hand-written records. Compare repository names without case."
kind: product
status: accepted
sequence: 2026-12-21T03:35:43.000Z
evidence: "https://github.com/jamiemitchellconsultants/architecture-catalog-template/pull/76; merge commit 02b596afdc47ca7a240f4ba963f0c9e3474031b7"
---

## Context

After increments 01 to 03 merged, Jamie reviewed the feature's decisions against a principle: the catalog's maintainers are highly skilled, technical and trusted, and the tools should support them, not impose narrow restrictions. A hard block stays only where integrity, consent or security needs one. The design amendment #72 and the plan amendment #74 turned the remaining blocks and fixed values into warnings, defaults and settings, and this increment builds them.

## Decision

Make every `ExtractRecord` problem a warning. Leave an unusable record out of every count instead of failing the check. Allow hand-written records. Compare repository names without case. Make the old-extract age and the listed-id count catalog settings, with 0 meaning off and all. Let a review cover many facts or every awaiting fact, with an optional reason and a default reviewer. Keep every review on a refresh. Let propose leave the record alone. Keep these blocks: import-record refuses an unknown fact id (integrity), superseded citations don't count (integrity), and the count never drives strength or search.

## Consequences

No extract record can now fail a catalog check, so a broken record shows up only as a warning and as a missing count. Maintainers who ignore warnings can therefore miss a record that counts for nothing. Catalogs can tune or switch off the age nudge and the id list. Hand edits are allowed, so the format documented in the record header is now a contract that people write to, not only one the tool writes. Names that differ only in case now count as one repository. A catalog that relied on case-distinct names would see its counts merge.
