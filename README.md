# Architecture Catalog Template

A GitHub template for a shared catalog of architecture patterns and technology choices for
application teams. A catalog gives teams a place to explain where a pattern fits, what trade-offs
it carries, and which technologies are preferred, supported, or required by an existing policy.

This repository holds the catalog toolkit: AI-assisted authoring, validation, a static semantic
index and contract snapshot published after every merge, and developer-guided intake from
Confluence using confluence-ontology-import. Proposed entries go through pull-request review, with
references to the source material where applicable. Its own `catalog/` holds a synthetic sample
catalog for an invented organisation, so its releases are a working public example.

All toolkit work (features, fixes, ADRs and releases) happens here. It was created on 2026-12-08
from architecture-catalog, whose toolkit is frozen at that point and which now changes content
only.

This repository uses Pencils Down. See [AGENTS.md](AGENTS.md) for the feature lifecycle and
[the ontology](docs/ontology.md) for catalog terminology.
