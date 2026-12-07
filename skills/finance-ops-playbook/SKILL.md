---
name: finance-ops-playbook
description: Finance operations playbook for Loopfour covering month-end close, bank, card and statement reconciliation, invoice collections and cash application, the finance support inbox, financial statements, AR aging, SaaS metrics, scenario forecasts and ASC 606 revenue recognition. Use when the user asks how to run or automate any of these, wants a close checklist, or asks what a finance workflow should check or who should approve it.
---

# Finance operations playbook

Use this playbook to decide *what* a finance process must do and check. Use the `finance-workflow-templates` skill to build the workflow, and `build-workflow` for the mechanics of validating and saving it.

## Pick the guide for the task

| The user wants to… | Read |
|---|---|
| Run or automate month-end close, or see the close checklist | [references/month-end-close.md](references/month-end-close.md) |
| Reconcile bank accounts, credit cards, statements or processor payouts against the ERP | [references/reconciliation.md](references/reconciliation.md) |
| Apply customer payments, match remittances to invoices, mark invoices paid, or run dunning | [references/collections-cash-application.md](references/collections-cash-application.md) |
| Handle customer emails to the finance or billing support address | [references/support-inbox.md](references/support-inbox.md) |
| Produce a P&L, balance sheet, cash flow statement, AR aging or a reporting pack | [references/financial-reporting.md](references/financial-reporting.md) |
| Compute MRR, ARR, retention or other SaaS metrics, or model scenarios | [references/saas-metrics.md](references/saas-metrics.md) |
| Recognize revenue under ASC 606, build revenue schedules or roll forward deferred revenue | [references/asc-606.md](references/asc-606.md) |
| Know the approval, idempotency, security and rollout rules for any finance workflow | [references/controls-best-practices.md](references/controls-best-practices.md) |

Always apply [references/controls-best-practices.md](references/controls-best-practices.md) when you build or change a finance workflow.

## How to work

1. **Find out the company's systems first.** Call `list_connections` and `list_integrations` to see which ERP, billing system, bank feed, email and spreadsheet tools are connected. Don't ask the user for what the connections already show.
2. **Check what already exists.** Call `list_workflows`, `list_tables` and `list_dashboards`. Extend an existing workflow or table rather than creating a duplicate.
3. **Agree on the policy before automating.** Confirm thresholds, approvers, cut-off dates, matching tolerances and metric definitions with the user. The references give defaults; the company's controller decides.
4. **Build from a template.** Hand off to the `finance-workflow-templates` skill, which has a template for each process in this playbook and maps it to the company's ERP.
5. **Report in finance terms.** Summaries give amounts with currency, periods, counts of matched and unmatched items, and what needs a person's decision.

## Limits

- These guides describe common practice for SaaS companies. They are not accounting, tax or legal advice. Say so when the user asks for a policy decision, and recommend that their controller or auditor confirm it.
- Never post journal entries, apply payments or email customers without the approval steps the templates include, unless the user explicitly removes them and understands the risk.
