# Financial reports

How to produce and check the monthly reporting pack. The `financial-statements-pack` and `ar-aging-report` templates pull these reports from the ERP and store a snapshot in data tables, so dashboards and trends don't depend on any one ERP's report format.

## The reports

| Report | Basis | Pull for | Key checks |
|---|---|---|---|
| Profit and loss (income statement) | Accrual | The month, quarter to date, year to date, and the same month last year | Revenue ties to the revenue recognition schedule; gross margin is in the expected range |
| Balance sheet | Accrual, as of month-end | This month-end and last month-end | Assets = liabilities + equity; cash ties to the bank reconciliations; deferred revenue ties to the rollforward |
| Cash flow statement | Indirect method | The month and year to date | Net change in cash = closing cash − opening cash on the balance sheet |
| AR aging | As of month-end | Buckets: current, 1–30, 31–60, 61–90, 90+ | Total = AR on the balance sheet; no credit balances hidden in the buckets |
| Trial balance | As of month-end | — | Debits = credits; the source for any custom report |

## Snapshot shape

Store each report line in `financial_snapshots`, one row per account per period:

| Column | Example |
|---|---|
| `period` | `2026-11` |
| `report` | `pnl`, `balance_sheet`, `cash_flow`, `ar_aging` |
| `section` | `Revenue`, `Operating expenses`, `Current assets` |
| `account` | `4000 Subscription revenue` |
| `amount` | Number in the reporting currency |
| `source_erp` | `quickbooks`, `xero`, `netsuite`, … |
| `pulled_at` | ISO timestamp |

Map each ERP's report rows to these sections with the section map in the templates skill (`tables/financial_snapshots.md`), so the same dashboard works on every ERP.

## Flux (variance) analysis

1. Compare each line with the prior month and the same month last year.
2. Flag lines where the change exceeds both a percentage threshold (default 10%) and an absolute threshold (default 5,000 in the reporting currency).
3. An agent step drafts a one-line explanation for each flagged line from the evidence (journal entries, new vendors, headcount changes). A person edits and approves it; the model never invents a reason it can't support.

## Reporting pack contents

1. The three statements, with comparison columns.
2. Flux commentary.
3. SaaS metrics (`saas-metrics.md`), tied to revenue.
4. AR aging and DSO.
5. Cash runway: cash balance ÷ average monthly net burn over the last 3 months.
6. Scenario forecast summary.

## Rules

- Pull reports only after the period's close items are signed off, or label the pack **preliminary**.
- Never edit report numbers by hand in the pack. Fix the source entry and pull again.
- Record the ERP, report parameters (basis, dates, currency) and pull time with every snapshot.
