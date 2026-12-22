# Requirements baseline: account onboarding (synthetic)

Synthetic fixture. "Example Bank" and all values are invented.

| ID | Statement | Type | Source | Status |
|---|---|---|---|---|
| R-001 | Account Source has four new values: Digital banking sign-up, Branch walk-in, Professional advisor referral, Acquisition or portfolio transfer | Functional | Workshop 2 [00:05] | Approved |
| R-002 | Account Source is required when a branch officer creates an account; existing accounts without a source are unchanged | Functional | Workshop 2 [00:07]-[00:09] | Approved |
| R-003 | SMS consent is stamped on the Contact with the consent date and the source channel | Data | Workshop 2 [00:12] | Approved |
| R-004 | All customer data, including data sent to other systems, stays in Canada | Non-functional | Workshop 2 [00:18] | Approved |
| R-005 | Only compliance reviewers can change KYC review status; branch officers can view it | Security and access | Workshop 2 [00:21]-[00:24] | Draft (conflict open between branch operations and compliance) |
| R-006 | Consent captured in the mobile app is sent to Salesforce | Integration | Workshop 2 [00:14]-[00:15] | Draft (to be confirmed by the digital team) |
