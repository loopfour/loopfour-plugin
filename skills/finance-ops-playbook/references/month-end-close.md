# Month-end close checklist

A five-business-day close for a SaaS company. Adjust the day targets to the company's calendar. Each line names its owner role, the evidence a reviewer needs to sign it off, and the Loopfour template that automates it (see the template catalog in the `finance-workflow-templates` skill).

The `month-end-close-tracker` template loads this checklist into the `close_checklist` data table each period, so every item has a status, an assignee, an evidence link and a reviewer sign-off.

> This checklist is a starting point, not accounting advice. The company's controller should review and adapt it before use.

## Before close (last 3 business days of the month)

| # | Task | Owner | Evidence | Template |
|---|---|---|---|---|
| P1 | Send the close calendar and cut-off dates to the team. | Controller | Calendar sent | `month-end-close-tracker` |
| P2 | Remind teams to submit expense reports, bills and purchase orders before cut-off. | AP lead | Reminder sent | `month-end-close-tracker` |
| P3 | Confirm all customer contracts signed this month are in the billing system. | Billing | Contract list vs billing list | `asc606-contract-intake` |
| P4 | Run final invoicing for the month (usage, one-off fees, renewals). | Billing | Invoice register | — |
| P5 | Clear the unapplied-cash and remittance inbox backlog. | AR lead | Cash application log | `remittance-cash-application` |

## Day 1: cash and subledgers

| # | Task | Owner | Evidence | Template |
|---|---|---|---|---|
| D1.1 | Import bank and credit card transactions to the last day of the month. | Staff accountant | Transaction count per account | `bank-card-reconciliation` |
| D1.2 | Reconcile every bank account to its statement balance. | Staff accountant | Reconciliation report, zero unexplained difference | `bank-card-reconciliation`, `statement-reconciliation` |
| D1.3 | Reconcile every credit card to its statement; code and receipt every charge. | Staff accountant | Card reconciliation, missing-receipt list | `bank-card-reconciliation` |
| D1.4 | Reconcile payment processor payouts (fees, refunds, disputes) to bank deposits and the clearing account. | Staff accountant | Payout reconciliation | `payout-reconciliation` |
| D1.5 | Apply all customer payments received to invoices. | AR lead | Cash application log, unapplied cash = 0 or explained | `remittance-cash-application` |

## Day 2: revenue and receivables

| # | Task | Owner | Evidence | Template |
|---|---|---|---|---|
| D2.1 | Reconcile billing system invoices to ERP AR (count and total). | Revenue accountant | Tie-out | `ar-aging-report` |
| D2.2 | Run the revenue recognition schedule and post the recognition journal entry. | Revenue accountant | Schedule, posted JE | `asc606-monthly-recognition` |
| D2.3 | Roll forward deferred revenue: opening + billings − recognized = closing; tie to the balance sheet. | Revenue accountant | Rollforward | `asc606-monthly-recognition` |
| D2.4 | Review contract modifications, credits and refunds for revenue impact. | Revenue accountant | Modification log | `asc606-contract-intake` |
| D2.5 | Review AR aging; assess the allowance for doubtful accounts. | Controller | Aging report, allowance memo | `ar-aging-report` |

## Day 3: expenses and accruals

| # | Task | Owner | Evidence | Template |
|---|---|---|---|---|
| D3.1 | Post accruals for goods and services received but not billed. | Staff accountant | Accrual schedule | — |
| D3.2 | Post prepaid amortization (software, insurance, rent). | Staff accountant | Prepaid schedule tied to GL | — |
| D3.3 | Post payroll, benefits and commission accruals; amortize capitalized commissions. | Payroll / revenue accountant | Payroll register, commission schedule | — |
| D3.4 | Post depreciation and amortization. | Staff accountant | Fixed asset schedule | — |
| D3.5 | Record intercompany charges and confirm balances net to zero. | Controller | Intercompany tie-out | — |

## Day 4: review and reporting

| # | Task | Owner | Evidence | Template |
|---|---|---|---|---|
| D4.1 | Reconcile every balance sheet account to a supporting schedule. | Staff accountant | Account reconciliations signed | `bank-card-reconciliation` |
| D4.2 | Produce the P&L, balance sheet and cash flow statement. | Controller | Statements | `financial-statements-pack` |
| D4.3 | Flux analysis: explain P&L and balance sheet movements above the threshold (for example 10% and a fixed amount). | Controller | Variance commentary | `financial-statements-pack` |
| D4.4 | Compute SaaS metrics (MRR, ARR, NRR, GRR, churn) and tie MRR to recognized subscription revenue. | FP&A | Metrics snapshot, tie-out | `saas-metrics-snapshot` |
| D4.5 | Update scenario forecasts (base, upside, downside). | FP&A | Scenario outputs | `scenario-forecast` |

## Day 5: sign-off and lock

| # | Task | Owner | Evidence | Template |
|---|---|---|---|---|
| D5.1 | Controller reviews all reconciliations and journal entries above the review threshold. | Controller | Sign-offs in `close_checklist` | `month-end-close-tracker` |
| D5.2 | CFO approves the financial statements. | CFO | Approval record | `month-end-close-tracker` |
| D5.3 | Lock the period in the ERP. | Controller | Period lock date | — |
| D5.4 | Send the management reporting pack. | Controller | Pack sent | `financial-statements-pack` |
| D5.5 | Hold a close retrospective: record late items and what to automate next. | Controller | Notes | — |

## Review checklist for every reconciliation

- The balance per the source (bank, card, processor, subledger) equals the balance per the ERP, or every difference is listed.
- Each reconciling item has a date, amount, description, owner and expected clearing date.
- No reconciling item is older than 60 days without an explanation.
- The preparer and the reviewer are different people.
- Evidence (statement, report export) is attached or linked.
