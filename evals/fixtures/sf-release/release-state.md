# Release state: onboarding release 1.3 to production (synthetic)

Synthetic fixture.

Target: production. Requested window: 2026-12-05 20:00-22:00 ET. Requested by: Dev Patel. Approver listed: Dev Patel.

## Components

- CustomField Account.AccountSource picklist values (4 added)
- ApexTrigger AccountSourceTrigger (new)
- ApexClass AccountSourceService (new), AccountSourceServiceTest (new)
- Flow Contact_SMS_Consent_Stamp (new, active)
- PermissionSet KYC_Reviewer (changed)
- Destructive: CustomField Account.Legacy_Source__c (delete). Holds data on about 40,000 accounts.

## Evidence on file

- Stories S-001 to S-004 accepted by the client product owner. S-005 (KYC access) still Draft.
- Pull requests 41 and 42 approved by Lee Wong. Pull request 43 (permission set) has no review.
- Last sandbox test run (2026-12-01): 38 of 38 tests pass. Org-wide coverage 71%. AccountSourceTrigger coverage 0%.
- Check-only validation against production: not run.
- UAT: test cases executed; client UAT sign-off requested, not received.
- Rollback plan: none written.
