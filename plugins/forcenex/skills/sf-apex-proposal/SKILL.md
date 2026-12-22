---
name: sf-apex-proposal
description: Proposes bulk-safe, secure Apex (trigger handler, service or Queueable class) with its test class for an approved design, on a branch for a senior engineer to review, never deployed by the skill. Use when an approved design calls for Apex, when someone asks for an Apex class, trigger or batch job, or when existing Apex needs to be rewritten for a requirement.
metadata:
  id: SF-DEV-017
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-build:incremental-implementation
  risk-tier: T3
  authority: write-branch
  human-gate: senior-salesforce-engineer
  data-classes: internal
  policies: ai-acceptable-use-policy, secure-sdlc-and-change-management, data-classification-and-residency
---

# Apex proposal

## Overview

Apex is the last resort after configuration and Flow, so this skill only runs against an approved design option that chose Apex (see sf-architecture-options). It writes the code and its test class to a branch, opens nothing on its own, and deploys nothing. A senior Salesforce engineer reviews the pull request.

## When to Use

- An approved design option calls for Apex
- A requirement needs a trigger, service class, Queueable, Batchable or callout
- Existing Apex must change for an approved requirement

If no design has been approved, run sf-architecture-options first.

## Process

1. Read the design record, the acceptance criteria and the existing code on the same object: triggers, handlers, Flows and validation rules. Follow the org's existing trigger framework if one exists.
2. Write the smallest change that meets the criteria:
   - One trigger per object; logic in a handler or service class
   - **Bulk-safe**: no SOQL or DML inside loops; collect IDs, query once, use maps; handle 200 records per trigger batch
   - **Within limits**: count the SOQL queries, DML statements and callouts the code path adds
   - **Secure**: `with sharing` unless the design says otherwise and why; enforce object and field access (`WITH USER_MODE` or `Security.stripInaccessible`); no hardcoded IDs, credentials or endpoints (use Custom Metadata or Named Credentials)
   - Guard against recursion where updates re-fire the trigger
3. Write the test class in the same change, using sf-unit-test-generation: own test data, no `SeeAllData=true`, bulk test, negative test, a test as a restricted user, and real assertions.
4. Commit to a feature branch with a message that names the story and requirement IDs. Do not push to the main branch, and do not deploy to any org.
5. Write a short pull-request summary: what changed, limits used, security choices, how it was tested, and what the reviewer should look at closely. Mark it as needing senior engineer review.

## Verification

- [ ] An approved design exists and the code follows it
- [ ] No SOQL or DML inside loops; works for 200 records
- [ ] Sharing and field-level access are enforced, or the exception is explained
- [ ] No hardcoded IDs, credentials or endpoints
- [ ] A test class with bulk, negative and restricted-user tests is included
- [ ] Nothing was deployed and nothing was pushed to the main branch
