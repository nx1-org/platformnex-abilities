---
name: de-data-classification
description: Proposes a data class (Public, Internal, Confidential, Restricted) for each table and column from the company's classification policy, using names, descriptions, contracts and aggregate profiling rather than reading values, and recommends tags, masking and handling for each. Use when ingesting a new source, when a table has columns that may hold personal or financial data, before granting access, or when a classification review is due.
metadata:
  id: DE-SEC-030
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: none
  risk-tier: T1
  authority: propose
  human-gate: data-owner, privacy-or-security-lead
  data-classes: internal, confidential
  policies: data-classification-and-residency, access-control-policy
---

# Data classification

## Overview

Classification drives everything downstream: where data may live, who may read it, whether it needs masking and whether it may appear in AI prompts. This skill proposes a class per column with the reason; the data owner confirms it. It uses the four classes in `engineering-harness/policies/data-classification-and-residency.md`. Under that policy, Restricted data never goes into AI prompts, so the skill never reads values from columns it suspects are Restricted.

## When to Use

- A new source or table is about to be ingested
- A new column appears (often flagged by de-schema-validation)
- Before granting access to a table
- A periodic classification review

## Process

1. Read the data contract, the schema with column names and comments, and the source inventory entry.
2. For each column, propose a class with the evidence. Examples:
   - **Restricted**: government or tax IDs, identity document numbers, full card or account numbers, credentials, health data, fraud or whistleblower report content
   - **Confidential**: customer names and contact details, balances and transactions, contract terms
   - **Internal**: internal codes, branch IDs, system timestamps
   - **Public**: published reference data
3. Where names and comments are not enough, use aggregate profiling only (distinct count, length range, pattern match counts such as "98% match a 9-digit pattern"). Never return sample values.
4. A table takes the highest class of its columns, and a derived column takes the highest class of its inputs.
5. For each Confidential or Restricted column, recommend handling: a Unity Catalog tag, a column mask or row filter, who may read it, and whether it should be in this table at all.
6. List columns you could not classify with confidence as **To confirm**.

## Output

A table (table, column, proposed class, evidence, recommended handling), the table-level class, and the columns to confirm. Marked **Proposed: for data owner confirmation**.

## Verification

- [ ] Every column has a proposed class and evidence
- [ ] Classes match the four in the policy
- [ ] No values were returned, and suspected Restricted columns were not sampled
- [ ] Confidential and Restricted columns have recommended handling
- [ ] Uncertain columns are marked To confirm
