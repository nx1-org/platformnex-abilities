# Target design and mapping: silver accounts (synthetic)

Synthetic fixture.

Target: `${catalog}.silver.accounts`. Grain: one row per account, current state. Key: account_id.
Deduplication: a delivery may contain the same account twice; keep the row with the latest last_updated, and when last_updated is empty, the last row in the file.
Restricted fields tax_id and date_of_birth are not carried to silver.

| Target column | Source | Rule | Failed conversion |
|---|---|---|---|
| account_id | bronze.core_accounts.account_id | TRIM | Reject row |
| customer_id | customer_id | TRIM | Reject row |
| product_code | product_code | UPPER(TRIM) | Keep, flag |
| branch_code | branch_code | UPPER(TRIM) | Keep, flag |
| open_date | acct_open_dt | Cast to date | Reject row |
| balance | balance | Cast to decimal(18,2) | Reject row |
| status | status | UPPER(TRIM) | Keep, flag |
| source_updated_at | last_updated | Cast to timestamp | Null |
| loaded_at | ingestion metadata | Load timestamp from bronze | n/a |

Quality rules: account_id not null and unique; open_date not in the future (reject); status in OPEN, CLOSED, FROZEN.
Load: incremental MERGE on account_id.
