---
name: sf-acceptance-criteria
description: Writes testable Given/When/Then acceptance criteria for Salesforce user stories, covering the happy path, validation, permissions and sharing, bulk data and error handling, each traceable to a requirement. Use when a story needs acceptance criteria, when criteria are vague or untestable, or before stories go to sprint planning or UAT.
metadata:
  id: SF-DISC-006
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-define:spec-driven-development
  risk-tier: T1
  authority: propose
  human-gate: client-product-owner, qa-lead
  data-classes: internal, confidential
  policies: ai-acceptable-use-policy
---

# Salesforce acceptance criteria

## Overview

Acceptance criteria are the contract between the story and its tests. Each one is observable in the org and can be checked by someone who was not in the workshop. sf-functional-test-cases builds test cases from them, so a criterion nobody can test becomes a gap in QA.

## When to Use

- A drafted story has no criteria, or only "works as expected"
- Before sprint planning, design sign-off or UAT
- After a requirement changes

## Process

1. Read the story and the requirement IDs it links to. Criteria must not add scope beyond them; put new ideas in a "Questions for the product owner" list.
2. Write each criterion as Given / When / Then, with concrete values (picklist values, field names, record types, roles).
3. Cover, where they apply:
   - **Happy path**
   - **Validation**: required fields, formats, blocked values
   - **Access**: who can see and edit the record or field; who must not
   - **Bulk**: the change still behaves for many records at once (data loads, integrations)
   - **Errors**: what the user sees when it fails
   - **Non-functional**: residency, audit or timing needs from the requirements
4. Tag each criterion with the requirement ID it proves.
5. Remove words that cannot be tested: "fast", "user-friendly", "appropriate". Ask for a number or an example instead.

## Output

For each story: numbered criteria (`S-001-AC1`, ...) in Given/When/Then form, each with its requirement ID, then the questions for the product owner.

## Verification

- [ ] Every criterion is testable and uses concrete values
- [ ] Access and bulk criteria exist where the story touches data
- [ ] Every criterion traces to a requirement ID
- [ ] No criterion adds scope the requirements do not contain
- [ ] Untestable wording has been replaced or raised as a question
