# Swapping the ERP

Every template is built so that only its **ERP edge steps** change when the ERP changes. Those steps have ids that start with `erp_`. Everything else reads a normalized shape or a Loopfour data table:

- **Normalize steps** (`code` steps) call `normalizeInvoices(erp, raw)`, `parseReport(erp, raw)` or `normalizeGlLines(erp, raw)`. They pick the mapper from `settings.erp`.
- **Settings** hold the ERP-specific ids (company or realm id, account ids, account codes).

To swap the ERP:

1. Replace each `erp_*` step with the matching step below. Keep its `id` so later references still work.
2. Set `settings.erp` to the new ERP, and replace the account ids in settings with the new ERP's ids.
3. Run `validate_workflow`. Then do a test run and check the normalize step's output before activating.

Ready-made Xero versions are in `variants/xero/`, generated from the QuickBooks templates with the swaps below. They pass the same validation.

## Coverage

| Operation (step id) | QuickBooks | Xero | NetSuite | Sage Intacct | Odoo | Stripe (as AR) | Zuora |
|---|---|---|---|---|---|---|---|
| List open invoices (`erp_list_open_invoices`) | ✓ | ✓ (100 per page) | ◐ | ◐ | ◐ | ✓ | ◐ |
| List a customer's invoices (`erp_list_customer_invoices`) | ✓ | ✓ | ◐ | ◐ | ◐ | ✓ | ✓ |
| Find customer by email (`erp_find_customer`) | ✓ | ✓ | ◐ | ◐ | ✗ | ✓ | ◐ |
| Record payment, mark paid (`erp_record_payment`) | ✓ (test first) | ✓ | ◐ | ✗ | ✗ | ✗ | ◐ |
| Create journal entry (`erp_create_journal_entry`) | ✓ | ✓ | ◐ | ✗ | ✗ | n/a | n/a |
| P&L, balance sheet (`erp_profit_and_loss`, `erp_balance_sheet`) | ✓ | ✓ | ✗ | ✗ | ✗ | n/a | n/a |
| Cash flow statement (`erp_cash_flow`) | ✓ | ✗ | ✗ | ✗ | ✗ | n/a | n/a |
| Account transactions for reconciliation (`erp_list_gl_transactions`) | ✓ | ✗ | ◐ | ◐ | ✗ | n/a | n/a |
| Send an invoice copy (`erp_send_invoice`) | ✓ | ✓ (online link) | ✗ | ✗ | ✗ | ✓ (hosted link) | ✗ |

Key: ✓ = a Loopfour action does it, and the normalizer supports its output. ◐ = possible through a generic record or query action, but the record type or field names must be confirmed on a test run. ✗ = no Loopfour action; use the fallback below.

Rillet has no workflow actions available yet; treat every Rillet cell as ✗.


## Fallbacks when the ERP has no action

- **No report action** (NetSuite, Sage Intacct, Odoo): export the P&L, balance sheet or GL detail as CSV on a schedule, or have someone save it to Loopfour Files. Load it with `import_file_to_table` into `financial_snapshots` (map columns to `section`, `account` and `amount`). The dashboards work the same way.
- **No payment or journal write** (Sage Intacct, Odoo, Rillet): keep the approval step, then replace the write with an `email` or `slack` step that sends the approved entry to the person who posts it. Log the reference in the data table so the next run doesn't repeat it.
- **No account transactions in Xero**: reconcile from Xero's bank feed in Xero itself, or export the account transactions as CSV to Files and normalize them in the `match` step's input.

## Step definitions

All examples assume the template's `settings` step. Keep each step's `id`.

### QuickBooks (the templates' default)

QuickBooks needs the company (realm) id on every step: `"realmId": "{{steps.settings.result.erp_company_id}}"`. Account ids are QuickBooks account `Id` values.

### Xero

```json
{ "id": "erp_list_open_invoices", "type": "action", "action": "xero.listInvoices",
  "config": { "statuses": ["AUTHORISED"], "where": "Type==\"ACCREC\"" } }
```

```json
{ "id": "erp_record_payment", "type": "action", "action": "xero.createPayment",
  "config": { "invoiceId": "{{variables.item.invoice_id}}", "accountId": "{{steps.settings.result.deposit_account_id}}",
              "amount": "{{variables.item.amount_paid}}", "date": "{{variables.item.received_at}}", "reference": "{{variables.item.erp_ref}}" } }
```

```json
{ "id": "erp_create_journal_entry", "type": "action", "action": "xero.createManualJournals",
  "config": { "manualJournals": "{{steps.build_entry.result.xero_journal}}", "idempotencyKey": "{{steps.build_entry.result.ref}}" } }
```

- Reports: `xero.getProfitAndLoss` (`fromDate`, `toDate`) and `xero.getBalanceSheet` (`date`). Xero has no cash flow report action; the Xero pack leaves it out.
- Finding a customer: `xero.findContactByEmail` with `email`. A customer's invoices: `xero.listInvoices` with `contactIds`.
- Invoice copies: `xero.getOnlineInvoice` (`invoiceId`), then email the link `{{steps.erp_send_invoice.OnlineInvoices.0.OnlineInvoiceUrl}}`.
- Xero returns invoices 100 per page. Above 100 open invoices, add `page` and loop.
- Journal lines use account **codes**; payments use the bank account's **AccountID**.

### NetSuite (generic record actions; confirm on a test run)

NetSuite has only generic actions in workflows: `netsuite.searchRecords`, `netsuite.getRecord`, `netsuite.createRecord`. The executor reads `recordType`, `fields`, `filters`, `internalId` and `data`.

```json
{ "id": "erp_list_open_invoices", "type": "action", "action": "netsuite.searchRecords",
  "config": { "recordType": "invoice",
              "fields": ["id", "tranid", "entity", "trandate", "duedate", "foreigntotal", "foreignamountremaining", "currency", "email"],
              "filters": { "foreignamountremaining": { "operator": ">", "value": 0 } }, "limit": 1000 } }
```

```json
{ "id": "erp_create_journal_entry", "type": "action", "action": "netsuite.createRecord",
  "config": { "recordType": "journalEntry", "data": "{{steps.build_entry.result.netsuite_body}}" } }
```

- The `invoice` and `customer` record types are confirmed. Other record type names, such as `customerPayment` and `journalEntry`, follow NetSuite's REST record names but haven't been confirmed against Loopfour. Run with a sandbox account first.
- The invoice normalizer reads `id`, `tranid`, `entity`, `foreigntotal`, `foreignamountremaining`, `duedate`, `trandate` and `currency`. Request those fields.
- NetSuite has no P&L or balance sheet action; use the CSV fallback.

### Sage Intacct (query only)

```json
{ "id": "erp_list_open_invoices", "type": "action", "action": "sage-intacct.query",
  "config": { "object": "ARINVOICE", "filter": "TOTALDUE > 0", "fields": "RECORDNO,RECORDID,CUSTOMERID,CUSTOMERNAME,WHENDUE,TOTALENTERED,TOTALDUE,CURRENCY", "pageSize": 1000 } }
```

- The executor reads `object`, `filter`, `fields`, `pageSize` and `orderBy`. The `query` field shown in the editor is ignored.
- The output is the raw gateway response. There is no Sage Intacct invoice mapper yet: add a `sage-intacct` case to `normalizeInvoices` after a test run shows the shape.
- There are no payment or journal write actions (`createPayment` exists in the palette but has no code behind it). Use the fallback.

### Odoo

```json
{ "id": "erp_list_open_invoices", "type": "action", "action": "odoo.listInvoices",
  "config": { "connection": "<ODOO_CONNECTION_ID>",
              "filter": "[[\"move_type\",\"=\",\"out_invoice\"],[\"state\",\"=\",\"posted\"],[\"payment_state\",\"!=\",\"paid\"]]",
              "fields": "[\"name\",\"partner_id\",\"amount_total\",\"amount_residual\",\"invoice_date\",\"invoice_date_due\",\"currency_id\",\"move_type\"]",
              "limit": "1000" } }
```

- Odoo never falls back to a default connection: set `config.connection` to the connection id from `list_connections`.
- Only listing and reading invoices is available. Payments and journals use the fallback.

### Stripe as the AR ledger

For companies that bill and collect in Stripe and sync to the ERP later:

```json
{ "id": "erp_list_open_invoices", "type": "action", "action": "stripe.listInvoices",
  "config": { "status": "open", "autoPaginate": true } }
```

- Amounts come back in cents; the normalizer handles that.
- Invoice copies: `stripe.getInvoice`, then send `hosted_invoice_url`.
- Stripe has no action to mark an invoice paid out of band: record the payment in the ERP instead.

### Zuora

```json
{ "id": "erp_list_open_invoices", "type": "action", "action": "zuora.listInvoices",
  "config": { "filter": ["status.EQ:Posted", "balance.GT:0"] } }
```

```json
{ "id": "erp_record_payment", "type": "action", "action": "zuora.createPayment",
  "config": { "type": "External", "amount": "{{variables.item.amount_paid}}", "currency": "{{variables.item.currency}}",
              "accountId": "{{variables.item.customer_id}}", "invoices": [{ "invoiceId": "{{variables.item.invoice_id}}", "amount": "{{variables.item.amount_paid}}" }],
              "effectiveDate": "{{variables.item.received_at}}" } }
```

- Zuora output shapes aren't documented in Loopfour yet. Check the normalizer's output on a test run.

## Adding a new ERP mapper

The normalize functions are plain JavaScript inside each template's `code` steps. To support a new ERP or fix a field:

1. Run the ERP step once, and read its output with `get_step_output`.
2. Add a `case '<erp>':` to `normalizeInvoices` (or `parseReport`, `normalizeGlLines`). It returns the same fields as the other cases. Amounts are integer cents; dates are `YYYY-MM-DD`.
3. Update the same function in every template that uses it, then validate.
