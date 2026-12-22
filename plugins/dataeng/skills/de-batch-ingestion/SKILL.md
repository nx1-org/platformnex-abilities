---
name: de-batch-ingestion
description: Proposes a batch or incremental ingestion pipeline on Databricks for one contracted source into a bronze Delta table (incremental file loading or COPY INTO, schema handling, rescued data, ingestion metadata columns, idempotent reruns, bad-record handling), written to a branch and run only against a dev target. Use when an approved design calls for ingesting a source, when someone asks for an ingestion notebook or pipeline, or when an existing load is not idempotent.
metadata:
  id: DE-ENG-009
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

# Batch ingestion proposal

## Overview

Bronze ingestion lands a source as faithfully as possible, once, with enough metadata to trace and reprocess it. The pipeline must be safe to rerun: running the same day twice must not double the rows. This skill writes code and configuration to a branch and may run it against a dev target with synthetic or approved data. It never runs against production.

## When to Use

- An approved design and a data contract exist for a source
- "Write the ingestion for the core banking daily file"
- An existing load duplicates rows on rerun or fails on new columns

If there is no approved design or contract, run de-lakehouse-options or de-data-contract first.

## Process

1. Read the design, the contract and the source inventory entry: format, landing location, schedule, volume and change capture.
2. Choose the loading method the design approved, for example incremental file ingestion with Auto Loader, or `COPY INTO`, both of which track which files were already loaded.
3. Write the pipeline:
   - Read with an explicit schema from the contract, or with schema inference plus a stored schema location. Send unexpected columns to a rescued-data column rather than dropping them
   - Add ingestion metadata: source file name, load timestamp and a batch ID
   - Write to the bronze Delta table named in the design, in the environment's catalog, never a hardcoded production name
   - Make reruns idempotent, and say how: file tracking, or a merge on the contract's key
   - Route malformed records to a quarantine location with a count, rather than failing the whole load or silently dropping them
   - Read credentials from the workspace's secret scope or a Unity Catalog storage credential; never write a secret into code
4. Add the contract's basic checks as expectations or assertions, and pass on the full set to de-schema-validation and de-completeness-checks.
5. Commit to a feature branch. If a dev target is configured, run it there and report the row counts, the quarantine count and the run time. Otherwise say it was not run.

## Verification

- [ ] Follows the approved design and the contract's schema
- [ ] Reruns do not duplicate rows, and the mechanism is stated
- [ ] Unexpected columns and malformed records are captured and counted, not lost
- [ ] Ingestion metadata columns are present
- [ ] No secrets or production names in code
- [ ] Nothing ran outside a dev target
