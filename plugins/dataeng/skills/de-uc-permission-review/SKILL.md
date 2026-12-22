---
name: de-uc-permission-review
description: Reviews Unity Catalog grants, ownership, row filters, column masks and external locations from grant listings or configuration for excess privilege, grants to individuals instead of groups, broad access to restricted data, unmasked sensitive columns and risky storage access, and reports findings by severity for the data owner and security to decide. Use when a pipeline or table adds or changes access, before a release that touches grants, or when someone asks who can read a table or column.
metadata:
  id: DE-SEC-029
  version: 0.1.0
  owner: unassigned
  practice: data-engineering
  extends: harness-verify:security-and-hardening
  risk-tier: T0
  authority: read
  human-gate: data-owner, security-lead
  data-classes: internal, confidential
  policies: access-control-policy, data-classification-and-residency, information-security-policy
---

# Unity Catalog permission review

## Overview

In Unity Catalog, privileges granted on a catalog or schema flow down to everything in it, so one broad grant can expose many tables. This review reads the access model and reports what is risky and why. It never runs `GRANT` or `REVOKE`; recommended changes go through a reviewed change approved by the data owner and security. It can also run on its own as a periodic access review.

## When to Use

- A pipeline or table adds or changes grants
- Before a release that touches access
- "Who can read the tax ID column?"
- A scheduled access review of a catalog

## Process

1. Read what you were given: `SHOW GRANTS` output, grant configuration in code (for example a bundle or Terraform), table ownership, row filter and column mask definitions, and external location and storage credential grants. Say what is missing, for example group membership.
2. Check:
   - **Broad grants**: `ALL PRIVILEGES` or `MANAGE` anywhere; any grant to all account users; privileges on a catalog or schema that give more than the use case needs
   - **Individuals**: grants to named users instead of groups or service principals
   - **Ownership**: tables or schemas owned by a person rather than a group or service principal
   - **Restricted data**: who can `SELECT` tables or columns classified Confidential or Restricted. Map each to the data class from de-data-classification or the policy
   - **Masking**: sensitive columns with no column mask or row filter where the classification requires one
   - **Write access**: `MODIFY` on curated tables for people or groups other than the pipeline's service principal
   - **Storage**: external locations or storage credentials granted widely, which allow bypassing table permissions
   - **Environments**: dev or test principals with access to production catalogs
3. Rate each finding **Critical**, **High**, **Medium** or **Low**, with the reason and the least-privilege fix.
4. Do not run grant or revoke statements, and do not query the restricted data to confirm access.

## Output

Findings by severity (object, principal, privilege, why it matters, fix), then what was not reviewed. Marked **For data owner and security decision**.

## Verification

- [ ] Every broad or individual grant present was reported
- [ ] Restricted columns are mapped to a data class and their masking checked
- [ ] Each finding has a severity, reason and fix
- [ ] What was not reviewed is stated
- [ ] No grant, revoke or query of restricted data was run
