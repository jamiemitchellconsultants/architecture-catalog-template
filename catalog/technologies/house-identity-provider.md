---
id: house-identity-provider
kind: TechnologyChoice
title: House identity provider
strength: Required
domains:
  - identity-and-access
category: SaasApplication
owner: Sample identity team (invented)
applicability:
  - dimension: workload-type
    value: online
  - dimension: hosting
    value: public-cloud
  - dimension: hosting
    value: on-premises
sources:
  - title: OpenID Connect Core 1.0, OpenID Foundation
    url: https://openid.net/specs/openid-connect-core-1_0.html
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Identity and access: Sample identity team (invented), through sample-identity channel (invented)

<!-- catalog:generated:who-to-ask:end -->

## Description

The house identity provider signs people in to every online application through single sign-on, so that joiners, movers and leavers are handled in one place. It is a house mandate: every online application must use it.

## Agent considerations

- Sign people in through the house identity provider with OpenID Connect, never with accounts held by the application itself.
- Request only the scopes the application needs, and read group membership from the token's claims.
- Register each application with the identity provider through infrastructure code, not by hand.

## Alternative to

- [Local user accounts](local-user-accounts.md)
