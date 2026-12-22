---
name: de-source-inventory
description: Builds an inventory of the source systems for a data engagement (owner, system of record, access method, format, volume and growth, change capture, delivery schedule, location and region, data classes and known quality issues) and lists what is still unknown. Use when a data pipeline or lakehouse project needs to know what sources exist and how to reach them, or before designing ingestion.
metadata:
  id: DE-DISC-002
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: none
  risk-tier: T0
  authority: read
  human-gate: solution-architect, source-system-owners
  data-classes: internal, confidential
  policies: data-classification-and-residency, vendor-and-third-party-policy
---

# Source inventory

## Overview

Most ingestion surprises come from facts about a source that nobody wrote down: a file that arrives late on Mondays, a table without a reliable update timestamp, a vendor system hosted in another country. The inventory captures those facts per source before design starts, and marks every unknown so that someone owns finding it out.

## When to Use

- Data use cases are known and the sources need pinning down
- Before choosing ingestion patterns or writing data contracts
- A new source is added to an existing platform

## Process

1. Start from the use cases and the sources they mention. Add sources implied by the metrics, for example reference data for currency or branch codes.
2. For each source, record:
   - **Name, business owner and technical contact**
   - **System of record** for which entities
   - **Access method**: database connection, API, files landed in cloud storage, change data capture, a share
   - **Format and schema source**: where the schema is defined and who changes it
   - **Volume and growth**: rows or size per delivery, history available
   - **Change capture**: full extract, incremental by timestamp or key, change feed. Say whether the update timestamp is reliable
   - **Schedule and lateness**: when data arrives, and what happens when it is late
   - **Location and region**, and whether a third party hosts it
   - **Data classes**, and fields known to hold personal or financial data
   - **Known quality issues**
3. Write **unknown** where the material does not say, and name who can answer. Do not fill gaps with typical values.
4. Flag sources outside the approved region, and third-party hosts that may need a vendor review.

## Output

One row or card per source with the fields above, then a list of unknowns with owners, and the region and vendor flags.

## Verification

- [ ] Every source in the use cases appears in the inventory
- [ ] Change capture and schedule are recorded or marked unknown
- [ ] Region and hosting are recorded for every source
- [ ] No value was invented; unknowns have owners
- [ ] Personal and financial fields are flagged
