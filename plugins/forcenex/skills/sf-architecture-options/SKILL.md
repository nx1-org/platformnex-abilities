---
name: sf-architecture-options
description: Proposes two or more Salesforce design options for an approved requirement or story, comparing standard objects and configuration, Flow, Apex and integration patterns against Salesforce best practice, limits, licences, security and residency, and recommends one for the architect to approve. Use when deciding how to build a Salesforce requirement (configuration versus Flow versus Apex, standard versus custom objects) or before metadata is generated.
metadata:
  id: SF-ARCH-009
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: pnx-harness:adr
  risk-tier: T1
  authority: propose
  human-gate: solution-architect, security-lead-when-access-or-data-flows-change
  data-classes: internal, confidential
  policies: ai-acceptable-use-policy, data-classification-and-residency, secure-sdlc-and-change-management
---

# Salesforce architecture options

## Overview

This is the design step between requirements and metadata. Nothing is built until a solution architect approves an option, and the approved option is the auditable record of why the build looks the way it does. The rule of thumb is to prefer what Salesforce already provides: standard objects and fields, then declarative configuration and Flow, then Apex, and to justify each step up.

## When to Use

- An approved requirement or story is ready for design
- Someone asks "should this be a Flow or Apex?" or "do we need a custom object?"
- Before generating metadata or code
- An integration or a data flow across a boundary is involved

## Process

1. Read the requirement, its acceptance criteria and the org context you have (edition, clouds, licences, existing automation on the same objects). Say what context is missing.
2. Write at least two real options. Typical axes:
   - Standard object or field versus custom
   - Validation rule or configuration versus record-triggered Flow versus Apex trigger
   - Synchronous versus asynchronous (Queueable, platform events) for heavy work
   - Point-to-point callout versus middleware or an event pattern for integrations
3. For each option, assess: fit to the criteria, governor limits and bulk behaviour, existing automation on the same object (order of execution, recursion), licence or edition needs, security (sharing, field-level security, who runs it), residency of any data that leaves the org, maintainability by the client's admins, and test effort.
4. Recommend one option and give honest costs for it.
5. If the option changes access, sharing or sends data outside the org, say that security must review it, and suggest running sf-permission-review or `pnx-harness:threat-model`.
6. Leave the decision as **Proposed**. Record it in ADR form so the approval is auditable.

## Output

A decision record: context, options with the assessment above, recommendation, consequences, and status Proposed. Name the approving architect's role.

## Verification

- [ ] At least two real options, each assessed on limits, security and maintainability
- [ ] Existing automation on the same object was considered, or its absence stated
- [ ] Moving from configuration to Flow to Apex is justified
- [ ] Data leaving the org has its residency stated
- [ ] Status is Proposed; nothing is built from this skill
