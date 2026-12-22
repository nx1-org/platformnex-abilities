---
name: de-completeness-checks
description: Defines and evaluates completeness and validity checks for a dataset (expected row volume, null rates on required fields, key uniqueness, accepted values, freshness and late-arriving partitions) against the contract's quality rules, and reports pass, warn or fail with counts. Use when a load needs quality checks, when someone asks whether yesterday's data is complete, or when building the quality evidence for a release or SLA report.
metadata:
  id: DE-QA-020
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

# Completeness checks

## Overview

Completeness checks answer "did we get everything, and is it usable?" before anyone builds on the data. Each check has a threshold from the contract, or one agreed with the data owner, and the result is a count, never a sample of rows. A failed check stops downstream tasks or quarantines the batch, as the design says.

## When to Use

- A new pipeline needs its quality checks defined
- "Is today's load complete?" or "why is the dashboard short?"
- Building quality evidence for release or for SLA reporting

## Process

1. Read the data contract's quality rules, the expected volume range and the freshness SLA. If thresholds are missing, propose them and mark them **To agree**.
2. Define checks:
   - **Volume**: row count within the expected range, or within a set percentage of the trailing average
   - **Required fields**: null rate at or below the threshold for each required field
   - **Keys**: business key not null and unique at the target grain
   - **Validity**: accepted values, formats and ranges (dates not in the future, amounts not negative where they cannot be)
   - **Freshness**: the latest partition or load timestamp is within the SLA; expected partitions are present
3. When asked to evaluate, run read-only aggregate queries (counts, null counts, distinct counts) on non-production data, or read results you are given. Never return individual rows of personal data; report counts and the failing rule.
4. Report each check as **pass**, **warn** or **fail**, with the measured value and the threshold.
5. For each fail, say the likely next step: wait for a late delivery, raise with the source owner, or reprocess.

## Output

A check table (check, rule, threshold, measured, status), the next steps for failures, and thresholds still to agree.

## Verification

- [ ] Every contract quality rule has a check
- [ ] Each result shows the measured value and the threshold
- [ ] No rows of personal data appear in the output
- [ ] Missing thresholds are marked To agree, not invented as fact
- [ ] Only read-only queries were run
