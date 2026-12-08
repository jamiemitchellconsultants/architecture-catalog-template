---
id: local-user-accounts
kind: TechnologyChoice
title: Local user accounts
strength: Prohibited
domains:
  - identity-and-access
category: SoftwareComponent
---

<!-- catalog:generated:who-to-ask:start -->

**Who to ask**

- Identity and access: Sample identity team (invented), through sample-identity channel (invented)

<!-- catalog:generated:who-to-ask:end -->

## Agent considerations

- Never add a users table, password hashing or a sign-up form to an application; sign people in through the house identity provider instead.
- When existing code holds its own accounts, propose moving sign-in to the house identity provider rather than extending it.

## Reason

User names and passwords held by an application itself are not removed when a person leaves, and are outside the house identity provider's sign-in controls.
