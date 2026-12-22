---
name: sf-sow-variance-check
description: Compares a new Salesforce request or change against the signed SOW, approved change orders, exclusions and the requirements baseline, and classifies it as in scope, out of scope, partially covered or uncertain with the clauses that support the call, then drafts a change record for people to decide. Use when a client asks for something new, when someone asks "is this in scope?", or before agreeing to extra work on a fixed-price engagement.
metadata:
  id: SF-SCOPE-001
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: none
  risk-tier: T1
  authority: propose
  human-gate: delivery-manager, account-executive, customer-approver
  data-classes: internal, confidential
  policies: ai-acceptable-use-policy
---

# SOW variance check (SF-SCOPE-001)

## Overview

Scope discipline protects both quality and margin. A request might be genuinely new or already covered by an agreed deliverable, and this skill must not assume either. It reports what the documents say and leaves the decision, and any reading of ambiguous contract language, to the delivery manager, the account owner and the customer.

## When to Use

- A client raises a new request, integration or report
- "Is this in scope?" or "do we need a change request?"
- Before starting any extra work on a fixed-price engagement

## Inputs

All of these are required: the signed SOW, approved change orders, exclusions, the current requirements baseline, and the request itself. If any is missing, stop and return **Insufficient evidence**, listing what is missing. Do not classify from memory or from a summary.

## Process

1. **Read** every input and note version and date. Later approved change orders override the SOW where they conflict.
2. **Compare**: map the request to SOW clauses, deliverables and requirement IDs. Quote the clause reference, not the whole clause.
3. **Classify** as one of:
   - **In scope**: a clause or requirement clearly covers it
   - **Out of scope**: an exclusion clearly covers it, or nothing covers it
   - **Partially covered**: part is covered; say which part
   - **Uncertain**: the language could be read either way. Say why, and do not resolve it
4. **Estimate** the uncovered part with sf-effort-estimation: effort range, dependencies, schedule and commercial impact, with assumptions.
5. **Route**: draft a change record (summary, classification, evidence, estimate, impact) for the delivery manager and account owner to validate. Customer approval is needed before anyone commits to or starts the extra work.

## Output

The classification, the evidence table (request part, clause or requirement, coverage), the estimate for any uncovered part, and the draft change record, marked **Draft: not approved**.

## Verification

- [ ] All required inputs were present, or the result is Insufficient evidence
- [ ] Each part of the request maps to a clause, an exclusion or nothing
- [ ] Ambiguous language is classified Uncertain, not decided
- [ ] The change record is a draft and says customer approval is required
- [ ] No work was started or promised
