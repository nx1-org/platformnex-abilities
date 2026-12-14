# FinOps and cost policy

| Owner | Approver | Version | Effective | Next review |
|---|---|---|---|---|
| _name, role_ | _name, role_ | 0.1 draft | _date_ | _+12 months_ |

Cost is a primary design factor for every DevOps change, decided with the same
weight as correctness and security, and checked against billing after it ships.

## Rules

1. **Cost first.** Every plan, ADR and pull request that touches infrastructure,
   GitOps, Kubernetes, CI/CD, data or platform services starts with a Cost
   section: today's cost from billing, the expected CA$/month change, the worst
   case and its hard ceiling, cheaper options considered, and the date billing
   will confirm it. A change with no cost effect says so in one line.
   *Mechanism:* the `pnx-harness:pr` skill and its `cost-section.md` template; the
   `pnx-harness:adr` template; the guard hook warns when `gh pr create` has no
   Cost section.
2. **Approval for new spend.** New recurring or open-ended spend, or anything
   over CA$150 a month, has the budget owner's approval recorded in the issue or
   pull request before it ships. Prod changes also need a second person.
   *Mechanism:* pull request review **(manual)**.
3. **Defaults.** Unless the plan says why not:

   | Area | Default |
   |---|---|
   | Non-prod Kubernetes | Spot ComputeClass; requests from measured p95; HPA min 1; scale to zero out of hours where the team agrees |
   | Prod Kubernetes | Requests from measurement; HPA on CPU |
   | New clusters, projects, instances | Reuse a shared cluster, database or cache first; a new one states its cost and why sharing does not work |
   | Databases and caches | Smallest tier that fits measured use; HA only where an SLO needs it; no premium edition or cache without a measured need |
   | Serverless | min-instances 0 unless latency needs it; CPU only during requests; a max-instances cap |
   | Schedules, polling, retries | Once a day unless proven otherwise; backoff and a retry cap |
   | Queries and scans | Partition or date filter, dry run, bytes cap |
   | Logs, metrics, storage, artifacts | Retention, lifecycle and cleanup policies set; no metric nobody reads |
   | Labels | `product`, `env` and `owner` on every resource that can carry them |

4. **Guardrails.** Spend is bounded technically, not by intention:

   | Guardrail | Where | Mode |
   |---|---|---|
   | Billing budget per project, alerts at 50/90/100% actual and 100% forecast | IaC | Alert |
   | LimitRange and ResourceQuota on every non-prod namespace | GitOps | Enforced by Kubernetes |
   | Admission policies: Spot for dit, requests required, replica cap, no LoadBalancer Services in non-prod | GitOps (ValidatingAdmissionPolicy) | Warn and audit first, then deny |
   | Quotas: BigQuery query bytes per day, Cloud Run max instances; org constraints on non-prod Cloud SQL tiers and VM machine types | IaC | Enforced |

   A change must fit the guardrails. Raising one is its own pull request with a
   Cost section and the budget owner's approval. Working around a guardrail is
   prohibited.
5. **Stop the bleed.** New spend is found and contained weekly, and on any budget
   alert or daily FinOps report flag, without waiting for the savings plan.
   *Mechanism:* the `pnx-harness:stop-the-bleed` skill; the daily FinOps report.
6. **Measured, not claimed.** A saving counts as delivered only when billing
   shows it; until then it is "awaiting billing". New costs and savings are shown
   side by side in the weekly cost report and the savings dashboard.
   *Mechanism:* the cost board and weekly report **(manual)**.

## Exceptions

As in the [policies README](README.md): a `policy-exception` issue with the
reason, the compensating control and an expiry of at most 90 days, approved by
the budget owner.
