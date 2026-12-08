---
status: accepted
date: 2026-12-05
feature: 1
---

# 0001 — GitHub-hosted catalog with no runtime of its own

Feature: docs/features/shared-architecture-catalog/

## Context

The repository has no `docs/architecture-baseline.md`. The team's standing practice is the closest thing to one: production is AWS, cloud-first rather than simple hosting; infrastructure is Terraform; live apps sign in through the corporate Entra ID, and local builds use Keycloak. This decision departs from "production is AWS" and from the identity provider line, for the initial release.

The catalog must be readable by anyone with read access to its repository, and by the agentic tools they direct using their GitHub identity (B11). It must publish a static, revision-linked index after each merge (B12, B13, B19) and offer a reference search (B14 to B18). Who is given access to the repository is decided outside it (U22). The vision's "read access widely available" is a steer not to build layers of access control. The catalog has no service that has to answer requests: its content is documents, and its index is a static file.

## Decision

The catalog runs entirely on GitHub and on laptops, wherever its repository sits. The catalog is its repository, its checks and index publication are GitHub Actions workflows, and the `SemanticIndex` is a release of this repository. Search runs on the developer's laptop. Nothing is deployed to AWS, so there is no Terraform, and there is no application sign-in: read and write access is GitHub access to the catalog's repository.

## Consequences

- No servers to run, patch, secure or pay for, and no identity integration to build. Readers already have the access they need.
- Read access is exactly repository access (B11). Whoever is given access to the repository, wherever it sits, can read the catalog, and nothing in the catalog has to change when that changes.
- Availability is GitHub's. If GitHub is down, search reports that it cannot fetch the index (B16).
- A later increment that adds cloud embedding (ADR 0005) brings the first AWS resource, and with it Terraform and an OIDC role for the publication workflow.

## Alternatives considered

- **Host the index in S3 behind CloudFront with Entra ID sign-in.** Matches cloud-first practice, but adds infrastructure, an identity integration and a second access list that has to be kept in step with the repository, for a static file the repository can already serve to the same readers.
- **Run a search API on AWS (Lambda or Fargate).** Would give consumers an endpoint, but makes the catalog a running service, ties consumers to it, and conflicts with a static, consumer-independent index (B19).
- **GitHub Pages.** It adds nothing a release does not already give the same readers, and for a private repository it depends on the account's plan.
