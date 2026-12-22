---
name: sf-permission-review
description: Reviews Salesforce profiles, permission sets, permission set groups, sharing settings and field-level security in metadata or an org export for excess privilege, sensitive-field exposure, risky system permissions and departures from least privilege, and reports findings by severity for security to decide. Use when a change adds or alters permissions, sharing or field access, before a release that touches access, or when someone asks who can see or edit what.
metadata:
  id: SF-SEC-031
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-verify:security-and-hardening
  risk-tier: T0
  authority: read
  human-gate: security-lead
  data-classes: internal, confidential
  policies: access-control-policy, data-classification-and-residency, information-security-policy
---

# Salesforce permission review

## Overview

Many Salesforce orgs grew their access model over years of admin changes, so excess privilege is common. This review reads the access model and reports what is risky and why. It never changes permissions, and access changes it recommends go through a reviewed change with the security lead's approval. It can run on its own, for example as part of a periodic org assessment.

## When to Use

- A change adds or modifies a profile, permission set, sharing rule or field permission
- Before a release that touches access
- "Who can see this field?" or "is this user over-privileged?"
- A scheduled access review of an org

## Process

1. Read the metadata you were given (`*.permissionset-meta.xml`, `*.profile-meta.xml`, sharing rules, object settings) or an access export. Say what is not included, for example user assignments or the org-wide defaults.
2. Check:
   - **High-risk system permissions**: Modify All Data, View All Data, Author Apex, Customize Application, Manage Users, API Enabled on non-integration users, password-policy exemptions
   - **Object access**: View All or Modify All on objects holding Confidential or Restricted data
   - **Field-level security**: who can read or edit sensitive fields (identity, tax, financial, health). Map each to the data class in the classification policy
   - **Sharing**: org-wide defaults more open than the requirement; sharing rules granting broad access
   - **Guest and community users**: any access to internal records
   - **Model**: access granted through profiles where a permission set would do; permission sets with no clear role
3. Compare against the role the permission set is meant for, from the requirement or its description. If no role is stated, say the intent is unknown.
4. Rate each finding **Critical**, **High**, **Medium** or **Low** with the reason and the least-privilege fix.
5. Do not modify metadata or run anything against an org.

## Output

Findings by severity with file or setting, the access granted, why it matters and the suggested fix. Then what was not reviewed. Marked **For security lead decision**.

## Verification

- [ ] Every high-risk system permission present was reported
- [ ] Sensitive fields were mapped to a data class
- [ ] Each finding has a severity, reason and fix
- [ ] What was not reviewed is stated
- [ ] No permission was changed
