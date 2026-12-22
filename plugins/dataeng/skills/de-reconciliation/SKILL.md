---
name: de-reconciliation
description: Reconciles a target table against its source using aggregate comparisons (row counts, distinct keys, control totals on amounts, counts by date or category, keys missing on either side) and explains each difference with the mapping rule that causes it, or flags it as unexplained. Use when proving a pipeline or migration moved data correctly, when numbers in a report disagree with the source system, or for release and UAT evidence.
metadata:
  id: DE-QA-022
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: none
  risk-tier: T0
  authority: read
  human-gate: data-engineer, client-data-owner
  data-classes: internal, confidential
  policies: data-classification-and-residency
---

# Source-to-target reconciliation

## Overview

Reconciliation is the evidence that the pipeline did what the mapping says. Some differences are expected, such as rows removed by deduplication or rejected by a quality rule, and each of those must be explained by a named rule. A difference with no rule behind it is a defect until proved otherwise. Results are aggregates; no individual records of personal data are copied into the report.

## When to Use

- Proving a new pipeline or a migration before UAT or release
- "The dashboard says 10,212 accounts but the core system says 10,240"
- Periodic checks for SLA reporting

## Process

1. Read the mapping (grain, key, deduplication, filters, rejects) and the source and target definitions.
2. Choose comparisons that fit the data:
   - **Row counts** and **distinct keys** on both sides, for the same period or snapshot
   - **Control totals**: sums of amount or balance columns
   - **Breakdowns**: counts by load date, branch, status or another category, to locate a difference
   - **Key differences**: the number of keys in the source but not the target, and the reverse
3. Run read-only aggregate queries on non-production data, or read results you are given. If source and target are from different snapshots or cut-off times, say so; the comparison may not be valid.
4. For each difference, match it to a rule: duplicates removed, rows rejected by a named check, filtered by design, or late-arriving. Show the arithmetic, for example "source 10,240 − 21 duplicates − 7 rejected = 10,212 target".
5. Anything left over is **unexplained**. Report it with the breakdown that narrows it down, and the next query to run.
6. Report key differences as counts. If an example key is needed, use the technical key only, never a name or another personal attribute.

## Output

A reconciliation table (measure, source, target, difference, explanation), the arithmetic for explained differences, and unexplained differences with next steps.

## Verification

- [ ] Source and target are compared for the same period or snapshot, or the mismatch is stated
- [ ] Every explained difference names a rule and shows the arithmetic
- [ ] Unexplained differences are reported, not rounded away
- [ ] No personal data appears in the report
- [ ] Only read-only queries were run
