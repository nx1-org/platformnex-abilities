---
name: sf-runbook-generation
description: Drafts an operational runbook for a Salesforce feature or integration (what it does, how to tell it is healthy, known failure modes with symptoms and safe first steps, escalation, and who owns it) for the service owner to accept at handover. Use when a Salesforce feature, Flow, integration or batch job is going live or being handed to support, or an existing runbook is missing or out of date.
metadata:
  id: SF-REL-040
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-operate:slo-alerts-and-runbooks
  risk-tier: T1
  authority: propose
  human-gate: service-owner
  data-classes: internal
  policies: incident-response-policy, business-continuity-and-backup
---

# Salesforce runbook generation

## Overview

A runbook lets someone who did not build the feature keep it running at 3am. Every step must be safe for an on-call person to take, and anything risky must say who approves it. The service owner accepts the runbook at handover.

## When to Use

- A feature, Flow, integration or scheduled job is going live
- Handover from a project team to managed operations
- After an incident showed the runbook was missing or wrong

## Process

1. Read the design record, the components in the release, the deployment notes and any past incidents.
2. Write these sections:
   - **What it does**: in two or three sentences, with the objects, Flows, Apex classes, integrations and schedules involved
   - **Healthy looks like**: what to check (for example, scheduled job status, platform event delivery, integration error records, API usage against limits) and normal values if known
   - **Failure modes**: for each, the symptom a user or monitor sees, the likely cause, how to confirm it, and the safe first step. Common ones are governor-limit errors, record-lock errors, failed callouts or expired credentials, a deactivated user owning automation, and paused or failed Flow interviews
   - **Safe actions vs. approved actions**: which steps on-call may take alone (read logs, retry a failed record) and which need approval (deactivate a Flow, change data in production, redeploy)
   - **Escalation**: who to call, in what order, and the client contact for business impact
   - **Owner and review date**
3. Mark anything you could not confirm from the sources as **To confirm**, with who can confirm it.

## Output

A runbook in the repository's `docs/runbook.md` format if it has one, otherwise the sections above. Marked **Draft for the service owner**.

## Verification

- [ ] Every failure mode has a symptom, a check and a safe first step
- [ ] Steps that change production are marked as needing approval
- [ ] Escalation and owner are named or marked To confirm
- [ ] Nothing unconfirmed is presented as fact
