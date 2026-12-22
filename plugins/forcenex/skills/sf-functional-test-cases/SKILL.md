---
name: sf-functional-test-cases
description: Turns Salesforce acceptance criteria into step-by-step functional and UAT test cases with personas, preconditions, synthetic test data and expected results, traceable to stories and requirements. Use when a Salesforce story or release needs functional test cases, a UAT script, or a traceability check between criteria and tests.
metadata:
  id: SF-QA-028
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: none
  risk-tier: T1
  authority: propose
  human-gate: qa-lead, client-uat-owner
  data-classes: internal
  policies: ai-acceptable-use-policy, data-classification-and-residency
---

# Salesforce functional test cases

## Overview

Functional tests check the change through the Salesforce UI and processes, as a real persona would use it. Each test case proves one or more acceptance criteria, so the traceability chain runs requirement, story, criterion, test, result. The QA lead approves the cases, and the client UAT owner signs off UAT.

## When to Use

- Stories with acceptance criteria are ready for QA
- A UAT script is needed for the client
- Checking that every criterion has a test before release

## Process

1. Read the stories and their criteria. If a criterion cannot be tested as written, list it and send it back to sf-acceptance-criteria rather than inventing an interpretation.
2. For each criterion write one or more cases with:
   - **ID** (`TC-001`, ...) and the criterion and requirement IDs it proves
   - **Persona and profile or permission set** to log in as
   - **Preconditions**: org, record types, existing records
   - **Test data**: synthetic values only. Never use real names, account numbers or identity documents
   - **Steps**: numbered, one action each, using the screen and field labels the user sees
   - **Expected result** for the step that proves the criterion
3. Add negative cases (wrong value, missing permission) and an access case for each record or field that must be hidden from some users.
4. Mark which cases belong in UAT and which in regression.
5. Build a traceability table: criterion → test cases, and list criteria with no test.

## Output

The test cases, the UAT subset, and the traceability table with gaps. Marked **Draft for the QA lead**.

## Verification

- [ ] Every criterion has at least one case, or is listed as a gap
- [ ] Each case names the persona and its permissions
- [ ] All test data is synthetic
- [ ] Negative and access cases are included
- [ ] Untestable criteria were sent back, not interpreted
