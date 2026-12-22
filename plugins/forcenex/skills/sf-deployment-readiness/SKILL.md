---
name: sf-deployment-readiness
description: Checks whether a Salesforce release is ready to deploy by gathering evidence for each readiness item (approved stories and design, review, tests and coverage, check-only validation, destructive changes, permissions, data steps, rollback plan, release window and approver) and reporting each as verified, not verified or failed. Use when someone asks whether a Salesforce change is ready for UAT or production, before a release window, or wants a release evidence pack.
metadata:
  id: SF-REL-037
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: pnx-harness:release-check
  risk-tier: T0
  authority: read
  human-gate: authorized-change-manager
  data-classes: internal
  policies: secure-sdlc-and-change-management, incident-response-policy
---

# Salesforce deployment readiness

## Overview

This skill gathers evidence; it never deploys, runs a validation against production, or approves a release. An authorized change manager who is not the author approves the production deployment. Anything you could not see is **not verified**, never assumed.

## When to Use

- "Is this ready for UAT or production?"
- Before a release window or change advisory meeting
- Building the change evidence pack for a release

## Process

1. List the components in the release: metadata types and names, destructive changes, data steps, and manual post-deployment steps.
2. Check each item and record the evidence:

   | Item | Verified when |
   |---|---|
   | Stories and design | Every story is accepted and links to an approved design |
   | Code review | Pull requests are approved by a named engineer who is not the author |
   | Unit tests | A test run shows all tests pass and coverage is at least 75%, with every trigger covered |
   | Functional and UAT | Test results exist and the client UAT owner signed off |
   | Check-only validation | A validation deployment against the target org's latest copy succeeded, with the test level stated |
   | Destructive changes | Each deletion is listed with a reason and its data impact |
   | Permissions | Access changes were reviewed (sf-permission-review) and approved by security |
   | Data steps | Scripts tested in a sandbox, with record counts and a backup plan |
   | Rollback | A written plan: what to redeploy, what cannot be rolled back (for example deleted fields or data), and who decides |
   | Window and approver | Agreed window and named change authority |

3. Report each item as **verified** (with the evidence), **not verified** (say who can confirm it) or **failed**.
4. End with a plain recommendation and the list of items a person must confirm. Do not start or schedule the deployment.

## Output

The readiness table with status and evidence, the component list, the recommendation and the confirmations needed.

## Verification

- [ ] Every item has a status, and verified items have evidence
- [ ] Nothing is verified on assumption
- [ ] What cannot be rolled back is stated
- [ ] The approver is named as someone other than the author
- [ ] No deployment or validation against production was started
