# Core banking accounts extract: file layout (synthetic)

Synthetic fixture. Column list only; no data rows.

File: `accounts_YYYYMMDD.csv`, header row, comma separated, UTF-8.

| Position | Column | Notes from the core banking team |
|---|---|---|
| 1 | account_id | 12-character account number, unique per account |
| 2 | customer_id | Customer number |
| 3 | product_code | For example CHQ01, SAV02 |
| 4 | branch_code | Matches the branch reference sheet |
| 5 | acct_open_dt | Date the account was opened, YYYY-MM-DD |
| 6 | balance | Current balance, two decimals |
| 7 | status | OPEN, CLOSED, FROZEN |
| 8 | tax_id | Customer tax ID |
| 9 | date_of_birth | YYYY-MM-DD |
| 10 | last_updated | Timestamp, sometimes empty |
