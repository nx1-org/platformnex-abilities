---
name: de-bundle-validation
description: Reviews a Databricks Asset Bundle (databricks.yml and its resources) before promotion and gathers release evidence for each readiness item (targets and variables per environment, run-as identity, compute, schedules, permissions, hardcoded values, quality checks passing, dev run results, rollback), reporting each as verified, not verified or failed. Use when a data pipeline is ready to promote to test or production, when someone asks whether a bundle is ready to deploy, or to build a data release evidence pack.
metadata:
  id: DE-REL-037
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: pnx-harness:release-check
  risk-tier: T0
  authority: read
  human-gate: authorized-change-manager
  data-classes: internal
  policies: secure-sdlc-and-change-management, finops-and-cost-policy
---

# Deployment bundle validation

## Overview

This skill checks the bundle and gathers evidence; it never deploys, runs or destroys anything outside a dev target. An authorised change manager who is not the author approves the production deployment. Anything you could not see is **not verified**, never assumed.

## When to Use

- A pipeline is ready to promote to test or production
- "Is this bundle ready to deploy?"
- Building the release evidence pack for a data change

## Process

1. Read `databricks.yml`, its included resource files and the pull requests in the release.
2. If a non-production target is configured, you may run `databricks bundle validate -t <that target>`. Never run `deploy`, `run` or `destroy`, and never use a production target.
3. Check each item and record the evidence:

   | Item | Verified when |
   |---|---|
   | Targets | Dev, test and prod targets exist, and prod uses production mode or equivalent safeguards |
   | Variables | Catalog, schema and paths come from per-target variables, not hardcoded names |
   | Run as | Production jobs run as a service principal, not a person |
   | Compute | Job or serverless compute sized for the volume; no all-purpose clusters for scheduled work |
   | Schedules | Time zone set, and the schedule meets the SLA |
   | Retries and alerts | Retries, timeouts and failure notifications to a team are set |
   | Permissions | Job and pipeline permissions are granted to groups; data access changes were reviewed (de-uc-permission-review) |
   | Secrets | No tokens, keys or passwords in the bundle or code; secret scopes or credentials are used |
   | Quality | Schema, completeness and reconciliation checks passed in a dev or test run |
   | Review | Pull requests approved by an engineer who is not the author |
   | Rollback | A written plan: previous bundle version to redeploy, how to restore or rebuild affected tables (for example Delta time travel), and what cannot be undone |

4. Report each item as **verified** (with evidence), **not verified** (say who can confirm) or **failed**.
5. End with a plain recommendation and the confirmations a person must give. Do not start the deployment.

## Verification

- [ ] Every item has a status, and verified items have evidence
- [ ] Nothing is verified on assumption
- [ ] Only `validate` was run, and only against a non-production target
- [ ] What cannot be undone is stated
- [ ] The approver is someone other than the author
