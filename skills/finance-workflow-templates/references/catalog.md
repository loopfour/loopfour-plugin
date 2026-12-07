# Template catalog

Each template is a portable workflow file (`loopfour.workflow-export.v1`) in `templates/`. QuickBooks is the default ERP; Xero versions are in `variants/xero/`, and [erp-adapters.md](erp-adapters.md) covers the others. "Placeholders" are values in angle brackets that you must replace; every other setting has a working default.

The checklist codes refer to the close checklist in the `finance-ops-playbook` skill.

## Month-end close

### `month-end-close-tracker`
- **Does:** on the 1st, creates the month's 30 close tasks in `close_checklist`, with owners and business-day due dates, and announces the close in Slack. Re-running it adds only missing tasks; it never resets a task's status.
- **Trigger:** schedule, 1st of the month 13:00 UTC.
- **Systems:** Slack.
- **Settings:** `slack_channel`, and `owners` (a role → email map).
- **Placeholders:** `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `close_checklist` / `close-status`.
- **Checklist:** P1, D5.1.

### `month-end-close-status`
- **Does:** each weekday in the first two weeks, posts done/open/overdue close tasks to Slack.
- **Trigger:** schedule, weekdays at 14:00 UTC. It posts only during the first 14 days of the month.
- **Systems:** Slack.
- **Settings:** `slack_channel`.
- **Placeholders:** `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `close_checklist` / `close-status`.

## Reconciliation

### `bank-card-reconciliation`
- **Does:** on the 2nd, matches last month's bank or card transactions (Plaid) to the ERP account. It uses four rules (reference, exact, date window, many-to-one) and detects sign conventions automatically. It logs every unmatched item and a run summary.
- **Trigger:** schedule, 2nd of the month.
- **Systems:** Plaid, ERP, Slack.
- **Settings:** `erp`, `erp_company_id`, `erp_account_id`, `account_label`, `source` (`bank` or `card`), `currency`, `window_days` (use 5 for cards), `owner`.
- **Placeholders:** `<PLAID_CONNECTION_ID>`, `<PLAID_ACCOUNT_ROW_ID>`, `<ERP_BANK_OR_CARD_ACCOUNT_ID>`, `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `recon_exceptions`, `recon_runs` / `reconciliation`.
- **Checklist:** D1.1–D1.3, D4.1.
- **Scope:** one workflow per account; duplicate it for each.

### `statement-reconciliation`
- **Does:** when a statement PDF is forwarded to the workflow's inbox, extracts it and checks that opening balance + lines = closing balance. If it adds up, it reconciles against the ERP; if not, it flags the statement for a person.
- **Trigger:** inbound email, with a PDF attached and from an allow-listed sender.
- **Systems:** ERP, Slack, AI agent.
- **Settings:** same as bank reconciliation.
- **Placeholders:** `<ERP_ACCOUNT_ID_FOR_THIS_STATEMENT>`, `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`. Replace the example allow-list address with the bank's sender address.
- **Tables / dashboard:** `recon_exceptions`, `recon_runs` / `reconciliation`.
- **Checklist:** D1.2, D1.3.

### `payout-reconciliation`
- **Does:** daily, summarizes yesterday's Stripe charges, refunds, fees and payouts, and matches payouts to bank deposits.
- **Trigger:** schedule, daily.
- **Systems:** Stripe, Plaid, Slack.
- **Settings:** `account`, `currency`, `window_days`, `owner`.
- **Placeholders:** `<PLAID_CONNECTION_ID>`, `<PLAID_ACCOUNT_ROW_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `recon_exceptions` / `reconciliation`.
- **Checklist:** D1.4.
- **Limit:** it reads at most 100 balance transactions a day. The summary says if more were skipped; for higher volume, page with `startingAfter`.

## Collections and cash

### `remittance-cash-application`
- **Does:** when remittance advice is forwarded to the workflow's inbox, extracts the invoice lines and matches them to open ERP invoices. Duplicate invoice numbers, nonpositive amounts and unknown or mismatched currencies stop the run for review; missing customer evidence leaves a line unapplied. After approval, it records eligible payments against their invoices; only a fully paid balance closes an invoice. It skips lines with an existing posted log record.
- **Trigger:** inbound email with an attachment.
- **Systems:** ERP, Slack, AI agent.
- **Settings:** `erp`, `erp_company_id`, `deposit_account_id`, `approver`, `trusted_domains` (bank domains allowed to send on a customer's behalf).
- **Placeholders:** `<ERP_UNDEPOSITED_FUNDS_OR_BANK_ACCOUNT_ID>`, `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `cash_applications` / `ar-collections`.
- **Checklist:** P5, D1.5.
- **Approval:** the approver must confirm the cash reached the bank before approving.
- **Test the payment step first:** the QuickBooks payment action may reject a value supplied by a previous step. Before activating, approve one small sandbox payment and confirm it appears in the ERP. If any posting or log step fails, verify the ERP before retrying or entering it manually; an error does not prove that nothing was posted.

### `collections-dunning`
- **Does:** each weekday, sends the right reminder per open invoice by days past due (pre-due, 1, 7, 15 days), once per stage. 30-day final notices need approval; at 45 days it hands the invoice to a person. It skips anything on the do-not-dun list, invoices with a payment awaiting application, and invoices without an email. The do-not-dun list takes customer names, emails or invoice numbers; add disputed invoices and payment-plan customers to it.
- **Trigger:** schedule, weekdays.
- **Systems:** ERP, email, Slack.
- **Settings:** `erp`, `erp_company_id`, `company_name`, `pay_link`, `approver`, `do_not_dun`, `copy` (the email text for each stage) and `dry_run`.
- **Ships in dry-run mode:** `dry_run` is `true`, so the first runs only post to Slack what would be sent. Review that, then set it to `false`. Otherwise activating it emails the whole overdue backlog at once.
- **Placeholders:** `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `collections_log`, `cash_applications` / `ar-collections`.
- **Checklist:** D2.5.
- **Before activating:** set the email `provider` on the email steps if the company uses Gmail or Outlook.

### `support-inbox-triage`
- **Does:** for emails to the finance support address, classifies the request and checks the sender against ERP customers. For an invoice-copy request from a verified contact, it sends the customer's own invoices after approval. Everything else (disputes, refunds, banking details, W-9s and so on) goes to Slack.
- **Trigger:** inbound email.
- **Systems:** ERP, email, Slack, AI agent.
- **Settings:** `erp`, `erp_company_id`, `approver`, `owner`.
- **Placeholders:** `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables:** `support_requests`.

## Reporting

### `financial-statements-pack`
- **Does:** pulls the P&L (this month and last), the balance sheet and the cash flow statement. It normalizes them into `financial_snapshots`, checks that the balance sheet balances, flags flux over the thresholds and drafts commentary. After CFO approval, it emails the pack.
- **Trigger:** schedule, 6th of the month.
- **Systems:** ERP, email, Slack, AI agent.
- **Settings:** `erp`, `erp_company_id`, `currency`, `flux_pct`, `flux_abs`, `approver`, `recipients`.
- **Placeholders:** `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `financial_snapshots` / `financial-statements`.
- **Checklist:** D4.2, D4.3, D5.2, D5.4.

### `ar-aging-report`
- **Does:** weekly, ages open invoices into buckets, overall and by customer, keeps one snapshot per month and posts the largest overdue balances.
- **Trigger:** schedule, Mondays.
- **Systems:** ERP, Slack.
- **Settings:** `erp`, `erp_company_id`, `currency`.
- **Placeholders:** `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `financial_snapshots` / `ar-collections`.
- **Checklist:** D2.1, D2.5.

### `saas-metrics-snapshot`
- **Does:** on the 1st, computes MRR per customer from Stripe subscriptions. It excludes trials and metered prices, normalizes annual plans and applies percentage discounts. It then builds the MRR bridge, ARR, ARPA, NRR and GRR, and fails the run if the bridge doesn't balance.
- **Trigger:** schedule, 1st of the month.
- **Systems:** Stripe, Slack.
- **Settings:** `currency`, `live_statuses`.
- **Placeholders:** `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `mrr_by_customer`, `saas_metrics_monthly` / `saas-metrics`.
- **Checklist:** D4.4.
- **Limits:** it reads up to 1,000 customers per month from history. NRR and GRR need 12 months of snapshots.

### `scenario-forecast`
- **Does:** projects MRR, ARR, cash, burn and runway 12 months ahead for base, upside and downside cases. On the first run it seeds the assumptions from the last 3 months of metrics; people then edit `scenario_assumptions`.
- **Trigger:** schedule, 7th of the month.
- **Systems:** Slack.
- **Settings:** `starting_opex`, `min_cash_balance`, `fallback_cash`.
- **Placeholders:** `<SLACK_CHANNEL_ID>`.
- **Tables / dashboard:** `scenario_assumptions`, `scenario_outputs` (reads `saas_metrics_monthly`, `financial_snapshots`) / `scenarios`.
- **Checklist:** D4.5.

## Revenue recognition (ASC 606)

### `asc606-contract-intake`
- **Does:** when a contract PDF is forwarded with "contract" in the subject, extracts line items and proposes performance obligations. It allocates the price by relative SSP; implementation is combined with the subscription unless it's set as distinct. After controller approval, it writes a monthly schedule prorated by day.
- **Trigger:** inbound email with an attachment.
- **Systems:** Slack, AI agent.
- **Settings:** `currency`, `approver`, `implementation_distinct`, `revenue_accounts`.
- **Placeholders:** the `<ERP_*_REVENUE_ACCOUNT_ID>` values, `<SLACK_CHANNEL_ID>`.
- **Tables:** `contracts`, `revenue_schedule`.
- **Checklist:** P3, D2.4.

### `asc606-monthly-recognition`
- **Does:** on the 3rd, sums last month's schedule by revenue account and builds the journal entry `REVREC-YYYY-MM`: debit deferred revenue, credit revenue. After approval it posts the entry and marks the rows recognized. It refuses to build an entry for a period whose rows are already recognized.
- **Trigger:** schedule, 3rd of the month.
- **Systems:** ERP, Slack.
- **Settings:** `erp`, `erp_company_id`, `deferred_revenue_account_id`, `approver`.
- **Placeholders:** `<ERP_DEFERRED_REVENUE_ACCOUNT_ID>`, `<QUICKBOOKS_REALM_ID>`, `<SLACK_CHANNEL_ID>`.
- **Tables:** `revenue_schedule`.
- **Checklist:** D2.2, D2.3.

## Dashboards

Each file in `dashboards/` holds the widgets for one dashboard, with positions and a json-render spec per widget.

| Dashboard | Reads | Widgets |
|---|---|---|
| `close-status` | `close_checklist` | Open, done and blocked counts; open tasks by owner; task list |
| `reconciliation` | `recon_exceptions`, `recon_runs` | Open exception count and amount; exceptions by reason; difference by account; open exception list |
| `ar-collections` | `financial_snapshots`, `collections_log`, `cash_applications` | Aging buckets; largest balances; total AR trend; reminders by stage and cash applied |
| `financial-statements` | `financial_snapshots` | Revenue and net income; operating expenses; cash and deferred revenue; P&L lines |
| `saas-metrics` | `saas_metrics_monthly`, `mrr_by_customer` | MRR, ARR, customers, NRR and GRR; MRR trend; MRR movements; top customers |
| `scenarios` | `scenario_outputs`, `scenario_assumptions` | Ending cash and ARR by scenario; assumptions |
