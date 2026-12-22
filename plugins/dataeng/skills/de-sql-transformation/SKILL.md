---
name: de-sql-transformation
description: Writes SQL (or PySpark where SQL cannot express it) that transforms bronze or silver Delta tables into the target table exactly as the source-to-target mapping says, with deduplication, typed columns, a MERGE or overwrite strategy that is safe to rerun, and inline quality checks, on a branch and run only against a dev target. Use when a mapping is approved and the silver or gold table needs building, or when an existing transformation needs fixing.
metadata:
  id: DE-ENG-012
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: harness-build:incremental-implementation
  risk-tier: T2
  authority: write-branch
  human-gate: data-engineer
  data-classes: internal, confidential
  policies: data-classification-and-residency, secure-sdlc-and-change-management, finops-and-cost-policy
---

# SQL transformation

## Overview

The transformation implements the source-to-target mapping, and nothing else. A rule that is not in the mapping goes back to the mapping as a question, not into the code. The code is written to a branch and run only against a dev target; a data engineer reviews the pull request.

## When to Use

- A source-to-target mapping is approved
- A silver or gold table needs building or changing
- A transformation produces duplicates, wrong types or rows that disagree with the source

## Process

1. Read the mapping, the target's grain and key, the deduplication rule and the contracts.
2. Write the transformation, in SQL by preference:
   - One step per concern where it aids reading: clean and type, deduplicate, join, derive
   - Apply the deduplication rule from the mapping, for example `ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY updated_at DESC) = 1`
   - Cast explicitly, and handle failed casts as the mapping says (`TRY_CAST` to null, or reject)
   - Load with a strategy that is safe to rerun: `MERGE` on the key for incremental loads, or overwrite of a whole partition or table for full rebuilds. State which, and why
   - Refer to tables through the environment's catalog, never a hardcoded production catalog
   - Avoid patterns that are expensive at scale: unfiltered cross joins, `SELECT *` into gold, collecting data to the driver in PySpark
3. Add the mapping's quality rules as checks that fail the run or quarantine rows: key not null and unique, accepted values, row counts within the expected range.
4. Commit to a feature branch. If a dev target is configured, run it and report input and output row counts, rejected rows and duplicates removed. Otherwise say it was not run.
5. Leave reconciliation against the source to de-reconciliation.

## Verification

- [ ] Every target column follows its mapping rule; nothing outside the mapping was added
- [ ] The deduplication rule and the key are implemented as mapped
- [ ] The load is safe to rerun, and the strategy is stated
- [ ] Quality checks exist for key, nulls and accepted values
- [ ] No hardcoded production catalog
- [ ] Nothing ran outside a dev target
