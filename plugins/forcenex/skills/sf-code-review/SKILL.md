---
name: sf-code-review
description: Reviews Salesforce code and metadata changes (Apex, triggers, LWC, Flow and metadata XML) for bulk safety, governor limits, sharing and field-level security, hardcoding, test quality and fit to the approved design, and reports findings by severity with file and line. Use when a Salesforce pull request or change set needs review, or someone asks whether Apex or Flow changes are safe to merge.
metadata:
  id: SF-DEV-025
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-verify:code-review-and-quality
  risk-tier: T0
  authority: read
  human-gate: senior-salesforce-engineer
  data-classes: internal
  policies: secure-sdlc-and-change-management
---

# Salesforce code review

## Overview

This review finds problems and explains them; it does not approve. A named senior engineer approves the pull request, and no agent can approve work that an agent wrote. The general review method is in harness-verify:code-review-and-quality; this skill adds the Salesforce checks.

## When to Use

- A Salesforce pull request is open
- Before merging Apex, trigger, LWC or Flow changes
- After sf-apex-proposal, as an independent check

## Process

1. Read the diff, the story and the approved design. Note where the change departs from the design.
2. Check, and cite file and line for each finding:
   - **Bulk and limits**: SOQL, DML or callouts inside loops; queries without selective filters on large objects; unbounded queries
   - **Security**: `without sharing` without a reason; missing object or field access checks; dynamic SOQL built from input without binding (injection); secrets, IDs or endpoints in code
   - **Automation conflicts**: a new trigger or Flow on an object that already has automation; recursion
   - **Tests**: `SeeAllData=true`; tests without assertions; no bulk, negative or restricted-user tests; tests that only chase coverage
   - **LWC**: data access that bypasses field-level security; unhandled errors
   - **Flow**: queries or updates inside loops; missing fault paths
   - **Maintainability**: duplicated logic, dead code, names that do not match the org's conventions
3. Rate each finding **Blocker**, **Major** or **Minor**, with a suggested fix.
4. Say what you could not check (for example, other automation in the org that is not in the repository).

## Output

Findings grouped by severity, each with file, line, issue and fix, then what was not checked and a one-line summary. Never "approved".

## Verification

- [ ] Every finding has a file, line and severity
- [ ] Bulk, security, automation and test checks were all run
- [ ] Departures from the approved design are called out
- [ ] Unchecked areas are stated
- [ ] The review does not approve or merge anything
