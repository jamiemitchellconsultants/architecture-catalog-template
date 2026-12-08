---
feature: 1
slug: shared-architecture-catalog
phase: po
---

# Shared architecture catalog vision

## Problem

The compliance team needs a maintained list of preferred architecture patterns, technology choices, SaaS applications, and technical tooling. Application developers need to find pre-approved choices early and understand where that approval applies, so they can make routine decisions with less compliance effort. The developers who maintain the catalog need to add a pattern or technology without first mastering an entry format: they know what they want to describe, but turning a broad description into a well-structured entry takes effort. A shared catalog gives teams a common starting point for decisions and helps limit the range of technologies they need to support. The estate the catalog serves is cloud-first on AWS.

## Users

- The compliance team, the catalog's sponsors, who need current guidance on preferred patterns, applications, and tooling.
- Catalog maintainers, the developers who maintain this repository and add patterns and technologies in collaboration with the compliance team.
- Application developers, who use the guidance to make choices, through whichever tools they use to reach the catalog.

The catalog does not depend on any particular consumer. Pencils Down is one consumer, and its work is planned separately.

## Outcomes and measures

Each outcome is judged subjectively by the cohort of users of the initial release. Feedback will be gathered through an external mechanism.

- Reduce the compliance burden on application developers making routine architecture and technology decisions. Measure: the initial release cohort's judgement.
- Reduce the support footprint by making preferred choices easy to find and reuse. Measure: the initial release cohort's judgement.
- Improve reliability through greater reuse of established patterns and preferred technology choices. Measure: the initial release cohort's judgement.
- Make it quicker for catalog maintainers to turn a broad description of a pattern or technology into a consistent, well-structured entry that relates to patterns and technologies in common use. Measure: the initial release cohort's judgement.

An outcome for the compliance team is not yet defined, and may not be until the initial release.

## Scope

- Maintain a shared catalog of `ArchitecturePattern` and `TechnologyChoice` entries that people can read and review as ordinary documents. Cover preferred SaaS applications and technical tooling as technology choices. Each entry tells an application developer enough to judge whether and where its guidance applies.
- Make read access widely available. Every addition and change goes through pull-request review before publication.
- Keep contribution workflows simple, through three routes that share the same review:
  - Direct authoring by a catalog maintainer.
  - Maintainer-guided import from selected Confluence pages. An import can be repeated on demand, though most pages will be imported once. Imported drafts cite their source pages.
  - An authoring skill that lets a catalog maintainer submit a broad description of a pattern or technology in their own words. The skill structures it into a draft entry, drawing on well-known patterns and technologies in common use to fill out and relate the entry, cites the external references it drew on, and saves the draft for pull-request review.
- Grow the catalog incrementally. Make approved entries searchable by meaning, in the application developer's own words, including when they don't know the exact name of a pattern or technology, and make clear which catalog revision the search reflects.
- Keep the catalog independent of its consumers.

## Out of scope

- Integration with any consumer, including the Pencils Down catalog query integration and architecture diagram generation, which are planned separately.
- Building the external feedback mechanism.
- Assigning the people who can approve pull requests. An external process does this.
- Retiring entries, or superseding one entry with another, in the initial deployment. Changes to an existing entry remain in scope.
- Access control beyond broad read access and review of every change.
- Keeping imported entries continuously in step with their Confluence pages.

## Research

- Backstage documents a workflow in which a guided form creates a pull request against catalog files in Git. GitHub also supports proposing a file edit from its browser editor. These examples show how guided and direct edits can use the same review process. [Backstage catalog guidance](https://backstage.io/docs/features/software-catalog/creating-the-catalog-graph/) · [GitHub file editing documentation](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files)
- Confluence Cloud's page listing includes a page ID, a browser link, and version metadata. The link lets a reviewer open the source, and the version can identify the revision the draft drew from. [Confluence Cloud page API](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-get)
- Elastic's documentation describes semantic search that matches text by meaning. Applied to the catalog, that would let developers describe what they need before they know the catalog's terminology. [Elastic semantic search documentation](https://www.elastic.co/docs/solutions/search/semantic-search)
- Published pattern catalogs share a recognisable shape. The Azure Architecture Center describes each pattern by the problem it addresses, the considerations for applying it, and when to use it. AWS Prescriptive Guidance gives each cloud design pattern an intent, motivation, applicability, and implementation. microservices.io uses context, problem, forces, resulting context, and related patterns, where related patterns name what motivates a pattern, its alternatives, and patterns that solve the problems it introduces. A maintainer's broad description could be structured into this familiar shape. [Azure cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/) · [AWS cloud design patterns](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/introduction) · [microservices.io Microservice Architecture pattern](https://microservices.io/patterns/microservices.html) · [Why a pattern language for microservices?](https://www.oreilly.com/content/why-a-pattern-language-for-microservices/)
- Widely used classifications already express how strongly a technology is recommended. The Thoughtworks Technology Radar places technologies in Adopt, Trial, Assess, or Hold rings across four quadrants. The CNCF marks its projects as Sandbox, Incubating, or Graduated as a signal of which organisations should adopt them. These offer common reference points for the catalog's strength of guidance. [Thoughtworks Radar FAQ](https://www.thoughtworks.com/radar/faq) · [CNCF project lifecycle](https://contribute.cncf.io/projects/lifecycle/)
- The AWS Well-Architected Framework assesses workloads against six pillars: operational excellence, security, reliability, performance efficiency, cost optimisation, and sustainability, and notes that patterns trade these against each other. It is a common vocabulary for the trade-offs an entry describes, and fits a cloud-first AWS estate. [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/userguide/waf.html)

## In the PO's own words

This section records the Product Owner's contributions. The sections above set out the vision.

> From the point of view of the compliance team, they want a maintained list of preferred architecture patterns and technology use choices, preferred SaaS applications, preferred technical tooling.
>
> From the point of view of a developer, they want a pre-approved list to use that will reduce compliance burden.
>
> The outcome is that the support footprint is reduced and reliability improved.

> The Pencils Down workflow will be an initial consumer.
>
> The library grows incrementally over time.
>
> Read access should be widely available.
>
> Write access via PR.
>
> A semantic index should support vague querying.

> Sources can be directly authored as well as via import. Low friction and simplified workflows are paramount.

> There is no objective measure of success at the moment. There will be an external mechanism to gather feedback.

> Ideally there would be a skill to help a maintainer add an architecture pattern or technology so that a wide description can be submitted and that description be structured with support from well-known patterns and technologies in common usage.

> The compliance team are closer to the project sponsors. Developers maintain this repo, adding patterns in collaboration with compliance. Application developers (users of Pencils Down) make use of this repo.

> Each outcome will be judged subjectively by the initial release users cohort.

> Assignment of people with authority to approve PRs will be done by an external process.

> Confirmed: the estate is cloud-first on AWS.

> An outcome for the compliance team is undefined and may not be defined until the initial release.

> Confluence import is repeatable and on demand, but primarily one-off. There is no explicit retiring of entries in this initial deployment. There is no other access control. Include citation.

> There is work planned for Pencils Down. This repo must not care about its consumer.
