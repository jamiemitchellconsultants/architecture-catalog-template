---
id: house-identity-provider
kind: TechnologyChoice
title: House identity provider
strength: Required
domains:
  - identity-and-access
  - integration
category: SaasApplication
owner: Identity engineering
applicability:
  - dimension: workload-type
    value: online
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

The house identity provider signs people in to every live online application through single sign-on, so that joiners, movers and leavers are handled in one place.

## Agent considerations

- Sign people in through the house identity provider with OpenID Connect, never with accounts held by the application itself.
- Request only the scopes the application needs, and read group membership from the token's claims.
- Register each application in the identity provider through Terraform, not by hand.

## Alternative to

- [Local user accounts](local-user-accounts.md)
