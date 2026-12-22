# Source inventory, partial (synthetic)

Synthetic fixture.

| Source | Owner | Access | Format | Schedule | Volume | Change capture | Region | Notes |
|---|---|---|---|---|---|---|---|---|
| Core banking accounts | Core banking team (Sam Lee) | Files landed in cloud storage, path `landing/core/accounts/` | CSV with header, comma, UTF-8 | Daily, around 05:00 ET | About 10,000 rows per day | Daily delta of new and changed accounts; `last_updated` not always set | Canada | Contains tax ID and date of birth |
| Salesforce onboarding | Product owner (Priya Nair) | API | JSON | Unknown | Unknown | Unknown | Unknown | Objects: onboarding application, KYC review |
| Branch reference | Branch operations | Spreadsheet | XLSX | Ad hoc | About 120 rows | Full replace | Unknown | Maintained by hand |
