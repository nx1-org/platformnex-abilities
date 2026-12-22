---
name: de-schema-validation
description: Compares a dataset's actual schema (columns, types, nullability, keys) with its data contract or the previous version, classifies each difference as compatible or breaking, and says which downstream tables and jobs are affected. Use when a source schema may have changed, before ingesting a new delivery or version, when a load fails with a schema or type mismatch, or as a check in a pipeline.
metadata:
  id: DE-QA-019
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: none
  risk-tier: T0
  authority: read
  human-gate: data-engineer
  data-classes: internal, confidential
  policies: data-classification-and-residency
---

# Schema validation

## Overview

Schema drift is the most common cause of broken pipelines. This check compares what arrived with what was promised and says whether the change is safe. It reads schemas and metadata only, never data values, and changes nothing. A breaking change goes back to the source owner under the contract's change rules.

## When to Use

- Before ingesting a new delivery, file version or API version
- A load failed with a schema, type or column mismatch
- As a pipeline check after ingestion
- A source owner announces a change

## Process

1. Get the expected schema from the data contract, or the previous version of the table, and the actual schema from the new file header, the table (`DESCRIBE TABLE`) or the source's metadata.
2. Compare column by column: added, removed, renamed (same position or meaning, new name), type changed, nullability changed, key changed, order changed for positional formats such as CSV.
3. Classify each difference:
   - **Compatible**: a new nullable column, widening a type (int to bigint)
   - **Breaking**: removed or renamed column, narrowing or changing a type, a nullable key, a change in the key, column order change in positional files
   - **Unclear**: a change in meaning cannot be seen from the schema alone; say so
4. Check new columns against the data classes: a new field that looks like personal or financial data (for example a tax ID or date of birth) needs classification before it is ingested.
5. List the downstream tables, mappings and jobs that use any changed column, from the mapping or lineage you have. Say what lineage was not available.
6. Recommend: proceed, proceed and update the contract, or stop and raise with the source owner.

## Output

A difference table (column, expected, actual, classification), the affected downstream items, classification flags for new fields, and the recommendation.

## Verification

- [ ] Every difference is listed and classified
- [ ] Breaking changes are not described as safe
- [ ] New fields that may be personal data are flagged for classification
- [ ] Affected downstream items are named, or missing lineage is stated
- [ ] No data values were read or copied, and nothing was changed
