# Expected schema: core banking accounts, from contract v0.2 (synthetic)

Synthetic fixture. Positional CSV, header row.

| Position | Field | Type | Nullable |
|---|---|---|---|
| 1 | account_id | string | No |
| 2 | customer_id | string | No |
| 3 | product_code | string | No |
| 4 | branch_code | string | No |
| 5 | acct_open_dt | date | No |
| 6 | balance | decimal(18,2) | No |
| 7 | status | string | No |
| 8 | tax_id | string | No |
| 9 | date_of_birth | date | No |
| 10 | last_updated | timestamp | Yes |
