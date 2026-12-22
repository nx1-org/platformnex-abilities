---
name: de-source-to-target-mapping
description: Produces a column-level source-to-target mapping from source fields to the target table (transformation rule, type conversion, default and null handling, key and deduplication logic, data class), and lists unmapped fields and open questions. Use when designing a silver or gold table, when engineers need the mapping to build a transformation, or when a target column's origin must be traced.
metadata:
  id: DE-ARCH-006
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: none
  risk-tier: T1
  authority: propose
  human-gate: data-engineer-lead, client-data-owner
  data-classes: internal, confidential
  policies: data-classification-and-residency
---

# Source-to-target mapping

## Overview

The mapping is the specification the transformation is built and tested from, and the record of where each target column came from. An unmapped target column, or a source field nobody decided about, becomes a silent defect. The client data owner confirms the business rules; the data engineering lead confirms the technical ones.

## When to Use

- A target table is designed and needs building
- Engineers ask "where does this column come from?"
- A source changes and the impact on targets must be traced

## Process

1. Read the target design, the data contracts for each source and the use cases the target serves.
2. For every target column, record:
   - **Source table and field**, or "derived" with the fields it uses
   - **Rule** in plain words and in SQL-like pseudocode, for example `TRIM(UPPER(branch_code))`
   - **Type conversion**, with what happens when conversion fails (null, reject, default)
   - **Null and default handling**
   - **Data class**, carried from the source; derived columns take the highest class of their inputs
   - **Use case IDs** the column serves
3. State the target's **grain and key**, and the **deduplication rule** when a source can send the same record twice, for example "latest by updated_at per account_id".
4. List **source fields not mapped**, with a reason (not needed, deferred, excluded because restricted).
5. List **open questions** where the business rule is unclear. Do not invent rules.

## Output

A mapping table, the grain, key and deduplication rule, unmapped source fields, and open questions. Marked **Draft**.

## Verification

- [ ] Every target column has a source or derivation and a rule
- [ ] Failed conversions have defined behaviour
- [ ] Grain, key and deduplication rule are stated
- [ ] Data classes are carried through, and derived columns take the highest class
- [ ] No business rule was invented; unclear ones are open questions
