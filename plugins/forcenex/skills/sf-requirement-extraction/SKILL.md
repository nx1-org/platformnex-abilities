---
name: sf-requirement-extraction
description: Extracts numbered, source-linked Salesforce requirements from a validated workshop recap, transcript or client document, separating functional, data, security, integration and non-functional needs and flagging ambiguity. Use when someone wants the requirements, a requirements list or a requirements baseline for a Salesforce engagement from discovery material.
metadata:
  id: SF-DISC-002
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-define:spec-driven-development
  risk-tier: T0
  authority: read
  human-gate: business-analyst, client-product-owner
  data-classes: internal, confidential
  policies: ai-acceptable-use-policy, data-classification-and-residency
---

# Salesforce requirement extraction

## Overview

Each requirement gets a stable ID, one testable statement, a type and a source. The list becomes the baseline that stories, design, tests and release evidence trace back to, so an unsourced or merged requirement breaks traceability later.

## When to Use

- A workshop recap or transcript is ready and requirements are next
- A client sends a requirements document, RFP or email to be baselined
- Requirements need re-baselining after new discovery

For turning requirements into stories, use sf-story-drafting.

## Process

1. Prefer a validated recap. If you only have a raw transcript, say the requirements are unvalidated.
2. Write one requirement per need, as "The system shall ..." or "Users with role X can ...". Split compound statements.
3. Give each an ID (`R-001`, ...) and continue numbering if a baseline already exists. Never reuse an ID.
4. Classify each as functional, data, security and access, integration, reporting, or non-functional (performance, availability, residency, retention).
5. For each, note the Salesforce areas it likely touches (object, field, Flow, permission, integration) as a hint for design, not a design decision.
6. Record the source: file and line, or speaker and timestamp.
7. Mark each **Approved** only if the source shows client approval; otherwise **Draft**. When an approved and a draft statement conflict, keep the approved one and list the conflict.
8. List ambiguities as questions with the person who can answer them.

## Output

A table: ID, statement, type, Salesforce areas, source, status. Then the open questions and conflicts.

## Verification

- [ ] One need per requirement; no compound statements
- [ ] Every requirement has an ID, a type and a source
- [ ] Nothing is marked Approved without approval in the source
- [ ] Conflicts and ambiguities are listed, not resolved by guessing
- [ ] Residency, security and data needs are captured as requirements, not left in notes
