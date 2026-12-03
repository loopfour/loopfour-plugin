# Finance data tables

The templates keep their working data in Loopfour data tables. Each template's first stage runs a `data_table` step with `operation: "ensureTable"`. That step creates the table on the first run and adds any missing columns on later runs, so the tables need no setup. All tables go in a `Finance` folder (created by `ensureFolder`).

Column names are snake_case. Rows are written keyed by column name. Dashboard specs need column **ids** (`col_…`, minted by Loopfour): read them with `get_table` after the first run.

Columns shown as `select` are created as `text` by the templates, because `ensureTable` creates columns from a name and type only; the listed values are the ones the templates write. A table holds at most the rows a `find` can page through (1,000 per read), so the templates always read by period, status or key rather than reading a whole table.

Every table has `status` and `owner` columns where people work items, and none of the templates delete rows.

## close_checklist

One row per checklist item per period. Written by `month-end-close-tracker`.

| Column | Type | Notes |
|---|---|---|
| `item_key` | text | `<period>:<code>`, e.g. `2026-11:D1.2`; upsert key |
| `period` | text | `YYYY-MM` |
| `code` | text | Checklist code from the close checklist |
| `task` | text | |
| `phase` | select | `pre_close`, `day_1` … `day_5` |
| `owner` | text | Role or email |
| `due_date` | date | |
| `status` | select | `open`, `in_review`, `done`, `blocked` |
| `evidence_url` | url | |
| `reviewer` | text | |
| `signed_off_at` | date | |

## recon_exceptions

Unmatched or suspect items from any reconciliation.

| Column | Type | Notes |
|---|---|---|
| `exception_key` | text | `<source>:<account>:<external id or hash>`; upsert key |
| `period` | text | `YYYY-MM` |
| `source` | select | `bank`, `card`, `statement`, `payout`, `ar` |
| `account` | text | Bank, card or GL account name |
| `txn_date` | date | |
| `amount` | number | Signed, in the account currency |
| `currency` | text | ISO code |
| `description` | text | |
| `reason` | select | `missing_in_erp`, `missing_in_source`, `amount_mismatch`, `duplicate`, `suggested_match` |
| `suggested_action` | text | |
| `status` | select | `open`, `in_review`, `resolved` |
| `owner` | text | |
| `resolved_at` | date | |

## recon_runs

One row per reconciliation run, for the reconciliation dashboard.

| Column | Type |
|---|---|
| `run_key` | text (upsert key: `<source>:<account>:<period>`) |
| `period` | text |
| `source` | select |
| `account` | text |
| `source_balance` | number |
| `erp_balance` | number |
| `difference` | number |
| `matched_count` | number |
| `unmatched_count` | number |
| `run_at` | date |

## cash_applications

One row per remittance line.

| Column | Type | Notes |
|---|---|---|
| `application_key` | text | `<remittance id>:<invoice number>`; upsert key |
| `remittance_id` | text | Stable key for the remittance; a re-forwarded remittance skips lines already posted |
| `received_at` | date | |
| `payer` | text | |
| `payer_domain` | text | |
| `invoice_number` | text | |
| `customer` | text | From the ERP, not the email |
| `amount_paid` | number | |
| `invoice_balance` | number | Balance due before application |
| `currency` | text | |
| `match_result` | select | `exact`, `partial`, `overpayment`, `unknown_invoice`, `customer_mismatch` |
| `status` | select | `proposed`, `approved`, `posted`, `rejected`, `unapplied` |
| `erp_payment_id` | text | |
| `source_file_id` | text | Remittance PDF in Loopfour Files |

## collections_log

One row per reminder sent.

| Column | Type |
|---|---|
| `log_key` | text (upsert key: `<invoice number>:<stage>`) |
| `log_month` | text (`YYYY-MM` the row was written; the workflow reads this and last month's rows) |
| `invoice_number` | text |
| `customer` | text |
| `amount_due` | number |
| `currency` | text |
| `due_date` | date |
| `days_past_due` | number |
| `stage` | select (`pre_due`, `stage_1` … `stage_5`) |
| `sent_to` | email |
| `sent_at` | date |
| `status` | select (`sent`, `skipped`, `held`) |
| `skip_reason` | text |

## support_requests

| Column | Type |
|---|---|
| `request_key` | text (upsert key: inbound email id) |
| `received_at` | date |
| `from_email` | email |
| `customer` | text |
| `request_type` | select (`invoice_copy`, `receipt`, `statement`, `w9`, `banking_details`, `contact_update`, `payment_method`, `dispute`, `refund`, `tax_exemption`, `questionnaire`, `other`) |
| `invoice_numbers` | text |
| `summary` | text |
| `sender_verified` | boolean |
| `status` | select (`new`, `drafted`, `sent`, `escalated`, `closed`) |
| `owner` | text |
| `responded_at` | date |

## financial_snapshots

One row per report line per period (see `financial-reporting.md` in the playbook).

| Column | Type |
|---|---|
| `line_key` | text (upsert key: `<period>:<report>:<account>`) |
| `period` | text |
| `period_date` | date (last day of the period, for time charts) |
| `report` | select (`pnl`, `balance_sheet`, `cash_flow`, `ar_aging`, `trial_balance`) |
| `section` | text |
| `account` | text |
| `amount` | number |
| `currency` | text |
| `source_erp` | text |
| `pulled_at` | date |

### Section map

Map ERP report groups to these `section` values, so dashboards work on every ERP: `Revenue`, `Cost of revenue`, `Operating expenses`, `Other income and expense`, `Net income`, `Cash`, `Accounts receivable`, `Other current assets`, `Non-current assets`, `Accounts payable`, `Deferred revenue`, `Other liabilities`, `Equity`, `Operating cash flow`, `Investing cash flow`, `Financing cash flow`, `AR current`, `AR 1-30`, `AR 31-60`, `AR 61-90`, `AR 90+`.

## saas_metrics_monthly

One row per month (company-level), plus optional rows per plan in `segment`.

| Column | Type |
|---|---|
| `metric_key` | text (upsert key: `<period>:<segment>`) |
| `period` | text |
| `period_date` | date |
| `segment` | text (`all` or a plan or region) |
| `opening_mrr` | number |
| `new_mrr` | number |
| `expansion_mrr` | number |
| `reactivation_mrr` | number |
| `contraction_mrr` | number |
| `churned_mrr` | number |
| `closing_mrr` | number |
| `arr` | number |
| `active_customers` | number |
| `new_customers` | number |
| `churned_customers` | number |
| `arpa` | number |
| `nrr_12m` | number |
| `grr_12m` | number |
| `currency` | text |

## mrr_by_customer

The per-customer MRR at each month-end, the input for the bridge and retention.

| Column | Type |
|---|---|
| `row_key` | text (upsert key: `<period>:<customer id>`) |
| `period` | text |
| `period_date` | date |
| `customer_id` | text |
| `customer` | text |
| `plan` | text |
| `mrr` | number |
| `currency` | text |
| `movement` | select (`new`, `expansion`, `contraction`, `churn`, `reactivation`, `flat`) |

## scenario_assumptions

One row per scenario. People edit this table; the forecast workflow reads it.

| Column | Type |
|---|---|
| `scenario` | select (`base`, `upside`, `downside`) |
| `new_mrr_pct` | number |
| `expansion_pct` | number |
| `churn_contraction_pct` | number |
| `collection_pct` | number |
| `opex_growth_pct` | number |
| `starting_opex` | number |
| `min_cash_balance` | number |
| `updated_by` | text |
| `updated_at` | date |

## scenario_outputs

| Column | Type |
|---|---|
| `row_key` | text (upsert key: `<scenario>:<month>`; each run replaces the forecast for the months it covers) |
| `run_period` | text |
| `scenario` | select |
| `month` | text |
| `month_date` | date |
| `mrr` | number |
| `arr` | number |
| `revenue` | number |
| `cash_collected` | number |
| `opex` | number |
| `net_burn` | number |
| `ending_cash` | number |
| `runway_months` | number |

## revenue_schedule

One row per performance obligation per month (ASC 606).

| Column | Type |
|---|---|
| `schedule_key` | text (upsert key: `<contract id>:<obligation id>:<period>`) |
| `contract_id` | text |
| `customer` | text |
| `obligation_id` | text |
| `obligation_type` | select (`subscription`, `implementation`, `services`, `usage`, `license`, `other`) |
| `revenue_account` | text |
| `period` | text |
| `period_date` | date |
| `amount` | number |
| `currency` | text |
| `status` | select (`scheduled`, `recognized`, `adjusted`) |
| `approved_by` | text |
| `je_reference` | text |

## contracts

One row per contract reviewed for ASC 606.

| Column | Type |
|---|---|
| `contract_id` | text |
| `customer` | text |
| `start_date` | date |
| `end_date` | date |
| `total_price` | number |
| `currency` | text |
| `obligations` | json (the approved obligations, SSP and allocated price) |
| `status` | select (`extracted`, `approved`, `rejected`, `scheduled`) |
| `source_file_id` | text |
| `reviewed_by` | text |
