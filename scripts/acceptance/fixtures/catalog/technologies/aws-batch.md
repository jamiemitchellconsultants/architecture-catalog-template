---
id: aws-batch
kind: TechnologyChoice
title: AWS Batch
strength: Preferred
domains:
  - integration
category: PlatformService
owner: Platform engineering
applicability:
  - dimension: workload-type
    value: batch
---

<!-- catalog:generated:who-to-ask:start -->
<!-- catalog:generated:who-to-ask:end -->

## Description

AWS Batch runs containerised batch jobs on managed compute, queuing and scaling them, so that teams do not run their own schedulers or servers for nightly and bulk processing.

## Agent considerations

- Package each job as a container image with its own job definition, and keep job definitions in Terraform.
- Set a retry strategy and a timeout on every job definition.
- Send job logs to CloudWatch Logs and alarm on failed jobs.

## When to use

- Scheduled or bulk processing that can run without a person waiting for it.

## When not to use

- Requests that a person or another service is waiting on.
