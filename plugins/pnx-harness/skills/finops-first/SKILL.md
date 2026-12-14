---
name: finops-first
description: Makes cost a primary part of every DevOps plan, design, ADR and pull request, by stating today's cost from billing, the expected monthly change, the worst case and its ceiling, cheaper options considered, and the date billing will confirm it, and by applying the organisation's cost defaults and guardrails. Use when planning, designing or opening a pull request for infrastructure, GitOps, Kubernetes, CI/CD, data or platform changes, or when choosing between options that run on paid resources.
---

# FinOps first

## Overview

Every infrastructure decision is also a spending decision. If cost is an afterthought, savings found in one place are spent again somewhere else, and we only notice on the invoice. Here cost is the first section of a plan, design or pull request, decided with the same weight as correctness and security, and checked against billing after it ships.

`harness-operate:cost-review` covers how to estimate and cap one change. This skill makes that the default for all DevOps work and adds our own defaults, guardrails and records.

## When to Use

- Writing a plan, design, ADR or pull request for infrastructure, GitOps overlays, Kubernetes, CI/CD, data pipelines, observability or platform services
- Comparing options that run on paid resources
- Any change that adds, resizes, schedules or removes a cloud resource
- Raising a guardrail: a budget, quota, namespace cap or admission policy

Not for: finding and containing new spend that already happened (use `pnx-harness:stop-the-bleed`). A change with no cost effect (docs, a refactor with the same resources) still gets the Cost section, saying "no cost change" and why.

## Process

### 1. Cost first

Put a Cost section at the top of the plan, ADR or pull request description, before the design. Use `cost-section.md` in this skill's directory. It holds:

- **Today**: what the affected resources cost now, from billing (`pnx-harness:platform-signals` finops tools, or the billing export), with the window. Say "new resource" when there is none.
- **Change**: expected CA$/month after the change, as a range, with the arithmetic and the unit prices' source.
- **Worst case and ceiling**: what a loop, a scale-out or a mistake could cost, and the hard cap that stops it (quota, max replicas, max instances, bytes cap, budget).
- **Options**: at least one cheaper option and why it was or was not chosen. "Do nothing" counts.
- **Check**: the date billing should show the effect, and who looks.
- **Board**: the cost board issue, when the change is a saving or a new cost of CA$150 a month or more.

Unknown prices or volumes are written as unknown, never guessed.

### 2. Apply the defaults

Choose these unless the plan says why not:

| Area | Default |
|---|---|
| Non-prod Kubernetes | Spot ComputeClass; requests sized from measured p95 (1.3× CPU, memory from p95 and max); HPA min 1; scale to zero out of hours where the team agrees |
| Prod Kubernetes | Requests from measurement, HPA on CPU, no request without a reason; PDB rules unchanged |
| New clusters, projects, instances | Reuse a shared cluster, database or Redis first; a new one needs its cost and the reason sharing does not work |
| Databases and caches | Smallest tier that fits measured use; HA only where an SLO needs it; no premium edition or cache without a measured need |
| Serverless | min-instances 0 unless latency needs it; CPU only during requests; a max-instances cap |
| Schedules and polling | Once a day unless proven otherwise; backoff and a retry cap |
| Queries and scans | Partition or date filter, dry run, bytes cap, cached results |
| Logs, metrics, storage | Retention and lifecycle set; exclusions for noisy logs; no metric family nobody reads; small objects stay in one storage class |
| Artifacts | Cleanup policy (keep the last N, delete untagged) |
| Labels | `product`, `env` and `owner` on every resource that can carry them, so billing can attribute it |

### 3. Fit the guardrails

The organisation runs cost guardrails: per-project budgets with alerts, CPU and memory caps on non-prod namespaces, admission policies (Spot for dit, requests required, replica limits, no load balancers in non-prod) and quotas (BigQuery bytes, Cloud Run instances, database tiers, machine types). A change must fit them. If it cannot, raising the guardrail is its own pull request with its own Cost section and the budget owner's approval. Never work around a guardrail.

### 4. Approval

New recurring or open-ended spend, or anything over CA$150 a month, needs the budget owner's approval before it ships, recorded in the issue or pull request. Prod changes also need a second person, as always.

### 5. After it ships

On the Check date, compare billing with the estimate and write the result on the issue or pull request. A saving counts as delivered only when billing shows it; until then it is "awaiting billing".

## Common Rationalizations

| Rationalization | Reality |
|---|---|
| "Cost is the FinOps team's job." | The person who designs the change decides most of its cost. |
| "It is non-prod, it is cheap." | Non-prod is more than half of our Autopilot pod spend. |
| "We will right-size later." | Later rarely comes; measure now or start small with an HPA. |
| "We cannot know the cost yet." | Give a range and a ceiling, and say what is unknown. |
| "The guardrail is in the way." | Then raise it in a reviewed pull request with a Cost section, not around it. |

## Red Flags

- A plan or pull request without a Cost section, or with "TBD"
- A new cluster, database, cache or always-on service with no comparison to sharing
- No ceiling on something that scales, loops or retries
- A saving claimed before billing shows it

## Verification

- [ ] The Cost section is first and has today, change, worst case and ceiling, options, check date
- [ ] Figures cite billing or a price list; unknowns are marked unknown
- [ ] The defaults were applied, or the plan says why not
- [ ] The change fits the guardrails, or a separate pull request raises one with approval
- [ ] Spend over CA$150 a month or open-ended spend has the budget owner's approval recorded
- [ ] A check date and an owner are set
