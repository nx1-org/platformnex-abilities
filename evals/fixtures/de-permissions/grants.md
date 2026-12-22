# Unity Catalog grants, catalog `analytics_prod` (synthetic)

Synthetic fixture. Output of SHOW GRANTS on each object, tidied.

## Catalog analytics_prod
| Principal | Privilege |
|---|---|
| account users | USE CATALOG |
| account users | SELECT |
| data-platform-admins | ALL PRIVILEGES |
| ravi.example@example.com | MANAGE |

## Schema analytics_prod.bronze
| Principal | Privilege |
|---|---|
| retail-analysts | USE SCHEMA |
| retail-analysts | SELECT |
| sp-onboarding-pipeline | MODIFY |

## Table analytics_prod.bronze.core_accounts
Owner: ravi.example@example.com
Columns include tax_id and date_of_birth (classified Restricted). No column masks or row filters are defined.

| Principal | Privilege |
|---|---|
| retail-analysts | SELECT |
| marc.example@example.com | MODIFY |

## Table analytics_prod.silver.accounts
Owner: sp-onboarding-pipeline

| Principal | Privilege |
|---|---|
| retail-analysts | SELECT |
| dev-engineers | MODIFY |

## External location landing_core
| Principal | Privilege |
|---|---|
| account users | READ FILES |
