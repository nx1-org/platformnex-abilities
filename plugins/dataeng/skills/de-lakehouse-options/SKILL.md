---
name: de-lakehouse-options
description: Proposes two or more lakehouse design options for a use case or source on Databricks, covering layering (bronze, silver, gold), ingestion and processing style (batch, incremental, streaming), declarative pipelines versus jobs, table design, Unity Catalog layout, compute, cost and residency, and recommends one for the architect to approve. Use when deciding how to build a data pipeline or lakehouse area, choosing batch versus streaming, or laying out catalogs and schemas.
metadata:
  id: DE-ARCH-005
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: pnx-harness:adr
  risk-tier: T1
  authority: propose
  human-gate: solution-architect, security-lead-when-access-or-data-flows-change
  data-classes: internal, confidential
  policies: data-classification-and-residency, finops-and-cost-policy, secure-sdlc-and-change-management
---

# Lakehouse architecture options

## Overview

This is the design step before any pipeline code. Nothing is built until a solution architect approves an option, and the approved option is the record of why the pipeline looks the way it does. Prefer the simplest design that meets the freshness and quality needs: a nightly batch that meets a 7am SLA beats a streaming pipeline that costs ten times as much.

## When to Use

- Use cases, sources and contracts are drafted and design is next
- "Batch or streaming?", "declarative pipeline or a job?", "how do we lay out the catalogs?"
- Adding a new domain or a major source to an existing lakehouse

## Process

1. Read the use cases, source inventory and contracts. Say what is missing, for example volumes or the freshness SLA.
2. Write at least two real options. Typical axes:
   - **Layering**: raw landing (bronze), cleaned and conformed (silver), consumption-ready (gold), and what each layer is for
   - **Processing**: scheduled batch, incremental file ingestion (for example Auto Loader), or streaming
   - **Orchestration**: declarative pipelines with built-in expectations, or jobs running notebooks and SQL
   - **Tables**: Delta tables, merge versus append versus overwrite, partitioning or clustering only where volumes justify it
   - **Unity Catalog layout**: catalogs per environment or per domain, schemas per layer, where restricted data lives
   - **Compute**: serverless, job clusters or SQL warehouses; never all-purpose clusters for scheduled work
3. For each option, assess: fit to freshness and quality needs, monthly cost estimate with its assumptions, operational effort, failure and reprocessing behaviour, security (who can read restricted data, row filters or column masks), residency of storage and compute, and lock-in.
4. Recommend one option, with honest costs.
5. If restricted data or a new data flow across a boundary is involved, say that security must review it.
6. Leave the decision as **Proposed**, in ADR form.

## Verification

- [ ] At least two real options, each with a cost estimate and its assumptions
- [ ] The recommendation meets the stated freshness SLA, or the gap is stated
- [ ] Storage and compute region are stated
- [ ] Restricted data has a stated location and access approach
- [ ] Status is Proposed; nothing is built from this skill
