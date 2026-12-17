---
repository: "https://github.com/example-org/fare-engine"
web: "https://github.com/example-org/fare-engine"
commit: "07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1"
topic: "storage"
page: 1
---

# Storage, page 1

> This page is evidence of practice, not a recommendation. It says what the repository contained or declared at the commit above. That something is there does not show that it is in use, and nothing here says what anyone should use.

## F1

Fares are stored in a PostgreSQL 16 database declared in infra/database.tf.

- Evidence: declared-configuration
- Source: `infra/database.tf@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 1-18 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/infra/database.tf#L1-L18)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system

## F2

Fare rules are cached in Redis.

- Evidence: declared-configuration
- Source: `compose.yaml@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 10-14 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/compose.yaml#L10-L14)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system
- Superseded: corrected, replaced by F3: The cache was replaced by an in-process cache.

## F3

Fare rules are cached in process memory for five minutes.

- Evidence: code
- Source: `src/FareRules/Cache.cs@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 3-40 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/src/FareRules/Cache.cs#L3-L40)
- Source: `src/FareRules/CacheOptions.cs@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 1-12 (code, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/src/FareRules/CacheOptions.cs#L1-L12)
- References: not searched
- Confirmation: confirmed by someone who knows the system; record: https://github.com/example-org/fare-engine-knowledge/pull/7

## F4

Nightly fare snapshots are written to an S3 bucket.

- Evidence: declared-configuration
- Source: `infra/snapshots.tf@07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1` lines 5-22 (declared-configuration, last changed 2026-11-30) [open](https://github.com/example-org/fare-engine/blob/07e5c3a18f6d4b2907e5c3a18f6d4b2907e5c3a1/infra/snapshots.tf#L5-L22)
- References: not searched
- Confirmation: read from the source; not confirmed by anyone who knows the system
- Superseded: path-left: infra/snapshots.tf was removed.
