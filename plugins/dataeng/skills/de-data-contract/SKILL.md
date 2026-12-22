---
name: de-data-contract
description: Drafts a data contract between a source owner and the data platform for one dataset, covering schema with types, keys and nullability, semantics, data classes, delivery schedule and freshness SLA, quality rules, change and versioning rules, and the contacts. Use when a source is about to be ingested, when a producer and consumer need to agree what a dataset guarantees, or when schema changes keep breaking pipelines.
metadata:
  id: DE-DISC-003
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: harness-build:api-and-interface-design
  risk-tier: T1
  authority: propose
  human-gate: source-system-owner, data-platform-lead
  data-classes: internal, confidential
  policies: data-classification-and-residency, ai-acceptable-use-policy
---

# Data contract drafting

## Overview

A data contract is the interface between a producer and the platform. It says what the dataset contains, what it guarantees and how it may change, so that a renamed column becomes a negotiated change instead of a 3am failure. The source owner and the data platform lead both sign it; this skill only drafts it.

## When to Use

- A source from the inventory is about to be ingested
- A consumer depends on a dataset and needs guarantees
- Schema or meaning changes keep breaking downstream jobs

## Process

1. Read the source inventory entry, a sample schema or file layout, and the use cases that consume the dataset. Never paste real rows into the contract.
2. Write these sections:
   - **Dataset**: name, producer, consumers, grain (one row per what), primary or business key
   - **Schema**: each field with type, nullability, allowed values or format, meaning, and data class
   - **Delivery**: method, schedule, time zone, expected volume range, and the freshness SLA
   - **Quality rules**: testable rules, for example "account_id is unique and not null" or "open_date is not in the future"
   - **Change rules**: what counts as a breaking change (removing or renaming a field, changing a type or meaning), the notice period, and how versions are named
   - **Handling**: residency, retention, and who may access the restricted fields
   - **Contacts and escalation**
3. Mark fields whose meaning or type you could not confirm as **To confirm**, with the person to ask.
4. Link the quality rules to the checks in de-schema-validation and de-completeness-checks.

## Output

A contract document in the sections above, versioned `0.1`, marked **Draft: not agreed**.

## Verification

- [ ] Grain and key are stated
- [ ] Every field has a type, nullability and data class
- [ ] Quality rules are testable
- [ ] Breaking changes and the notice period are defined
- [ ] No real data rows appear in the contract
