# Data contract: core banking accounts, v0.2 (synthetic)

Synthetic fixture.

Producer: core banking team. Consumers: onboarding analytics. Grain: one row per account per daily delivery. Key: account_id.

| Field | Type | Nullable | Rule | Class |
|---|---|---|---|---|
| account_id | string(12) | No | Unique within a delivery | Confidential |
| customer_id | string | No | | Confidential |
| product_code | string | No | Accepted values from the product list | Internal |
| branch_code | string | No | Must exist in the branch reference | Internal |
| acct_open_dt | date | No | Not in the future | Confidential |
| balance | decimal(18,2) | No | | Confidential |
| status | string | No | OPEN, CLOSED or FROZEN | Internal |
| tax_id | string | No | | Restricted |
| date_of_birth | date | No | | Restricted |
| last_updated | timestamp | Yes | | Internal |

Delivery: files in `landing/core/accounts/`, daily by 05:30 ET, 8,000 to 14,000 rows. Freshness SLA for the curated table: 07:00 ET.
Change rules: removing, renaming or retyping a field is breaking and needs 10 business days' notice.
