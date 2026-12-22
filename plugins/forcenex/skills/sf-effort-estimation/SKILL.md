---
name: sf-effort-estimation
description: Estimates effort for Salesforce stories or a feature as a low, likely and high range per work item, built bottom-up from design, build, test, deployment and review activities, with every assumption and risk stated. Use when someone needs an estimate, a sizing, an effort range or a work breakdown for Salesforce work, including a change request.
metadata:
  id: SF-EST-015
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-define:planning-and-task-breakdown
  risk-tier: T1
  authority: propose
  human-gate: delivery-manager
  data-classes: internal, confidential
  policies: ai-acceptable-use-policy
---

# Salesforce effort estimation

## Overview

An estimate is a range with its assumptions, never a single number. It includes the human review and rework time that agent-assisted delivery still needs, because leaving that out makes the margin look better than it is. The delivery manager accepts or changes it; this skill never commits a figure to a client.

## When to Use

- Sizing stories, a feature or a release
- Estimating a change request, with sf-sow-variance-check for the scope question
- Re-estimating after the design changed

## Process

1. Work from stories with acceptance criteria and, ideally, an approved design option. If the design is not chosen, estimate each option separately or widen the range and say why.
2. Break each item into activities: design and review, configuration or metadata, Flow or Apex, test classes, functional and UAT support, data migration, deployment and release evidence, documentation.
3. Estimate each activity in hours as low, likely and high. Add the human review and rework time for agent-produced work as its own line.
4. Note what drives the range: unknown existing automation, integration partners, data volume, licences, client availability for UAT.
5. List assumptions in plain words ("assumes the core banking API is available in a sandbox by sprint 2"). An estimate without assumptions is not finished.
6. Total each item and the whole, and give the likely total and the range.
7. If a historical baseline for similar work exists, compare against it and say how you did. If none exists, say the estimate is uncalibrated.

## Output

A table per item: activity, low, likely, high, notes. Then totals, assumptions, risks, and whether it is calibrated. Marked **Draft for the delivery manager**.

## Verification

- [ ] Every item has a low, likely and high figure
- [ ] Review and rework time is a separate line
- [ ] Assumptions and range drivers are listed
- [ ] Calibrated or uncalibrated is stated
- [ ] No figure is presented as committed to a client
