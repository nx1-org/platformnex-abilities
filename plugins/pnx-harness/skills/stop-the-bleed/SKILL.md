---
name: stop-the-bleed
description: Finds new or growing cloud spend and contains it fast while longer-term savings work continues, by ranking cost increases from the billing data, sorting each into planned, mistake or growth, and proposing the quickest safe containment as a pull request with a board item. Use when spend jumped, a budget alert or the daily FinOps report flags a line, the weekly cost review is due, or someone asks why the bill went up.
---

# Stop the bleed

## Overview

Savings work takes weeks; new cost arrives daily. In our December 2026 review, about CA$3,000 a month of new cost cancelled out CA$3,300 of delivered savings. This skill runs alongside the savings plan: find what started costing more, contain it within days, and record it so the plan and the dashboard show savings and new cost side by side.

Containment is always a proposal: a pull request through the GitOps or IaC repository, or an issue for a person. You never change a cluster, project or billing setting yourself.

## When to Use

- The daily FinOps report, a budget alert or an anomaly from `platform-signals` names a cost line
- The weekly cost review
- "Why did the bill go up?", "what is new this week?"
- Before a savings plan is reported, so new cost is shown next to it

Not for: a single change's estimate and ceiling (use `harness-operate:cost-review`). Cost-first rules for new work are in the FinOps and cost policy (`engineering-harness/policies/finops-and-cost-policy.md`).

## Process

### 1. Get the numbers (read-only)

1. Prefer the platformnex MCP finops tools through `pnx-harness:platform-signals`: current month cost, cost by service, component cost, anomalies.
2. For detail they lack, query the billing export that the daily FinOps report reads (ADR-0104). Always:
   - `bq query --dry_run` first, then `--maximum_bytes_billed`;
   - filter `_PARTITIONTIME` and `usage_start_time` to the window you need;
   - net cost = `cost` + the sum of `credits.amount`; exclude `cost_type = 'tax'`;
   - use Toronto days (`DATE(usage_start_time, 'America/Toronto')`); the newest day is still filling, so compare complete days only.
3. Compare the last 7 complete days with the 7 before, and the last complete day with the same weekday a week earlier. Break the change down by service, project, then resource or Kubernetes namespace (`k8s-namespace` label in the resource-level export).
4. If a guard hook blocks a read (for example a command that names a production project), stop and give the human the command to run.

### 2. Rank and classify

List every line that rose by more than CA$5 a day (≈ CA$150 a month), largest first. For each, say:

| Field | Content |
|---|---|
| What | service, project, resource or namespace |
| Change | CA$/day before → after, ≈ CA$/month |
| Since | first day it rose; the deploy, merge or schedule change that lines up |
| Kind | **Planned** (an approved change; link it), **Mistake** (a loop, a scan, a missing filter, something left on), or **Growth** (real usage) |

Do not guess a cause. If nothing lines up, the kind is "Unknown" and the next step is to find out.

### 3. Contain, fastest safe step first

For each Mistake or Unknown, propose the smallest change that stops the spend, in this order:

1. **Switch it off where it is not needed**: scale a non-prod workload to zero, pause a schedule or DAG, disable a trigger, set a kill switch.
2. **Cap it**: a quota, `max-instances`, a ResourceQuota or LimitRange, a BigQuery bytes quota, a retry limit.
3. **Make it cheaper**: Spot for non-prod, a smaller request, min-instances 0, a log exclusion, a lifecycle or retention rule, a partition filter.
4. **Fix the cause**: the loop, the polling interval, the unfiltered query.

Each step is a pull request (`pnx-harness:pr`) or, for a prod change, a request to the owner with a second approver. Say the expected CA$/month and the date billing will show it.

Planned costs are not contained, but check that the approval recorded an estimate and a ceiling; if not, raise it with the owner. Growth gets a forecast and goes to the owner and the budget review.

### 4. Record it

- One issue per new cost of CA$150 a month or more on the cost board, label `cost-savings`, with the fields the board uses (Environment, Team, Blocker, Saving low/high). Name the cost first: "New cost: <what> +CA$X/month since <date>".
- Add the line to the "new costs" list of the weekly cost report and the savings-vs-new-cost dashboard.
- When containment ships, record the expected saving as "awaiting billing" until a week of billing confirms it; then move it to delivered with the measured figure.

### 5. Check the guardrails

Ask why the guardrails did not stop it: the budget alert, namespace caps, admission policies, quotas. If a guardrail was missing or too loose, propose tightening it in the same issue. A cost that no guardrail could have caught is a gap worth one line in the report.

## Common Rationalizations

| Rationalization | Reality |
|---|---|
| "It is only CA$10 a day." | CA$300 a month, every month, and it compounds with the next one. |
| "It will settle down." | Look at a week of complete days before saying so. |
| "We will fix it in the savings plan." | The plan takes weeks. Contain now, fix later. |
| "It is non-prod, nobody is affected." | Non-prod spend is the easiest to switch off; that is why it comes first. |

## Red Flags

- A cost line rising for two weeks with no issue
- A containment applied by hand instead of through a pull request
- A saving reported as delivered before billing shows it
- Billing queries without a dry run or a bytes cap

## Verification

- [ ] Figures come from the billing data or the finops tools, with the window and the source stated
- [ ] Every rise over CA$5 a day is listed with its kind, and unknown causes say so
- [ ] Each Mistake or Unknown has a containment proposed as a pull request or an owner request
- [ ] New costs of CA$150 a month or more have a board issue and appear in the report and dashboard
- [ ] Nothing was changed outside a pull request
