---
name: de-job-orchestration
description: Defines the Databricks job or pipeline that runs ingestion, transformation and checks in order (task dependencies, schedule and time zone, job compute, retries and timeouts, concurrency, notifications, a service principal to run as), in bundle configuration on a branch for review. Use when pipeline steps need scheduling, when an approved workflow needs a job definition, or when an existing job has no retries, timeouts, alerts or service principal.
metadata:
  id: DE-ENG-016
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: harness-ship:ci-cd-and-automation
  risk-tier: T2
  authority: write-branch
  human-gate: data-engineer, data-platform-lead
  data-classes: internal
  policies: secure-sdlc-and-change-management, finops-and-cost-policy, incident-response-policy
---

# Job orchestration

## Overview

The job definition decides whether a pipeline fails loudly and recovers, or fails quietly and burns money. It lives in version-controlled bundle configuration, not in hand-edited jobs in the workspace, so that the same definition is reviewed once and promoted between environments. This skill writes the definition to a branch; it does not deploy or run it outside a dev target.

## When to Use

- Ingestion, transformation and check steps exist and need scheduling
- "Set up the nightly job" or "add this task to the workflow"
- A job runs as a person, has no retries or timeouts, or alerts nobody

## Process

1. Read the design, the freshness SLA from the use cases, and the tasks to orchestrate.
2. Define the job in the repository's bundle configuration (`databricks.yml` and its resource files):
   - **Tasks and dependencies**: ingestion, then transformation, then checks; downstream tasks do not run when checks fail
   - **Schedule** with an explicit time zone, timed so the SLA is met with margin for one retry
   - **Compute**: job compute or serverless, sized for the volume; not an all-purpose cluster
   - **Retries** for transient failures, a **timeout** per task, and **max concurrent runs** of 1 unless the design says otherwise
   - **Notifications** on failure and on missing the SLA, to a team channel or on-call address, never only to the author
   - **Run as** a service principal, not a named person
   - **Parameters** for catalog and environment, so the same definition works in dev, test and prod targets
3. Keep production values in the production target only, and leave the production target's deployment to the release process.
4. Commit to a feature branch. If a dev target is configured, you may validate the bundle against it and do one run there; otherwise say it was not run.

## Verification

- [ ] Downstream tasks depend on checks passing
- [ ] Schedule has a time zone and meets the SLA with margin
- [ ] Retries, timeouts and concurrency are set
- [ ] Failures notify a team, not only the author
- [ ] Runs as a service principal on job or serverless compute
- [ ] Nothing was deployed or run outside a dev target
