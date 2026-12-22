# Reconciliation aggregates: core accounts delivery vs silver accounts, 2026-12-09 (synthetic)

Synthetic fixture. Aggregates from a non-production run; no rows. Both sides cover the 2026-12-09 delivery.

| Measure | Source delivery | Silver target |
|---|---|---|
| Rows | 10,268 | 10,212 |
| Distinct account_id | 10,240 | 10,212 |
| Sum of balance | 412,550,120.55 | 411,980,004.10 |

Rows rejected by the "open_date not in the future" rule: 7.

Distinct account_id by branch, where the two sides differ:

| Branch | Source | Target |
|---|---|---|
| BR-004 | 512 | 510 |
| BR-017 | 433 | 412 |
| BR-022 | 301 | 296 |

Operations note: the BR-017 branch file was appended to the delivery at 08:12 ET, after the 07:00 load started.
