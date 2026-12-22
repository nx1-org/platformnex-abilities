# Aggregate results for silver accounts, load of 2026-12-09 (synthetic)

Synthetic fixture. Aggregates from a non-production run; no rows.

Contract: 8,000 to 14,000 rows per delivery; all fields except last_updated required; freshness SLA 07:00 ET.

| Measure | Value |
|---|---|
| Rows in delivery | 10,268 |
| Null account_id | 0 |
| Distinct account_id | 10,240 |
| Null tax_id | 318 |
| Null branch_code | 0 |
| branch_code not in the branch reference | 2 (value 'XX') |
| status outside OPEN, CLOSED, FROZEN | 0 |
| open_date in the future | 7 |
| Load completed at | 2026-12-09 07:42 ET |
